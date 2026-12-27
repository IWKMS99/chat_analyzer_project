import codecs
import json
import logging
import os
import tempfile
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone, tzinfo
from typing import Any, BinaryIO, Dict, Iterator, List, Optional
from zoneinfo import ZoneInfo

import pandas as pd

try:
    import ijson
except ImportError:  # pragma: no cover
    ijson = None

logger = logging.getLogger(__name__)
_DEFAULT_FALLBACK_JSON_MAX_BYTES = 50 * 1024 * 1024


def _fallback_json_max_bytes() -> int:
    raw = os.getenv("CHAT_ANALYZER_FALLBACK_JSON_MAX_BYTES")
    if not raw:
        return _DEFAULT_FALLBACK_JSON_MAX_BYTES
    try:
        value = int(raw)
    except ValueError:
        return _DEFAULT_FALLBACK_JSON_MAX_BYTES
    return value if value > 0 else _DEFAULT_FALLBACK_JSON_MAX_BYTES


class DataLoadError(Exception):
    """Базовая ошибка загрузки данных чата."""


class EmptyDataError(DataLoadError):
    """Не найдено сообщений для анализа."""


class InvalidSchemaError(DataLoadError):
    """JSON имеет неожиданную структуру."""


@dataclass
class MessageRecord:
    date: pd.Timestamp
    sender: str
    sender_id: str
    message_id: Optional[int]
    reply_to_message_id: Optional[int]
    text: str
    is_forwarded: bool
    is_edited: bool
    is_deleted: bool
    reactions: List[str]
    reaction_counts: dict[str, int] = field(default_factory=dict)
    media_type: str | None = None


def _normalize_text(value: Any) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        parts: List[str] = []
        for part in value:
            if isinstance(part, str):
                parts.append(part)
            elif isinstance(part, dict) and isinstance(part.get("text"), str):
                parts.append(part["text"])
        return "".join(parts)
    return ""


def _extract_reactions(message: Dict[str, Any]) -> tuple[list[str], dict[str, int]]:
    # Desktop may supply one entry for hundreds of reactions. Never expand
    # arbitrary counts into lists or add the recent sample to the full totals.
    reactions = message.get("reactions")
    if isinstance(reactions, dict):
        reactions = reactions.get("results") or reactions.get("items") or reactions.get("recent")
    if not isinstance(reactions, list):
        return [], {}
    labels = []
    counts: Counter[str] = Counter()
    for item in reactions:
        value = item
        count = 1
        if isinstance(item, dict):
            count = _safe_int(item.get("count", 1))
            value = item.get("reaction") or item.get("emoji") or item.get("text")
            if not value and item.get("type") in ("custom_emoji", "paid"):
                value = item["type"]
        if isinstance(value, str) and value.strip() and count is not None and 0 < count <= 2_147_483_647:
            labels.append(value.strip())
            counts[value.strip()] += count
    return labels, dict(counts)


def _extract_media_type(message: dict[str, Any]) -> str | None:
    kind = message.get("media_type")
    if isinstance(kind, str) and kind.strip():
        return kind.strip()
    # Telegram exports the field even when the file itself was excluded.
    for key, label in (
        ("photo", "photo"),
        ("sticker_emoji", "sticker"),
        ("poll", "poll"),
        ("location_information", "location"),
        ("contact_information", "contact"),
        ("venue", "venue"),
        ("game", "game"),
        ("invoice", "invoice"),
        ("dice", "dice"),
        ("file", "file"),
        ("file_name", "file"),
    ):
        if message.get(key):
            return label
    return None


def _message_date(message: dict[str, Any], local_tz: tzinfo) -> pd.Timestamp | None:
    # The Unix instant disambiguates DST and exports made in another time zone.
    seconds = _safe_int(message.get("date_unixtime"))
    if seconds is not None:
        try:
            return pd.Timestamp(datetime.fromtimestamp(seconds, tz=timezone.utc))
        except (OverflowError, OSError, ValueError):
            pass
    raw = message.get("date")
    if not isinstance(raw, str):
        return None
    try:
        value = datetime.fromisoformat(raw)
        if value.tzinfo is None:
            value = value.replace(tzinfo=local_tz)
        return pd.Timestamp(value.astimezone(timezone.utc))
    except (OverflowError, ValueError):
        return None


def _safe_int(value: Any) -> Optional[int]:
    if not isinstance(value, (str, int)) or isinstance(value, bool):
        return None
    try:
        return int(value)
    except (TypeError, ValueError, OverflowError):
        return None


def _extract_reply_to_message_id(message: Dict[str, Any]) -> Optional[int]:
    direct = _safe_int(message.get("reply_to_message_id"))
    if direct is not None:
        return direct

    reply = message.get("reply_to")
    if isinstance(reply, dict):
        return _safe_int(reply.get("message_id") or reply.get("reply_to_message_id"))

    return None


def _iter_messages_streaming(file_path: str) -> Iterator[Dict[str, Any]]:
    if ijson is None:
        raise DataLoadError("Библиотека ijson не установлена.")

    with open(file_path, "rb") as f:
        if f.peek(3).startswith(codecs.BOM_UTF8):
            f.read(3)
        try:
            # Discover the array on the same stream. This avoids scanning a
            # top-level list twice, and keeps an empty array distinct from a
            # missing array even when the fallback reader is disabled.
            events = ijson.parse(f)
            for prefix, event, _ in events:
                if event == "start_array" and prefix in ("", "messages"):
                    items = ijson.items(events, "messages.item" if prefix else "item")
                    for message in items:
                        if isinstance(message, dict):
                            yield message
                    return
        except (ijson.JSONError, UnicodeError, ValueError, OverflowError) as exc:
            raise DataLoadError("Ошибка чтения JSON.") from exc

    raise InvalidSchemaError("Ожидался JSON-объект с ключом 'messages' или список сообщений.")


def _iter_messages_fallback(file_path: str) -> Iterator[Dict[str, Any]]:
    try:
        with open(file_path, encoding="utf-8-sig") as f:
            raw = json.load(f)
    except FileNotFoundError as exc:
        raise DataLoadError(f"Файл {file_path} не найден.") from exc
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise DataLoadError(f"Ошибка парсинга JSON: {exc}") from exc

    if isinstance(raw, dict):
        messages = raw.get("messages")
        if messages is None:
            raise InvalidSchemaError("В JSON отсутствует ключ 'messages'.")
        if not isinstance(messages, list):
            raise InvalidSchemaError("Поле 'messages' должно быть списком.")
        for message in messages:
            if isinstance(message, dict):
                yield message
        return

    if isinstance(raw, list):
        for message in raw:
            if isinstance(message, dict):
                yield message
        return

    raise InvalidSchemaError("Ожидался JSON-объект с ключом 'messages' или список сообщений.")


def _iter_messages(file_path: str) -> Iterator[Dict[str, Any]]:
    fallback_limit = _fallback_json_max_bytes()
    try:
        file_size = os.path.getsize(file_path)
    except FileNotFoundError as exc:
        raise DataLoadError(f"Файл {file_path} не найден.") from exc

    if ijson is None:
        if file_size > fallback_limit:
            raise DataLoadError(
                "Библиотека ijson не установлена. Fallback через json.load() отключен для больших файлов."
            )
        logger.warning("ijson недоступен, используется fallback через json.load() для небольшого файла.")
        yield from _iter_messages_fallback(file_path)
        return

    yielded = False
    try:
        for message in _iter_messages_streaming(file_path):
            yielded = True
            yield message
    except FileNotFoundError as exc:
        raise DataLoadError(f"Файл {file_path} не найден.") from exc
    except InvalidSchemaError:
        raise
    except DataLoadError as exc:
        # Restarting after yielding part of the stream would duplicate messages.
        # ijson error strings may include a fragment of the private conversation.
        if yielded or file_size > fallback_limit:
            raise DataLoadError("Не удалось прочитать экспорт. Проверьте формат и целостность JSON.") from exc
        logger.warning("Streaming-парсинг не удался. Повторное чтение через json.load().")
        yield from _iter_messages_fallback(file_path)


def _normalize_message_record(message: Dict[str, Any], local_tz: tzinfo = timezone.utc) -> Optional[MessageRecord]:
    if message.get("type") != "message":
        return None

    is_deleted = bool(
        message.get("is_deleted") or message.get("deleted") or message.get("media_type") == "deleted_message"
    )
    author = message.get("from") or message.get("author")
    if not author and not message.get("from_id") and not is_deleted:
        return None

    text = _normalize_text(message.get("text") or message.get("text_entities"))
    media_type = None if is_deleted else _extract_media_type(message)
    if not text.strip():
        if not is_deleted and not media_type:
            return None
        text = "[deleted]" if is_deleted else ""

    parsed_date = _message_date(message, local_tz)
    if parsed_date is None:
        return None

    safe_author = str(author).strip() if author else "UnknownUser"
    if not safe_author or safe_author == "ㅤ":
        safe_author = "UnknownUser"

    reactions, reaction_counts = _extract_reactions(message)
    return MessageRecord(
        date=parsed_date,
        sender=safe_author,
        sender_id=str(message.get("from_id") or safe_author),
        message_id=_safe_int(message.get("id")),
        reply_to_message_id=_extract_reply_to_message_id(message),
        text=text,
        is_forwarded=bool(message.get("forwarded_from")),
        is_edited=bool(message.get("edited") or message.get("edited_unixtime")),
        is_deleted=is_deleted,
        reactions=reactions,
        reaction_counts=reaction_counts,
        media_type=media_type,
    )


def iter_chat_messages(
    file_path: str, normalize: bool = True, *, timezone_name: str = "UTC"
) -> Iterator[MessageRecord | Dict[str, Any]]:
    """Итерирует сообщения чата в потоковом режиме."""
    local_tz = ZoneInfo(timezone_name)
    for message in _iter_messages(file_path):
        if not normalize:
            yield message
            continue
        record = _normalize_message_record(message, local_tz)
        if record is not None:
            yield record


def _rows_to_dataframe(rows: List[Dict[str, Any]]) -> pd.DataFrame:
    df = pd.DataFrame(rows)
    if df.empty:
        return df

    df["text_length"] = df["text"].str.len().astype("int32")

    for col in ("from", "from_id"):
        df[col] = df[col].replace(["", " ", "ㅤ", None], "UnknownUser").fillna("UnknownUser").astype("category")

    for col in ("is_forwarded", "is_edited", "is_deleted"):
        df[col] = df[col].astype("bool")

    return df[
        [
            "date",
            "from",
            "from_id",
            "message_id",
            "reply_to_message_id",
            "text",
            "text_length",
            "is_forwarded",
            "is_edited",
            "is_deleted",
            "reactions",
            "reaction_counts",
            "media_type",
        ]
    ]


def iter_chat_chunks(file_path: str, chunk_size: int = 50_000, *, timezone_name: str = "UTC") -> Iterator[pd.DataFrame]:
    """Итерирует чанки DataFrame с нормализованными сообщениями."""
    if chunk_size <= 0:
        raise ValueError("chunk_size должен быть положительным")

    # Activity tables use sender labels as columns. Keep their axis names
    # available, and distinguish people who share a display name across chunks.
    labels: dict[str, str] = {}
    used = {"hour", "day_of_week", "month", "period", "index", "value", "series"}
    suffixes: Counter[str] = Counter()
    rows: List[Dict[str, Any]] = []
    for record in iter_chat_messages(file_path, normalize=True, timezone_name=timezone_name):
        if record.sender_id not in labels:
            label = record.sender
            while label in used:
                suffixes[record.sender] += 1
                label = f"{record.sender} ({suffixes[record.sender] + 1})"
            used.add(label)
            labels[record.sender_id] = label
        rows.append(
            {
                "date": record.date,
                "from": labels[record.sender_id],
                "from_id": record.sender_id,
                "message_id": record.message_id,
                "reply_to_message_id": record.reply_to_message_id,
                "text": record.text,
                "is_forwarded": record.is_forwarded,
                "is_edited": record.is_edited,
                "is_deleted": record.is_deleted,
                "reactions": record.reactions,
                "reaction_counts": record.reaction_counts,
                "media_type": record.media_type,
            }
        )
        if len(rows) >= chunk_size:
            yield _rows_to_dataframe(rows)
            rows = []

    if rows:
        yield _rows_to_dataframe(rows)


def iter_chat_chunks_from_fileobj(
    file_obj: BinaryIO, chunk_size: int = 50_000, suffix: str = ".json"
) -> Iterator[pd.DataFrame]:
    """
    Итерирует чанки DataFrame из file-like объекта через временный файл.

    Это удобный адаптер для интеграции с UploadFile/FastAPI без изменения
    существующей stream-first логики iter_chat_chunks(file_path=...).
    """
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp_path = tmp.name
            while block := file_obj.read(1024 * 1024):
                tmp.write(block)
        yield from iter_chat_chunks(tmp_path, chunk_size=chunk_size)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)
