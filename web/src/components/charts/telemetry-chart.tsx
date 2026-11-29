"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import type { EChartsOption } from "echarts";
import type { ChannelDetail } from "@/lib/types";
import {
  getChartTokens,
  tooltipStyle,
  trueAnomalyMarkArea,
  intervalsToMarkAreaData,
} from "./chart-theme";

const EChart = dynamic(() => import("./echart").then((m) => m.EChart), {
  ssr: false,
  loading: () => (
    <div className="w-full animate-pulse rounded-md bg-muted/40" style={{ height: 320 }} />
  ),
});

interface TelemetryChartProps {
  detail: ChannelDetail;
}

/** Raw telemetry: train portion (dim) + test portion (bright) with labeled anomaly shading. */
export function TelemetryChart({ detail }: TelemetryChartProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<EChartsOption>(() => {
    const t = getChartTokens();
    const { trainSteps, testSteps } = detail.channel;
    const total = trainSteps + testSteps;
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
        data: ["Train", "Test"],
      },
      grid: { left: 8, right: 14, top: 30, bottom: 48, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "cross", label: { backgroundColor: "#52525b" } },
        ...tooltipStyle(t),
      },
      xAxis: {
        type: "value",
        min: 0,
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
          emphasis: { handleStyle: { borderColor: "#a1a1aa" } },
        },
      ],
      series: [
        {
          name: "Train",
          type: "line",
          data: detail.train.values.map((v, i) => [i, v]),
          symbol: "none",
          sampling: "lttb",
          animation: false,
          lineStyle: { color: t.train, width: 1 },
          itemStyle: { color: t.train },
          emphasis: { disabled: true },
        },
        {
          name: "Test",
          type: "line",
          data: detail.test.values.map((v, i) => [trainSteps + i, v]),
          symbol: "none",
          sampling: "lttb",
          animation: false,
          lineStyle: { color: t.test, width: 1 },
          itemStyle: { color: t.test },
          emphasis: { disabled: true },
          markArea: {
            data: intervalsToMarkAreaData(
              detail.anomalies.map((a) => [a.start, a.end] as [number, number]),
              trainSteps,
            ),
            ...trueAnomalyMarkArea(),
          },
        },
      ],
    };
  }, [detail, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={320}
      ariaLabel={`Telemetry chart for channel ${detail.channel.id}: train and test series with labeled anomaly regions`}
    />
  );
}
