"use client";

import { useEffect, useRef, useState } from "react";
import type { EChartsOption } from "echarts";

type EChartsInstance = ReturnType<(typeof import("echarts"))["init"]>;

export interface EChartProps {
  option: EChartsOption;
  height?: number;
  className?: string;
  /** Required: the container is role="img" and needs a real description of
   *  what is plotted (channel, model, series) — no "chart" fallback. */
  ariaLabel: string;
}

/**
 * Reusable ECharts wrapper. The library is imported lazily inside useEffect
 * to avoid SSR issues; instance is disposed on unmount and resizes via a
 * ResizeObserver. Rendered client-only through next/dynamic in consumers.
 */
export function EChart({ option, height = 320, className, ariaLabel }: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsInstance | null>(null);
  const optionRef = useRef<EChartsOption>(option);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;

    void (async () => {
      const echarts = await import("echarts");
      if (disposed || !containerRef.current) return;
      const chart = echarts.init(containerRef.current, undefined, {
        renderer: "canvas",
      });
      chart.setOption(optionRef.current, { notMerge: true });
      chartRef.current = chart;
      if (disposed) return;
      setReady(true);
      observer = new ResizeObserver(() => {
        if (!disposed) chart.resize();
      });
      observer.observe(containerRef.current);
    })();

    return () => {
      disposed = true;
      observer?.disconnect();
      observer = null;
      chartRef.current?.dispose();
      chartRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    optionRef.current = option;
    if (ready && chartRef.current) {
      chartRef.current.setOption(option, { notMerge: true });
    }
  }, [option, ready]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={`echart-container ${className ?? ""}`}
      style={{ width: "100%", height }}
    />
  );
}

export default EChart;
