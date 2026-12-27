"""Transactional streaming import. A conflicting export cannot partly replace a stored conversation."""

from dataclasses import asdict, dataclass
import json
from pathlib import Path
from uuid import uuid4

import ijson

from archive_reader import Problem, identity, media_path, read_rows, string, unpack


# Keep a previous transcription and its timed segments when the new export omits
# the unchanged recording. A reused message ID cannot change the author.
PUT = """
INSERT INTO msgs(chat,mid,stamp,person,sender,kind,text,media,duration,meta,transcript)
VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(chat,mid) DO UPDATE SET
 stamp=excluded.stamp, sender=excluded.sender, kind=excluded.kind, text=excluded.text, meta=excluded.meta,
 duration=coalesce(excluded.duration,case when msgs.kind=excluded.kind
   and (excluded.media='' or msgs.media=excluded.media) then msgs.duration end),
 media=case when excluded.media='' and msgs.kind=excluded.kind then msgs.media else excluded.media end,
 vector=case when msgs.text=excluded.text and msgs.kind=excluded.kind
   and (excluded.media='' or msgs.media=excluded.media)
   and (excluded.transcript is null or excluded.transcript is msgs.transcript) then msgs.vector end,
 transcript=coalesce(excluded.transcript,case when msgs.kind=excluded.kind
   and (excluded.media='' or msgs.media=excluded.media) then msgs.transcript end),
 segments=case when msgs.kind=excluded.kind and (excluded.media='' or msgs.media=excluded.media)
   and (excluded.transcript is null or excluded.transcript is msgs.transcript) then msgs.segments end
WHERE msgs.person=excluded.person
"""

# Page by the same index as detailed reports, keeping only a bounded number of
# staged messages in memory. Ignore missing optional data that PUT will retain.
DIFF = """
SELECT
  CASE
    WHEN old.uid IS NULL THEN 'added'
    WHEN old.person!=src.person THEN 'author_conflict'
    WHEN old.stamp=src.stamp AND old.sender=src.sender AND old.kind=src.kind
      AND old.text=src.text AND old.meta=src.meta
      AND (src.media='' OR old.media=src.media)
      AND (src.duration IS NULL OR old.duration IS src.duration)
      AND (src.transcript IS NULL OR old.transcript IS src.transcript) THEN 'unchanged'
    ELSE 'updated'
  END AS action,
  src.uid,src.mid,src.stamp,src.person,src.sender,src.kind,src.text,src.media,src.duration,src.meta,src.transcript
FROM msgs src INDEXED BY by_time
LEFT JOIN msgs old ON old.chat=? AND old.mid=src.mid
WHERE src.chat=? AND (src.stamp,src.uid)>(?,?)
ORDER BY src.stamp,src.uid LIMIT 500
"""


@dataclass
class Counts:
    read: int = 0
    added: int = 0
    updated: int = 0
    unchanged: int = 0
    skipped: int = 0
    chats: int = 0


@dataclass
class StagedChat:
    key: int
    meta: dict
    rows: int = 0


def _store_message(db, folder, stage, value):
    stage.rows += 1
    fields = unpack(value, stage.rows)
    if fields is None:
        return
    mid, stamp, person, sender, kind, text, link, duration, extra = fields
    asset = media_path(folder, link, kind)
    media = ""
    if asset:
        info = asset.stat()
        media = json.dumps([str(folder), link, info.st_size, info.st_mtime_ns])
    transcript = string(value.get("transcription")) or string(value.get("transcript"))
    written = db.execute(
        PUT,
        (stage.key, mid, stamp, person, sender, kind, text, media, duration, extra, transcript or None),
    )
    if not written.rowcount:
        raise Problem("author_conflict")


def _stage(db, path, stats, progress):
    # Collect only IDs and metadata, not all messages. Telegram may put
    # personal_information after chats.list and a chat ID after its messages.
    rooms = []
    owner = ""
    current = None
    total = path.stat().st_size
    for event, value in read_rows(path):
        if event == "owner":
            incoming = "user" + value if value.isdigit() else value
            if owner and incoming and incoming != owner:
                raise Problem("wrong_account")
            owner = incoming or owner
        elif event == "begin":
            if current is not None:
                raise Problem("invalid")
            key = db.execute("INSERT INTO chats(identity,name) VALUES(?,?)", ("local/" + uuid4().hex, "")).lastrowid
            current = StagedChat(key, value)
        elif current is None:
            raise Problem("invalid")
        elif event == "meta":
            current.meta[value[0]] = value[1]
        elif event == "message":
            stats.read += 1
            if stats.read % 1000 == 0:
                progress("reading", stats.read, 0)
            _store_message(db, path.parent, current, value)
        elif event == "end":
            stats.chats += 1
            received = db.execute("SELECT count(*) FROM msgs WHERE chat=?", (current.key,)).fetchone()[0]
            # A repeated message in the same file contributes only its final version.
            stats.skipped += current.rows - received
            if received:
                current.rows = received
                rooms.append(current)
            else:
                db.execute("DELETE FROM chats WHERE id=?", (current.key,))
            current = None
            progress("import", value, total)
    if current is not None or not rooms:
        raise Problem("empty")
    return rooms, owner


def _destination(db, target, name_key, owner):
    matched = db.execute("SELECT * FROM chats WHERE identity=?", (name_key,)).fetchone() if name_key else None
    if target is not None:
        if type(target) is not int or target <= 0:
            raise Problem("wrong_chat")
        if matched is not None and matched["id"] != target:
            raise Problem("wrong_chat")
        matched = db.execute("SELECT * FROM chats WHERE id=?", (target,)).fetchone()
        if not matched or (
            name_key and matched["identity"] != name_key and not matched["identity"].startswith("local/")
        ):
            raise Problem("wrong_chat")
    if matched and owner and matched["owner"] and matched["owner"] != owner:
        raise Problem("wrong_account")
    return matched


def _merge(db, stage, destination, stats, progress):
    progress("merging", 0, stage.rows)
    processed = 0
    cursor = (-(2**63), 0)
    while batch := db.execute(DIFF, (destination, stage.key, *cursor)).fetchall():
        changes = []
        for row in batch:
            action = row["action"]
            if action == "author_conflict":
                raise Problem("author_conflict")
            if action == "unchanged":
                stats.unchanged += 1
                continue
            if action == "added":
                stats.added += 1
            else:
                stats.updated += 1
            changes.append((destination, *row[2:]))
        if changes:
            db.executemany(PUT, changes)
        cursor = batch[-1]["stamp"], batch[-1]["uid"]
        processed += len(batch)
        progress("merging", processed, stage.rows)
    db.execute("DELETE FROM chats WHERE id=?", (stage.key,))


def _commit_room(db, stage, owner, target, fallback, stats, progress):
    meta = stage.meta
    name = string(meta.get("name"))
    source_id = identity(meta.get("id"))
    mode = string(meta.get("type"))
    name_key = mode + "/" + source_id if source_id else None
    stored = _destination(db, target, name_key, owner)
    if stored:
        key = stored["id"]
        _merge(db, stage, key, stats, progress)
        # A manual merge of a known Telegram chat into a previously anonymous
        # one binds its identity for all subsequent automatic imports.
        name_key = name_key or stored["identity"]
        owner = owner or stored["owner"]
        name = name or stored["name"]
        if not source_id:
            mode = stored["kind"]
    else:
        key = stage.key
        stats.added += stage.rows
    db.execute(
        "UPDATE chats SET identity=coalesce(?,identity),name=?,kind=?,owner=? WHERE id=?",
        (name_key, name or fallback, mode, owner, key),
    )


def ingest(db, path: Path, target, progress):
    if path.suffix.lower() != ".json" or not path.is_file():
        raise Problem("invalid")
    stats = Counts()
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            rooms, owner = _stage(db, path, stats, progress)
            if target is not None and stats.chats != 1:
                raise Problem("one_chat")
            for room in rooms:
                _commit_room(db, room, owner, target, path.stem, stats, progress)
            total = path.stat().st_size
            progress("import", total, total)
    except (ijson.JSONError, UnicodeError, ValueError, OverflowError, RuntimeError) as exc:
        if isinstance(exc, RuntimeError) and not isinstance(exc.__cause__, StopIteration):
            raise
        raise Problem("invalid") from None
    return asdict(stats)
