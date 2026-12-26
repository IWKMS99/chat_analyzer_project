import json
from pathlib import Path

from chat_analyzer_core.data_loader import iter_chat_chunks
from chat_analyzer_api.workers.analyzer_flow import localize_chunk


FIXTURES = Path(__file__).parent / "fixtures"


def test_timezone_conversion_changes_hour_to_local():
    first_chunk = next(iter_chat_chunks(str(FIXTURES / "chat_small.json"), chunk_size=5))
    utc_hour = int(first_chunk.iloc[0]["date"].hour)
    localized = localize_chunk(first_chunk, "Europe/Moscow")
    moscow_hour = int(localized.iloc[0]["hour"])
    assert moscow_hour == (utc_hour + 3) % 24


def test_invalid_timezone_falls_back_to_utc():
    first_chunk = next(iter_chat_chunks(str(FIXTURES / "chat_small.json"), chunk_size=5))
    localized = localize_chunk(first_chunk, "RU/Moscow")
    assert str(localized.iloc[0]["date"].tz) == "UTC"


def test_desktop_timestamp_precedence_and_legacy_wall_clock(tmp_path):
    base = {"type": "message", "from": "Ada", "text": "Hi"}
    messages = [
        {**base, "date_unixtime": "1735689600", "date": "2025-01-01T23:00:00"},
        {**base, "date_unixtime": 1735689600},
        {**base, "date_unixtime": "invalid", "date": "2025-01-01T03:00:00"},
        {**base, "date": "2024-12-31T19:00:00-05:00"},
        {**base, "date": "invalid"},
    ]
    path = tmp_path / "timestamps.json"
    path.write_text(json.dumps(messages), encoding="utf-8")
    chunk = next(iter_chat_chunks(str(path), timezone_name="Europe/Moscow"))
    assert chunk["date"].dt.strftime("%Y-%m-%d %H:%M").tolist() == ["2025-01-01 00:00"] * 4
    assert localize_chunk(chunk, "Europe/Moscow")["hour"].tolist() == [3] * 4
