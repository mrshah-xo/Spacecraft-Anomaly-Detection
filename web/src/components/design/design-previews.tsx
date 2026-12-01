"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Illustrative dashboard mocks for the three candidate design directions.
 *
 * Rules honoured here (DESIGN-DOC §3, §8):
 * - every frame is a static, deterministic mock (no randomness -> no hydration risk);
 * - frames carry role="img" with an accessible description; the surrounding
 *   card carries the full text comparison;
 * - values shown are the real dataset counts (81 channels / 62 point / 43
 *   contextual) or clearly illustrative sample indices -- nothing is presented
 *   as live telemetry.
 *
 * Each mock is styled with inline styles on purpose: candidate directions must
 * not inherit or leak the app's current theme while DESIGN.md is unfrozen.
 */

/* ------------------------------------------------------------------ */
/* shared helpers                                                      */
/* ------------------------------------------------------------------ */

const MONO =
  'ui-monospace, "SF Mono", "Cascadia Mono", "Roboto Mono", Menlo, monospace';
const SANS =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

/** Deterministic pseudo-telemetry: smooth base + deterministic noise + spike. */
function buildSeries(n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const base = Math.sin(i / 5) * 0.32 + Math.sin(i / 2.2) * 0.16;
    const noise = Math.sin(i * 7.3) * 0.06 + Math.sin(i * 3.1) * 0.045;
    const spike = i >= 34 && i <= 37 ? (i - 33) * 0.52 : 0;
    out.push(base + noise + spike);
  }
  return out;
}

const SERIES = buildSeries(48);
const SPIKE_FROM = 34;
const SPIKE_TO = 37;

function Sparkline({
  stroke,
  band,
  threshold,
  height = 96,
  fill = false,
}: {
  stroke: string;
  band?: string;
  threshold?: string;
  height?: number;
  /** stretch to 100% height of a flex parent instead of a fixed pixel height */
  fill?: boolean;
}) {
  const w = 300;
  const h = 100;
  const pad = 6;
  const max = Math.max(...SERIES.map((v) => Math.abs(v))) * 1.15;
  const x = (i: number) => pad + (i / (SERIES.length - 1)) * (w - pad * 2);
  const y = (v: number) => h / 2 - (v / max) * (h / 2 - pad);
  const path = SERIES.map(
    (v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`
  ).join(" ");
  const bandX = x(SPIKE_FROM - 0.5);
  const bandW = x(SPIKE_TO + 0.5) - bandX;
  const zero = y(0);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      style={{
        display: "block",
        width: "100%",
        height: fill ? "100%" : height,
        minHeight: fill ? 0 : undefined,
      }}
      preserveAspectRatio="none"
      aria-hidden
    >
      {band && (
        <rect
          x={bandX}
          y={pad - 2}
          width={bandW}
          height={h - (pad - 2) * 2}
          fill={band}
        />
      )}
      {threshold && (
        <line
          x1={pad}
          x2={w - pad}
          y1={zero - (1.1 / max) * (h / 2 - pad)}
          y2={zero - (1.1 / max) * (h / 2 - pad)}
          stroke={threshold}
          strokeWidth={1}
          strokeDasharray="4 3"
        />
      )}
      <line
        x1={pad}
        x2={w - pad}
        y1={zero}
        y2={zero}
        stroke={threshold ?? "#000000"}
        strokeWidth={0.75}
        opacity={threshold ? 0.6 : 0.15}
      />
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Scale a fixed-size desktop mock to the width of its container. */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) setWidth(entry.contentRect.width);
    });
    ro.observe(el);
    setWidth(el.getBoundingClientRect().width);
    return () => ro.disconnect();
  }, []);

  return { ref, width };
}

function DesktopFrame({
  designWidth,
  designHeight,
  children,
  label,
}: {
  designWidth: number;
  designHeight: number;
  children: React.ReactNode;
  label: string;
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const scale = width > 0 ? width / designWidth : 0;

  return (
    <div
      ref={ref}
      className="relative min-w-0 flex-1 overflow-hidden rounded-lg border"
      style={{ aspectRatio: `${designWidth} / ${designHeight}` }}
      role="img"
      aria-label={label}
    >
      <div
        aria-hidden
        style={{
          width: designWidth,
          height: designHeight,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function PhoneFrame({
  width,
  height,
  children,
  label,
}: {
  width: number;
  height: number;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-[20px] border-[6px] border-zinc-300 dark:border-zinc-700"
      style={{ width, height }}
      role="img"
      aria-label={label}
    >
      <div aria-hidden style={{ width: width - 12, height: height - 12 }}>
        {children}
      </div>
    </div>
  );
}

/* ================================================================== */
/* Direction A — Mission Console                                       */
/* ================================================================== */

const C = {
  bg: "#0B131E",
  rail: "#0E1826",
  panel: "#101B2A",
  hairline: "rgba(148, 163, 184, 0.14)",
  text: "#D6DEE8",
  bright: "#EAF0F6",
  muted: "#7E93A8",
  cyan: "#4CC9D4",
  amber: "#D9A03F",
  red: "#E35D5D",
};

function ConsoleNav({ vertical }: { vertical: boolean }) {
  const items = ["OVERVIEW", "ALERTS", "CHANNELS", "RESULTS", "METHOD"];
  const active = "OVERVIEW";
  if (vertical) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 2,
          marginTop: 18,
        }}
      >
        {items.map((it) => (
          <div
            key={it}
            style={{
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: "0.16em",
              padding: "7px 12px",
              color: it === active ? C.cyan : C.muted,
              borderLeft:
                it === active
                  ? `2px solid ${C.cyan}`
                  : "2px solid transparent",
              background:
                it === active ? "rgba(76, 201, 212, 0.08)" : "transparent",
            }}
          >
            {it}
            {it === "ALERTS" && (
              <span style={{ float: "right", color: C.amber, fontSize: 8 }}>
                2
              </span>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: "flex", gap: 14, overflow: "hidden" }}>
      {items.map((it) => (
        <span
          key={it}
          style={{
            fontFamily: MONO,
            fontSize: 8,
            letterSpacing: "0.14em",
            color: it === active ? C.cyan : C.muted,
            borderBottom:
              it === active
                ? `1px solid ${C.cyan}`
                : "1px solid transparent",
            paddingBottom: 3,
          }}
        >
          {it}
        </span>
      ))}
    </div>
  );
}

function ConsoleMetrics() {
  const tiles = [
    { label: "CHANNELS MONITORED", value: "81", sub: "54 SMAP / 27 MSL" },
    { label: "POINT EVENTS", value: "62", sub: "expert labels" },
    { label: "CONTEXTUAL EVENTS", value: "43", sub: "expert labels" },
  ];
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: 10,
      }}
    >
      {tiles.map((t) => (
        <div
          key={t.label}
          style={{
            background: C.panel,
            border: `1px solid ${C.hairline}`,
            borderRadius: 2,
            padding: "12px 14px",
          }}
        >
          <div
            style={{
              fontFamily: MONO,
              fontSize: 8,
              letterSpacing: "0.18em",
              color: C.muted,
            }}
          >
            {t.label}
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 26,
              color: C.bright,
              marginTop: 4,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {t.value}
          </div>
          <div style={{ fontFamily: MONO, fontSize: 8, color: C.muted, marginTop: 2 }}>
            {t.sub}
          </div>
        </div>
      ))}
    </div>
  );
}

function ConsoleTelemetry() {
  return (
    <div
      style={{
        background: C.panel,
        border: `1px solid ${C.hairline}`,
        borderRadius: 2,
        padding: "12px 14px",
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: 8,
        }}
      >
        <span
          style={{
            fontFamily: MONO,
            fontSize: 9,
            letterSpacing: "0.16em",
            color: C.text,
          }}
        >
          CHANNEL T-1 — PREDICTION ERROR
        </span>
        <span
          style={{
            display: "flex",
            gap: 12,
            fontFamily: MONO,
            fontSize: 8,
            color: C.muted,
            whiteSpace: "nowrap",
          }}
        >
          <span>
            <span style={{ color: C.cyan }}>—</span> error
          </span>
          <span>
            <span
              style={{
                color: C.red,
                background: "rgba(227,93,93,0.18)",
                padding: "1px 3px",
              }}
            >
              ▮
            </span>{" "}
            event
          </span>
          <span>
            <span style={{ color: C.muted }}>--</span> threshold
          </span>
        </span>
      </div>
      <div style={{ marginTop: 10, flex: 1, minHeight: 0 }}>
        <Sparkline
          stroke={C.cyan}
          band="rgba(227, 93, 93, 0.16)"
          threshold="rgba(126, 147, 168, 0.5)"
          fill
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontFamily: MONO,
          fontSize: 8,
          color: C.muted,
          marginTop: 6,
        }}
      >
        <span>−48h</span>
        <span>−36h</span>
        <span>−24h</span>
        <span>−12h</span>
        <span>NOW</span>
      </div>
    </div>
  );
}

function ConsoleAlerts() {
  const rows = [
    {
      color: C.red,
      id: "A-1",
      kind: "POINT ANOMALY",
      idx: "idx 4210",
      score: "z 5.2",
    },
    {
      color: C.amber,
      id: "C-1",
      kind: "CONTEXTUAL",
      idx: "idx 2300–2450",
      score: "z 3.4",
    },
  ];
  return (
    <div
      style={{
        width: 270,
        background: C.panel,
        border: `1px solid ${C.hairline}`,
        borderRadius: 2,
        padding: "12px 14px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div
        style={{
          fontFamily: MONO,
          fontSize: 9,
          letterSpacing: "0.16em",
          color: C.text,
        }}
      >
        ACTIVE ALERTS
      </div>
      <div style={{ marginTop: 8, display: "flex", flexDirection: "column" }}>
        {rows.map((r) => (
          <div
            key={r.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "9px 0",
              borderTop: `1px solid ${C.hairline}`,
            }}
          >
            <span
              style={{ width: 7, height: 7, background: r.color, flexShrink: 0 }}
            />
            <span style={{ fontFamily: MONO, fontSize: 9, color: C.bright }}>
              {r.id}
            </span>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 8,
                letterSpacing: "0.1em",
                color: r.color,
              }}
            >
              {r.kind}
            </span>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 8,
                color: C.muted,
                marginLeft: "auto",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {r.idx}
            </span>
            <span style={{ fontFamily: MONO, fontSize: 8, color: C.muted }}>
              {r.score}
            </span>
          </div>
        ))}
      </div>
      <div
        style={{
          marginTop: "auto",
          fontFamily: MONO,
          fontSize: 8,
          letterSpacing: "0.14em",
          color: C.cyan,
        }}
      >
        VIEW HISTORY →
      </div>
    </div>
  );
}

export function ConsoleDesktop() {
  return (
    <DesktopFrame
      designWidth={900}
      designHeight={560}
      label="Direction A, Mission Console: dark navy dashboard with a left navigation rail, dense hairline panels, monospaced numerals, a cyan error trace with a red event band, and a two-row active-alert list."
    >
      <div
        style={{
          width: 900,
          height: 560,
          background: C.bg,
          color: C.text,
          fontFamily: SANS,
          display: "flex",
        }}
      >
        <div
          style={{
            width: 150,
            background: C.rail,
            borderRight: `1px solid ${C.hairline}`,
            padding: "16px 0",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "0 14px",
            }}
          >
            <span style={{ width: 16, height: 16, background: C.cyan, borderRadius: 2 }} />
            <span
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: "0.22em",
                color: C.bright,
              }}
            >
              SPACEGUARD
            </span>
          </div>
          <ConsoleNav vertical />
          <div
            style={{
              marginTop: "auto",
              padding: "0 14px",
              fontFamily: MONO,
              fontSize: 8,
              letterSpacing: "0.14em",
              color: C.muted,
            }}
          >
            SMAP // MSL
            <div style={{ marginTop: 3 }}>BUILD 0.2.1</div>
          </div>
        </div>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                fontFamily: MONO,
                fontSize: 12,
                letterSpacing: "0.12em",
                color: C.bright,
              }}
            >
              TELEMETRY OVERVIEW
            </span>
            <span
              style={{
                marginLeft: "auto",
                fontFamily: MONO,
                fontSize: 8,
                letterSpacing: "0.14em",
                color: C.cyan,
                border: "1px solid rgba(76,201,212,0.4)",
                padding: "3px 8px",
                borderRadius: 2,
              }}
            >
              PIPELINE READY
            </span>
            <span style={{ fontFamily: MONO, fontSize: 8, color: C.muted }}>
              LSTM 81/81
            </span>
          </div>
          <ConsoleMetrics />
          <div style={{ display: "flex", gap: 12, flex: 1, minHeight: 0 }}>
            <ConsoleTelemetry />
            <ConsoleAlerts />
          </div>
        </div>
      </div>
    </DesktopFrame>
  );
}

export function ConsoleMobile() {
  return (
    <PhoneFrame
      width={260}
      height={520}
      label="Direction A on mobile: compact top bar, stacked instrument panels, monospaced numerals."
    >
      <div
        style={{
          width: 248,
          height: 508,
          background: C.bg,
          color: C.text,
          fontFamily: SANS,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: 40,
            borderBottom: `1px solid ${C.hairline}`,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 12px",
          }}
        >
          <span style={{ width: 13, height: 13, background: C.cyan, borderRadius: 2 }} />
          <span
            style={{
              fontFamily: MONO,
              fontSize: 9,
              letterSpacing: "0.2em",
              color: C.bright,
            }}
          >
            SPACEGUARD
          </span>
          <span
            style={{
              marginLeft: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            <span style={{ width: 12, height: 1, background: C.muted }} />
            <span style={{ width: 12, height: 1, background: C.muted }} />
            <span style={{ width: 12, height: 1, background: C.muted }} />
          </span>
        </div>
        <div
          style={{
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            {[
              { k: "CH", v: "81" },
              { k: "POINT", v: "62" },
              { k: "CTX", v: "43" },
            ].map((s) => (
              <div
                key={s.k}
                style={{
                  flex: 1,
                  background: C.panel,
                  border: `1px solid ${C.hairline}`,
                  borderRadius: 2,
                  padding: "8px 9px",
                }}
              >
                <div
                  style={{
                    fontFamily: MONO,
                    fontSize: 7,
                    letterSpacing: "0.16em",
                    color: C.muted,
                  }}
                >
                  {s.k}
                </div>
                <div
                  style={{
                    fontFamily: MONO,
                    fontSize: 16,
                    color: C.bright,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {s.v}
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              background: C.panel,
              border: `1px solid ${C.hairline}`,
              borderRadius: 2,
              padding: "10px 11px",
            }}
          >
            <div
              style={{
                fontFamily: MONO,
                fontSize: 8,
                letterSpacing: "0.14em",
                color: C.text,
              }}
            >
              T-1 — PREDICTION ERROR
            </div>
            <div style={{ marginTop: 8 }}>
              <Sparkline
                stroke={C.cyan}
                band="rgba(227,93,93,0.16)"
                threshold="rgba(126,147,168,0.5)"
                height={84}
              />
            </div>
          </div>
          <div
            style={{
              background: C.panel,
              border: `1px solid ${C.hairline}`,
              borderLeft: `2px solid ${C.red}`,
              borderRadius: 2,
              padding: "9px 11px",
            }}
          >
            <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
              <span style={{ fontFamily: MONO, fontSize: 9, color: C.bright }}>
                A-1
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 7,
                  letterSpacing: "0.12em",
                  color: C.red,
                }}
              >
                POINT ANOMALY
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 7,
                  color: C.muted,
                  marginLeft: "auto",
                }}
              >
                idx 4210
              </span>
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 7,
                color: C.muted,
                marginTop: 3,
              }}
            >
              Unusual telemetry pattern · z 5.2
            </div>
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 7,
              letterSpacing: "0.14em",
              color: C.muted,
              textAlign: "center",
              marginTop: "auto",
              paddingBottom: 8,
            }}
          >
            SMAP // MSL · REAL TELEMETRY
          </div>
        </div>
      </div>
    </PhoneFrame>
  );
}

/* ================================================================== */
/* Direction B — Technical Report                                      */
/* ================================================================== */

const R = {
  bg: "#FAF9F5",
  ink: "#1F2226",
  body: "#3A3E44",
  muted: "#6B6F76",
  rule: "#D9D5CB",
  red: "#B3362C",
  graphite: "#55595E",
};

function ReportMasthead({ compact }: { compact?: boolean }) {
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <span
          style={{
            fontFamily: SERIF,
            fontSize: compact ? 15 : 22,
            color: R.ink,
            fontWeight: 600,
          }}
        >
          SpaceGuard — Anomaly Review
        </span>
        <span
          style={{
            fontFamily: SANS,
            fontSize: 8,
            letterSpacing: "0.18em",
            color: R.muted,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
          }}
        >
          Session 2026-12-01
        </span>
      </div>
      <div style={{ height: 2, background: R.ink, marginTop: compact ? 6 : 10 }} />
      <div style={{ height: 1, background: R.rule, marginTop: 2 }} />
    </div>
  );
}

function ReportFigure({ height }: { height: number }) {
  return (
    <figure style={{ margin: 0 }}>
      <Sparkline
        stroke={R.graphite}
        band="rgba(179, 54, 44, 0.15)"
        threshold="rgba(85, 89, 94, 0.45)"
        height={height}
      />
      <figcaption
        style={{
          fontFamily: SANS,
          fontStyle: "italic",
          fontSize: 9.5,
          color: R.muted,
          marginTop: 6,
          lineHeight: 1.5,
        }}
      >
        Figure 3.1 — Prediction error for channel T-1. The red band marks the
        detected event interval (samples 4210–4236).
      </figcaption>
    </figure>
  );
}

export function ReportDesktop() {
  return (
    <DesktopFrame
      designWidth={900}
      designHeight={560}
      label="Direction B, Technical Report: warm paper page with a serif masthead, numbered section heading, metadata line, an ink error trace as Figure 3.1 with an italic caption, and a footnote row. No boxes; horizontal rules only."
    >
      <div
        style={{
          width: 900,
          height: 560,
          background: R.bg,
          color: R.ink,
          fontFamily: SANS,
          padding: "28px 64px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <ReportMasthead />
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 12,
            marginTop: 14,
            paddingBottom: 12,
            borderBottom: `1px solid ${R.rule}`,
          }}
        >
          {[
            ["Dataset", "SMAP / MSL"],
            ["Channels", "81"],
            ["Model", "Per-channel LSTM"],
            ["Data source", "Real telemetry"],
          ].map(([k, v]) => (
            <div key={k}>
              <div
                style={{
                  fontSize: 8,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: R.muted,
                }}
              >
                {k}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: R.ink,
                  marginTop: 2,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {v}
              </div>
            </div>
          ))}
        </div>
        <h3
          style={{
            fontFamily: SERIF,
            fontSize: 15,
            fontWeight: 600,
            color: R.ink,
            margin: "16px 0 6px",
          }}
        >
          3.1&nbsp;&nbsp;Channel T-1 — error trace
        </h3>
        <p
          style={{
            fontSize: 11,
            lineHeight: 1.65,
            color: R.body,
            margin: 0,
            maxWidth: 640,
          }}
        >
          The detector flagged an unusual telemetry pattern near sample 4210:
          the per-channel LSTM prediction error crosses the EWMA threshold and
          remains elevated for 26 samples. The channel is monitored, not
          diagnosed — a channel anomaly is not a physical fault finding.
        </p>
        <div style={{ marginTop: 14, maxWidth: 640 }}>
          <ReportFigure height={150} />
        </div>
        <div
          style={{
            marginTop: "auto",
            paddingTop: 10,
            borderTop: `1px solid ${R.rule}`,
            display: "flex",
            justifyContent: "space-between",
            fontSize: 9,
            color: R.muted,
          }}
        >
          <span>Threshold: EWMA z 3.0 · Window: 250 · Pruning: 13%</span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>p. 7 / 24</span>
        </div>
      </div>
    </DesktopFrame>
  );
}

export function ReportMobile() {
  return (
    <PhoneFrame
      width={260}
      height={520}
      label="Direction B on mobile: the same paper page in one narrow column with stacked metadata and the figure caption wrapping below the chart."
    >
      <div
        style={{
          width: 248,
          height: 508,
          background: R.bg,
          color: R.ink,
          fontFamily: SANS,
          padding: "16px 14px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <ReportMasthead compact />
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          {[
            ["Dataset", "SMAP / MSL"],
            ["Channel", "T-1 · LSTM"],
          ].map(([k, v]) => (
            <div
              key={k}
              style={{
                display: "flex",
                justifyContent: "space-between",
                borderBottom: `1px dotted ${R.rule}`,
                paddingBottom: 4,
              }}
            >
              <span
                style={{
                  fontSize: 8,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  color: R.muted,
                }}
              >
                {k}
              </span>
              <span style={{ fontSize: 9.5, color: R.ink }}>{v}</span>
            </div>
          ))}
        </div>
        <h3
          style={{
            fontFamily: SERIF,
            fontSize: 13,
            fontWeight: 600,
            margin: "14px 0 5px",
            color: R.ink,
          }}
        >
          3.1&nbsp;&nbsp;Channel T-1
        </h3>
        <p style={{ fontSize: 9.5, lineHeight: 1.6, color: R.body, margin: 0 }}>
          Unusual telemetry pattern near sample 4210; error crosses the EWMA
          threshold for 26 samples. Monitored, not diagnosed.
        </p>
        <div style={{ marginTop: 12 }}>
          <ReportFigure height={110} />
        </div>
        <div
          style={{
            marginTop: "auto",
            paddingTop: 8,
            borderTop: `1px solid ${R.rule}`,
            fontSize: 8,
            color: R.muted,
          }}
        >
          EWMA z 3.0 · Window 250 · Real telemetry
        </div>
      </div>
    </PhoneFrame>
  );
}

/* ================================================================== */
/* Direction C — Ops Workspace                                         */
/* ================================================================== */

const W = {
  bg: "#F2F4F6",
  card: "#FFFFFF",
  border: "#E3E7EB",
  text: "#1F2937",
  muted: "#5B6670",
  faint: "#8A939C",
  teal: "#0E7C6B",
  tealTint: "rgba(14, 124, 107, 0.08)",
  amber: "#96650D",
  amberTint: "rgba(150, 101, 13, 0.1)",
  red: "#C0362C",
  redTint: "rgba(192, 54, 44, 0.09)",
  green: "#2E7D32",
};

function ChannelRow({
  id,
  name,
  status,
  active,
}: {
  id: string;
  name: string;
  status: "ok" | "caution" | "anomaly";
  active?: boolean;
}) {
  const dot =
    status === "ok" ? W.green : status === "caution" ? W.amber : W.red;
  const label =
    status === "ok" ? "OK" : status === "caution" ? "Caution" : "Anomaly";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "9px 12px",
        borderRadius: 8,
        background: active ? W.tealTint : "transparent",
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontSize: 10,
          color: W.text,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {id}
      </span>
      <span
        style={{
          fontSize: 9.5,
          color: W.faint,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {name}
      </span>
      <span
        style={{
          marginLeft: "auto",
          display: "flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        <span style={{ width: 6, height: 6, borderRadius: "50%", background: dot }} />
        <span style={{ fontSize: 8.5, color: W.muted }}>{label}</span>
      </span>
    </div>
  );
}

function WorkspaceMetric({ value, label }: { value: string; label: string }) {
  return (
    <div
      style={{
        flex: 1,
        background: W.card,
        border: `1px solid ${W.border}`,
        borderRadius: 12,
        padding: "12px 14px",
        boxShadow: "0 1px 2px rgba(31, 41, 55, 0.05)",
      }}
    >
      <div
        style={{
          fontSize: 17,
          fontWeight: 600,
          color: W.text,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: 9, color: W.muted, marginTop: 2 }}>{label}</div>
    </div>
  );
}

export function WorkspaceDesktop() {
  return (
    <DesktopFrame
      designWidth={900}
      designHeight={560}
      label="Direction C, Ops Workspace: light slate background, white top bar, a rounded channel list beside a detail pane with status chips, three soft metric cards, a teal chart and an alert card with acknowledge actions."
    >
      <div
        style={{
          width: 900,
          height: 560,
          background: W.bg,
          color: W.text,
          fontFamily: SANS,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: 52,
            background: W.card,
            borderBottom: `1px solid ${W.border}`,
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "0 18px",
          }}
        >
          <span style={{ width: 22, height: 22, borderRadius: "50%", background: W.teal }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: W.text }}>
            SpaceGuard
          </span>
          <span
            style={{
              marginLeft: 12,
              flex: "0 1 260px",
              background: W.bg,
              border: `1px solid ${W.border}`,
              borderRadius: 999,
              padding: "5px 12px",
              fontSize: 10,
              color: W.faint,
            }}
          >
            Search channels…
          </span>
          <span
            style={{
              marginLeft: "auto",
              display: "flex",
              alignItems: "center",
              gap: 10,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: W.amber }} />
            <span
              style={{
                width: 26,
                height: 26,
                borderRadius: "50%",
                background: W.tealTint,
                border: `1px solid ${W.border}`,
              }}
            />
          </span>
        </div>
        <div style={{ flex: 1, minHeight: 0, padding: 16, display: "flex", gap: 14 }}>
          <div
            style={{
              width: 240,
              background: W.card,
              border: `1px solid ${W.border}`,
              borderRadius: 14,
              padding: 6,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                fontSize: 9,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: W.muted,
                padding: "6px 8px",
              }}
            >
              Channels
            </div>
            <ChannelRow id="T-1" name="telemetry" status="anomaly" active />
            <ChannelRow id="T-2" name="telemetry" status="ok" />
            <ChannelRow id="T-3" name="telemetry" status="caution" />
            <ChannelRow id="M-1" name="telemetry" status="ok" />
            <ChannelRow id="M-2" name="telemetry" status="ok" />
            <div style={{ padding: "6px 10px", fontSize: 9, color: W.faint }}>
              + 76 more channels
            </div>
          </div>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: W.text }}>
                Channel T-1
              </span>
              <span
                style={{
                  fontSize: 9,
                  background: "#EDF1F4",
                  color: W.muted,
                  borderRadius: 999,
                  padding: "3px 9px",
                }}
              >
                SMAP
              </span>
              <span
                style={{
                  fontSize: 9,
                  background: W.tealTint,
                  color: W.teal,
                  borderRadius: 999,
                  padding: "3px 9px",
                }}
              >
                Per-channel LSTM
              </span>
              <span
                style={{
                  fontSize: 9,
                  background: W.redTint,
                  color: W.red,
                  borderRadius: 999,
                  padding: "3px 9px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <span style={{ width: 6, height: 6, background: W.red, borderRadius: 1 }} />
                Anomaly detected
              </span>
            </div>
            <div style={{ display: "flex", gap: 12 }}>
              <WorkspaceMetric value="81" label="Channels monitored" />
              <WorkspaceMetric value="62" label="Point events" />
              <WorkspaceMetric value="43" label="Contextual events" />
            </div>
            <div
              style={{
                background: W.card,
                border: `1px solid ${W.border}`,
                borderRadius: 14,
                padding: "12px 14px",
                boxShadow: "0 1px 2px rgba(31,41,55,0.05)",
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 600, color: W.text }}>
                Prediction error
              </div>
              <div style={{ marginTop: 8 }}>
                <Sparkline stroke={W.teal} band="rgba(192, 54, 44, 0.14)" height={104} />
              </div>
            </div>
            <div
              style={{
                background: W.card,
                border: `1px solid ${W.border}`,
                borderRadius: 14,
                padding: "11px 14px",
                boxShadow: "0 1px 2px rgba(31,41,55,0.05)",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 8,
                  background: W.amberTint,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    width: 0,
                    height: 0,
                    borderLeft: "5px solid transparent",
                    borderRight: "5px solid transparent",
                    borderBottom: `9px solid ${W.amber}`,
                  }}
                />
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: W.text }}>
                  Unusual telemetry pattern
                </div>
                <div style={{ fontSize: 9.5, color: W.muted, marginTop: 1 }}>
                  Detector found unexpected error growth on T-1 near sample
                  4210. Review before acknowledging.
                </div>
              </div>
              <span
                style={{
                  marginLeft: "auto",
                  display: "flex",
                  gap: 6,
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    fontSize: 9.5,
                    border: `1px solid ${W.border}`,
                    borderRadius: 8,
                    padding: "5px 10px",
                    color: W.text,
                  }}
                >
                  Acknowledge
                </span>
                <span
                  style={{
                    fontSize: 9.5,
                    border: `1px solid ${W.border}`,
                    borderRadius: 8,
                    padding: "5px 10px",
                    color: W.text,
                  }}
                >
                  Details
                </span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </DesktopFrame>
  );
}

export function WorkspaceMobile() {
  return (
    <PhoneFrame
      width={260}
      height={520}
      label="Direction C on mobile: stacked white cards — status chips, chart card, alert card with full-width actions."
    >
      <div
        style={{
          width: 248,
          height: 508,
          background: W.bg,
          color: W.text,
          fontFamily: SANS,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            height: 44,
            background: W.card,
            borderBottom: `1px solid ${W.border}`,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 12px",
          }}
        >
          <span style={{ width: 18, height: 18, borderRadius: "50%", background: W.teal }} />
          <span style={{ fontSize: 12, fontWeight: 600 }}>SpaceGuard</span>
          <span
            style={{
              marginLeft: "auto",
              width: 20,
              height: 20,
              borderRadius: "50%",
              background: W.tealTint,
              border: `1px solid ${W.border}`,
            }}
          />
        </div>
        <div
          style={{
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: W.text }}>
              Channel T-1
            </span>
            <span
              style={{
                fontSize: 8.5,
                background: "#EDF1F4",
                color: W.muted,
                borderRadius: 999,
                padding: "2px 8px",
              }}
            >
              SMAP
            </span>
            <span
              style={{
                fontSize: 8.5,
                background: W.redTint,
                color: W.red,
                borderRadius: 999,
                padding: "2px 8px",
              }}
            >
              Anomaly detected
            </span>
          </div>
          <div
            style={{
              background: W.card,
              border: `1px solid ${W.border}`,
              borderRadius: 14,
              padding: "12px 14px",
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 600, color: W.text }}>
              Prediction error
            </div>
            <div style={{ marginTop: 8 }}>
              <Sparkline stroke={W.teal} band="rgba(192,54,44,0.14)" height={96} />
            </div>
          </div>
          <div
            style={{
              background: W.card,
              border: `1px solid ${W.border}`,
              borderRadius: 14,
              padding: "12px 14px",
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 7,
                  background: W.amberTint,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span
                  style={{
                    width: 0,
                    height: 0,
                    borderLeft: "4px solid transparent",
                    borderRight: "4px solid transparent",
                    borderBottom: `8px solid ${W.amber}`,
                  }}
                />
              </span>
              <span style={{ fontSize: 10.5, fontWeight: 600 }}>
                Unusual telemetry pattern
              </span>
            </div>
            <div style={{ fontSize: 9, color: W.muted, marginTop: 5, lineHeight: 1.5 }}>
              Detector found unexpected error growth on T-1 near sample 4210.
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <span
                style={{
                  flex: 1,
                  textAlign: "center",
                  fontSize: 9.5,
                  background: W.teal,
                  color: "#FFFFFF",
                  borderRadius: 8,
                  padding: "6px 0",
                }}
              >
                Acknowledge
              </span>
              <span
                style={{
                  flex: 1,
                  textAlign: "center",
                  fontSize: 9.5,
                  border: `1px solid ${W.border}`,
                  borderRadius: 8,
                  padding: "6px 0",
                  color: W.text,
                }}
              >
                Details
              </span>
            </div>
          </div>
          <div
            style={{
              textAlign: "center",
              fontSize: 8,
              color: W.faint,
              marginTop: "auto",
              paddingBottom: 6,
            }}
          >
            Real NASA telemetry · SMAP / MSL
          </div>
        </div>
      </div>
    </PhoneFrame>
  );
}
