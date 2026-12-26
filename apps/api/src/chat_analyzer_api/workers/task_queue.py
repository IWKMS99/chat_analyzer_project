from __future__ import annotations

import asyncio
import logging
import os
import tempfile

from chat_analyzer_core.data_loader import DataLoadError, EmptyDataError

from chat_analyzer_api.db.repo import (
    PHASE_ANALYZING,
    PHASE_DONE,
    PHASE_FAILED,
    PHASE_PARSING,
    PHASE_SERIALIZING,
    PHASE_STORING,
    STATUS_DONE,
    STATUS_FAILED,
    STATUS_RUNNING,
    AnalysisRepository,
)
from chat_analyzer_api.services.dashboard.builder import build_dashboard_payload
from chat_analyzer_api.storage.base import StorageBackend
from chat_analyzer_api.workers.analyzer_flow import analyze_chat_file

_SHUTDOWN_SENTINEL = "__shutdown__"
logger = logging.getLogger(__name__)


class TaskRunner:
    def __init__(
        self,
        repo: AnalysisRepository,
        storage: StorageBackend,
        workers: int,
        cleanup_interval_seconds: int,
    ):
        self.repo = repo
        self.storage = storage
        self.workers = max(1, min(workers, 4))
        self.cleanup_interval_seconds = cleanup_interval_seconds

        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._worker_tasks: list[asyncio.Task] = []
        self._cleanup_task: asyncio.Task | None = None
        self._stop_event = asyncio.Event()

    async def start(self) -> None:
        self._stop_event.clear()
        for analysis_id in await asyncio.to_thread(self._recover_pending):
            await self.enqueue(analysis_id)
        self._worker_tasks = [
            asyncio.create_task(self._worker_loop(worker_idx), name=f"analysis-worker-{worker_idx}")
            for worker_idx in range(self.workers)
        ]
        self._cleanup_task = asyncio.create_task(self._cleanup_loop(), name="analysis-cleanup")

    def _recover_pending(self) -> list[str]:
        for row in self.repo.mark_running_as_failed():
            self._discard_upload(row["id"], row["upload_path"])
        self._cleanup_expired()
        return self.repo.list_pending_ids()

    def _discard_upload(self, analysis_id: str, path: str) -> None:
        try:
            self.storage.remove_path(path)
        except OSError:
            logger.warning("Could not remove raw upload for %s. TTL cleanup will retry.", analysis_id)

    async def stop(self) -> None:
        self._stop_event.set()

        for _ in self._worker_tasks:
            await self._queue.put(_SHUTDOWN_SENTINEL)

        try:
            await asyncio.wait_for(self._queue.join(), timeout=30)
        except asyncio.TimeoutError:
            for task in self._worker_tasks:
                task.cancel()

        await asyncio.gather(*self._worker_tasks, return_exceptions=True)

        if self._cleanup_task:
            self._cleanup_task.cancel()
            await asyncio.gather(self._cleanup_task, return_exceptions=True)

    async def enqueue(self, analysis_id: str) -> None:
        await self._queue.put(analysis_id)

    async def _worker_loop(self, worker_idx: int) -> None:
        while True:
            try:
                analysis_id = await self._queue.get()
            except asyncio.CancelledError:
                break

            try:
                if analysis_id == _SHUTDOWN_SENTINEL:
                    return
                await asyncio.to_thread(self._run_analysis_sync, analysis_id)
            except Exception as exc:
                # A storage/database failure outside the analyzer must not kill
                # a worker. Tracebacks and parser exceptions can contain chat text.
                logger.error("Worker %s failed for %s (%s)", worker_idx, analysis_id, type(exc).__name__)
            finally:
                self._queue.task_done()

    def _run_analysis_sync(self, analysis_id: str) -> None:
        analysis = self.repo.claim_pending(analysis_id)
        if analysis is None:
            return

        temp_file_path: str | None = None
        result_path: str | None = None
        committed = False
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=".json") as tmp:
                temp_file_path = tmp.name
            self.storage.download_to_file(analysis["upload_path"], temp_file_path)

            def on_progress(phase: str, progress_pct: int, eta_sec: int | None) -> None:
                normalized_phase = _normalize_phase(phase)
                self.repo.update_analysis(
                    analysis_id,
                    status=STATUS_RUNNING,
                    phase=normalized_phase,
                    progress_pct=max(0, min(progress_pct, 100)),
                    eta_sec=eta_sec,
                )

            analysis_result = analyze_chat_file(temp_file_path, analysis["timezone"], progress_hook=on_progress)
            dashboard = build_dashboard_payload(analysis_id=analysis_id, analysis_result=analysis_result)

            active = self.repo.update_analysis(
                analysis_id,
                status=STATUS_RUNNING,
                phase=PHASE_STORING,
                progress_pct=97,
                eta_sec=0,
            )
            if not active:
                return
            result_path = f"results/{analysis_id}.json"
            self.storage.write_json(result_path, dashboard)

            warnings = dashboard.get("metadata", {}).get("warnings", [])
            committed = self.repo.update_analysis(
                analysis_id,
                status=STATUS_DONE,
                phase=PHASE_DONE,
                progress_pct=100,
                eta_sec=0,
                result_path=result_path,
                error_code=None,
                error_message=None,
            )
            self.repo.set_warnings(analysis_id, list(warnings) if isinstance(warnings, list) else [])

        except Exception as exc:
            self.repo.update_analysis(
                analysis_id,
                status=STATUS_FAILED,
                phase=PHASE_FAILED,
                error_code=type(exc).__name__,
                error_message=_safe_error(exc),
            )
        finally:
            self._discard_upload(analysis_id, analysis["upload_path"])
            if temp_file_path:
                try:
                    os.remove(temp_file_path)
                except FileNotFoundError:
                    pass
                except OSError:
                    logger.warning("Could not remove temporary copy for %s.", analysis_id)
            # If deletion/expiry raced the write, the row never owned this result.
            if result_path and not committed:
                try:
                    self.storage.remove_path(result_path)
                except OSError:
                    logger.warning("Could not remove unregistered result for %s.", analysis_id)

    async def _cleanup_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=self.cleanup_interval_seconds)
            except asyncio.TimeoutError:
                try:
                    await asyncio.to_thread(self._cleanup_expired)
                except OSError:
                    logger.warning("Unable to sweep expired jobs. Will retry on the next cleanup.")

    def _cleanup_expired(self) -> None:
        expired = self.repo.list_expired_analyses()
        for row in expired:
            try:
                self.repo.delete_analysis(row["id"], remove_artifact=self.storage.remove_path)
            except OSError:
                logger.warning("Could not remove artifacts for %s. Will retry on the next cleanup.", row["id"])


def _safe_error(exc: Exception) -> str:
    if isinstance(exc, EmptyDataError):
        return "No messages available for analysis"
    if isinstance(exc, DataLoadError):
        return "Invalid chat export. Check the JSON format and export a single chat."
    if isinstance(exc, FileNotFoundError):
        return "Uploaded file unavailable. Upload the export again."
    if isinstance(exc, OSError):
        return "Storage error. Check the server storage and try again."
    return "Analysis failed. Check the export and try again."


def _normalize_phase(phase: str) -> str:
    if phase == PHASE_PARSING:
        return PHASE_PARSING
    if phase == PHASE_ANALYZING:
        return PHASE_ANALYZING
    if phase == PHASE_SERIALIZING:
        return PHASE_SERIALIZING
    return PHASE_ANALYZING
