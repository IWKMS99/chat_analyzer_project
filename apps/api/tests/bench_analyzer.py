"""Opt in with `uv run pytest -s apps/api/tests/bench_analyzer.py` from the repository root."""

import json
import time
from datetime import datetime, timedelta, timezone

import pytest

from chat_analyzer_api.workers.analyzer_flow import analyze_chat_file


def write_export(path, count):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    with path.open("w", encoding="utf-8") as output:
        output.write('{"messages":[')
        for i in range(count):
            if i:
                output.write(",")
            stamp = start + timedelta(seconds=30 * i)
            message = {
                "type": "message",
                "id": i,
                "date": stamp.isoformat(),
                "date_unixtime": str(int(stamp.timestamp())),
                "from_id": f"user{i % 8}",
                "from": f"Person {i % 8}",
                "text": "Hi, how are you?",
                "reactions": [{"emoji": "🔥", "count": 5}],
            }
            output.write(json.dumps(message))
        output.write("]}")


@pytest.mark.parametrize("count", [20_000, 100_000])
def test_server_analysis(tmp_path, count):
    path = tmp_path / "benchmark.json"
    write_export(path, 3)
    analyze_chat_file(str(path), "Europe/Moscow")  # Warm up NLP before timing.
    write_export(path, count)
    start = time.perf_counter()
    result = analyze_chat_file(str(path), "Europe/Moscow")
    elapsed = time.perf_counter() - start
    print(f"{count:,} messages, {path.stat().st_size / 2**20:.2f} MiB, {elapsed:.3f} s")
    assert result["summary"]["total_messages"] == count
    assert result["summary"]["participants"] == 8
    data = result["modules"]
    assert sum(row["count"] for row in data["user"]["data"]["daily_by_user"]) == count
    assert sum(row["reactions_count"] for row in data["social"]["data"]["reactions_received"]) == count * 5
    assert data["dialog"]["data"]["sessions"][0]["message_count"] == count
