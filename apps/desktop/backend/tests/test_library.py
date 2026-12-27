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
    assert lib.ingest(chats) == {"read": 6, "skipped": 2, "chats": 2, "added": 4, "unchanged": 0, "updated": 0}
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
    by_id = [entry["id"] for entry in records.values()]
    all_chats = lib.overview({"chats": by_id})
    assert (all_chats["people"], all_chats["days"], all_chats["media"]) == (2, 1, {"text": 3, "voice": 1})
    assert lib.overview({"chats": [chat, chat]})["months"][0]["count"] == 3
    with pytest.raises(Problem, match="missing"):
        lib.overview({"chats": []})
    assert lib.find({"query": "GOOD", "author": "USER2", "kind": "text", "from": "2025-12-01", "to": "2025-12-01"})
    assert not lib.find({"query": "GOOD", "kind": "voice"})
    assert not lib.find({"query": "GOOD", "author": "another"})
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
    assert not app.models.search({"query": "кафе", "from": "2026-01-01"})
    assert len(app.models.search({"query": "кафе", "author": "user2"})) == 1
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


def test_library_boundaries_and_new_account(app, chats):
    app.library.ingest(chats)
    assert app.execute({"op": "active"})
    with pytest.raises(Problem, match="opened"):
        app.execute(dict(op="select", number=2))
    app.execute(dict(op="lock"))
    assert not app.execute({"op": "active"})
    for number in ("../files", True, -1, 3, None):
        with pytest.raises(Problem):
            app.execute(dict(op="select", number=number))
    fresh = app.execute(dict(op="select", number=2))
    assert fresh["number"] == 2 and fresh["libraries"] == [1]
    assert not fresh["exists"]
    result = app.execute(dict(op="unlock", create=True, password="a different profile"))
    assert result["libraries"] == [1, 2] and not result["chats"]
    app.execute(dict(op="lock"))
    app.execute(dict(op="select", number=1))
    with pytest.raises(Problem, match="password"):
        app.execute(dict(op="unlock", password="a different profile"))
    assert len(app.execute(dict(op="unlock", password=PASSWORD))["chats"]) == 2


def test_late_owner_and_transcript_ingest(app, chats):
    data = json.loads(chats.read_text(encoding="utf-8-sig"))
    data["personal_information"] = data.pop("personal_information")
    note = data["chats"]["list"][0]["messages"][2]
    note["transcription"] = "Наш адрес в Питере"
    chats.write_text(json.dumps(data), encoding="utf-8")
    app.library.ingest(chats)
    saved = app.library.chats()
    assert all(c["owner"] == "user1" for c in saved)
    hit = app.library.find(dict(query="адрес в Питере"))[0]
    assert hit["kind"] == "voice"
    notes = app.library.page(dict(chat=hit["chat"]))["messages"]
    assert notes[-1]["transcription"] == note["transcription"]
    data["personal_information"]["user_id"] = 23
    chats.write_text(json.dumps(data), encoding="utf-8")
    with pytest.raises(Problem, match="wrong_account"):
        app.library.ingest(chats)
    assert app.library.chats() == saved


def test_depend_on_selected_file_not_just_a_path(app, chats):
    audio = chats.parent / "voice_messages" / "audio.ogg"
    audio.parent.mkdir()
    audio.write_bytes(b"demo fixture")
    app.library.ingest(chats)
    hit = app.library.find({"kind": "voice"})[0]
    assert hit["hasFile"]
    identifier = hit["uid"]
    linked = app.library.page({"chat": hit["chat"]})["messages"][-1]
    assert linked["file"] == "library/" + str(identifier)
    assert str(audio.parent) not in json.dumps(linked)
    with app.library.db:
        app.library.db.execute(
            "UPDATE msgs SET transcript='before replacement',segments='[]' WHERE uid=?", (identifier,)
        )
    audio.write_bytes(b"new synthetic audio fixture")
    with pytest.raises(Problem, match="media"):
        app.library.media(dict(uid=identifier))
    app.library.ingest(chats)
    assert not app.library.find({"query": "replacement"})
    assert app.library.find({"kind": "voice"})[0]["uid"] == identifier


@pytest.mark.skipif(os.name != "nt", reason="Windows-only model path normalization")
def test_verbatim_paths():
    from models import local_model_path

    assert local_model_path(r"\\?\C:\Test\Модели") == r"C:\Test\Модели"
    assert local_model_path(r"\\?\UNC\host\test") == r"\\host\test"
    assert local_model_path(r"C:\my models") == r"C:\my models"
