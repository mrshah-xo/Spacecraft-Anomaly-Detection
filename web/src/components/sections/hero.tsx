"use client";

import { motion } from "framer-motion";
import {
  Activity,
  ArrowDown,
  Gauge,
  Radar,
  Satellite,
  Sparkles,
  Waves,
} from "lucide-react";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStatus } from "@/hooks/use-mission-data";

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
    <Card className="bg-card/70">
      <CardContent className="px-4 py-4 sm:px-5">
        <div className="flex items-center gap-2 text-muted-foreground">
          {icon}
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
      icon: <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden />,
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
    <div className="rounded-xl border border-border bg-card/50 p-4 sm:p-5">
      <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
        Reference results — Hundman et al. 2018 (NASA JPL)
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <div key={item.title} className="rounded-lg border border-border/60 bg-background/40 px-3 py-2.5">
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

export function Hero() {
  const { data: status, isLoading } = useStatus();
  const d = status?.dataset;

  return (
    <section id="overview" className="mission-grid border-b border-border/60">
      <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="grid gap-8 lg:grid-cols-[1fr_400px] lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="max-w-3xl"
          >
          <Badge
            variant="outline"
            className="mb-4 gap-1.5 border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] uppercase tracking-wider text-emerald-400"
          >
            <Satellite className="h-3 w-3" aria-hidden />
            NASA SMAP + MSL · Telemanom dataset
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">
            Predict normal telemetry.{" "}
            <span className="text-emerald-400">Flag where reality stops matching.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            A per-channel LSTM trained only on <span className="text-foreground">normal</span>{" "}
            telemetry predicts the next value of every NASA spacecraft channel. Where the
            prediction error spikes — smoothed, thresholded without labels, and pruned of
            false alarms — an anomaly is flagged and scored against expert labels at the
            event level.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg" className="min-h-11">
              <a href="#channels">
                <Radar className="mr-2 h-4 w-4" aria-hidden />
                Explore channels
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-11">
              <a href="#results">
                <ArrowDown className="mr-2 h-4 w-4" aria-hidden />
                View results
              </a>
            </Button>
          </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08, ease: "easeOut" }}
            className="relative overflow-hidden rounded-xl border border-border/70 bg-card/40"
          >
            <Image
              src="/hero.jpg"
              alt="Satellite orbiting Earth with telemetry waveform overlay, illustrating spacecraft anomaly detection"
              width={1344}
              height={768}
              priority
              unoptimized
              sizes="(max-width: 1024px) 100vw, 400px"
              className="h-auto w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-transparent" />
            <p className="absolute bottom-2.5 left-3 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
              SMAP · Earth observation · telemetry watch
            </p>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12, ease: "easeOut" }}
          className="mt-10 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={<Satellite className="h-4 w-4 text-emerald-400" aria-hidden />}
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
              icon={<Waves className="h-4 w-4 text-violet-400" aria-hidden />}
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
          <ReferenceStrip loading={isLoading} />
        </motion.div>
      </div>
    </section>
  );
}
