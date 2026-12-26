"""Local speech and multilingual vector search. Weights are optional, pinned and verified."""

from contextlib import ExitStack
import hashlib
import heapq
import json
import os
from pathlib import Path

from archive_reader import Problem
from vault import bounds, preview, where_chat

CATALOG = json.loads(Path(__file__).with_name("models.json").read_text(encoding="utf-8"))
E5 = "multilingual-e5-small"
TINY = "faster-whisper-tiny"
SMALL = "faster-whisper-small"
BATCH = 16


def file_ok(path, spec):
    if not path.is_file() or path.stat().st_size != spec["size"]:
        return False
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest() == spec["sha256"]


def local_model_path(root):
    # Tauri can return a verbatim Windows path. CTranslate2 appends a forward slash
    # to it, which is invalid for a path beginning with the verbatim prefix.
    path = str(root)
    if os.name == "nt":
        if path.startswith("\\\\?\\UNC\\"):
            return "\\\\" + path[8:]
        return path.removeprefix("\\\\?\\")
    return path


def load_speech_model(root):
    from faster_whisper import WhisperModel

    settings = {
        "device": "cpu",
        "compute_type": "int8",
        "cpu_threads": min(6, max(1, (os.cpu_count() or 2) // 2)),
        "local_files_only": True,
    }
    try:
        return WhisperModel(local_model_path(root), **settings)
    except (RuntimeError, OSError):
        if os.name != "nt":
            raise Problem("model_load") from None
    # When a system's narrow-path API cannot open the local script or a very long
    # directory, feed only the already verified files to CTranslate2 via Python.
    try:
        with ExitStack() as stack:
            files = {
                name: stack.enter_context((root / name).open("rb"))
                for name in ("tokenizer.json", "config.json", "model.bin", "vocabulary.txt")
            }
            return WhisperModel("verified-offline-model", files=files, **settings)
    except (RuntimeError, OSError, ValueError):
        raise Problem("model_load") from None


class Models:
    def __init__(self, library):
        self.library = library
        self.directory = library.root / "models"
        self.encoder = None
        self.whisper = None
        self.speech_tag = None

    def status(self):
        return [
            {
                "id": tag,
                "size": sum(f["size"] for f in spec["files"]),
                "ready": all(
                    (p := self.directory / tag / Path(f["path"]).name).is_file() and p.stat().st_size == f["size"]
                    for f in spec["files"]
                ),
            }
            for tag, spec in CATALOG.items()
        ]

    def install(self, tag, folder=None):
        """Nothing from the archive is ever part of a URL or request."""
        if tag not in CATALOG:
            raise Problem("model")
        spec = CATALOG[tag]
        base = self.directory / tag
        base.mkdir(exist_ok=True, parents=True)
        total = sum(f["size"] for f in spec["files"])
        done = 0
        for f in spec["files"]:
            path = base / Path(f["path"]).name
            if file_ok(path, f):
                done += f["size"]
                continue
            tmp = path.with_suffix(path.suffix + ".part")
            try:

                def copy(chunks):
                    nonlocal done
                    received = 0
                    with tmp.open("wb") as output:
                        for chunk in chunks:
                            received += len(chunk)
                            if received > f["size"]:
                                raise Problem("checksum")
                            output.write(chunk)
                            done += len(chunk)
                            self.library.progress("model", done, total)

                if folder is not None:
                    source = Path(folder) / tag / path.name
                    if not source.is_file():
                        source = Path(folder) / path.name
                    if not source.is_file():
                        raise Problem("model_file")
                    with source.open("rb") as stream:
                        copy(iter(lambda: stream.read(2**20), b""))
                else:
                    import requests

                    url = f"https://huggingface.co/{spec['repo']}/resolve/{spec['revision']}/{f['path']}"
                    try:
                        with requests.get(url, stream=True, timeout=(12, 60), params={"download": "true"}) as result:
                            result.raise_for_status()
                            copy(result.iter_content(2**20))
                    except requests.RequestException:
                        raise Problem("network") from None
                if not file_ok(tmp, f):
                    raise Problem("checksum")
                os.replace(tmp, path)
            finally:
                tmp.unlink(missing_ok=True)
        self.library.progress("model", total, total)
        return self.status()

    def checked(self, tag):
        if tag not in CATALOG:
            raise Problem("model")
        folder = self.directory / tag
        if not all(file_ok(folder / Path(f["path"]).name, f) for f in CATALOG[tag]["files"]):
            raise Problem("model")
        return folder

    def clear(self):
        self.whisper = self.encoder = self.speech_tag = None

    def embed(self, texts, *, query=False):
        import numpy as np

        if self.encoder is None:
            import onnxruntime as ort
            from tokenizers import Tokenizer

            root = self.checked(E5)
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = min(6, max(1, (os.cpu_count() or 2) // 2))
            net = ort.InferenceSession(str(root / "model_quantized.onnx"), opts, providers=["CPUExecutionProvider"])
            tokenizer = Tokenizer.from_file(str(root / "tokenizer.json"))
            tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
            tokenizer.enable_truncation(max_length=256)
            self.encoder = net, tokenizer
        net, tokenizer = self.encoder
        prefix = "query: " if query else "passage: "
        tokens = tokenizer.encode_batch([prefix + t[:4096] for t in texts])
        ids = np.array([tok.ids for tok in tokens], dtype=np.int64)
        masks = np.array([tok.attention_mask for tok in tokens], dtype=np.int64)
        hidden = net.run(None, {"input_ids": ids, "attention_mask": masks, "token_type_ids": np.zeros_like(ids)})[0]
        pooled = (hidden * masks[:, :, None].astype(np.float32)).sum(axis=1) / masks.sum(axis=1)[:, None]
        return (pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1.0e-12)).astype("f4")

    def index(self, data):
        db = self.library.db
        where, args = where_chat(data)
        where += " AND vector IS NULL AND (text!='' OR length(transcript)>0)"
        total = db.execute(f"SELECT count(*) FROM msgs WHERE {where}", args).fetchone()[0]
        count = start = 0
        while True:
            self.library.progress("index", count, total)
            chunk = db.execute(
                f"""SELECT uid,text,transcript FROM msgs WHERE {where} AND uid>?
                                 ORDER BY uid LIMIT ?""",
                (*args, start, BATCH),
            ).fetchall()
            if not chunk:
                return count
            vectors = self.embed([row["text"] + " " + (row["transcript"] or "") for row in chunk])
            with db:
                db.executemany(
                    "UPDATE msgs SET vector=? WHERE uid=?",
                    ((vector.astype("<f2").tobytes(), row["uid"]) for row, vector in zip(chunk, vectors)),
                )
            start = chunk[-1]["uid"]
            count += len(chunk)

    def search(self, data):
        import numpy as np

        db = self.library.db
        question = str(data.get("query") or "").strip()
        if not question:
            raise Problem("query")
        vector = self.embed([question], query=True)[0]
        where, args = bounds(data)
        rows = db.execute(f"SELECT uid,vector FROM msgs WHERE {where} AND vector IS NOT NULL", args)
        best = []
        processed = 0
        while batch := rows.fetchmany(512):
            if processed % 8192 == 0:
                self.library.progress("search", processed, 0)
            processed += len(batch)
            data = np.frombuffer(b"".join(item[1] for item in batch), dtype="<f2").reshape((len(batch), 384))
            scores = np.einsum("ij,j->i", data.astype("f4"), vector)
            best = heapq.nlargest(30, best + [(float(score), row[0]) for score, row in zip(scores, batch)])
        return [preview(db.execute("SELECT * FROM msgs WHERE uid=?", (key,)).fetchone()) for _, key in best]

    def transcribe(self, data):
        db = self.library.db
        tag = data.get("model", TINY)
        if tag not in (TINY, SMALL):
            raise Problem("model")
        if self.speech_tag != tag:
            self.whisper = load_speech_model(self.checked(tag))
            self.speech_tag = tag
        where, args = where_chat(data)
        where += " AND kind='voice' AND media!=''"
        if data.get("uid"):
            where += " AND uid=?"
            args += (int(data["uid"]),)
        else:
            where += " AND transcript IS NULL"
        language = data.get("language")
        if language not in ("ru", "en"):
            language = None
        total = db.execute(f"SELECT count(*) FROM msgs WHERE {where}", args).fetchone()[0]
        count = failed = end = 0
        while True:
            self.library.progress("speech", count + failed, total)
            row = db.execute(
                f"SELECT * FROM msgs WHERE {where} AND uid>? ORDER BY uid LIMIT 1", (*args, end)
            ).fetchone()
            if not row:
                break
            end = row["uid"]
            try:
                audio = self.library.source_file(row)
                if row["duration"] and row["duration"] > 10800:
                    raise Problem("large_audio")
                segments, info = self.whisper.transcribe(
                    str(audio), language=language, beam_size=3, condition_on_previous_text=False, vad_filter=True
                )
                parts = []
                for s in segments:
                    self.library.progress("speech", count + failed, total)
                    if s.text.strip():
                        parts.append({"start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip()})
            except Problem as exc:
                if str(exc) != "media" and str(exc) != "large_audio":
                    raise
                failed += 1
                continue
            except Exception:
                failed += 1
                continue
            with db:
                db.execute(
                    """UPDATE msgs SET transcript=?,segments=?,vector=NULL,duration=coalesce(duration,?)
                              WHERE uid=?""",
                    (" ".join(p["text"] for p in parts), json.dumps(parts, ensure_ascii=False), info.duration, end),
                )
            count += 1
        if failed and not count:
            raise Problem("audio")
        return {"count": count, "failed": failed}
