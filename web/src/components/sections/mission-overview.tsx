"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/sections/section-heading";
import { useStatus } from "@/hooks/use-mission-data";

/**
 * Live status band directly under the horizon hero (DESIGN.md section 13).
 * Carries the dataset stat cards and the reference-results strip that used
 * to live inside the hero — the hero itself stays a clean scene, and the
 * `#overview` anchor (header logo, nav) now lands here where the numbers are.
 */

function StatCard({
  value,
  label,
  sub,
  loading,
}: {
  value: string;
  label: string;
  sub: string;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="px-4 py-4 sm:px-5">
        <p className="text-xs text-muted-foreground">{label}</p>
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
      title: "Telemanom LSTM (paper)",
      value: "87.5% P · 80.0% R",
    },
    {
      title: "Gaussian threshold",
      value: "91.7% P · 62.9% R",
    },
    {
      title: "Recall by mission",
      value: "SMAP 85.5% · MSL 69.4%",
    },
  ];
  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <p className="text-xs font-medium text-muted-foreground">
        Reference results — Hundman et al. 2018 (NASA JPL)
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div
            key={item.title}
            className="rounded-lg border border-border/60 bg-background/40 px-3 py-2.5"
          >
            <p className="text-xs text-muted-foreground">{item.title}</p>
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
      <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-border" />
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-14">
        <SectionHeading
          index="01"
          kicker="Dataset"
          title="The dataset, in numbers"
          className="mb-6"
          description="Live counts from the pipeline — real channels, expert labels, and the published reference numbers every detector on this data is judged against."
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            value={d ? String(d.channels) : "--"}
            label="Channels"
            sub="real telemetry streams"
            loading={isLoading}
          />
          <StatCard
            value={d ? String(d.labeledAnomalies) : "--"}
            label="Labeled anomalies"
            sub="expert-verified events"
            loading={isLoading}
          />
          <StatCard
            value={d ? `${d.point} + ${d.contextual}` : "--"}
            label="Point + contextual"
            sub="by anomaly class"
            loading={isLoading}
          />
          <StatCard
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
