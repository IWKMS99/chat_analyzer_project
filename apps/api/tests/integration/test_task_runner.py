from __future__ import annotations

import asyncio
from pathlib import Path
from types import SimpleNamespace

import pytest

from chat_analyzer_api.storage.file_storage import FileStorage
from chat_analyzer_api.workers.task_queue import TaskRunner

from apps.api.tests.helpers import build_repo


def test_cleanup_expired_removes_files_and_rows(tmp_path: Path):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))

    created = repo.create_analysis(
        analysis_id="expired",
        timezone_name="UTC",
        upload_path="uploads/expired.json",
        ttl_seconds=-1,
    )
    storage.write_json(created["upload_path"], {"messages": []})

    result_path = "results/expired.json"
    storage.write_json(
        result_path,
        {"analysis_id": "expired", "summary": {}, "tabs": [], "widgets": [], "datasets": {}, "metadata": {}},
    )
    repo.update_analysis("expired", result_path=result_path)

    runner = TaskRunner(repo=repo, storage=storage, workers=1, cleanup_interval_seconds=600)
    runner._cleanup_expired()

    assert repo.get_analysis("expired") is None
    assert storage.exists("uploads/expired.json") is False
    assert storage.exists(result_path) is False


def test_cleanup_retries_locked_files_on_next_sweep(tmp_path, monkeypatch):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    repo.create_analysis("job", "UTC", "uploads/job.json", ttl_seconds=-1)
    storage.write_json("uploads/job.json", {"messages": []})
    runner = TaskRunner(repo=repo, storage=storage, workers=1, cleanup_interval_seconds=600)

    def locked(path):
        raise PermissionError("File in use")

    with monkeypatch.context() as patch:
        patch.setattr(storage, "remove_path", locked)
        runner._cleanup_expired()
    assert repo.get_analysis("job") is not None
    runner._cleanup_expired()
    assert repo.get_analysis("job") is None
    assert not storage.exists("uploads/job.json")


def test_task_runner_stop_without_jobs(tmp_path: Path):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    runner = TaskRunner(repo=repo, storage=storage, workers=2, cleanup_interval_seconds=600)

    async def _run() -> None:
        await runner.start()
        await runner.stop()

    asyncio.run(_run())


@pytest.mark.parametrize("valid", [True, False])
def test_worker_discards_raw_file_after_success_or_failure(tmp_path, valid):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    repo.create_analysis("job", "UTC", "uploads/job.json", ttl_seconds=3600)
    message = {"type": "message", "from": "Ada", "date": "2026-01-01", "text": "Hello!"}
    storage.write_json("uploads/job.json", {"messages": [message] if valid else []})
    runner = TaskRunner(repo=repo, storage=storage, workers=1, cleanup_interval_seconds=600)
    runner._run_analysis_sync("job")
    assert not storage.exists("uploads/job.json")
    assert storage.exists("results/job.json") is valid
    assert repo.get_analysis("job")["status"] == ("done" if valid else "failed")


def test_worker_does_not_leave_results_if_deleted_during_write(tmp_path, monkeypatch):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    repo.create_analysis("job", "UTC", "uploads/job.json", ttl_seconds=3600)
    storage.write_json(
        "uploads/job.json", {"messages": [{"type": "message", "from": "Ada", "date": "2026-01-01", "text": "Hi"}]}
    )
    write_json = storage.write_json

    def write_while_deleting(path, payload):
        repo.delete_analysis("job", remove_artifact=storage.remove_path)
        write_json(path, payload)

    monkeypatch.setattr(storage, "write_json", write_while_deleting)
    runner = TaskRunner(repo=repo, storage=storage, workers=1, cleanup_interval_seconds=600)
    runner._run_analysis_sync("job")
    assert repo.get_analysis("job") is None
    assert not storage.exists("uploads/job.json")
    assert not storage.exists("results/job.json")


def test_startup_recovers_only_pending_jobs_in_order(tmp_path, monkeypatch):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    for job in ("first", "expired", "running", "missing", "last"):
        path = f"uploads/{job}.json"
        repo.create_analysis(job, "UTC", path, -1 if job == "expired" else 3600)
        if job != "missing":
            storage.write_bytes(path, job.encode())
    repo.update_analysis("running", status="running")
    processed = []

    def analyze(path, timezone_name, progress_hook):
        processed.append(Path(path).read_text())
        return {}

    monkeypatch.setattr("chat_analyzer_api.workers.task_queue.analyze_chat_file", analyze)
    runner = TaskRunner(repo, storage, workers=1, cleanup_interval_seconds=600)

    async def run():
        await runner.start()
        await runner.enqueue("first")  # A duplicate must not overwrite the completed job.
        await runner.stop()

    asyncio.run(run())
    assert processed == ["first", "last"]
    assert repo.get_analysis("expired") is None
    assert repo.get_analysis("running")["error_code"] == "restart_interrupted"
    assert repo.get_analysis("missing")["error_code"] == "FileNotFoundError"
    assert repo.get_analysis("first")["status"] == "done"
    assert repo.get_analysis("last")["status"] == "done"
    assert not list((tmp_path / "storage" / "uploads").glob("*.json"))


def test_malformed_input_not_exposed_in_status_or_logs(tmp_path, caplog):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    repo.create_analysis("bad", "UTC", "uploads/bad.json", 600)
    storage.write_bytes("uploads/bad.json", b'{"messages":[{"text":"PRIVATE_MARKER"},INVALID]}')
    runner = TaskRunner(repo, storage, workers=1, cleanup_interval_seconds=600)
    runner._run_analysis_sync("bad")
    row = repo.get_analysis("bad")
    assert row["status"] == "failed"
    assert "PRIVATE_MARKER" not in str(row) + caplog.text
    assert not storage.exists("uploads/bad.json")


def test_failing_job_and_temp_cleanup_do_not_stop_worker(tmp_path, monkeypatch, caplog):
    repo = build_repo(tmp_path / "analyses.db")
    storage = FileStorage(str(tmp_path / "storage"))
    for job in ("bad", "good"):
        repo.create_analysis(job, "UTC", f"uploads/{job}.json", 3600)
        storage.write_bytes(f"uploads/{job}.json", job.encode())

    def analyze(path, timezone_name, progress_hook):
        if Path(path).read_text() == "bad":
            raise ValueError("PRIVATE_MARKER")
        return {}

    def locked(path):
        Path(path).unlink()
        raise PermissionError("PRIVATE_MARKER")

    monkeypatch.setattr("chat_analyzer_api.workers.task_queue.analyze_chat_file", analyze)
    monkeypatch.setattr("chat_analyzer_api.workers.task_queue.os", SimpleNamespace(remove=locked))
    runner = TaskRunner(repo, storage, workers=1, cleanup_interval_seconds=600)

    async def run():
        await runner.start()
        await runner.stop()

    asyncio.run(run())
    assert repo.get_analysis("good")["status"] == "done"
    assert repo.get_analysis("bad")["status"] == "failed"
    assert "PRIVATE_MARKER" not in str(repo.get_analysis("bad")) + caplog.text
