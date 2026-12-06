"use client";

import { motion } from "framer-motion";
import { ArrowDownRight } from "lucide-react";

/**
 * ASTRO hero (DESIGN.md section 10) — flat Deep Space. The brand package
 * sets the style flags: glass false, glow false, gradient hero false. So
 * the scene is a #181616 sheet with a plotting lattice, a quiet deterministic
 * starfield, one dashed orbital ring (the logo's orbit, quoted as a hairline)
 * and a single alert-card illustration using real dataset vocabulary.
 *
 * Type is Space Grotesk 600 with the package's negative tracking; the only
 * hue beyond the neutrals is the Sky Blue button and the danger accent on
 * the illustrative alert card. Decorative layers are aria-hidden and
 * pointer-inert, and nothing here decorates telemetry — chrome only.
 */

/* Deterministic starfield: a module-level seeded PRNG so the server and the
   client render the identical star list (no hydration mismatch). */
function seededStars(count: number, seed: number) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: rnd() * 100,
    top: rnd() * 62,
    size: rnd() > 0.94 ? 3 : rnd() > 0.62 ? 2 : 1,
    opacity: 0.12 + rnd() * 0.6,
    twinkle: rnd() > 0.86,
    delay: Math.round(rnd() * 40) / 10,
  }));
}

const STARS = seededStars(90, 20261202);

export function Hero() {
  return (
    <section
      aria-label="ASTRO — spacecraft anomaly detection"
      className="relative min-h-[86svh] overflow-hidden bg-[#181616]"
    >
      {/* Plotting lattice, fading out before mid-scene. */}
      <div aria-hidden className="plot-grid pointer-events-none absolute inset-0" />

      {/* Starfield, masked so it dissolves before the content band. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          maskImage: "linear-gradient(to bottom, black 55%, transparent 82%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 82%)",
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

      {/* One dashed orbital ring — the logo's orbit as a flat hairline. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-48 top-[6%] h-[560px] w-[560px] rounded-full border border-dashed border-white/[0.12]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 top-[20%] h-[360px] w-[360px] rounded-full border border-dashed border-white/[0.07]"
      />

      {/* The alert card, flat per the package spec: hairline border, 4px
          danger bar, tinted surface. A brand illustration — decorative. */}
      <div aria-hidden className="pointer-events-none absolute right-[6%] top-[18%] hidden w-[252px] lg:block">
        <div className="border-l-4 border-destructive border-y border-r border-y-[#3a3a3a] border-r-[#3a3a3a] rounded-md bg-[#f4433614] px-4 py-3">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-destructive">
            Anomaly detected
          </p>
          <p className="mt-1.5 font-mono text-[11px] leading-snug text-white/70">
            Channel P-2 &middot; SMAP
            <br />
            Status: anomalous
          </p>
        </div>
        {/* Leader line running down-left to the node. */}
        <div className="relative h-24 w-px">
          <div className="absolute left-0 top-0 h-24 w-px origin-top-left -rotate-[38deg] bg-destructive/40" />
          <span className="absolute left-[52px] top-[74px] h-1.5 w-1.5 rounded-full bg-destructive" />
        </div>
      </div>

      {/* Content: kicker, headline, subhead, actions, spec strip. */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col px-4 pb-24 pt-20 sm:px-6 sm:pt-24 lg:min-h-[86svh] lg:justify-center lg:pb-28">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="max-w-3xl"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
            Spacecraft anomaly detection &mdash; NASA SMAP &middot; MSL
          </p>

          <h1 className="mt-5 text-balance font-display text-[2.3rem] font-semibold leading-[1.08] tracking-[-0.02em] text-white sm:text-5xl lg:text-[3.6rem]">
            Detect spacecraft anomalies before they become critical.
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-relaxed text-white/65 md:text-[15px]">
            ASTRO predicts normal telemetry with per-channel LSTMs that learn
            what normal looks like, then flags the moments reality stops
            matching. Every detection is scored against expert labels &mdash;
            monitored, not diagnosed.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#channels"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[background-color,transform] duration-150 ease-out hover:bg-[#3a7bc8] active:scale-[0.97]"
            >
              Run an analysis
              <ArrowDownRight className="h-4 w-4" aria-hidden />
            </a>
            <a
              href="#method"
              className="inline-flex items-center rounded-md border border-white/20 px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/40 hover:text-white"
            >
              Read the method
            </a>
          </div>

          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">
            Monitored, not diagnosed &mdash; thresholds picked without labels
          </p>
          <a
            href="#guide"
            className="mt-2 inline-block text-xs text-white/50 transition-colors hover:text-white"
          >
            New here? Start with the newcomer guide
          </a>
        </motion.div>

        {/* Spec strip: three flat facts, hairline-separated, mono. */}
        <motion.dl
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut", delay: 0.12 }}
          className="mt-14 grid max-w-2xl grid-cols-3 divide-x divide-white/10 border-y border-white/10"
        >
          {[
            { term: "Missions", value: "SMAP + MSL" },
            { term: "Detector", value: "LSTM + z-score baseline" },
            { term: "Benchmark", value: "Telemanom (Hundman 2018)" },
          ].map((item) => (
            <div key={item.term} className="px-4 py-3 first:pl-0">
              <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">
                {item.term}
              </dt>
              <dd className="mt-1 font-display text-sm font-semibold tracking-[-0.01em] text-white/90 sm:text-[15px]">
                {item.value}
              </dd>
            </div>
          ))}
        </motion.dl>
      </div>
    </section>
  );
}
