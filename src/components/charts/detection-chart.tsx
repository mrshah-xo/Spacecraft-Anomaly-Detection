"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { EChartsOption } from "echarts";
import type { ChannelDetail, RunSeries } from "@/lib/types";
import {
  getChartTokens,
  tooltipStyle,
  trueAnomalyMarkArea,
  flaggedMarkArea,
  intervalsToMarkAreaData,
  SERIES_COLORS,
} from "./chart-theme";

const EChart = dynamic(() => import("./echart").then((m) => m.EChart), {
  ssr: false,
  loading: () => (
    <div className="w-full animate-pulse rounded-md bg-muted/40" style={{ height: 320 }} />
  ),
});

interface DetectionChartProps {
  detail: ChannelDetail;
  series: RunSeries;
}

/**
 * Test telemetry with the model's flagged sequences (amber) against the
 * expert-labeled anomalies (rose). LSTM runs also draw the predicted values.
 */
export function DetectionChart({ detail, series }: DetectionChartProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<EChartsOption>(() => {
    const t = getChartTokens();
    const { trainSteps } = detail.channel;
    const total = trainSteps + detail.channel.testSteps;
    const isLstm = series.model === "lstm";
    const offset = series.offset;
    const flagged = series.flagged;

    const axis = {
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { color: t.text, fontSize: 10 },
    };

    const legendData = isLstm
      ? ["Test", "LSTM prediction", "Labeled anomaly", "Flagged"]
      : ["Test", "Labeled anomaly", "Flagged"];

    const testSeries = {
      name: "Test",
      type: "line" as const,
      data: detail.test.values.map((v, i) => [trainSteps + i, v]),
      symbol: "none" as const,
      sampling: "lttb" as const,
      animation: false,
      lineStyle: { color: t.test, width: 1 },
      itemStyle: { color: t.test },
      emphasis: { disabled: true },
      markArea: {
        data: [
          ...intervalsToMarkAreaData(
            detail.anomalies.map((a) => [a.start, a.end] as [number, number]),
            trainSteps,
          ),
        ],
        ...trueAnomalyMarkArea(),
      },
    };

    const flaggedSeries = {
      name: "Flagged",
      type: "line" as const,
      data: [] as Array<[number, number]>,
      symbol: "none" as const,
      markArea: {
        data: intervalsToMarkAreaData(flagged, trainSteps),
        ...flaggedMarkArea(),
      },
      silent: true,
    };

    const seriesOut: EChartsOption["series"] = [testSeries];
    if (isLstm && series.model === "lstm") {
      seriesOut.push({
        name: "LSTM prediction",
        type: "line",
        data: series.predictions.map((v, i) => [trainSteps + offset + i, v]),
        symbol: "none",
        sampling: "lttb",
        animation: false,
        lineStyle: { color: SERIES_COLORS.amber, width: 1.2 },
        itemStyle: { color: SERIES_COLORS.amber },
        emphasis: { disabled: true },
      });
    }
    seriesOut.push(flaggedSeries);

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
        data: legendData,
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
        min: Math.min(trainSteps, total),
        max: total,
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
      series: seriesOut,
    };
  }, [detail, series, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={320}
      ariaLabel={
        series.model === "lstm"
          ? `Detection chart for channel ${detail.channel.id}: test telemetry, LSTM predictions, flagged regions and labeled anomalies`
          : `Baseline detection chart for channel ${detail.channel.id}: test telemetry, flagged regions and labeled anomalies`
      }
    />
  );
}
