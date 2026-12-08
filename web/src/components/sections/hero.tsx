"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * ASTRO hero — "orbital dawn". A full-bleed vertical gradient sampled from
 * the brand reference: deep-space navy at the top, a royal-blue midband,
 * then a soft atmospheric fade to near-white at the bottom edge. Two
 * theme-adaptive blend strips weld the scene to the page canvas: the top
 * melts into the header background in dark mode, the bottom fades into
 * whatever canvas is active (near-invisible in light mode, a soft
 * light-to-dark dusk in dark mode).
 *
 * Content is centered and staggered on entry. The frosted glass pill
 * carries three real numbers from the committed full-sweep results
 * (results/summary.json: 81 channels, 162 runs, pooled event recall) —
 * real data, not decoration; tooltips carry the exact pooled counts. The
 * starfield uses a module-level seeded PRNG so server and client render
 * the identical star list (no hydration mismatch) and is masked to the
 * dark upper half. Every decorative layer is aria-hidden and
 * pointer-inert.
 */

/* Deterministic starfield: a module-level seeded PRNG so the server and
   the client render the identical star list (no hydration mismatch). */
function seededStars(count: number, seed: number) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: rnd() * 100,
    top: rnd() * 52,
    size: rnd() > 0.93 ? 2.5 : rnd() > 0.6 ? 1.5 : 1,
    opacity: 0.14 + rnd() * 0.5,
    twinkle: rnd() > 0.84,
    delay: Math.round(rnd() * 40) / 10,
  }));
}

const STARS = seededStars(84, 20261202);

/* The reference gradient: top vignette for depth, a horizon glow around
   the midband, a bright atmosphere at the base, and the vertical ramp
   navy -> royal blue -> sky -> near-white. */
const SCENE_GRADIENT = [
  "radial-gradient(120% 90% at 50% 0%, rgba(3, 7, 20, 0.55) 0%, rgba(3, 7, 20, 0) 55%)",
  "radial-gradient(72% 44% at 50% 56%, rgba(147, 197, 253, 0.38) 0%, rgba(147, 197, 253, 0) 62%)",
  "radial-gradient(90% 44% at 50% 100%, rgba(247, 250, 255, 0.92) 0%, rgba(247, 250, 255, 0) 58%)",
  "linear-gradient(180deg, #050a18 0%, #0a1633 16%, #0f2a61 34%, #1c4cc9 48%, #2e67e5 60%, #5588ee 70%, #8fb8f5 78%, #c8dffc 86%, #edf4fe 93%, #f7faff 100%)",
].join(", ");

/* Real numbers, pooled from the committed full-sweep results
   (results/summary.json — 81 baseline runs + 81 headline-seed LSTM runs;
   the sweep also re-trains the LSTM under seeds 7 and 2026). */
const STATS = [
  {
    label: "Channels",
    value: "81",
    title: "Every channel in the NASA SMAP + MSL telemetry corpus",
  },
  {
    label: "Runs",
    value: "162",
    title:
      "81 baseline z-score runs + 81 LSTM runs (headline seed; 2 extra seeds in results/)",
  },
  {
    label: "Recall",
    value: "30.5%",
    title: "Pooled baseline event recall: 32 true positives, 73 missed events",
  },
] as const;

export function Hero() {
  const reduceMotion = useReducedMotion();

  return (
    <section
      aria-label="ASTRO — spacecraft anomaly detection"
      className="relative overflow-hidden"
    >
      {/* The scene: reference gradient + glow layers. */}
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: SCENE_GRADIENT }} />

      {/* Dark-mode weld: melt the navy top into the warm header canvas. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 hidden h-24 bg-gradient-to-b from-background to-transparent dark:block"
      />

      {/* Starfield, masked to the dark upper half of the scene. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          maskImage: "linear-gradient(to bottom, black 0%, black 36%, transparent 58%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 36%, transparent 58%)",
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

      {/* Floating telemetry chips — dataset vocabulary, purely decorative. */}
      <motion.div
        aria-hidden
        animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[5%] top-[34%] hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/75 backdrop-blur-md lg:flex"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
        LSTM &middot; seq_len 128
      </motion.div>
      <motion.div
        aria-hidden
        animate={reduceMotion ? undefined : { y: [0, 7, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1.2 }}
        className="pointer-events-none absolute right-[5%] top-[46%] hidden items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/75 backdrop-blur-md lg:flex"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
        P-2 &middot; anomaly flagged
      </motion.div>

      {/* Content: badge, headline, subhead, actions, frosted stat pill. */}
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center px-4 pb-24 pt-20 text-center sm:px-6 sm:pt-24 lg:min-h-[92svh] lg:justify-center lg:pb-32">
        <motion.a
          href="#results"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 py-1 pl-1.5 pr-4 text-xs text-sky-100 backdrop-blur-md outline-none transition-colors hover:border-white/35 hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <span className="rounded-full bg-[#0b1e4b] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-100">
            New
          </span>
          Full sweep complete &mdash; 81 channels &times; 3 seeds
        </motion.a>

        <motion.h1
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut", delay: 0.08 }}
          className="mt-7 text-balance font-display text-5xl font-semibold leading-[1.06] tracking-[-0.03em] text-white sm:text-6xl lg:text-7xl"
        >
          <span className="block">Spacecraft anomalies,</span>
          <span className="block italic">found in the noise</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut", delay: 0.16 }}
          className="mt-6 max-w-xl text-balance text-sm leading-relaxed text-sky-100/85 md:text-base"
        >
          ASTRO learns what normal telemetry looks like for every SMAP and
          MSL channel with per-channel LSTMs, then flags the exact moments
          reality stops matching &mdash; every detection scored against
          expert labels.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut", delay: 0.24 }}
          className="mt-9 flex flex-wrap items-center justify-center gap-4"
        >
          <Button
            asChild
            className="h-11 rounded-full bg-white px-6 text-sm font-semibold text-[#0b1e4b] shadow-lg shadow-blue-950/25 hover:bg-sky-100 hover:text-[#0b1e4b]"
          >
            <a href="#channels">
              Run an analysis
              <ArrowDownRight aria-hidden />
            </a>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-11 rounded-full border-white/30 bg-white/10 px-6 text-sm font-medium text-white shadow-none backdrop-blur-md hover:border-white/50 hover:bg-white/20 hover:text-white dark:bg-white/10 dark:hover:bg-white/20"
          >
            <a href="#method">Read the method</a>
          </Button>
        </motion.div>

        {/* Frosted stat pill: three real numbers from the committed
            snapshot bundle, plus the honesty caption. */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: "easeOut", delay: 0.32 }}
          className="mt-12 w-full max-w-2xl overflow-hidden rounded-2xl border border-white/70 bg-white/80 shadow-2xl shadow-blue-950/25 backdrop-blur-xl"
        >
          <dl className="grid grid-cols-3 divide-x divide-slate-300/60">
            {STATS.map((stat) => (
              <div key={stat.label} title={stat.title} className="px-3 py-4 sm:px-8 sm:py-5">
                <dt className="font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-500 sm:text-[10px]">
                  {stat.label}
                </dt>
                <dd className="mt-1 font-display text-lg font-semibold tracking-[-0.01em] text-[#0b1e4b] sm:text-2xl">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-slate-300/60 bg-white/40 px-4 py-3 text-center font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-slate-500">
            Monitored, not diagnosed &mdash; thresholds picked without labels
          </p>
        </motion.div>
      </div>

      {/* Light-mode seam is invisible (hero base == canvas family); in
          dark mode this dusk strip eases the atmosphere into Deep Space. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background sm:h-32"
      />
    </section>
  );
}
