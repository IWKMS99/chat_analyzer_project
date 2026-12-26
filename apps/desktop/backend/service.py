"""One private stdio session per desktop window. No sockets, no chat data on stderr."""

import json
import os
from pathlib import Path
import time
import sys


from archive_reader import Problem
from models import Models
from vault import Library


def send(message):
    sys.stdout.buffer.write(json.dumps(message, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n")
    sys.stdout.buffer.flush()


class Service:
    def __init__(self, directory, report=lambda *args: None):
        self.library = Library(directory, report)
        self.models = Models(self.library)

    def status(self):
        lib = self.library
        return {
            "exists": lib.path.is_file(),
            "number": lib.number,
            "libraries": lib.available(),
            "unlocked": lib.conn is not None,
            "chats": lib.chats() if lib.conn is not None else [],
            "models": self.models.status(),
        }

    def execute(self, data):
        op = data.get("op")
        lib, models = self.library, self.models
        if op == "active":
            return lib.conn is not None
        if op == "lock":
            models.clear()
            lib.lock()
        elif op == "select":
            lib.select(data.get("number"))
        elif op == "unlock":
            lib.unlock(data.pop("password", ""), data.get("create") is True)
        elif op == "import":
            path = Path(data["path"]).resolve(strict=True)
            return lib.ingest(path, data.get("target"))
        elif op == "remove":
            lib.remove(int(data["chat"]))
        elif op == "page":
            return lib.page(data)
        elif op == "context":
            return lib.context(int(data["uid"]))
        elif op == "search":
            return models.search(data) if data.get("semantic") else lib.find(data)
        elif op == "index":
            return models.index(data)
        elif op == "speech":
            return models.transcribe(data)
        elif op == "media":
            return lib.media(data)
        elif op == "install":
            models.install(data["model"], data.get("path"))
        elif op == "overview":
            return lib.overview(data)
        elif op != "status":
            raise Problem("operation")
        return self.status()


def can_read(timeout):
    # Do not block a background CRT stdin reader while loading native ML libraries on Windows.
    # Rust serializes the requests. Only a cancellation signal can arrive mid-job.
    if os.name == "nt":
        import ctypes
        import msvcrt
        from ctypes import wintypes

        pipe = wintypes.HANDLE(msvcrt.get_osfhandle(sys.stdin.fileno()))
        size = wintypes.DWORD()
        deadline = time.monotonic() + timeout
        while True:
            if not ctypes.windll.kernel32.PeekNamedPipe(pipe, None, 0, None, ctypes.byref(size), None):
                return True  # EOF
            if size.value:
                return True
            if time.monotonic() >= deadline:
                return False
            time.sleep(0.025)
    import select

    return bool(select.select([sys.stdin], [], [], timeout)[0])


def read_line():
    # The OS readiness probe and read must see the same stream. A BufferedReader can
    # otherwise swallow a second command after a late cancellation.
    return sys.stdin.buffer.raw.readline(1_048_576)


def main():
    if len(sys.argv) != 2:
        return 1
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TOKENIZERS_PARALLELISM"] = "false"

    def progress(phase, done, total):
        if can_read(0):
            if read_line() in (b"", b"cancel\n"):
                raise Problem("cancelled")
        send({"progress": {"phase": phase, "done": done, "total": total}})

    engine = Service(sys.argv[1], progress)
    try:
        while True:
            if not can_read(900):
                engine.execute({"op": "lock"})
                continue
            line = read_line()
            if not line:
                break
            if line == b"cancel\n":
                continue
            try:
                request = json.loads(line)
                del line
                result = engine.execute(request)
                send({"ok": result})
                del result, request
            except Problem as exc:
                send({"error": str(exc)})
            except OSError:
                send({"error": "storage"})
            except Exception:
                send({"error": "operation"})
    finally:
        engine.library.lock()
    return 0


if __name__ == "__main__":
    sys.exit(main())
