from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Any

from .chart_rules import RULES, ChartRule


DatasetRows = list[dict[str, Any]]


@dataclass(frozen=True)
class ChartDefinition:
    spec: dict[str, Any]
    chart_config: dict[str, Any]
    semantic_kind: str


def build_chart_definition(module_name: str, key: str, dataset_name: str, rows: DatasetRows) -> ChartDefinition | None:
    if not rows:
        return None

    rule = RULES.get((module_name, key))
    if rule is None:
        return _fallback_chart(dataset_name, rows[0])

    # Older archives named this metric "count". Do not mutate a shared rule.
    if rule.y == "reactions_count" and rule.y not in rows[0]:
        rule = replace(rule, y="count")

    if rule.fold == "participants":
        # The first row defines the order of the participant series.
        columns = [name for name in rows[0] if name != rule.x]
        if rule.x in rows[0] and columns:
            return _chart(dataset_name, rule, columns)
    elif rule.fold:
        available = _available_columns(rows)
        columns = [name for name in rule.fold if name in available]
        if rule.x in available and columns:
            return _chart(dataset_name, rule, columns)
    else:
        required = {rule.x, rule.y, *rule.tooltip}
        if rule.series:
            required.add(rule.series)
        if required <= rows[0].keys() or required <= _available_columns(rows):
            return _chart(dataset_name, rule)

    # Unsupported inputs should still be usable as tables. Never fabricate axes.
    return _fallback_chart(dataset_name, rows[0])


def _available_columns(rows: DatasetRows) -> set[str]:
    return {name for row in rows for name in row}


def infer_table_config(rows: DatasetRows) -> dict[str, Any]:
    columns = list(rows[0]) if rows else []
    return {
        "columns": columns,
        "default_limit": 25,
        "sortable": True,
        "format": _column_formatters(columns),
    }


def infer_dataset_meta(rows: DatasetRows, semantic_kind: str, recommended_widget: str) -> dict[str, Any]:
    columns = list(rows[0]) if rows else []
    return {
        "row_count": len(rows),
        "columns": [{"name": column, "kind": _infer_kind(column, rows[0][column])} for column in columns],
        "semantic_kind": semantic_kind,
        "recommended_widget": recommended_widget,
    }


def _chart(dataset_name: str, rule: ChartRule, columns: list[str] | None = None) -> ChartDefinition:
    y = "value" if columns else rule.y
    series = "series" if columns else rule.series
    tooltip = rule.tooltip or ((rule.x, series, y) if series else (rule.x, y))
    encoding: dict[str, Any] = {
        "x": {"field": rule.x, "type": rule.x_type},
        "y": {"field": y, "type": "quantitative"},
    }
    if rule.sort:
        encoding["x"]["sort"] = list(rule.sort)
    if series:
        encoding["color"] = {"field": series, "type": "nominal"}
    encoding["tooltip"] = [{"field": name} for name in tooltip]

    spec: dict[str, Any] = {
        "$schema": "https://vega.github.io/schema/vega-lite/v5.json",
        "data": {"name": dataset_name},
        "mark": {"type": "line", "point": True} if rule.kind == "line" else {"type": "bar"},
        "encoding": encoding,
        "height": 300,
        "width": "container",
    }
    if columns:
        spec["transform"] = [{"fold": columns, "as": ["series", "value"]}]

    config = {
        "kind": rule.kind,
        "x": rule.x,
        "y": y,
        "series": series,
        "aggregation": None,
        "formatters": _chart_formatters(rule.x),
    }
    return ChartDefinition(spec=spec, chart_config=config, semantic_kind=rule.semantic)


def _fallback_chart(dataset_name: str, first: dict[str, Any]) -> ChartDefinition | None:
    numeric = [column for column, value in first.items() if isinstance(value, (int, float))]
    if not numeric or len(first) < 2:
        return None

    label = next((column for column in first if column not in numeric), None)
    if label is not None:
        x, y = label, numeric[0]
    else:
        x, y = numeric[:2]
    x_type = _infer_kind(x, first[x])
    if x_type == "ordinal":
        x_type = "nominal"
    rule = ChartRule(x, y, kind="bar" if x_type == "nominal" else "line", x_type=x_type, semantic="fallback")
    return _chart(dataset_name, rule)


def _column_formatters(columns: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    for column in columns:
        lowered = column.lower()
        if "ratio" in lowered or "percent" in lowered:
            out[column] = "percent"
        elif "time" in lowered or "date" in lowered:
            out[column] = "datetime"
        elif "count" in lowered or "total" in lowered:
            out[column] = "integer"
    return out


def _chart_formatters(x_field: str) -> dict[str, str]:
    return {
        "x": "datetime" if _infer_kind(x_field, None) == "temporal" else "default",
        "y": "number",
    }


def _infer_kind(column: str, value: Any) -> str:
    lowered = column.lower()
    if lowered == "day_of_week":
        return "ordinal"
    if any(token in lowered for token in ["date", "time", "month"]):
        return "temporal"
    if isinstance(value, (int, float)):
        return "quantitative"
    if lowered == "hour":
        return "ordinal"
    return "nominal"
