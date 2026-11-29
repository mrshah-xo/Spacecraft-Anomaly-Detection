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
  /** success / LSTM aggregate */
  emerald: "#34d399",
  emeraldDeep: "#10b981",
  /** baseline aggregate bars */
  zinc: "#a1a1aa",
} as const;

const DARK_TOKENS: ChartTokens = {
  isDark: true,
  axis: "#27272a",
  splitLine: "rgba(255,255,255,0.06)",
  text: "#a1a1aa",
  tooltipBg: "rgba(24,24,27,0.95)",
  tooltipBorder: "rgba(255,255,255,0.12)",
  train: "#52525b",
  test: "#e4e4e7",
  error: "#a78bfa",
};

const LIGHT_TOKENS: ChartTokens = {
  isDark: false,
  axis: "#e4e4e7",
  splitLine: "rgba(9,9,11,0.06)",
  text: "#71717a",
  tooltipBg: "rgba(255,255,255,0.96)",
  tooltipBorder: "rgba(9,9,11,0.12)",
  train: "#a1a1aa",
  test: "#3f3f46",
  error: "#8b5cf6",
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
    textStyle: { color: tokens.isDark ? "#e4e4e7" : "#27272a", fontSize: 12 },
    extraCssText: "border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,0.25);",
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
