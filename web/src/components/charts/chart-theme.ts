/**
 * Chart chrome tokens + semantic series colors shared by all charts.
 * ASTRO semantics (DESIGN.md section 11): series sit in ink steps
 * (bright ink = primary series, dim ink = secondary), red is reserved for
 * anomaly semantics (labeled regions, threshold lines) and comes from the
 * same --destructive values the UI uses, and everything else is neutral.
 * Tokens are resolved from the theme system's resolvedTheme — next-themes
 * flips the DOM class in a post-commit effect, so reading documentElement
 * during render sees the previous theme and repaints one toggle late.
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
  /** danger red — anomaly semantics only, matches --destructive per theme */
  danger: string;
  /** danger red at markArea fill alpha */
  dangerFill: string;
  /** chart chrome (crosshair label bg, slider handles) */
  chrome: string;
  /** data-zoom filler (selected range tint) */
  zoomFill: string;
}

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
  danger: "#f44336",
  dangerFill: "rgba(244, 68, 54, 0.14)",
  chrome: "#555353",
  zoomFill: "rgba(159, 159, 159, 0.16)",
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
  danger: "#d3382e",
  dangerFill: "rgba(211, 56, 46, 0.14)",
  chrome: "#6c7a89",
  zoomFill: "rgba(108, 122, 137, 0.18)",
};

export function getChartTokens(resolvedTheme?: string): ChartTokens {
  // Prefer the theme system's resolved value (always in sync with the
  // render). Fall back to the DOM class only when resolvedTheme is not
  // known yet (pre-hydration edge); the pre-hydration script already set
  // the correct class there, so the fallback is accurate.
  const isDark =
    resolvedTheme === "dark" || resolvedTheme === "light"
      ? resolvedTheme === "dark"
      : typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark");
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
export function trueAnomalyMarkArea(tokens: ChartTokens) {
  return {
    itemStyle: { color: tokens.dangerFill },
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

/** Shared dataZoom slider chrome (fill, handles) used by the time-series charts. */
export function dataZoomChrome(tokens: ChartTokens) {
  return {
    fillerColor: tokens.zoomFill,
    handleStyle: { color: tokens.chrome },
    moveHandleStyle: { color: tokens.chrome },
    emphasis: { handleStyle: { borderColor: tokens.text } },
  };
}
