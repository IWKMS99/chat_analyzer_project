from __future__ import annotations

import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from typing import Any, Callable


STATUS_QUEUED = "queued"
STATUS_RUNNING = "running"
STATUS_DONE = "done"
STATUS_FAILED = "failed"

PHASE_PARSING = "parsing"
PHASE_ANALYZING = "analyzing"
PHASE_SERIALIZING = "serializing"
PHASE_STORING = "storing"
PHASE_DONE = "done"
PHASE_FAILED = "failed"

_MUTABLE_COLUMNS = {
    "status",
    "phase",
    "progress_pct",
    "eta_sec",
    "timezone",
    "expires_at",
    "upload_path",
    "result_path",
    "warnings_json",
    "error_code",
    "error_message",
}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utcnow().isoformat()


class AnalysisRepository:
    def __init__(self, connection_factory: Callable[[], sqlite3.Connection]):
        self._connection_factory = connection_factory

    def create_analysis(self, analysis_id: str, timezone_name: str, upload_path: str, ttl_seconds: int) -> dict[str, Any]:
        created_at = utcnow()
        expires_at = created_at + timedelta(seconds=ttl_seconds)
        payload = {
            "id": analysis_id,
            "status": STATUS_QUEUED,
            "phase": PHASE_PARSING,
            "progress_pct": 0,
            "eta_sec": None,
            "timezone": timezone_name,
            "created_at": created_at.isoformat(),
            "updated_at": created_at.isoformat(),
            "expires_at": expires_at.isoformat(),
            "upload_path": upload_path,
            "result_path": None,
            "warnings_json": json.dumps([], ensure_ascii=False),
            "error_code": None,
            "error_message": None,
        }
        with closing(self._connection_factory()) as conn, conn:
            conn.execute(
                """
                INSERT INTO analyses (
                    id, status, phase, progress_pct, eta_sec, timezone,
                    created_at, updated_at, expires_at, upload_path,
                    result_path, warnings_json, error_code, error_message
                ) VALUES (
                    :id, :status, :phase, :progress_pct, :eta_sec, :timezone,
                    :created_at, :updated_at, :expires_at, :upload_path,
                    :result_path, :warnings_json, :error_code, :error_message
                )
                """,
                payload,
            )
        return payload

    def get_analysis(self, analysis_id: str) -> dict[str, Any] | None:
        with closing(self._connection_factory()) as conn:
            row = conn.execute("SELECT * FROM analyses WHERE id = ?", (analysis_id,)).fetchone()
        if row is None:
            return None
        return self._row_to_dict(row)

    def update_analysis(self, analysis_id: str, **fields: Any) -> bool:
        if not fields:
            return False

        unknown = [key for key in fields if key not in _MUTABLE_COLUMNS]
        if unknown:
            raise ValueError(f"Unsupported analysis fields for update: {', '.join(sorted(unknown))}")

        fields = dict(fields)
        fields["updated_at"] = iso_now()
        assignments = ", ".join([f"{key} = :{key}" for key in fields])
        fields["analysis_id"] = analysis_id
        with closing(self._connection_factory()) as conn, conn:
            cursor = conn.execute(f"UPDATE analyses SET {assignments} WHERE id = :analysis_id", fields)
            return cursor.rowcount == 1

    def set_warnings(self, analysis_id: str, warnings: list[str]) -> None:
        self.update_analysis(analysis_id, warnings_json=json.dumps(warnings, ensure_ascii=False))

    def list_pending_ids(self) -> list[str]:
        with closing(self._connection_factory()) as conn:
            rows = conn.execute(
                "SELECT id FROM analyses WHERE status = ? AND expires_at > ? ORDER BY created_at, id",
                (STATUS_QUEUED, iso_now()),
            ).fetchall()
        return [row["id"] for row in rows]

    def claim_pending(self, analysis_id: str) -> dict[str, Any] | None:
        """A stale or duplicate queue entry must not start a finished or expired job."""
        now = iso_now()
        with closing(self._connection_factory()) as conn, conn:
            cursor = conn.execute(
                """
                UPDATE analyses SET status = ?, phase = ?, progress_pct = 5, updated_at = ?
                WHERE id = ? AND status = ? AND expires_at > ?
                """,
                (STATUS_RUNNING, PHASE_PARSING, now, analysis_id, STATUS_QUEUED, now),
            )
            if not cursor.rowcount:
                return None
            row = conn.execute("SELECT * FROM analyses WHERE id = ?", (analysis_id,)).fetchone()
        return self._row_to_dict(row)

    def mark_running_as_failed(self) -> list[dict[str, Any]]:
        with closing(self._connection_factory()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            interrupted = conn.execute(
                "SELECT id, upload_path FROM analyses WHERE status = ?", (STATUS_RUNNING,)
            ).fetchall()
            conn.execute(
                """
                UPDATE analyses
                SET status = ?, phase = ?, error_code = ?, error_message = ?, updated_at = ?
                WHERE status = ?
                """,
                (
                    STATUS_FAILED,
                    PHASE_FAILED,
                    "restart_interrupted",
                    "Analysis was interrupted by service restart",
                    iso_now(),
                    STATUS_RUNNING,
                ),
            )
        return [dict(row) for row in interrupted]

    def list_recent_analyses(self, limit: int = 20) -> list[dict[str, Any]]:
        safe_limit = max(1, min(limit, 200))
        with closing(self._connection_factory()) as conn:
            rows = conn.execute(
                "SELECT * FROM analyses ORDER BY created_at DESC LIMIT ?",
                (safe_limit,),
            ).fetchall()
        return [self._row_to_dict(row) for row in rows]

    def list_expired_analyses(self, now_iso: str | None = None) -> list[dict[str, Any]]:
        compare = now_iso or iso_now()
        with closing(self._connection_factory()) as conn:
            rows = conn.execute("SELECT * FROM analyses WHERE expires_at <= ?", (compare,)).fetchall()
        return [self._row_to_dict(row) for row in rows]

    def delete_analysis(
        self, analysis_id: str, *, remove_artifact: Callable[[str | None], None] | None = None
    ) -> bool:
        """Block concurrent result registration and retain the row on cleanup failure."""
        with closing(self._connection_factory()) as conn, conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT upload_path, result_path FROM analyses WHERE id = ?", (analysis_id,)).fetchone()
            if row is None:
                return False
            if remove_artifact:
                remove_artifact(row["upload_path"])
                remove_artifact(row["result_path"])
            conn.execute("DELETE FROM analyses WHERE id = ?", (analysis_id,))
            return True

    def healthcheck(self) -> bool:
        try:
            with closing(self._connection_factory()) as conn:
                conn.execute("SELECT 1")
            return True
        except sqlite3.Error:
            return False

    @staticmethod
    def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
        data = dict(row)
        try:
            data["warnings"] = json.loads(data.pop("warnings_json") or "[]")
        except json.JSONDecodeError:
            data["warnings"] = []
        return data
