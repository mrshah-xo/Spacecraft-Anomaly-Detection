"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { EChartsOption } from "echarts";
import type { Aggregate } from "@/lib/types";
import {
  getChartTokens,
  tooltipStyle,
  SERIES_COLORS,
  type ChartTokens,
} from "./chart-theme";

const EChart = dynamic(() => import("./echart").then((m) => m.EChart), {
  ssr: false,
  loading: () => (
    <div className="w-full animate-pulse rounded-md bg-muted/40" style={{ height: 300 }} />
  ),
});

interface BarDatum {
  value: number | null;
  precision: number;
  tp: number;
  fp: number;
  fn: number;
}

interface AggregateBarsProps {
  baseline: Aggregate | null;
  lstm: Aggregate | null;
}

const CATEGORIES = ["SMAP", "MSL", "Point", "Contextual"];

function seriesData(agg: Aggregate | null): BarDatum[] {
  if (!agg) {
    return CATEGORIES.map(() => ({ value: null, precision: 0, tp: 0, fp: 0, fn: 0 }));
  }
  const cells = [
    { value: agg.bySpacecraft.SMAP.recall, p: agg.bySpacecraft.SMAP.precision, tp: agg.bySpacecraft.SMAP.tp, fp: agg.bySpacecraft.SMAP.fp, fn: agg.bySpacecraft.SMAP.fn },
    { value: agg.bySpacecraft.MSL.recall, p: agg.bySpacecraft.MSL.precision, tp: agg.bySpacecraft.MSL.tp, fp: agg.bySpacecraft.MSL.fp, fn: agg.bySpacecraft.MSL.fn },
    { value: agg.byClass.point.recall, p: agg.byClass.point.precision, tp: agg.byClass.point.tp, fp: agg.byClass.point.fp, fn: agg.byClass.point.fn },
    { value: agg.byClass.contextual.recall, p: agg.byClass.contextual.precision, tp: agg.byClass.contextual.tp, fp: agg.byClass.contextual.fp, fn: agg.byClass.contextual.fn },
  ];
  return cells.map((c) => ({
    value: Number(c.value.toFixed(4)),
    precision: c.p,
    tp: c.tp,
    fp: c.fp,
    fn: c.fn,
  }));
}

/** Ink-step bars: the LSTM series is bright ink, the baseline is dim ink. */
function barSeries(
  name: string,
  data: BarDatum[],
  isLstm: boolean,
  tokens: ChartTokens,
) {
  return {
    name,
    type: "bar" as const,
    barMaxWidth: 26,
    itemStyle: {
      color: isLstm
        ? {
            type: "linear" as const,
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: tokens.test },
              { offset: 1, color: tokens.error },
            ],
          }
        : tokens.train,
      borderRadius: [4, 4, 0, 0] as [number, number, number, number],
    },
    data,
  };
}

/** Event-level recall: baseline vs LSTM, grouped by spacecraft and anomaly class. */
export function AggregateBars({ baseline, lstm }: AggregateBarsProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<EChartsOption>(() => {
    const t = getChartTokens();
    const axis = {
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { color: t.text, fontSize: 11 },
    };
    const hasLstm = !!lstm;

    const formatter = (params: unknown) => {
      const list = Array.isArray(params) ? params : [params];
      const p0 = list[0] as { axisValueLabel?: string; data?: BarDatum } | undefined;
      if (!p0) return "";
      let html = `<div style="font-weight:600;margin-bottom:4px">${p0.axisValueLabel ?? ""}</div>`;
      for (const raw of list) {
        const p = raw as { seriesName?: string; data?: BarDatum; marker?: string };
        const d = p.data;
        if (!d || d.value === null || d.value === undefined) continue;
        html += `<div style="margin-top:2px">${p.marker ?? ""} ${p.seriesName ?? ""}: <b>${(d.value * 100).toFixed(1)}%</b> recall`;
        html += ` &middot; ${(d.precision * 100).toFixed(1)}% precision`;
        html += `<br/><span style="opacity:0.7">&nbsp;&nbsp;TP ${d.tp} &middot; FP ${d.fp} &middot; FN ${d.fn}</span></div>`;
      }
      return html;
    };

    return {
      animation: false,
      legend: {
        show: true,
        top: 0,
        right: 4,
        icon: "roundRect",
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: t.text, fontSize: 11 },
        data: ["z-score baseline", hasLstm ? "LSTM" : "LSTM (running)"],
      },
      grid: { left: 8, right: 14, top: 34, bottom: 8, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter,
        ...tooltipStyle(t),
      },
      xAxis: {
        type: "category",
        data: CATEGORIES,
        splitLine: { show: false },
        ...axis,
      },
      yAxis: {
        ...axis,
        type: "value",
        min: 0,
        max: 1,
        axisLabel: {
          color: t.text,
          fontSize: 10,
          formatter: (v: number) => `${Math.round(v * 100)}%`,
        },
        splitLine: { lineStyle: { color: t.splitLine } },
        axisLine: { show: false },
      },
      series: [
        {
          ...barSeries("z-score baseline", seriesData(baseline), false, t),
          markLine: baseline
            ? {
                symbol: "none",
                silent: true,
                lineStyle: { color: SERIES_COLORS.rose, type: "dashed", width: 1 },
                label: {
                  show: true,
                  position: "insideEndTop",
                  formatter: "Telemanom paper recall 80.0%",
                  color: SERIES_COLORS.rose,
                  fontSize: 10,
                },
                data: [{ yAxis: 0.8 }],
              }
            : undefined,
        },
        barSeries(hasLstm ? "LSTM" : "LSTM (running)", seriesData(lstm), true, t),
      ],
    };
  }, [baseline, lstm, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={300}
      ariaLabel="Grouped bar chart comparing event-level recall of the z-score baseline and LSTM detector by spacecraft and anomaly class"
    />
  );
}
