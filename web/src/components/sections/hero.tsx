"use client";

import { motion } from "framer-motion";
import { ArrowDownRight } from "lucide-react";

/**
 * Armstrong hero (DESIGN.md section 10) — a direct transposition of the
 * brand banner: a black drawing sheet with a deterministic starfield, a
 * plotting lattice, center crosshair registration lines, dashed orbital
 * rings, and the red "ANOMALY DETECTED" callout with its leader line and
 * node dot. Display type is Poppins Light Italic — the banner's face.
 *
 * Palette discipline: the only hue on the sheet is the banner red
 * (--destructive), and it appears exactly twice — the callout and its node.
 * Everything else is ink-alpha on near-black. The scene is theme-independent
 * (space is always dark); every section below keeps the theme surfaces.
 * Decorative layers are aria-hidden and pointer-inert, and nothing here
 * decorates telemetry — chrome only.
 */

/* Deterministic starfield: a module-level seeded PRNG so the server and the
   client render the identical star list (no hydration mismatch). Stars are
   confined to the sky band above the watermark. */
function seededStars(count: number, seed: number) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    left: rnd() * 100,
    top: rnd() * 58,
    size: rnd() > 0.94 ? 3 : rnd() > 0.62 ? 2 : 1,
    opacity: 0.14 + rnd() * 0.7,
    twinkle: rnd() > 0.84,
    delay: Math.round(rnd() * 40) / 10,
  }));
}

const STARS = seededStars(120, 19690720);

export function Hero() {
  return (
    <section
      aria-label="Armstrong — mission hero"
      className="relative min-h-[88svh] overflow-hidden"
      style={{
        backgroundImage:
          "linear-gradient(to bottom, #050506 0%, #070708 58%, #0a0a0b 100%)",
      }}
    >
      {/* Drafting lattice, fading out before mid-scene. */}
      <div aria-hidden className="plot-grid pointer-events-none absolute inset-0" />

      {/* Starfield, masked so it dissolves before the watermark band. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          maskImage: "linear-gradient(to bottom, black 52%, transparent 80%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 52%, transparent 80%)",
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

      {/* Crosshair registration: the drawing sheet's center lines. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/[0.05]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-0 top-[38%] h-px w-full bg-white/[0.05]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[38%] h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20"
      />

      {/* Dashed orbital rings, right of the crosshair center. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-[4%] h-[560px] w-[560px] rounded-full border border-dashed border-white/[0.13]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-10 top-[14%] h-[380px] w-[380px] rounded-full border border-dashed border-white/[0.08]"
      />

      {/* The banner callout: red alert box, leader line, node dot. A brand
          illustration of the alert card — decorative, aria-hidden. */}
      <div aria-hidden className="pointer-events-none absolute right-[7%] top-[16%] hidden w-[248px] md:block">
        <div className="border border-destructive/70 bg-[#0a0a0b]/85 px-3.5 py-2.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-destructive">
            Anomaly detected
          </p>
          <p className="mt-1.5 font-mono text-[11px] leading-snug text-white/70">
            Channel P-2 &middot; SMAP
            <br />
            Status: anomalous
          </p>
        </div>
        {/* Leader line running down-left to the node, as on the banner. */}
        <div className="relative h-24 w-px">
          <div className="absolute left-0 top-0 h-24 w-px origin-top-left -rotate-[38deg] bg-destructive/40" />
          <span className="absolute left-[52px] top-[74px] h-1.5 w-1.5 rounded-full bg-destructive" />
        </div>
      </div>

      {/* Giant watermark bleeding off the bottom edge — the banner's italic
          display voice, Poppins Light Italic. */}
      <p
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-[32%] select-none text-center font-display text-[19vw] font-light italic leading-none tracking-[-0.03em] text-white/[0.05]"
      >
        Armstrong
      </p>

      {/* Content: asymmetric split — display lines on the left, proof and
          actions beneath; the scene owns the right. */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col px-4 pb-32 pt-24 sm:px-6 sm:pt-28 lg:min-h-[88svh] lg:justify-center lg:pb-40">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="max-w-3xl"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/60">
            Spacecraft anomaly detection &mdash; NASA SMAP &middot; MSL
          </p>

          <h1 className="mt-5 text-balance font-display text-[2.6rem] font-light italic leading-[1.1] tracking-[-0.02em] text-white sm:text-6xl lg:text-[4.2rem]">
            Watch the spacecraft.
            <span className="block text-white/90">Catch the anomaly.</span>
          </h1>

          <p className="mt-6 max-w-xl text-sm leading-relaxed text-white/65 md:text-[15px]">
            Armstrong streams real telemetry through per-channel LSTMs that learn
            what normal looks like, then flag the moments reality stops matching.
            Every event is scored against expert labels &mdash; no hand-tuned
            thresholds, no noise.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#explorer"
              className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-medium text-[#0a0a0b] transition-transform duration-150 ease-out hover:bg-white/90 active:scale-[0.97]"
            >
              Open the explorer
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
      </div>
    </section>
  );
}
