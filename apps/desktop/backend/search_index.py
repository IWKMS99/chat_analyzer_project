"""Versioned full-text index shared by library imports and speech updates."""

import re

INDEX_VERSION = 1
BATCH_SIZE = 4096


def fold(value):
    return (value or "").casefold().replace("ё", "е")


def _content(prefix):
    # Keep one representation for backfill, normal imports and transcriptions.
    # Store a normalized copy only in the encrypted index, never in the source row.
    return f"""fold({prefix}text || ' ' || coalesce({prefix}transcript, '') ||
        CASE WHEN instr({prefix}meta, '"links"') > 0
        THEN ' ' || coalesce((SELECT group_concat(value, ' ') FROM json_each({prefix}meta, '$.links')), '')
        ELSE '' END)"""


def _searchable(prefix):
    return f"({prefix}text != '' OR {prefix}transcript IS NOT NULL OR instr({prefix}meta, '\"links\"') > 0)"


def _create_index(db):
    for trigger in ("add_phrase", "del_phrase", "edit_phrase"):
        db.execute(f"DROP TRIGGER IF EXISTS {trigger}")
    db.execute("DROP TABLE IF EXISTS phrases")
    db.execute("CREATE VIRTUAL TABLE phrases USING fts5(content, tokenize='unicode61')")
    db.execute(f"""
        CREATE TRIGGER add_phrase AFTER INSERT ON msgs WHEN {_searchable("NEW.")} BEGIN
            INSERT INTO phrases(rowid,content) VALUES(NEW.uid, {_content("NEW.")});
        END
    """)
    db.execute("""
        CREATE TRIGGER del_phrase AFTER DELETE ON msgs BEGIN
            DELETE FROM phrases WHERE rowid=OLD.uid;
        END
    """)
    db.execute(f"""
        CREATE TRIGGER edit_phrase AFTER UPDATE OF text,transcript,meta ON msgs
        WHEN NEW.text != OLD.text OR NEW.transcript IS NOT OLD.transcript OR NEW.meta != OLD.meta BEGIN
            DELETE FROM phrases WHERE rowid=OLD.uid;
            INSERT INTO phrases(rowid,content) SELECT NEW.uid, {_content("NEW.")} WHERE {_searchable("NEW.")};
        END
    """)


def ensure_index(db, progress):
    """Upgrade 0.2.0 libraries once. Cancellation rolls back the table and triggers together."""
    if db.execute("PRAGMA user_version").fetchone()[0] >= INDEX_VERSION:
        return
    with db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("PRAGMA user_version").fetchone()[0] >= INDEX_VERSION:
            return
        total = db.execute("SELECT count(*) FROM msgs").fetchone()[0]
        if total:
            progress("reindex", 0, total)
        _create_index(db)
        last = 0
        for start in range(0, total, BATCH_SIZE):
            end = db.execute(
                "SELECT max(uid) FROM (SELECT uid FROM msgs WHERE uid>? ORDER BY uid LIMIT ?)", (last, BATCH_SIZE)
            ).fetchone()[0]
            db.execute(
                f"""INSERT INTO phrases(rowid,content)
                    SELECT uid, {_content("")} FROM msgs WHERE uid>? AND uid<=? AND {_searchable("")}""",
                (last, end),
            )
            last = end
            progress("reindex", min(start + BATCH_SIZE, total), total)
        db.execute(f"PRAGMA user_version={INDEX_VERSION}")


def search_rows(db, question, offset, where, args):
    query = fold(question[:512])
    tokens = re.findall(r"[^\W_]+", query)[:15]
    if tokens:
        terms = " AND ".join(f'"{t}"*' for t in tokens)
        sql = f"""SELECT m.* FROM phrases f JOIN msgs m ON f.rowid=m.uid
                  WHERE phrases MATCH ? AND {where} ORDER BY rank, stamp DESC, uid DESC"""
        args = (terms, *args)
    elif query:
        # FTS5 does not tokenize emoji. Match symbols against the same body as word queries.
        sql = f"""SELECT m.* FROM msgs m JOIN phrases f ON f.rowid=m.uid
                  WHERE instr(f.content,?)>0 AND {where} ORDER BY stamp DESC, uid DESC"""
        args = (query, *args)
    else:
        sql = f"SELECT * FROM msgs WHERE {where} ORDER BY stamp DESC, uid DESC"
    return db.execute(sql + " LIMIT 41 OFFSET ?", (*args, min(1_000_000, max(0, int(offset)))))
