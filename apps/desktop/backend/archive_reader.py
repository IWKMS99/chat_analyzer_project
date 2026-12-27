"""Stream Telegram Desktop JSON. Never keep an entire chat as a Python list."""

import hashlib
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

import ijson
from ijson.common import ObjectBuilder


class Problem(Exception):
    """The protocol exposes only stable error codes, never exception text."""


def string(value):
    return value.strip() if isinstance(value, str) else ""


def identity(value):
    return str(value) if type(value) is int else string(value)


def millis(row: dict) -> int | None:
    try:
        date = datetime.fromisoformat(string(row.get("date")).replace("Z", "+00:00"))
        if date.tzinfo is None:
            date = date.replace(tzinfo=timezone.utc)
        return int(date.timestamp() * 1000)
    except (ValueError, OverflowError, OSError):
        fallback = identity(row.get("date_unixtime"))
        if re.fullmatch("[0-9]{1,11}", fallback):
            return int(fallback) * 1000


def kind_of(msg):
    kind = string(msg.get("media_type"))
    if kind == "sticker" or msg.get("sticker_emoji"):
        return "sticker"
    if kind in ("voice_message", "voice"):
        return "voice"
    if kind in ("video_message", "video_file", "video", "animation"):
        return "video"
    if msg.get("photo") or kind == "photo":
        return "photo"
    if msg.get("file") or msg.get("file_name") or kind in ("audio_file", "document"):
        return "file"
    if kind or any(
        msg.get(k)
        for k in (
            "poll",
            "location_information",
            "contact_information",
            "venue",
            "game",
            "invoice",
            "dice",
            "is_deleted",
            "deleted",
        )
    ):
        return "other"
    return "text"


def read_rows(path: Path) -> Iterator[tuple]:
    """Yield begin, metadata, individual message, end. Metadata may follow the messages."""
    with path.open("rb") as stream:
        if stream.read(3) != b"\xef\xbb\xbf":
            stream.seek(0)
        it = ijson.parse(stream, use_float=True)
        _, kind, _ = next(it)
        if kind not in ("start_map", "start_array"):
            raise Problem("invalid")
        root = {} if kind == "start_map" else {"name": path.stem}
        chat_prefix = "chats.list.item"
        single = kind == "start_array"
        active = False
        if single:
            yield "begin", root
        for prefix, event, value in it:
            if prefix in {"name", "type", "id"} and event in ("string", "number"):
                root[prefix] = value
            if prefix == "personal_information.user_id" and event in ("string", "number"):
                yield "owner", identity(value)
            if prefix == "messages" and event == "start_array":
                single = True
                yield "begin", root
            if prefix == chat_prefix and event == "start_map":
                active = True
                yield "begin", {}
            if active and prefix in (chat_prefix + ".id", chat_prefix + ".name", chat_prefix + ".type"):
                if event in ("string", "number"):
                    yield "meta", (prefix.split(".")[-1], value)
            if event == "start_map" and (
                (single and prefix in ("item", "messages.item"))
                or (active and prefix == chat_prefix + ".messages.item")
            ):
                builder = ObjectBuilder()
                builder.event(event, value)
                depth = 1
                for _, ev, val in it:
                    builder.event(ev, val)
                    if ev in ("start_array", "start_map"):
                        depth += 1
                    if ev in ("end_array", "end_map"):
                        depth -= 1
                        if depth == 0:
                            break
                yield "message", builder.value
            if active and prefix == chat_prefix and event == "end_map":
                active = False
                yield "end", stream.tell()
        if single:
            yield "end", stream.tell()


def unpack(row: dict, index: int) -> tuple | None:
    if row.get("type", "message") != "message":
        return
    stamp = millis(row)
    sender = string(row.get("from")) or string(row.get("author"))
    author = identity(row.get("from_id")) or sender
    if not author and (row.get("deleted") or row.get("is_deleted") or row.get("media_type") == "deleted_message"):
        author = "UnknownUser"
    if stamp is None or not author:
        return
    text = row.get("text")
    if text is None:
        text = row.get("text_entities")
    links = {}
    for parts in (text, row.get("text_entities")):
        if isinstance(parts, list):
            for part in parts:
                if isinstance(part, dict) and (href := string(part.get("href"))):
                    links[href] = None
    if isinstance(row.get("links"), list):
        for href in row["links"]:
            if string(href):
                links[string(href)] = None
    if isinstance(text, list):
        text = "".join(
            part
            if isinstance(part, str)
            else part["text"]
            if isinstance(part, dict) and isinstance(part.get("text"), str)
            else ""
            for part in text
        )
    if not isinstance(text, str):
        text = ""
    kind = kind_of(row)
    if kind == "text" and not text.strip():
        return
    mid = identity(row.get("id"))
    if not mid:
        signature = f"{author}\0{stamp}\0{kind}\0{text}\0{index}"
        mid = "row:" + hashlib.sha256(signature.encode()).hexdigest()
    reply = row.get("reply_to") if isinstance(row.get("reply_to"), dict) else {}
    target = identity(row.get("reply_to_message_id") or reply.get("message_id") or reply.get("reply_to_message_id"))
    duration = row.get("duration_seconds")
    if type(duration) not in (int, float) or not math.isfinite(duration) or not 0 <= duration <= 864000:
        duration = None
    file = string(row.get("photo" if kind == "photo" else "file"))
    meta = {
        "reactions": row.get("reactions"),
        "reply_to_message_id": target or None,
        "duration_seconds": duration,
        "links": list(links) or None,
    }
    return (
        mid,
        stamp,
        author,
        sender or author,
        kind,
        text,
        file,
        duration,
        json.dumps({k: v for k, v in meta.items() if v is not None}, ensure_ascii=False),
    )


MEDIA_TYPES = {
    "photo": {".jpeg", ".jpg", ".webp", ".png"},
    "voice": {".ogg", ".opus", ".wav", ".mp3", ".m4a", ".webm", ".oga"},
}


def media_path(root: Path, relative: str, kind: str, *, exists=True) -> Path | None:
    """Only Telegram media inside the selected export. Reject traversal, links and device names."""
    if kind not in MEDIA_TYPES or len(relative) > 900 or ":" in relative or "\x00" in relative:
        return
    parts = relative.replace("\\", "/").split("/")
    if not 2 <= len(parts) <= 6 or any(p in ("", ".", "..") or p.endswith((" ", ".")) for p in parts):
        return
    if parts[-2].lower() not in (("photos", "images") if kind == "photo" else ("voice_messages", "audio_files")):
        return
    if len(parts) > 2 and (len(parts) != 4 or parts[0].lower() != "chats"):
        return
    if any(re.match(r"^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)", p, re.I) for p in parts):
        return
    path = root.joinpath(*parts)
    if path.suffix.lower() not in MEDIA_TYPES[kind]:
        return
    try:
        if exists and (not path.resolve().is_relative_to(root.resolve()) or not path.is_file()):
            return
    except (OSError, RuntimeError, ValueError):
        return
    return path
