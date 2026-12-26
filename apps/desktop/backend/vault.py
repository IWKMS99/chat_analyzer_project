"""SQLCipher-backed local library. All paths and every index live in the encrypted database."""

import base64
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import re
from uuid import uuid4

import ijson
import sqlcipher3 as sql

from archive_reader import Problem, identity, read_rows, unpack, media_path, string


SCHEMA = """
CREATE TABLE IF NOT EXISTS chats (
    id INTEGER PRIMARY KEY AUTOINCREMENT, identity TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS msgs (
    uid INTEGER PRIMARY KEY, chat INTEGER NOT NULL REFERENCES chats ON DELETE CASCADE,
    mid TEXT NOT NULL, stamp INTEGER NOT NULL, person TEXT NOT NULL, sender TEXT NOT NULL,
    kind TEXT NOT NULL, text TEXT NOT NULL, media TEXT NOT NULL, duration REAL, meta TEXT NOT NULL,
    transcript TEXT, segments TEXT, vector BLOB, UNIQUE (chat,mid)
);
CREATE INDEX IF NOT EXISTS by_time ON msgs(chat, stamp,uid);
-- Aggregate without reading the large encrypted text, model vectors and transcripts.
CREATE INDEX IF NOT EXISTS by_summary ON msgs (
    chat,stamp,person,sender,kind,duration,(media!=''),(vector IS NOT NULL),(transcript IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS unindexed_text ON msgs(chat,uid)
    WHERE vector IS NULL AND (text!='' OR length(transcript)>0);
CREATE INDEX IF NOT EXISTS by_audio ON msgs(chat,uid) WHERE kind='voice' AND media!='';
CREATE INDEX IF NOT EXISTS by_media ON msgs(kind,chat) WHERE media!='';
CREATE VIRTUAL TABLE IF NOT EXISTS phrases USING fts5(content, tokenize='unicode61');
CREATE TRIGGER IF NOT EXISTS add_phrase AFTER INSERT ON msgs WHEN NEW.text!='' OR NEW.transcript IS NOT NULL BEGIN
 INSERT INTO phrases(rowid,content) VALUES(NEW.uid,NEW.text||' '||coalesce(NEW.transcript,''));
END;
CREATE TRIGGER IF NOT EXISTS del_phrase AFTER DELETE ON msgs BEGIN
 DELETE FROM phrases WHERE rowid=OLD.uid;
END;
CREATE TRIGGER IF NOT EXISTS edit_phrase AFTER UPDATE OF text,transcript ON msgs
WHEN NEW.text!=OLD.text OR NEW.transcript IS NOT OLD.transcript BEGIN
 DELETE FROM phrases WHERE rowid=OLD.uid;
 INSERT INTO phrases(rowid,content) VALUES(NEW.uid,NEW.text||' '||coalesce(NEW.transcript,''));
END;
"""
PUT = """
INSERT INTO msgs(chat,mid,stamp,person,sender,kind,text,media,duration,meta,transcript)
VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(chat,mid) DO UPDATE SET
 stamp=excluded.stamp, person=excluded.person, sender=excluded.sender, kind=excluded.kind,
 text=excluded.text, duration=coalesce(excluded.duration,case when msgs.kind=excluded.kind and (excluded.media='' or msgs.media=excluded.media) then msgs.duration end), meta=excluded.meta,
 media=case when excluded.media='' and msgs.kind=excluded.kind then msgs.media else excluded.media end,
 vector=case when msgs.text=excluded.text and msgs.kind=excluded.kind
   and (excluded.media='' or msgs.media=excluded.media)
   and (excluded.transcript is null or excluded.transcript is msgs.transcript) then msgs.vector end,
 transcript=coalesce(excluded.transcript,case when msgs.kind=excluded.kind
   and (excluded.media='' or msgs.media=excluded.media) then msgs.transcript end),
 segments=case when msgs.kind=excluded.kind and (excluded.media='' or msgs.media=excluded.media)
   and (excluded.transcript is null or excluded.transcript is msgs.transcript) then msgs.segments end
"""
# Avoid sending a whole multi-gigabyte database to the webview. Page on the stable (time, uid) pair.
ROW_LIMIT = 2000
PAGE_BYTES = 2_500_000


def utc(stamp):
    return datetime.fromtimestamp(stamp / 1000, timezone.utc).isoformat(timespec="milliseconds")[:-6]


def preview(row):
    return {
        "id": row["mid"],
        "uid": row["uid"],
        "chat": row["chat"],
        "time": row["stamp"],
        "person": row["person"],
        "name": row["sender"],
        "text": row["text"][:2048],
        "kind": row["kind"],
        "duration": row["duration"],
        "transcript": (row["transcript"] or "")[:2048],
        "hasFile": bool(row["media"]),
    }


def as_telegram(row):
    item = dict(id=row["mid"], date=utc(row["stamp"]), from_id=row["person"], text=row["text"])
    item["from"] = row["sender"]
    item.update(json.loads(row["meta"]))
    # Only an opaque row ID leaves the native engine, never a filesystem path.
    ref = "library/" + str(row["uid"]) if row["media"] else ""
    if row["kind"] == "photo":
        item["photo"] = ref or "(missing)"
    elif row["kind"] != "text":
        item["media_type"] = {"voice": "voice_message", "video": "video_file", "file": "document"}.get(
            row["kind"], row["kind"]
        )
    if row["kind"] == "voice" and ref:
        item["file"] = ref
    if row["duration"] is not None:
        item["duration_seconds"] = row["duration"]
    if row["transcript"]:
        item["transcription"] = row["transcript"]
    return item


def where_chat(data, alias=""):
    chat = data.get("chat")
    if isinstance(chat, int) and chat > 0:
        return f"{alias}chat=?", (chat,)
    if "chats" in data:
        keys = data["chats"]
        if not isinstance(keys, list) or not keys or not all(type(n) is int and n > 0 for n in keys):
            raise Problem("missing")
        # A single bound JSON array avoids SQLite's host parameter limit.
        return f"{alias}chat IN (SELECT value FROM json_each(?))", (json.dumps(keys),)
    return "1", ()


def fold(value):
    return (value or "").casefold().replace("ё", "е")


def bounds(data):
    where, args = where_chat(data)
    if data.get("kind") in ("photo", "voice", "video", "sticker", "text", "file", "other"):
        where += " AND kind=?"
        args += (data["kind"],)
    author = fold(string(data.get("author"))[:128]).strip()
    if author:
        where += " AND (instr(fold(sender),?)>0 OR fold(person)=?)"
        args += (author, author)
    for key, op, add in (("from", ">=", 0), ("to", "<", 86400000)):
        if data.get(key):
            stamp = datetime.strptime(data[key], "%Y-%m-%d").replace(tzinfo=timezone.utc).timestamp() * 1000
            where += f" AND stamp {op} ?"
            args += (int(stamp) + add,)
    return where, args


class Library:
    def __init__(self, folder, progress=lambda *args: None):
        self.root = Path(folder)
        self.root.mkdir(parents=True, exist_ok=True)
        self.number = 1
        self.path = self.root / "library.db"
        self.progress = progress
        self.conn = None

    def available(self):
        ids = [1] if (self.root / "library.db").is_file() else []
        for path in self.root.glob("library-*.db"):
            match = re.fullmatch(r"library-([1-9][0-9]{0,5})\.db", path.name)
            if match and int(match[1]) > 1 and path.is_file():
                ids.append(int(match[1]))
        return sorted(ids)

    def select(self, number):
        # No filenames or user-chosen paths cross the webview boundary.
        if self.conn is not None:
            raise Problem("opened")
        available = self.available()
        if type(number) is not int or not 1 <= number <= 999999:
            raise Problem("invalid")
        if number not in available and number != max(available, default=0) + 1:
            raise Problem("missing")
        self.number = number
        self.path = self.root / ("library.db" if number == 1 else f"library-{number}.db")

    @property
    def db(self):
        if self.conn is None:
            raise Problem("locked")
        return self.conn

    def lock(self):
        if self.conn is not None:
            self.conn.close()
            self.conn = None

    def unlock(self, password, create=False):
        if self.conn is not None:
            raise Problem("opened")
        if not isinstance(password, str) or "\0" in password or len(password) > 1024 or not password:
            raise Problem("password")
        if create and len(password) < 10:
            raise Problem("weak")
        if create:
            try:
                self.path.touch(mode=0o600, exist_ok=False)
            except FileExistsError:
                raise Problem("exists") from None
        elif not self.path.exists():
            raise Problem("missing")
        db = sql.connect(str(self.path), timeout=6)
        try:
            db.row_factory = sql.Row
            if not db.execute("PRAGMA cipher_version").fetchone():
                raise Problem("cipher")
            # No PRAGMA bind parameters. Quote single quotes and reject NUL above.
            db.execute("PRAGMA key='" + password.replace("'", "''") + "'")
            db.create_function("fold", 1, fold, deterministic=True)
            db.execute("PRAGMA temp_store=MEMORY")
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("PRAGMA secure_delete=ON")
            db.execute("PRAGMA cache_size=-16384")
            db.execute("SELECT count(*) FROM sqlite_master").fetchone()
            db.executescript(SCHEMA)
            self.conn = db
        except BaseException as error:
            db.close()
            if create:
                self.path.unlink(missing_ok=True)
            if isinstance(error, sql.DatabaseError):
                raise Problem("storage" if create else "password") from None
            raise

    def chats(self):
        rows = self.db.execute("""
        SELECT c.id,c.name,c.owner,c.kind,min(m.stamp) AS first,max(m.stamp) AS last,count(m.uid) AS count,
        sum(m.kind='photo') AS photos,sum(m.kind='voice') AS voice,
        sum(m.media!='' AND m.kind='voice') AS linked,
        sum(m.vector IS NOT NULL) AS vectors,sum(m.transcript IS NOT NULL) AS transcripts,
        sum(case when m.kind='voice' then m.duration end) AS seconds
        FROM chats c JOIN msgs m INDEXED BY by_summary ON m.chat=c.id GROUP BY c.id ORDER BY last DESC
        """)
        return [dict(row) for row in rows]

    def ingest(self, path: Path, target=None):
        if path.suffix.lower() != ".json" or not path.is_file():
            raise Problem("invalid")
        total = path.stat().st_size
        processed = skipped = added = chats = 0
        meta = None
        owner = ""
        touched = set()
        db = self.db
        # Each incoming chat has a staging id. Its identity can occur *after* the messages array.
        try:
            with db:
                db.execute("BEGIN IMMEDIATE")
                for stage, value in read_rows(path):
                    if stage == "owner":
                        owner = "user" + value if value.isdigit() else value
                    elif stage == "begin":
                        if meta is not None:
                            raise Problem("invalid")
                        meta = value
                        key = uuid4().hex
                        temp = db.execute("INSERT INTO chats(identity,name) VALUES(?,?)", (key, "")).lastrowid
                        n = 0
                    elif stage == "meta":
                        meta[value[0]] = value[1]
                    elif stage == "message":
                        processed += 1
                        n += 1
                        if processed % 1000 == 0:
                            self.progress("reading", processed, 0)
                        values = unpack(value, n)
                        if not values:
                            skipped += 1
                            continue
                        mid, stamp, person, sender, kind, text, link, duration, extra = values
                        asset = media_path(path.parent, link, kind, exists=False)
                        if asset and not media_path(path.parent, link, kind):
                            asset = None
                        media = ""
                        if asset:
                            info = asset.stat()
                            media = json.dumps([str(path.parent), link, info.st_size, info.st_mtime_ns])
                        transcript = string(value.get("transcription")) or string(value.get("transcript"))
                        db.execute(
                            PUT,
                            (
                                temp,
                                mid,
                                stamp,
                                person,
                                sender,
                                kind,
                                text,
                                media,
                                duration,
                                extra,
                                transcript or None,
                            ),
                        )
                    elif stage == "end":
                        name = string(meta.get("name")) or path.stem
                        source_id = identity(meta.get("id"))
                        mode = string(meta.get("type"))
                        name_key = mode + "/" + source_id if source_id else "local/" + key
                        existing = db.execute(
                            "SELECT id,identity,owner FROM chats WHERE identity=?", (name_key,)
                        ).fetchone()
                        if target:
                            if chats:
                                raise Problem("one_chat")
                            existing = db.execute(
                                "SELECT id,identity,owner FROM chats WHERE id=?", (int(target),)
                            ).fetchone()
                            if not existing or (
                                source_id
                                and existing["identity"] != name_key
                                and not existing["identity"].startswith("local/")
                            ):
                                raise Problem("wrong_chat")
                        received = db.execute("SELECT count(*) FROM msgs WHERE chat=?", (temp,)).fetchone()[0]
                        if not received:
                            db.execute("DELETE FROM chats WHERE id=?", (temp,))
                        elif existing:
                            dest = existing["id"]
                            if owner and existing["owner"] and existing["owner"] != owner:
                                raise Problem("wrong_account")
                            touched.add(dest)
                            before = db.execute("SELECT count(*) FROM msgs WHERE chat=?", (dest,)).fetchone()[0]
                            self.progress("merging", 0, received)
                            # Keep the stable uid and transcript of unchanged messages.
                            cursor = db.execute(
                                """SELECT mid,stamp,person,sender,kind,text,media,duration,meta,transcript
                                                   FROM msgs WHERE chat=?""",
                                (temp,),
                            )
                            count = 0
                            while batch := cursor.fetchmany(500):
                                db.executemany(PUT, ((dest, *row) for row in batch))
                                count += len(batch)
                                self.progress("merging", count, received)
                            db.execute("DELETE FROM chats WHERE id=?", (temp,))
                            db.execute(
                                "UPDATE chats SET name=?,owner=coalesce(nullif(?,''),owner) WHERE id=?",
                                (name, owner, dest),
                            )
                            added += (
                                db.execute("SELECT count(*) FROM msgs WHERE chat=?", (dest,)).fetchone()[0] - before
                            )
                        else:
                            added += received
                            touched.add(temp)
                            db.execute(
                                "UPDATE chats SET identity=?, name=?, kind=?,owner=? WHERE id=?",
                                (name_key, name, mode, owner, temp),
                            )
                        chats += 1
                        meta = None
                        self.progress("import", value, total)
                if not chats or not processed or processed == skipped or meta is not None:
                    raise Problem("empty")
                if owner:
                    # Telegram does not guarantee object key ordering. Account metadata
                    # can follow chats.list, including when merging older exports.
                    for room in touched:
                        previous = db.execute("SELECT owner FROM chats WHERE id=?", (room,)).fetchone()
                        if previous and previous[0] and previous[0] != owner:
                            raise Problem("wrong_account")
                        db.execute("UPDATE chats SET owner=? WHERE id=?", (owner, room))
                self.progress("import", total, total)
        except (ijson.JSONError, UnicodeError, ValueError, OverflowError, RuntimeError) as exc:
            if isinstance(exc, RuntimeError) and not isinstance(exc.__cause__, StopIteration):
                raise
            raise Problem("invalid") from None
        return {"added": added, "skipped": skipped, "read": processed, "chats": chats}

    def overview(self, data):
        where, args = bounds(data)
        db = self.db
        self.progress("summary", 0, 4)
        series = db.execute(
            f"""SELECT strftime('%Y-%m',stamp/1000,'unixepoch') AS month,
                               count(*) AS count, count(distinct person) AS people
                               FROM msgs INDEXED BY by_summary WHERE {where} GROUP BY month ORDER BY month""",
            args,
        )
        months = [dict(row) for row in series]
        self.progress("summary", 1, 4)
        ranks = db.execute(
            f"""SELECT person,max(sender) AS name,count(*) AS count
                               FROM msgs INDEXED BY by_summary WHERE {where} GROUP BY person ORDER BY count DESC LIMIT 20""",
            args,
        )
        top = [dict(row) for row in ranks]
        self.progress("summary", 2, 4)
        media = db.execute(
            f"SELECT kind,count(*) AS count FROM msgs INDEXED BY by_summary WHERE {where} GROUP BY kind", args
        )
        by_kind = dict(media)
        self.progress("summary", 3, 4)
        counts = db.execute(
            f"""SELECT count(distinct person) AS people,
                   count(distinct CAST(stamp/86400000 AS INTEGER)) AS days
                   FROM msgs INDEXED BY by_summary WHERE {where}""",
            args,
        ).fetchone()
        self.progress("summary", 4, 4)
        return {"months": months, "top": top, "media": by_kind, **dict(counts)}

    def remove(self, chat):
        with self.db:
            self.db.execute("DELETE FROM chats WHERE id=?", (chat,))

    def page(self, data):
        where, args = bounds(data)
        if not data.get("chat"):
            raise Problem("missing")
        if data.get("after"):
            where += " AND (stamp,uid)>(?,?)"
            args += tuple(data["after"])
        rows, size, more = [], 0, False
        cursor = self.db.execute(f"SELECT * FROM msgs WHERE {where} ORDER BY stamp,uid LIMIT ?", (*args, ROW_LIMIT + 1))
        marker = None
        for row in cursor:
            if len(rows) == ROW_LIMIT or size >= PAGE_BYTES:
                more = True
                break
            item = as_telegram(row)
            size += len(json.dumps(item, ensure_ascii=False).encode())
            rows.append(item)
            marker = [row["stamp"], row["uid"]]
        return {"messages": rows, "after": marker if more else None}

    def context(self, uid):
        item = self.db.execute("SELECT * FROM msgs WHERE uid=?", (uid,)).fetchone()
        if item is None:
            raise Problem("missing")

        def neighbors(op, order):
            rows = self.db.execute(
                f"""SELECT * FROM msgs WHERE chat=? AND (stamp,uid){op}(?,?)
                                   ORDER BY stamp {order},uid {order} LIMIT 4""",
                (item["chat"], item["stamp"], uid),
            )
            return [preview(r) for r in rows]

        return neighbors("<", "DESC")[::-1] + [preview(item)] + neighbors(">", "ASC")

    def find(self, data):
        where, args = bounds(data)
        question = string(data.get("query"))[:512]
        tokens = re.findall(r"[^\W_]+", question, re.UNICODE)[:15]
        offset = min(1000000, max(0, int(data.get("offset", 0))))
        if tokens:
            terms = " AND ".join(f'"{t}"*' for t in tokens)
            sql_text = f"""SELECT m.* FROM phrases f JOIN msgs m ON f.rowid=m.uid
                        WHERE phrases MATCH ? AND {where} ORDER BY rank, stamp DESC, uid DESC"""
            args = (terms, *args)
        else:
            if question:
                where += " AND instr(text,?)>0"
                args += (question,)
            sql_text = f"SELECT * FROM msgs WHERE {where} ORDER BY stamp DESC, uid DESC"
        rows = self.db.execute(sql_text + " LIMIT 41 OFFSET ?", (*args, offset))
        return [preview(row) for row in rows]

    @staticmethod
    def source_file(row):
        if row and row["media"]:
            root, ref, *metadata = json.loads(row["media"])
            path = media_path(Path(root), ref, row["kind"])
            if path:
                info = path.stat()
                if metadata and metadata != [info.st_size, info.st_mtime_ns]:
                    raise Problem("media")
                if info.st_size <= 250 * 1024 * 1024:
                    return path
        raise Problem("media")

    def media(self, data):
        row = self.db.execute("SELECT * FROM msgs WHERE uid=?", (data.get("uid"),)).fetchone()
        path = self.source_file(row)
        if row["kind"] == "photo":
            from PIL import Image, ImageOps

            with Image.open(path) as image:
                if image.width * image.height > 50000000:
                    raise Problem("media")
                image.thumbnail((1280, 1280))
                out = io.BytesIO()
                ImageOps.exif_transpose(image).convert("RGB").save(out, "JPEG", quality=88)
                mime, raw = "image/jpeg", out.getvalue()
        else:
            if path.stat().st_size > 40 * 1024 * 1024:
                raise Problem("large_audio")
            mime = {".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".webm": "audio/webm", ".wav": "audio/wav"}.get(
                path.suffix.lower(), "audio/ogg"
            )
            raw = path.read_bytes()
        return {
            "url": "data:" + mime + ";base64," + base64.b64encode(raw).decode(),
            "segments": json.loads(row["segments"] or "[]"),
        }
