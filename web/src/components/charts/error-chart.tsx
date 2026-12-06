"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { EChartsOption } from "echarts";
import type { ChannelDetail, RunSeries } from "@/lib/types";
import {
  getChartTokens,
  tooltipStyle,
  flaggedMarkArea,
  intervalsToMarkAreaData,
  SERIES_COLORS,
} from "./chart-theme";

const EChart = dynamic(() => import("./echart").then((m) => m.EChart), {
  ssr: false,
  loading: () => (
    <div className="w-full animate-pulse rounded-md bg-muted/40" style={{ height: 240 }} />
  ),
});

interface ErrorChartProps {
  detail: ChannelDetail;
  series: RunSeries;
}

/**
 * Detection signal: EWMA-smoothed LSTM error (or raw z-scores for the
 * baseline) with the dynamic threshold and flagged regions shaded.
 */
export function ErrorChart({ detail, series }: ErrorChartProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<EChartsOption>(() => {
    const t = getChartTokens();
    const { trainSteps, testSteps } = detail.channel;
    const isLstm = series.model === "lstm";
    const offset = series.offset;
    const values = isLstm ? series.smoothed : series.z;
    const threshold = series.threshold;
    const xBase = trainSteps + offset;

    const axis = {
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { color: t.text, fontSize: 10 },
    };

    return {
      animation: false,
      legend: {
        show: true,
        top: 0,
        right: 4,
        icon: "rect",
        itemWidth: 12,
        itemHeight: 3,
        textStyle: { color: t.text, fontSize: 11 },
        data: [isLstm ? "Smoothed error" : "z-score", "Flagged"],
        selectedMode: false,
      },
      grid: { left: 8, right: 14, top: 30, bottom: 48, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross", label: { backgroundColor: "#52525b" } },
        ...tooltipStyle(t),
      },
      xAxis: {
        type: "value",
        min: xBase,
        max: trainSteps + testSteps,
        splitLine: { show: false },
        ...axis,
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: t.splitLine } },
        ...axis,
      },
      dataZoom: [
        { type: "inside", xAxisIndex: 0, filterMode: "none" },
        {
          type: "slider",
          xAxisIndex: 0,
          filterMode: "none",
          height: 16,
          bottom: 10,
          borderColor: t.axis,
          textStyle: { color: t.text, fontSize: 10 },
          fillerColor: "rgba(113,113,122,0.18)",
          handleStyle: { color: "#71717a" },
          moveHandleStyle: { color: "#71717a" },
        },
      ],
      series: [
        {
          name: isLstm ? "Smoothed error" : "z-score",
          type: "line",
          data: values.map((v, i) => [xBase + i, v]),
          symbol: "none",
          sampling: "lttb",
          animation: false,
          lineStyle: { color: t.error, width: 1.2 },
          itemStyle: { color: t.error },
          emphasis: { disabled: true },
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: {
              color: SERIES_COLORS.rose,
              type: "dashed",
              width: 1.2,
            },
            label: {
              show: true,
              position: "insideEndTop",
              formatter: `threshold ${typeof threshold === "number" ? threshold.toFixed(3) : "—"}`,
              color: SERIES_COLORS.rose,
              fontSize: 10,
            },
            data: typeof threshold === "number" ? [{ yAxis: threshold }] : [],
          },
        },
        {
          name: "Flagged",
          type: "line",
          data: [] as Array<[number, number]>,
          symbol: "none",
          markArea: {
            data: intervalsToMarkAreaData(series.flagged, trainSteps),
            ...flaggedMarkArea(),
          },
          silent: true,
        },
      ],
    };
  }, [detail, series, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={240}
      ariaLabel={
        series.model === "lstm"
          ? `Error chart for channel ${detail.channel.id}: smoothed prediction error with dynamic threshold and flagged regions`
          : `z-score chart for channel ${detail.channel.id}: deviation from train mean with 3 sigma threshold and flagged regions`
      }
    />
  );
}
