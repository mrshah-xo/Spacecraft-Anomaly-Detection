"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * ASTRO numbered-chapter heading (DESIGN.md section 5).
 *
 * Every section of the page is a numbered chapter inside a named part
 * (MISSION, DATA, DETECTION, TOOLS, HANDBOOK). The eyebrow carries the
 * chapter index in Sky Blue, the headline is set in Space Grotesk, and
 * the small four-point star is the signature detail — it echoes the
 * orbit-star favicon and appears here and nowhere else.
 */
export function SectionHeading({
  id,
  index,
  kicker,
  title,
  description,
  className,
}: {
  /** id for the <h2>, so aria-labelledby targets keep working. */
  id?: string;
  /** Zero-padded chapter index, e.g. "01". Rendered in Sky Blue. */
  index: string;
  /** Category word, e.g. "Dataset". Rendered uppercase mono. */
  kicker: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn("max-w-2xl", className)}
    >
      <p className="flex items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em]">
        {/* Signature four-point star — used only in chapter headings. */}
        <svg
          aria-hidden
          viewBox="0 0 10 10"
          className="h-2.5 w-2.5 shrink-0 text-muted-foreground/70"
          fill="currentColor"
          stroke="none"
        >
          <path d="M5 0 6.1 3.9 10 5 6.1 6.1 5 10 3.9 6.1 0 5 3.9 3.9Z" />
        </svg>
        <span className="text-primary">{index}</span>
        <span aria-hidden className="text-muted-foreground/60">
          &middot;
        </span>
        <span className="text-muted-foreground">{kicker}</span>
      </p>
      <h2
        id={id}
        className="mt-3 font-display text-xl font-semibold leading-snug tracking-[-0.02em] text-balance sm:text-2xl"
      >
        {title}
      </h2>
      {description ? (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          {description}
        </p>
      ) : null}
    </motion.div>
  );
}

/**
 * Part divider — the categorization spine of the page (DESIGN.md section 5).
 * A hairline row between chapter groups: "PART II · DATA — Telemetry
 * channels". Chrome only; never decorates telemetry.
 */
export function PartDivider({
  part,
  label,
  className,
}: {
  /** Zero-padded part index, e.g. "II". */
  part: string;
  /** Part name, e.g. "Data". Rendered uppercase mono. */
  label: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="presentation"
      className={cn(
        "flex items-center gap-4 border-t border-border pt-4",
        className,
      )}
    >
      <p className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        <span className="text-primary">{part}</span>
        <span aria-hidden className="text-muted-foreground/60">
          &middot;
        </span>
        <span>{label}</span>
      </p>
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  );
}
