import json
import os
from pathlib import Path
import shutil
import sys

import pytest

sys.path.insert(0, str(Path(__file__).parents[1]))
from archive_reader import Problem, media_path
from service import Service


PASSWORD = "test'pa$$ Секрет"


@pytest.fixture
def app(tmp_path):
    engine = Service(tmp_path / "db")
    engine.execute(dict(op="unlock", password=PASSWORD, create=True))
    yield engine
    engine.library.lock()


@pytest.fixture
def chats(tmp_path):
    path = tmp_path / "result.json"
    first = dict(id=1, date="2025-12-01T12:00:00", from_id="user1", text="Пойдём в кафе на Арбате?")
    first["from"] = "Max"
    second = {**first, "id": 2, "text": ["Good", {"type": "bold", "text": " morning!"}], "from_id": "user2"}
    third = {**first, "id": 3, "text": "", "media_type": "voice_message", "file": "voice_messages/audio.ogg"}
    obj = {
        "personal_information": {"user_id": 1},
        "chats": {
            "list": [
                {"messages": [first, second, third, first, {"type": "service"}], "name": "Семья", "id": 11},
                {"id": 12, "name": "Friends", "messages": [{**first, "text": "A picnic tomorrow in the mountains"}]},
            ]
        },
    }
    path.write_text(json.dumps(obj), encoding="utf-8-sig")
    return path


def test_update_stream_search_and_lock(app, chats):
    lib = app.library
    assert lib.ingest(chats) == {"read": 6, "skipped": 1, "chats": 2, "added": 4}
    assert lib.ingest(chats)["added"] == 0
    records = {c["name"]: c for c in lib.chats()}
    chat = records["Семья"]["id"]
    assert records["Семья"]["owner"] == "user1"
    assert records["Семья"]["count"] == 3
    assert len(lib.find({"query": "Кафе"})) == 1
    assert lib.find({"query": "GOOD morn"})[0]["text"] == "Good morning!"
    assert lib.find({"query": "picnic", "chat": chat}) == []
    assert len(lib.context(lib.find({"query": "Good"})[0]["uid"])) == 3
    assert lib.overview({"chat": chat})["media"] == {"text": 2, "voice": 1}
    assert not lib.page(dict(chat=chat, to="2024-03-01"))["messages"]
    doc = json.loads(chats.read_text(encoding="utf-8-sig"))
    doc["chats"]["list"][0]["messages"][1]["text"] = "Other"
    chats.write_text(json.dumps(doc), encoding="utf-8")
    lib.ingest(chats)
    assert not lib.find({"query": "GOOD"})
    assert lib.find({"query": "Other"})
    lib.lock()
    assert b"picnic" not in lib.path.read_bytes()
    assert not lib.path.read_bytes().startswith(b"SQLite format")
    with pytest.raises(Problem, match="locked"):
        lib.chats()
    with pytest.raises(Problem, match="password"):
        lib.unlock("bad password")
    lib.unlock(PASSWORD)
    assert len(lib.chats()) == 2
    lib.remove(chat)
    assert not lib.find({"query": "Other"})
    assert len(lib.chats()) == 1


def test_rollback_and_stream_cursor(app, chats):
    lib = app.library
    lib.ingest(chats)
    info = lib.chats()
    chats.write_text('{"messages":[{"from":"Broken","text":', encoding="utf-8")
    with pytest.raises(Problem, match="invalid"):
        lib.ingest(chats)
    assert info == lib.chats()
    data = [dict(id=i, date_unixtime=1750000000, from_id="abc", text="sample") for i in range(1, 2011)]
    chats.write_text(json.dumps(data), encoding="utf-8")
    lib.progress = lambda *args: (_ for _ in ()).throw(Problem("cancelled"))
    with pytest.raises(Problem, match="cancelled"):
        lib.ingest(chats)
    assert info == lib.chats()
    lib.progress = lambda *args: None
    lib.ingest(chats)
    chat = next(c["id"] for c in lib.chats() if c["count"] == 2010)
    page = lib.page(dict(chat=chat))
    assert len(page["messages"]) == 2000
    tail = lib.page(dict(chat=chat, after=page["after"]))
    assert len(tail["messages"]) == 10 and tail["after"] is None
    assert tail["messages"][0]["id"] == "2001"


def test_media_paths(tmp_path):
    assert media_path(tmp_path, "Chats/chat_001/photos/p.jpg", "photo", exists=False)
    for bad in [
        "../photos/p.jpg",
        "/photos/p.jpg",
        "photos/../private.jpg",
        "C:/photos/p.jpg",
        "photos/aux.jpg",
        "photos/p.txt",
        "my_files/test.jpg",
        "photos/a.jpg:more",
        "\\\\server\\photos\\one.jpg",
        "voice_messages/one.ogg",
    ]:
        assert media_path(tmp_path, bad, "photo", exists=False) is None


@pytest.mark.skipif(not os.getenv("LOCAL_MODELS"), reason="requires local model files and a test voice")
def test_real_models(app, chats):
    fixture = Path(os.environ["LOCAL_TEST_OGG"])
    (chats.parent / "voice_messages").mkdir()
    shutil.copyfile(fixture, chats.parent / "voice_messages" / "audio.ogg")
    for tag in ("multilingual-e5-small", "faster-whisper-tiny", "faster-whisper-small"):
        app.models.install(tag, os.environ["LOCAL_MODELS"])
    app.library.ingest(chats)
    assert app.models.index({}) == 3
    assert app.models.search({"query": "Где мы собирались поесть?"})[0]["id"] == "1"
    assert app.models.transcribe({"language": "en"}) == {"count": 1, "failed": 0}
    tiny = app.library.find({"query": "train station"})[0]
    assert app.models.transcribe({"uid": tiny["uid"], "model": "faster-whisper-small", "language": "en"})["count"] == 1
    note = app.library.find({"query": "coffee"})[0]
    assert note["kind"] == "voice"
    data = app.library.media(note)
    assert data["segments"] and data["url"].startswith("data:audio/")
    assert app.models.index({}) == 1
    assert app.models.search({"query": "Where do we meet tomorrow? Train station"})[0]["kind"] == "voice"
    assert app.library.ingest(chats)["added"] == 0
    assert app.library.find({"query": "coffee"})[0]["transcript"] == note["transcript"]
