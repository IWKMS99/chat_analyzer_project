import type { DashboardWidget } from "@chat-analyzer/api-contracts";

export type Row = Record<string, unknown>;

export interface Dataset {
  id: string;
  group: string;
  columns: string[];
  rows: Row[];
  chart?: DashboardWidget;
}

export interface ChartPoint {
  label: string;
  position: number;
  value: number;
}
