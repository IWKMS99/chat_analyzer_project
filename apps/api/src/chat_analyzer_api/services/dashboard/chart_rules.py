"""Immutable field mappings for dashboard datasets. Shared by Vega-Lite and the web client."""

from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True)
class ChartRule:
    x: str
    y: str = "count"
    kind: Literal["bar", "line", "histogram"] = "bar"
    x_type: str = "nominal"
    semantic: str = "categorical_breakdown"
    series: str | None = None
    tooltip: tuple[str, ...] = ()
    sort: tuple[str | int, ...] = ()
    # Activity tables have one column per participant. Other wide tables have fixed metrics.
    fold: Literal["participants"] | tuple[str, ...] = ()


HOURS = tuple(range(24))
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
PERIODS = ("night", "morning", "day", "evening")
DAILY = ChartRule("date_only", kind="line", x_type="temporal", semantic="time_series")


RULES = {
    ("activity", "hourly"): ChartRule(
        "hour", kind="line", x_type="ordinal", semantic="time_series", sort=HOURS, fold="participants"
    ),
    ("activity", "weekday"): ChartRule("day_of_week", x_type="ordinal", sort=WEEKDAYS, fold="participants"),
    ("activity", "monthly"): ChartRule(
        "month", kind="line", x_type="ordinal", semantic="time_series", fold="participants"
    ),
    ("activity", "periods"): ChartRule("period", sort=PERIODS, fold="participants"),
    ("temporal", "response_df"): ChartRule(
        "response_min", kind="histogram", x_type="quantitative", semantic="distribution"
    ),
    ("temporal", "interval_df"): ChartRule(
        "interval_sec", kind="histogram", x_type="quantitative", semantic="distribution"
    ),
    ("temporal", "daily_df"): DAILY,
    ("user", "message_counts"): ChartRule("from"),
    ("user", "avg_length"): ChartRule("from", "avg_text_length"),
    ("user", "chains"): ChartRule("from", fold=("avg_chain", "median_chain", "max_chain")),
    ("user", "daily_by_user"): ChartRule(
        "date_only", kind="line", x_type="temporal", semantic="time_series", series="from"
    ),
    ("message", "lengths"): ChartRule("from", fold=("mean", "median", "p95"), semantic="distribution"),
    ("message", "media"): ChartRule("media_type"),
    ("message", "question_ratio"): ChartRule("from", "ratio", tooltip=("from", "ratio", "questions", "total")),
    ("message", "short_long_hourly"): ChartRule(
        "hour", x_type="ordinal", series="message_type", tooltip=("hour", "from", "message_type", "count"), sort=HOURS
    ),
    ("dialog", "reply_edges"): ChartRule("from", semantic="network_edges", series="prev_from"),
    ("dialog", "pair_median"): ChartRule("from", "median_gap", semantic="network_edges", series="prev_from"),
    ("dialog", "hour_median"): ChartRule(
        "hour", "median_gap", kind="line", x_type="ordinal", semantic="time_series", series="from", sort=HOURS
    ),
    ("social", "reactions_received"): ChartRule("from", "reactions_count"),
    ("social", "reactions"): ChartRule("reaction"),
    ("social", "reply_edges"): ChartRule("from", semantic="network_edges", series="to"),
    ("social", "edited"): ChartRule("from", fold=("edited_ratio",)),
    ("nlp", "keywords"): ChartRule("word", semantic="distribution"),
    ("nlp", "vocabulary"): ChartRule(
        "from", "lexical_diversity", tooltip=("from", "lexical_diversity", "total_words", "unique_words")
    ),
    ("nlp", "emoji"): ChartRule("emoji"),
    ("nlp", "sentiment_day"): ChartRule(
        "date_only", "sentiment_mean", kind="line", x_type="temporal", semantic="time_series"
    ),
    ("nlp", "sentiment_user"): ChartRule("from", "sentiment_mean"),
    ("anomaly", "daily"): DAILY,
    ("anomaly", "anomalies"): DAILY,
}
