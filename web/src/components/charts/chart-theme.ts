/**
 * Chart chrome tokens + fixed series palette shared by all charts.
 * Armstrong semantics (DESIGN.md section 3): series sit in ink steps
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
  /** anomalies, threshold lines — the banner red, theme-independent */
  rose: "#c23a32",
  /** success / healthy states (green, toned; semantic only) */
  green: "#3fb972",
  greenDeep: "#2f9e5f",
} as const;

const DARK_TOKENS: ChartTokens = {
  isDark: true,
  axis: "#1d1d1f",
  splitLine: "rgba(237,235,232,0.07)",
  text: "#999690",
  tooltipBg: "rgba(23,23,24,0.96)",
  tooltipBorder: "rgba(237,235,232,0.16)",
  train: "#3a3936",
  test: "#edebe8",
  error: "#8b8880",
};

const LIGHT_TOKENS: ChartTokens = {
  isDark: false,
  axis: "#e3e1dc",
  splitLine: "rgba(20,19,18,0.06)",
  text: "#6e6b66",
  tooltipBg: "rgba(255,255,255,0.97)",
  tooltipBorder: "#dddad4",
  train: "#b5b2ac",
  test: "#141312",
  error: "#77746e",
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
    textStyle: { color: tokens.isDark ? "#edebe8" : "#141312", fontSize: 12 },
    extraCssText: "border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,0.25);",
  };
}

/** Area shading for expert-labeled anomaly regions (the accent red, ~14% fill). */
export function trueAnomalyMarkArea() {
  return {
    itemStyle: { color: "rgba(194, 58, 50, 0.14)" },
    label: { show: false },
    silent: true,
  };
}

/** Area shading for detector-flagged regions (neutral gray, 12% fill + outline). */
export function flaggedMarkArea() {
  return {
    itemStyle: {
      color: "rgba(139, 136, 128, 0.12)",
      borderColor: "rgba(139, 136, 128, 0.8)",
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
