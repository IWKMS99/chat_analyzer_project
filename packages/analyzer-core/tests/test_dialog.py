import pandas as pd

from chat_analyzer_core.aggregators import DialogAggregator


def test_dialog_aggregator_prefers_reply_to_message_id():
    agg = DialogAggregator(response_limit_minutes=60, session_gap_minutes=30)
    chunk = pd.DataFrame(
        [
            {
                "from": "Alice",
                "date": pd.Timestamp("2026-01-01T10:00:00Z"),
                "hour": 10,
                "message_id": 1,
                "reply_to_message_id": None,
            },
            {
                "from": "Bob",
                "date": pd.Timestamp("2026-01-01T10:01:00Z"),
                "hour": 10,
                "message_id": 2,
                "reply_to_message_id": None,
            },
            {
                "from": "Carol",
                "date": pd.Timestamp("2026-01-01T10:02:00Z"),
                "hour": 10,
                "message_id": 3,
                "reply_to_message_id": 1,
            },
        ]
    )
    agg.update(chunk)
    out = agg.result()
    edges = out["reply_edges"]
    assert not edges.empty
    matched = edges[(edges["from"] == "Carol") & (edges["prev_from"] == "Alice")]
    assert not matched.empty


def test_reply_median_includes_subminute_messages_and_skips_missing_targets():
    agg = DialogAggregator()
    start = pd.Timestamp("2026-01-01T10:00:00Z")
    for mid, sender, seconds, target in [(1, "A", 0, None), (2, "B", 0, 1), (3, "B", 30, 1), (4, "C", 35, 999)]:
        agg.update(
            pd.DataFrame(
                [
                    {
                        "from": sender,
                        "date": start + pd.Timedelta(seconds=seconds),
                        "hour": 10,
                        "message_id": mid,
                        "reply_to_message_id": target,
                    }
                ]
            )
        )
    out = agg.result()
    assert out["reply_edges"].to_dict("records") == [{"from": "B", "prev_from": "A", "count": 2}]
    assert out["pair_median"].to_dict("records") == [{"from": "B", "prev_from": "A", "median_gap": 0.25}]
