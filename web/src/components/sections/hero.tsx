"use client";

import { motion } from "framer-motion";
import { Orbit } from "lucide-react";
import { MagneticButton } from "@/components/ui/magnetic-button";

/**
 * Horizon hero (DESIGN.md section 13) — rebuilt at user direction to match
 * the Aceternity "planet horizon" reference: a near-black space scene with
 * a starfield, a faint console lattice, and an amber atmosphere arc glowing
 * over a dark planet body, closed by a giant watermark that bleeds off the
 * bottom edge.
 *
 * Palette discipline: the glow is alpha tints of the Direction A amber token
 * #d9a03f and the canvas lands on the dark token #0b131e — no new hues.
 * The scene is theme-independent (space is always dark); every section below
 * keeps the theme surfaces. Decorative layers are aria-hidden and
 * pointer-inert, and nothing here decorates telemetry — chrome only.
 */

/* Deterministic starfield: a module-level seeded PRNG so the server and the
   client render the identical star list (no hydration mismatch). Stars are
   confined to the sky band; the planet body below stays dark. */
function seededStars(count: number, seed: number) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: rnd() * 100,
    top: rnd() * 64,
    size: rnd() > 0.94 ? 3 : rnd() > 0.62 ? 2 : 1,
    opacity: 0.14 + rnd() * 0.7,
    twinkle: rnd() > 0.84,
    delay: Math.round(rnd() * 40) / 10,
  }));
}

const STARS = seededStars(130, 20261202);

export function Hero() {
  return (
    <section
      aria-label="Mission hero"
      className="hero-space relative min-h-[94svh] overflow-hidden -mt-14"
    >
      {/* Faint console lattice, fading out before mid-scene. */}
      <div aria-hidden className="horizon-grid pointer-events-none absolute inset-0" />

      {/* Starfield, masked so it dissolves into the atmosphere band. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          maskImage: "linear-gradient(to bottom, black 55%, transparent 84%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 84%)",
        }}
      >
        {STARS.map((star) => (
          <span
            key={star.id}
            className={
              star.twinkle
                ? "star-twinkle absolute rounded-full bg-white"
                : "absolute rounded-full bg-white"
            }
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: star.size,
              height: star.size,
              opacity: star.opacity,
              animationDelay: `${star.delay}s`,
            }}
          />
        ))}
      </div>

      {/* Faint observation windows — an echo of the reference layout. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[6%] top-[9%] hidden h-24 w-24 border border-white/[0.06] bg-white/[0.015] md:block"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[26%] hidden h-11 w-11 -translate-x-[220px] bg-white/[0.03] shadow-[0_0_44px_rgba(217,160,63,0.10)] md:block"
      />

      {/* The horizon: atmosphere wash, planet body with a layered amber rim,
          and a hotspot where the light grazes the arc. A single huge circle
          whose top edge is the only visible part. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[52vh]">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(60% 66% at 50% 100%, rgba(217,160,63,0.15) 0%, rgba(217,160,63,0.06) 38%, transparent 72%)",
          }}
        />
        <div
          className="absolute left-1/2 top-[30%] h-[3600px] w-[3600px] -translate-x-1/2 rounded-full"
          style={{
            backgroundColor: "#04070b",
            boxShadow:
              "0 -1px 5px 0 rgba(255,226,180,0.62), 0 -3px 16px 1px rgba(233,178,92,0.42), 0 -12px 52px 6px rgba(217,160,63,0.24), 0 -40px 130px 22px rgba(217,160,63,0.12), 0 -100px 300px 70px rgba(217,160,63,0.06)",
          }}
        />
        <div className="absolute left-1/2 top-[30%] h-20 w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(50%_50%_at_50%_50%,rgba(255,214,150,0.20),transparent_72%)] blur-xl" />
      </div>

      {/* Giant watermark bleeding off the bottom edge, over the dark planet
          body like the reference. */}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-[30%] select-none text-center font-sans text-[21vw] font-bold leading-none tracking-[-0.05em] text-white/[0.06]"
      >
        ANOMALY
      </p>

      {/* Content: badge + display heading on the left, short paragraph and
          the amber-chip CTA on the right, as in the reference layout. */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pb-[36vh] pt-[8.5rem] sm:px-6 lg:flex-row lg:items-start lg:gap-14 lg:pb-[30vh]">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="min-w-0 flex-1"
        >
          <div className="inline-flex max-w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/[0.12] bg-white/[0.05] px-3.5 py-2 backdrop-blur-sm">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/85">
              NASA SMAP · MSL
            </span>
            <span aria-hidden className="hidden h-3.5 w-px bg-white/20 sm:block" />
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/50">
              Per-channel LSTM anomaly detection
            </span>
          </div>

          <h1 className="mt-6 text-balance font-sans text-[2.6rem] font-bold leading-[1.05] tracking-[-0.03em] text-white sm:text-6xl lg:text-7xl">
            <span className="block">Watch the spacecraft.</span>
            <span className="block">Catch the anomaly.</span>
            <span className="block">Protect the mission.</span>
          </h1>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
          className="w-full max-w-md shrink-0 lg:pt-24"
        >
          <p className="text-sm leading-relaxed text-white/70 md:text-[15px]">
            One home for NASA&rsquo;s SMAP and MSL telemetry. Per-channel LSTMs learn what
            normal looks like, flag where reality stops matching, and score every event
            against expert labels. No hand-tuned thresholds. No noise. Just the anomalies
            that matter.
          </p>

          <div className="mt-6">
            <MagneticButton
              showField={false}
              strength={0.35}
              maxDistance={36}
              contentClassName="rounded-xl"
            >
              <a
                href="#explorer"
                className="flex w-fit items-center gap-2.5 rounded-xl border border-white/[0.15] bg-white/[0.06] py-2 pl-2 pr-5 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:border-white/30 hover:bg-white/[0.1]"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d9a03f] text-[#0b131e] shadow-[0_0_20px_-2px_rgba(217,160,63,0.85)]">
                  <Orbit className="h-4 w-4" aria-hidden />
                </span>
                Explore the mission
              </a>
            </MagneticButton>
          </div>

          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">
            Monitored, not diagnosed — thresholds picked without labels
          </p>
          <a
            href="#guide"
            className="mt-2 inline-block text-xs text-white/50 transition-colors hover:text-white"
          >
            New here? Start with the newcomer guide
          </a>
        </motion.div>
      </div>

      {/* Bottom frame hairline: echoes the console chrome at the scene edge. */}
      <div aria-hidden className="hairline-gradient absolute inset-x-0 bottom-0" />
    </section>
  );
}
