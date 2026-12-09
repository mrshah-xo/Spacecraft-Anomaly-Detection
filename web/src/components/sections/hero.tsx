"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import GradientASCII from "@/components/reactbits/GradientASCII";

/**
 * ASTRO hero — "orbital dawn" rendered as living signal. A deep-space base
 * ramp sits under a GradientASCII light field (React Bits, horizon shape):
 * a glowing terminator arch with an icy sky above it, drawn entirely from
 * monospace glyphs that flicker, drift, and scramble under the cursor —
 * telemetry decoded in real time. The canvas paints only light (dark areas
 * stay transparent), so it composites over the base; a soft central scrim
 * keeps the white headline readable over the brightest sky. The scene is
 * theme-independent like before, and two blend strips weld it to the page:
 * the top melts into the header canvas in dark mode, the bottom fades into
 * whatever background is active.
 *
 * The ASCII field listens for pointer/click events on window, so it stays
 * pointer-inert here — hovering the hero still scrambles glyphs without
 * ever blocking the CTAs. Content is centered and staggered on entry. The
 * frosted glass pill carries three real numbers from the committed
 * full-sweep results (results/summary.json: 81 channels, 162 runs, pooled
 * event recall) — real data, not decoration; tooltips carry the exact
 * pooled counts. The starfield uses a module-level seeded PRNG so server
 * and client render the identical star list (no hydration mismatch) and is
 * masked to the dark upper half. Every decorative layer is aria-hidden and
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

/* Deep-space base the ASCII field renders over. The canvas only paints
   light — dark areas stay transparent — so this ramp provides the night
   side of the planet and the dark sky band at the top. */
const SCENE_BASE = [
  "radial-gradient(120% 90% at 50% 0%, rgba(3, 7, 20, 0.55) 0%, rgba(3, 7, 20, 0) 55%)",
  "linear-gradient(180deg, #030711 0%, #071022 34%, #0a1633 64%, #10214f 100%)",
].join(", ");

/* Soft central scrim so the white headline keeps its contrast over the
   brightest part of the ASCII sky (the glow concentrates top-center). */
const SCENE_SCRIM =
  "radial-gradient(88% 64% at 50% 42%, rgba(2, 6, 20, 0.5) 0%, rgba(2, 6, 20, 0.16) 52%, rgba(2, 6, 20, 0) 78%)";

/* The ASCII atlas font — the site's declared mono for telemetry contexts. */
const ASCII_FONT =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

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
      {/* The scene: deep-space base + GradientASCII horizon field + scrim.
          All decorative layers stay aria-hidden and pointer-inert; the
          ASCII canvas reacts to the cursor via window-level listeners. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0" style={{ background: SCENE_BASE }} />
        <div className="absolute inset-0">
          <GradientASCII
            shape="horizon"
            cellSize={18}
            density={0.8}
            glyphOpacity={0.85}
            gradientOpacity={0.9}
            glow={0.3}
            flicker={0.28}
            softness={0.62}
            flow={0.55}
            speed={0.9}
            grain={0.07}
            variation={3}
            clickEffect="wave"
            fontFamily={ASCII_FONT}
          />
        </div>
        <div className="absolute inset-0" style={{ background: SCENE_SCRIM }} />
      </div>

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
        className="pointer-events-none absolute left-[5%] top-[34%] hidden items-center gap-2 rounded-full border border-white/25 bg-[#0b1e4b]/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/85 backdrop-blur-md lg:flex"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
        LSTM &middot; seq_len 128
      </motion.div>
      <motion.div
        aria-hidden
        animate={reduceMotion ? undefined : { y: [0, 7, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 1.2 }}
        className="pointer-events-none absolute right-[5%] top-[46%] hidden items-center gap-2 rounded-full border border-white/25 bg-[#0b1e4b]/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/85 backdrop-blur-md lg:flex"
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
          className="flex items-center gap-2.5 rounded-full border border-white/25 bg-[#0b1e4b]/40 py-1 pl-1.5 pr-4 text-xs text-sky-100 backdrop-blur-md outline-none transition-colors hover:border-white/40 hover:bg-[#0b1e4b]/55 focus-visible:ring-2 focus-visible:ring-white/70"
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
            className="h-11 rounded-full border-white/30 bg-[#0b1e4b]/35 px-6 text-sm font-medium text-white shadow-none backdrop-blur-md hover:border-white/50 hover:bg-[#0b1e4b]/55 hover:text-white dark:bg-[#0b1e4b]/35 dark:hover:bg-[#0b1e4b]/55"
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
