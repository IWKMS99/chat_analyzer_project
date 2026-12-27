"""Integration probe for the frozen sidecar. Uses temporary synthetic data only."""

from pathlib import Path
import json
import os
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory


def verify(binary, tmp):
    root = str((tmp / "vault").resolve())
    if os.name == "nt" and not root.startswith("\\\\"):
        root = "\\\\?\\" + root  # Same verbatim path Tauri supplies for portable copies.
    backend = subprocess.Popen([str(binary.resolve()), root], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    try:

        def run(op, expected_error=None, **kw):
            print("Testing", op, flush=True)
            backend.stdin.write(json.dumps({"op": op, **kw}).encode() + b"\n")
            backend.stdin.flush()
            while line := backend.stdout.readline():
                response = json.loads(line)
                if "progress" in response:
                    continue
                if expected_error is not None:
                    assert response.get("error") == expected_error, (op, response)
                    return
                assert "ok" in response, (op, response)
                return response["ok"]
            raise AssertionError(op + " got no response")

        assert not run("status")["exists"]
        assert not run("active")
        assert run("unlock", password="integration-example", create=True)["unlocked"]
        assert run("active")
        path = tmp / "result.json"
        rows = [
            {"id": 1, "date": "2026-04-11T00:00:00", "from": "Max", "text": "Забронировать столик на пятницу"},
            {"id": 2, "date": "2026-04-11T07:00:00", "from": "Ana", "text": "Catching a train to London in June."},
            {
                "id": 3,
                "date": "2026-04-11T07:00:30",
                "from": "Bob",
                "text": "",
                "media_type": "voice_message",
                "file": "voice_messages/audio.ogg",
            },
        ]
        path.write_text(
            json.dumps({"id": 12, "name": "Fixture", "messages": rows}, ensure_ascii=False), encoding="utf-8"
        )
        if os.getenv("LOCAL_MODELS"):
            (tmp / "voice_messages").mkdir()
            shutil.copyfile(os.environ["LOCAL_TEST_OGG"], tmp / "voice_messages" / "audio.ogg")
        assert run("import", path=str(path))["added"] == 3
        repeat = run("import", path=str(path))
        assert repeat["added"] == 0 and repeat["updated"] == 0 and repeat["unchanged"] == 3
        assert run("search", query="Стол")[0]["name"] == "Max"
        if os.getenv("LOCAL_MODELS"):
            for model in ("multilingual-e5-small", "faster-whisper-small"):
                run("install", model=model, path=os.environ["LOCAL_MODELS"])
            assert run("speech", language="en", model="faster-whisper-small")["count"] == 1
            assert run("index") == 3
            assert run("search", query="Where do we catch the train? London in summer", semantic=True)[0]["id"] == "2"
            voice = run("search", query="coffee")[0]
            assert voice["kind"] == "voice" and run("media", uid=voice["uid"])["segments"]
            print("Frozen voice and semantic search OK")

        def update(message, expected_error=None):
            path.write_text(json.dumps({"id": 12, "messages": [message]}), encoding="utf-8")
            return run("import", expected_error=expected_error, path=str(path))

        update({**rows[0], "from": "Someone else", "text": "different author"}, "author_conflict")
        assert run("search", query="Стол")[0]["name"] == "Max"
        assert update({**rows[0], "text": "Ёлка"})["updated"] == 1
        assert run("search", query="елка")[0]["text"] == "Ёлка"
        assert update({**rows[2], "transcription": "words 🎉"})["updated"] == 1
        assert run("search", query="🎉")[0]["id"] == "3"
        print("Conflict rollback and normalized search OK")
        assert run("lock")["unlocked"] is False
        assert len(run("unlock", password="integration-example")["chats"]) == 1
        assert not run("remove", chat=1)["chats"]
        print("Encrypted library and FTS search OK")
    finally:
        backend.stdin.close()
        backend.wait(timeout=30)


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        verify(Path(sys.argv[1]), Path(temp))
