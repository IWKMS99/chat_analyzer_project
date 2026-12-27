import json
from pathlib import Path

from chat_analyzer_api.core.schemas import DashboardResponse
from chat_analyzer_api.services.dashboard.builder import build_dashboard_payload
from chat_analyzer_api.workers.analyzer_flow import analyze_chat_file


FIXTURE = Path(__file__).resolve().parents[4] / "packages" / "analyzer-core" / "tests" / "fixtures" / "chat_small.json"


def test_analyze_chat_file_returns_contract():
    payload = analyze_chat_file(str(FIXTURE), "UTC")
    assert "summary" in payload
    assert "modules" in payload
    assert "metadata" in payload
    assert "activity" in payload["modules"]


def test_mixed_desktop_export_reconciles_media_activity_and_reactions(tmp_path):
    base = {"type": "message", "from": "Ada", "from_id": "user1", "date": "2026-01-01T23:15:00"}
    messages = [
        {**base, "photo": "a.jpg", "text": "", "reactions": [{"emoji": "🔥", "count": 5}]},
        {**base, "photo": "b.jpg", "text": "Photo?", "reactions": ["🔥"]},
        {**base, "from_id": "user2", "text": "Hi", "reactions": [{"type": "paid", "count": 2}]},
        {**base, "type": "service", "text": "joined"},
        {**base, "text": ""},
    ]
    path = tmp_path / "mixed.json"
    path.write_text(json.dumps({"messages": messages}), encoding="utf-8")
    payload = analyze_chat_file(str(path), "Europe/Moscow")
    dashboard = DashboardResponse.model_validate(build_dashboard_payload("job", payload))
    assert dashboard.summary["total_messages"] == 3
    assert dashboard.summary["participants"] == 2
    assert dashboard.summary["start"] == "2026-01-01T23:15:00+03:00"
    data = dashboard.datasets
    assert data["activity_hourly_ds"][23] == {"hour": 23, "Ada": 2, "Ada (2)": 1}
    assert data["message_media_ds"] == [{"media_type": "photo", "count": 2}]
    averages = payload["modules"]["user"]["data"]["avg_length"]
    assert averages[0] == {"from": "Ada", "avg_text_length": 6.0}
    assert data["message_question_ratio_ds"][0] == {"from": "Ada", "questions": 1, "total": 1, "ratio": 1}
    assert data["social_reactions_ds"] == [{"reaction": "🔥", "count": 6}, {"reaction": "paid", "count": 2}]
    assert data["social_reactions_received_ds"] == [
        {"from": "Ada", "reactions_count": 6},
        {"from": "Ada (2)", "reactions_count": 2},
    ]
    assert sum(row["messages"] for row in data["nlp_sentiment_user_ds"]) == 2
    for key in ("message_media_ds", "social_reactions_ds"):
        assert dashboard.dataset_meta[key].semantic_kind == "categorical_breakdown"
    json.dumps(dashboard.model_dump(), allow_nan=False)


def test_media_only_export_does_not_invent_vocabulary(tmp_path):
    path = tmp_path / "media.json"
    path.write_text(
        json.dumps([{"type": "message", "from": "Ada", "date_unixtime": "1735689600", "media_type": "voice_message"}]),
        encoding="utf-8",
    )
    payload = analyze_chat_file(str(path), "invalid/zone")
    assert len(payload["metadata"]["warnings"]) == 1
    assert payload["summary"]["total_messages"] == 1
    assert payload["modules"]["message"]["data"]["media"] == [{"media_type": "voice_message", "count": 1}]
    assert payload["modules"]["message"]["data"]["lengths"] == []
    assert not any(payload["modules"]["nlp"]["data"].values())
