/**
 * Chart chrome tokens + fixed series palette shared by all charts.
 * ASTRO semantics (DESIGN.md section 11): series sit in ink steps
 * (bright ink = primary series, dim ink = secondary), red is reserved for
 * anomaly semantics (labeled regions, threshold lines), and everything else
 * is neutral. Tokens are read from the document theme class so light/dark
 * switches are picked up on re-render (chart options are rebuilt when
 * resolvedTheme changes).
 */

export interface ChartTokens {
  isDark: boolean;
  axis: string;
  splitLine: string;
  text: string;
  tooltipBg: string;
  tooltipBorder: string;
  /** dim ink secondary series (train telemetry, baseline bars) */
  train: string;
  /** bright ink primary series (test telemetry, LSTM bars) */
  test: string;
  /** mid-gray tertiary series (smoothed error, LSTM prediction) */
  error: string;
}

export const SERIES_COLORS = {
  /** anomalies, threshold lines — the danger red, theme-independent */
  rose: "#dc3b31",
  /** success / healthy states (green, toned; semantic only) */
  green: "#44a25b",
  greenDeep: "#3b8c4d",
} as const;

const DARK_TOKENS: ChartTokens = {
  isDark: true,
  axis: "#262424",
  splitLine: "rgba(231,231,231,0.06)",
  text: "#9f9f9f",
  tooltipBg: "rgba(29,27,27,0.96)",
  tooltipBorder: "#3a3a3a",
  train: "#555353",
  test: "#e7e7e7",
  error: "#9f9f9f",
};

const LIGHT_TOKENS: ChartTokens = {
  isDark: false,
  axis: "#dfe9f4",
  splitLine: "rgba(17,24,39,0.06)",
  text: "#52627a",
  tooltipBg: "rgba(255,255,255,0.97)",
  tooltipBorder: "#d7e4f4",
  train: "#b9cfe8",
  test: "#111827",
  error: "#6c7a89",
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
    textStyle: { color: tokens.isDark ? "#e7e7e7" : "#111827", fontSize: 12 },
    extraCssText: "border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,0.25);",
  };
}

/** Area shading for expert-labeled anomaly regions (the danger red, ~14% fill). */
export function trueAnomalyMarkArea() {
  return {
    itemStyle: { color: "rgba(220, 59, 49, 0.14)" },
    label: { show: false },
    silent: true,
  };
}

/** Area shading for detector-flagged regions (neutral gray, 12% fill + outline). */
export function flaggedMarkArea() {
  return {
    itemStyle: {
      color: "rgba(159, 159, 159, 0.12)",
      borderColor: "rgba(159, 159, 159, 0.8)",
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
