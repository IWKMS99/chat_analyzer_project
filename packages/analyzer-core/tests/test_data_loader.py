import json
from pathlib import Path

import pytest

from chat_analyzer_core import data_loader
from chat_analyzer_core.data_loader import (
    DataLoadError,
    InvalidSchemaError,
    iter_chat_chunks,
    iter_chat_chunks_from_fileobj,
    iter_chat_messages,
)

FIXTURES = Path(__file__).parent / "fixtures"


def test_iter_chat_messages_streaming_records():
    records = list(iter_chat_messages(str(FIXTURES / "chat_small.json"), normalize=True))
    assert records
    assert all(r.sender for r in records)
    assert all(hasattr(r, "date") for r in records)


def test_iter_chat_chunks_schema_and_types():
    chunks = list(iter_chat_chunks(str(FIXTURES / "chat_small.json"), chunk_size=2))
    assert chunks
    df = chunks[0]
    assert {
        "from",
        "from_id",
        "message_id",
        "reply_to_message_id",
        "text_length",
        "is_forwarded",
        "is_edited",
        "is_deleted",
        "reactions",
    }.issubset(df.columns)
    assert str(df["text_length"].dtype) == "int32"


def test_iter_chat_chunks_empty_messages_returns_no_chunks():
    chunks = list(iter_chat_chunks(str(FIXTURES / "chat_empty_messages.json")))
    assert chunks == []


def test_iter_chat_chunks_invalid_schema():
    with pytest.raises(InvalidSchemaError):
        list(iter_chat_chunks(str(FIXTURES / "chat_invalid_schema.json")))


def test_deleted_message_without_author_is_kept(tmp_path: Path):
    payload = {
        "messages": [
            {
                "type": "message",
                "id": 1,
                "date": "2026-01-01T00:00:00",
                "media_type": "deleted_message",
                "text": "",
            }
        ]
    }
    path = tmp_path / "deleted.json"
    path.write_text(json.dumps(payload), encoding="utf-8")

    records = list(iter_chat_messages(str(path), normalize=True))
    assert len(records) == 1
    assert records[0].sender == "UnknownUser"
    assert records[0].is_deleted is True


def test_iter_chat_chunks_from_fileobj():
    source = FIXTURES / "chat_small.json"
    with source.open("rb") as f:
        chunks = list(iter_chat_chunks_from_fileobj(f, chunk_size=2))
    assert chunks
    assert not chunks[0].empty


def test_desktop_media_and_text_entities(tmp_path, monkeypatch):
    monkeypatch.setenv("CHAT_ANALYZER_FALLBACK_JSON_MAX_BYTES", "1")
    base = {"type": "message", "date": "2026-01-01T12:00:00", "from": "Ada", "text": ""}
    messages = [
        {**base, "photo": "(File not included.)"},
        {**base, "media_type": "voice_message", "file": "audio.ogg"},
        {**base, "media_type": "sticker", "sticker_emoji": "😄"},
        {**base, "poll": {"question": "Today?"}},
        {**base, "file": "file.pdf", "text": ["A", {"type": "bold", "text": "B"}]},
        {**base, "from": None, "from_id": "user123", "text_entities": [{"type": "plain", "text": "Hi"}]},
        {**base, "type": "service", "photo": "other.jpg"},
        {**base, "text": None},
        {**base, "text": "  "},
    ]
    path = tmp_path / "desktop.json"
    path.write_text(json.dumps(messages), encoding="utf-8-sig")
    records = list(iter_chat_messages(str(path)))
    assert [r.media_type for r in records] == ["photo", "voice_message", "sticker", "poll", "file", None]
    assert [r.text for r in records] == ["", "", "", "", "AB", "Hi"]
    assert records[-1].sender_id == "user123"


def test_reaction_totals_never_expand_counts_or_double_count_recent(tmp_path):
    base = {"type": "message", "date": "2026-01-01", "from": "Ada", "text": "Hi"}
    messages = [
        {
            **base,
            "reactions": {
                "results": [{"emoji": "🔥", "count": 1000000}, {"type": "custom_emoji", "count": "3"}],
                "recent": [{"emoji": "🔥"}],
            },
        },
        {**base, "reactions": ["❤️", "❤️", {"emoji": "?", "count": 0}, {"reaction": "?", "count": -1}]},
    ]
    path = tmp_path / "reactions.json"
    path.write_text(json.dumps({"messages": messages}), encoding="utf-8")
    first, second = iter_chat_messages(str(path))
    assert first.reaction_counts == {"🔥": 1000000, "custom_emoji": 3}
    assert first.reactions == ["🔥", "custom_emoji"]
    assert second.reaction_counts == {"❤️": 2}


def test_identity_labels_remain_stable_across_chunks(tmp_path):
    base = {"type": "message", "date": "2026-01-01", "from": "Ada", "text": "Hi"}
    messages = [
        {**base, "from_id": "user1"},
        {**base, "from_id": "user2"},
        {**base, "from_id": "user1", "from": "A"},
        {**base, "from_id": "user3", "from": "hour"},
    ]
    path = tmp_path / "names.json"
    path.write_text(json.dumps(messages), encoding="utf-8")
    names = [chunk["from"].iloc[0] for chunk in iter_chat_chunks(str(path), chunk_size=1)]
    assert names == ["Ada", "Ada (2)", "Ada", "hour (2)"]


def test_partial_stream_never_restarts_from_first_message(tmp_path, monkeypatch):
    path = tmp_path / "broken.json"
    path.write_text('[{"id": 1}]', encoding="utf-8")

    def interrupted_stream(_file_path):
        yield {"id": 1}
        raise DataLoadError("private fragment")

    monkeypatch.setattr(data_loader, "_iter_messages_streaming", interrupted_stream)
    messages = iter_chat_messages(str(path), normalize=False)
    assert next(messages) == {"id": 1}
    with pytest.raises(DataLoadError) as error:
        next(messages)
    assert "private fragment" not in str(error.value)
