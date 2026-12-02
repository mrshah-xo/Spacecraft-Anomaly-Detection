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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { MagneticButton } from "@/components/ui/magnetic-button";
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

export function Hero() {
  const { data: status, isLoading } = useStatus();
  const d = status?.dataset;

  return (
    <section id="overview" className="relative overflow-hidden border-b border-border/60">
      {/* Depth backdrop: console lattice + aurora washes + top spotlight.
          All transparent layers behind the content, aria-hidden. */}
      <div aria-hidden className="mission-grid absolute inset-0" />
      <div aria-hidden className="page-aurora absolute inset-0" />
      <div aria-hidden className="hero-spotlight absolute inset-0" />
      <div aria-hidden className="hairline-gradient absolute inset-x-0 top-0" />

      <div className="relative mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:py-28">
        <div className="grid gap-10 lg:grid-cols-[1fr_420px] lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="max-w-3xl"
          >
            {/* Live status pill */}
            <div className="mb-5 inline-flex items-center gap-2.5 rounded-full border border-cyan-500/30 bg-card/50 px-3.5 py-1.5 backdrop-blur-md">
              <span className="relative flex h-2 w-2">
                <span
                  aria-hidden
                  className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-60"
                />
                <span
                  aria-hidden
                  className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400"
                />
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300 dark:text-cyan-400">
                {isLoading || !d
                  ? "Syncing dataset…"
                  : `Live dataset · ${d.channels} channels · ${d.labeledAnomalies} labeled events`}
              </span>
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:text-[3.4rem] lg:leading-[1.08]">
              Predict normal telemetry.{" "}
              <span className="text-gradient">Flag where reality stops matching.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              A per-channel LSTM trained only on <span className="text-foreground">normal</span>{" "}
              telemetry predicts the next value of every NASA spacecraft channel. Where the
              prediction error spikes — smoothed, thresholded without labels, and pruned of
              false alarms — an anomaly is flagged and scored against expert labels at the
              event level.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <MagneticButton
                showField={false}
                strength={0.4}
                maxDistance={42}
                contentClassName="rounded-full"
              >
                <Button
                  asChild
                  size="lg"
                  className="h-11 rounded-full px-6 font-semibold shadow-[0_0_28px_-6px_rgba(76,201,212,0.55)] transition-shadow hover:shadow-[0_0_38px_-4px_rgba(76,201,212,0.7)]"
                >
                  <a href="#channels">
                    <Radar className="mr-2 h-4 w-4" aria-hidden />
                    Explore channels
                  </a>
                </Button>
              </MagneticButton>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-11 rounded-full border-border bg-card/50 px-6 backdrop-blur-sm hover:bg-card/80"
              >
                <a href="#results">
                  <ArrowDown className="mr-2 h-4 w-4" aria-hidden />
                  View results
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="h-11 rounded-full px-5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
              >
                <a href="#explorer">
                  <Satellite className="mr-2 h-4 w-4" aria-hidden />
                  3D rover
                </a>
              </Button>
            </div>

            <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-cyan-400/80" aria-hidden />
                Hundman et al. 2018 — NASA JPL
              </li>
              <li aria-hidden className="hidden h-3 w-px bg-border sm:block" />
              <li>Event-level scoring</li>
              <li aria-hidden className="hidden h-3 w-px bg-border sm:block" />
              <li>Thresholds picked without labels</li>
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}
            className="relative"
          >
            {/* glow bed behind the image frame */}
            <div
              aria-hidden
              className="absolute -inset-4 rounded-3xl bg-[radial-gradient(60%_60%_at_50%_42%,rgba(76,201,212,0.16),transparent_72%)] blur-xl"
            />
            <div className="relative overflow-hidden rounded-xl border border-border/70 shadow-[0_28px_70px_-28px_rgba(2,8,20,0.85)]">
              <Image
                src="/hero.jpg"
                alt="Satellite orbiting Earth with telemetry waveform overlay, illustrating spacecraft anomaly detection"
                width={1344}
                height={768}
                priority
                unoptimized
                sizes="(max-width: 1024px) 100vw, 420px"
                className="h-auto w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-background/70 via-transparent to-transparent" />
              {/* Liquid-glass caption bar: refracts the image's bottom edge
                  through the vendored Snell's-law primitive. */}
              <div className="absolute inset-x-0 bottom-0">
                <LiquidGlass
                  radius={0}
                  bevelDepth={8}
                  scale={14}
                  aberration={1}
                  frost={0.8}
                  tint={0.06}
                  className="pointer-events-none absolute inset-0 bg-background/60"
                  aria-hidden
                />
                <p className="relative px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                  SMAP · Earth observation · telemetry watch
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14, ease: "easeOut" }}
          className="mt-12 space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <ReferenceStrip loading={isLoading} />
        </motion.div>
      </div>
    </section>
  );
}
