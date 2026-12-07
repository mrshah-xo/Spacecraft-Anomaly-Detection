"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { EChartsOption } from "echarts";
import type { AlertExplanation } from "@/lib/types";
import {
  getChartTokens,
  tooltipStyle,
  trueAnomalyMarkArea,
  flaggedMarkArea,
  intervalsToMarkAreaData,
} from "./chart-theme";
const EChart = dynamic(() => import("./echart").then((m) => m.EChart), {
  ssr: false,
  loading: () => (
    <div className="w-full animate-pulse rounded-md bg-muted/40" style={{ height: 200 }} />
  ),
});

interface AlertWindowChartProps {
  /** Full test-file telemetry values (raw scale). */
  testValues: number[];
  alert: AlertExplanation;
  height?: number;
}

/**
 * Zoomed telemetry window around one alert: flagged interval shaded neutral
 * gray, any expert-labeled overlap shaded danger red, training-mean
 * reference line.
 */
export function AlertWindowChart({
  testValues,
  alert,
  height = 200,
}: AlertWindowChartProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<EChartsOption>(() => {
    const t = getChartTokens(resolvedTheme);
    const s = Math.max(0, alert.windowStart);
    const e = Math.min(testValues.length - 1, alert.windowEnd);
    const data: Array<[number, number]> = [];
    for (let i = s; i <= e; i++) data.push([i, testValues[i]]);

    const labelIntervals = alert.matchedLabels.map(
      (m) => [m.start, m.end] as [number, number],
    );

    const axis = {
      axisLine: { lineStyle: { color: t.axis } },
      axisTick: { show: false },
      axisLabel: { color: t.text, fontSize: 10 },
    };

    return {
      animation: false,
      grid: { left: 8, right: 14, top: 16, bottom: 40, containLabel: true },
      tooltip: {
        trigger: "axis",
        ...tooltipStyle(t),
        valueFormatter: (v) => (typeof v === "number" ? v.toPrecision(6) : String(v)),
      },
      xAxis: {
        type: "value",
        min: s,
        max: e,
        splitLine: { show: false },
        name: "test step",
        nameTextStyle: { color: t.text, fontSize: 10 },
        nameGap: 20,
        ...axis,
      },
      yAxis: {
        type: "value",
        scale: true,
        splitLine: { lineStyle: { color: t.splitLine } },
        ...axis,
      },
      series: [
        {
          name: "Telemetry",
          type: "line",
          data,
          symbol: "none",
          sampling: "lttb" as const,
          animation: false,
          lineStyle: { color: t.test, width: 1.4 },
          itemStyle: { color: t.test },
          emphasis: { disabled: true },
          markLine: {
            symbol: "none",
            silent: true,
            lineStyle: { color: t.train, type: "dashed", width: 1 },
            label: {
              show: true,
              position: "insideEndTop",
              formatter: `train mean ${alert.valueStats.trainMean}`,
              color: t.text,
              fontSize: 10,
            },
            data: [{ yAxis: alert.valueStats.trainMean }],
          },
        },
        {
          name: "Flagged",
          type: "line",
          data: [] as Array<[number, number]>,
          symbol: "none",
          itemStyle: { color: t.error },
          markArea: {
            data: intervalsToMarkAreaData([[alert.start, alert.end]], 0),
            ...flaggedMarkArea(),
          },
          silent: true,
        },
        {
          name: "Labeled",
          type: "line",
          data: [] as Array<[number, number]>,
          symbol: "none",
          markArea: {
            data: intervalsToMarkAreaData(labelIntervals, 0),
            ...trueAnomalyMarkArea(t),
          },
          silent: true,
        },
      ],
    };
  }, [testValues, alert, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={height}
      ariaLabel={`Telemetry around alert at test steps ${alert.start} to ${alert.end}`}
    />
  );
}

export default AlertWindowChart;
