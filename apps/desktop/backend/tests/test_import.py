"""Shared browser/native fixtures plus transactional regression tests for existing libraries."""

import json
from pathlib import Path
import sys

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from archive_reader import Problem
from search_index import INDEX_VERSION
from vault import Library

FIXTURES = Path(__file__).resolve().parents[4] / "tests" / "fixtures" / "import"
PASSWORD = "temporary regression fixture"


@pytest.fixture
def library(tmp_path):
    lib = Library(tmp_path / "data")
    lib.unlock(PASSWORD, create=True)
    try:
        yield lib
    finally:
        lib.lock()


def fixture(name):
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def write(tmp_path, data):
    path = tmp_path / "result.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def account(owner, *chats):
    # Deliberately provide account details after the chat data.
    return {"chats": {"list": chats}, "personal_information": {"user_id": owner}}


def test_edits_duplicates_and_search(library, tmp_path):
    lib = library
    lib.ingest(FIXTURES / "base.json")
    uid = lib.find({"query": "alpha"})[0]["uid"]
    expected = {"read": 5, "added": 2, "updated": 1, "unchanged": 0, "skipped": 2, "chats": 1}
    assert lib.ingest(FIXTURES / "edits.json") == expected
    assert not lib.find({"query": "alpha"})
    assert lib.find({"query": "edited"})[0]["uid"] == uid
    assert lib.ingest(FIXTURES / "edits.json") == {**expected, "added": 0, "updated": 0, "unchanged": 3}
    for word in ("ёлка", "елка", "ЁЛКА", "example.test/trip"):
        hits = lib.find({"query": word})
        assert len(hits) == 1 and hits[0]["text"] == "ёлка"
    for word in ("words", "🎉"):
        hits = lib.find({"query": word, "kind": "voice", "author": "Anna"})
        assert len(hits) == 1 and hits[0]["transcript"] == "words 🎉"
        assert not lib.find({"query": word, "kind": "photo"})
    edits = fixture("edits")
    link = edits["messages"][3]["text"][0]
    link["href"] = "https://changed.test/other"
    assert lib.ingest(write(tmp_path, edits))["updated"] == 1
    assert not lib.find({"query": "example.test/trip"})
    assert lib.find({"query": "changed.test/other"})[0]["text"] == "ёлка"


@pytest.mark.parametrize(
    "initial,next_owner,problem",
    [
        (None, None, "author_conflict"),
        (1, None, "author_conflict"),
        (None, 1, "author_conflict"),
        (1, 1, "author_conflict"),
        (1, 2, "wrong_account"),
    ],
)
def test_overlapping_ids_rollback(library, tmp_path, initial, next_owner, problem):
    a, b = fixture("base"), fixture("conflict")
    library.ingest(write(tmp_path, account(initial, a) if initial else a))
    before = library.chats()
    with pytest.raises(Problem, match=problem):
        library.ingest(write(tmp_path, account(next_owner, b) if next_owner else b))
    assert library.chats() == before
    assert library.find({})[0]["text"] == "alpha"
    assert not library.find({"query": "bravo"})


def test_conflicting_duplicate_in_one_export(library):
    with pytest.raises(Problem, match="author_conflict"):
        library.ingest(FIXTURES / "conflict-within.json")
    assert not library.chats()
    assert not library.find({"query": "alpha"})


def test_conflict_rolls_back_previous_room_and_batches(library, tmp_path):
    chat = fixture("base")
    first = chat["messages"][0]
    chat["messages"] = [{**first, "id": i} for i in range(1, 1003)]
    library.ingest(write(tmp_path, chat))
    before = library.chats()
    another = {**chat, "id": 123, "messages": [{**first, "text": "another"}]}
    for item in chat["messages"]:
        item["text"] = "changes"
    chat["messages"][-1]["from_id"] = "user23"
    with pytest.raises(Problem, match="author_conflict"):
        library.ingest(write(tmp_path, account(1, another, chat)))
    assert library.chats() == before
    assert not library.find({"query": "another"})
    assert not library.find({"query": "changes"})
    chat["messages"][-1]["from_id"] = first["from_id"]
    assert library.ingest(write(tmp_path, chat))["updated"] == 1002
    assert not library.find({"query": "alpha"})


def test_manual_binding_survives_reload(library, tmp_path):
    anonymous = fixture("base")
    del anonymous["id"]
    del anonymous["type"]
    anonymous["messages"][0]["id"] = 8
    library.ingest(write(tmp_path, anonymous))
    target = library.chats()[0]["id"]
    linked = FIXTURES / "base.json"
    assert library.ingest(linked, target)["added"] == 1
    library.lock()
    library.unlock(PASSWORD)
    assert library.ingest(linked)["unchanged"] == 1
    (only,) = library.chats()
    assert (only["id"], only["count"], only["kind"]) == (target, 2, "personal_chat")
    with pytest.raises(Problem, match="wrong_chat"):
        library.ingest(write(tmp_path, {**fixture("base"), "id": 413}), target)


def test_manual_binding_cannot_take_another_chat_id(library, tmp_path):
    library.ingest(write(tmp_path, {"messages": fixture("base")["messages"]}))
    target = library.chats()[0]["id"]
    library.ingest(FIXTURES / "base.json")
    before = library.chats()
    with pytest.raises(Problem, match="wrong_chat"):
        library.ingest(FIXTURES / "base.json", target)
    assert library.chats() == before


def test_metadata_and_name_only_edits_keep_search_consistent(library, tmp_path):
    chat = fixture("base")
    row = chat["messages"][0]
    row["text_entities"] = [{"type": "text_link", "text": "alpha", "href": "https://example.test/first"}]
    row["links"] = ["https://example.test/public"]
    library.ingest(write(tmp_path, chat))
    row["from"] = "Mike"
    row["text_entities"][0]["href"] = "https://example.test/second"
    assert library.ingest(write(tmp_path, chat))["updated"] == 1
    assert not library.find({"query": "first"})
    assert library.find({"query": "second"})[0]["name"] == "Mike"
    assert library.find({"query": "public"})[0]["name"] == "Mike"


def test_upgrade_legacy_index_is_atomic_and_preserves_records(library, tmp_path):
    lib = library
    lib.ingest(FIXTURES / "edits.json")
    voice = lib.find({"kind": "voice"})[0]["uid"]
    # Simulate the v0.2.0 unversioned index. Exercise more than a migration chunk.
    row = fixture("base")["messages"][0]
    data = {"id": 5, "messages": [{**row, "id": i} for i in range(4200)]}
    lib.ingest(write(tmp_path, data))
    lib.db.execute("UPDATE msgs SET vector=?, segments='[]' WHERE uid=?", (b"saved vector", voice))
    lib.db.executescript("""
        DROP TRIGGER add_phrase;
        DROP TRIGGER edit_phrase;
        DROP TRIGGER del_phrase;
        DROP TABLE phrases;
        CREATE VIRTUAL TABLE phrases USING fts5(content, tokenize='unicode61');
        INSERT INTO phrases(rowid,content) SELECT uid,text||' '||coalesce(transcript,'') FROM msgs;
        CREATE TRIGGER add_phrase AFTER INSERT ON msgs BEGIN
            INSERT INTO phrases(rowid,content) VALUES(NEW.uid,NEW.text);
        END;
        PRAGMA user_version=0;
    """)
    before = lib.chats()
    assert not lib.find({"query": "елка"})
    lib.lock()

    def cancel(phase, done, total):
        if phase == "reindex" and done > 0:
            raise Problem("cancelled")

    lib.progress = cancel
    with pytest.raises(Problem, match="cancelled"):
        lib.unlock(PASSWORD)
    assert lib.conn is None
    events = []
    lib.progress = lambda *args: events.append(args)
    lib.unlock(PASSWORD)
    assert events[0] == ("reindex", 0, 4203) and events[-1] == ("reindex", 4203, 4203)
    assert lib.db.execute("PRAGMA user_version").fetchone()[0] == INDEX_VERSION
    assert lib.chats() == before
    assert lib.find({"query": "ЕЛКА"})[0]["text"] == "ёлка"
    assert lib.find({"query": "example.test/trip"})[0]["id"] == "2"
    assert lib.find({"query": "🎉"})[0]["uid"] == voice
    assert tuple(lib.db.execute("SELECT vector,segments FROM msgs WHERE uid=?", (voice,)).fetchone()) == (
        b"saved vector",
        "[]",
    )
    events.clear()
    lib.lock()
    lib.unlock(PASSWORD)
    assert events == []
    with lib.db:
        lib.db.execute("UPDATE msgs SET transcript='Ёж 🦔' WHERE uid=?", (voice,))
    assert lib.find({"query": "еж"})[0]["uid"] == voice
    assert not lib.find({"query": "🎉"})
    lib.remove(lib.find({"query": "🦔"})[0]["chat"])
    assert not lib.find({"query": "еж"})
