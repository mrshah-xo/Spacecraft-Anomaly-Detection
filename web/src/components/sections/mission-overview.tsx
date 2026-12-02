"use client";

import {
  Activity,
  Gauge,
  Radar,
  Satellite,
  Sparkles,
  Waves,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStatus } from "@/hooks/use-mission-data";

/**
 * Live status band directly under the horizon hero (DESIGN.md section 13).
 * Carries the dataset stat cards and the reference-results strip that used
 * to live inside the hero — the hero itself stays a clean scene, and the
 * `#overview` anchor (header logo, nav) now lands here where the numbers are.
 */

function StatCard({
  icon,
  value,
  label,
  sub,
  loading,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  sub: string;
  loading: boolean;
}) {
  return (
    <Card className="glow-hover group relative overflow-hidden bg-card/60 backdrop-blur-sm">
      {/* hover-only corner wash, tint of the primary token */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(150px_90px_at_18%_0%,rgba(76,201,212,0.10),transparent)] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
      />
      <CardContent className="relative px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2 text-muted-foreground">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-border/70 bg-background/50">
            {icon}
          </span>
          <span className="text-[11px] font-medium uppercase tracking-wider">{label}</span>
        </div>
        {loading ? (
          <Skeleton className="mt-2 h-8 w-24" aria-hidden />
        ) : (
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl">
            {value}
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
      </CardContent>
    </Card>
  );
}

function ReferenceStrip({ loading }: { loading: boolean }) {
  const items = [
    {
      icon: <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden />,
      title: "Telemanom LSTM (paper)",
      value: "87.5% P · 80.0% R",
    },
    {
      icon: <Gauge className="h-3.5 w-3.5 text-zinc-400" aria-hidden />,
      title: "Gaussian threshold",
      value: "91.7% P · 62.9% R",
    },
    {
      icon: <Activity className="h-3.5 w-3.5 text-amber-400" aria-hidden />,
      title: "Recall by mission",
      value: "SMAP 85.5% · MSL 69.4%",
    },
  ];
  return (
    <div className="rounded-xl border border-border bg-card/50 p-4 backdrop-blur-sm sm:p-5">
      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden />
        Reference results — Hundman et al. 2018 (NASA JPL)
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.title}
            className="rounded-lg border border-border/60 bg-background/40 px-3 py-2.5 transition-colors hover:border-cyan-400/30"
          >
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              {item.icon}
              {item.title}
            </p>
            {loading ? (
              <Skeleton className="mt-1.5 h-5 w-32" aria-hidden />
            ) : (
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{item.value}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MissionOverview() {
  const { data: status, isLoading } = useStatus();
  const d = status?.dataset;

  return (
    <section id="overview" className="relative border-b border-border/60">
      <div aria-hidden className="hairline-gradient absolute inset-x-0 top-0" />
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
          Live mission status
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            icon={<Satellite className="h-4 w-4 text-cyan-400" aria-hidden />}
            value={d ? String(d.channels) : "--"}
            label="Channels"
            sub="real telemetry streams"
            loading={isLoading}
          />
          <StatCard
            icon={<Radar className="h-4 w-4 text-rose-400" aria-hidden />}
            value={d ? String(d.labeledAnomalies) : "--"}
            label="Labeled anomalies"
            sub="expert-verified events"
            loading={isLoading}
          />
          <StatCard
            icon={<Waves className="h-4 w-4 text-cyan-400" aria-hidden />}
            value={d ? `${d.point} + ${d.contextual}` : "--"}
            label="Point + contextual"
            sub="by anomaly class"
            loading={isLoading}
          />
          <StatCard
            icon={<Activity className="h-4 w-4 text-amber-400" aria-hidden />}
            value={d ? `${d.spacecraft.SMAP} + ${d.spacecraft.MSL}` : "--"}
            label="SMAP + MSL"
            sub="satellite + rover"
            loading={isLoading}
          />
        </div>
        <div className="mt-4">
          <ReferenceStrip loading={isLoading} />
        </div>
      </div>
    </section>
  );
}
