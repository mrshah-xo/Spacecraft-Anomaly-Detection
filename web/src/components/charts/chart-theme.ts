/**
 * Chart chrome tokens + fixed series palette shared by all charts.
 * Tokens are read from the document theme class so light/dark switches are
 * picked up on re-render (chart options are rebuilt when resolvedTheme changes).
 */

export interface ChartTokens {
  isDark: boolean;
  axis: string;
  splitLine: string;
  text: string;
  tooltipBg: string;
  tooltipBorder: string;
  /** dim train telemetry line */
  train: string;
  /** bright test telemetry line */
  test: string;
  /** smoothed error / z-score curve */
  error: string;
}

export const SERIES_COLORS = {
  /** LSTM predicted telemetry */
  amber: "#fbbf24",
  /** anomalies, threshold lines */
  rose: "#f43f5e",
  /** success / healthy states (green, reserved per DESIGN.md 2.3) */
  green: "#34d399",
  greenDeep: "#10b981",
  /** model / telemetry accent (cyan, reserved per DESIGN.md 2.3) */
  cyan: "#4cc9d4",
  cyanDeep: "#22a5b5",
  /** baseline aggregate bars */
  zinc: "#a1a1aa",
} as const;

const DARK_TOKENS: ChartTokens = {
  isDark: true,
  axis: "#1c2a3a",
  splitLine: "rgba(148,163,184,0.08)",
  text: "#8ca0b3",
  tooltipBg: "rgba(14,24,38,0.95)",
  tooltipBorder: "rgba(148,163,184,0.2)",
  train: "#3d4f63",
  test: "#d6dee8",
  error: "#4cc9d4",
};

const LIGHT_TOKENS: ChartTokens = {
  isDark: false,
  axis: "#e3e7eb",
  splitLine: "rgba(31,41,55,0.06)",
  text: "#5b6670",
  tooltipBg: "rgba(255,255,255,0.96)",
  tooltipBorder: "rgba(220,225,230,0.9)",
  train: "#94a3b8",
  test: "#1f2937",
  error: "#0e7c8c",
};

export function getChartTokens(): ChartTokens {
  if (typeof document === "undefined") return DARK_TOKENS;
  const isDark = document.documentElement.classList.contains("dark");
  return isDark ? DARK_TOKENS : LIGHT_TOKENS;
}

/** Shared tooltip styling across charts. */
export function tooltipStyle(tokens: ChartTokens) {
  return {
    backgroundColor: tokens.tooltipBg,
    borderColor: tokens.tooltipBorder,
    borderWidth: 1,
    textStyle: { color: tokens.isDark ? "#d6dee8" : "#1f2937", fontSize: 12 },
    extraCssText: "border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,0.25);",
  };
}

/** Area shading for expert-labeled anomaly regions (rose, ~12% fill). */
export function trueAnomalyMarkArea() {
  return {
    itemStyle: { color: "rgba(244, 63, 94, 0.14)" },
    label: { show: false },
    silent: true,
  };
}

/** Area shading for detector-flagged regions (amber outline, 10% fill). */
export function flaggedMarkArea() {
  return {
    itemStyle: {
      color: "rgba(251, 191, 36, 0.10)",
      borderColor: "rgba(251, 191, 36, 0.8)",
      borderWidth: 1,
    },
    label: { show: false },
    silent: true,
  };
}

/**
 * Convert flagged/true sequence intervals (test-file coordinates) into
 * ECharts markArea data placed at absolute x positions.
 */
export function intervalsToMarkAreaData(
  intervals: Array<[number, number]>,
  offset: number,
): Array<[{ xAxis: number }, { xAxis: number }]> {
  return intervals.map(([s, e]) => [
    { xAxis: offset + s },
    { xAxis: offset + e },
  ]);
}
