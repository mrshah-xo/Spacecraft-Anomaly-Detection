"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Armstrong numbered-chapter heading (DESIGN.md section 5).
 *
 * Every section of the page is a numbered drawing sheet, in the manner of
 * the Website Blueprint reference: an index eyebrow ("01 · DATASET") set in
 * Plex Mono, a Poppins headline, and an optional lede. The small crosshair
 * mark is the signature detail — it appears here and nowhere else.
 *
 * The index number carries the accent red; everything else stays neutral.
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
  /** Zero-padded chapter index, e.g. "01". Rendered in the accent red. */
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
        {/* Signature crosshair — used only in chapter headings. */}
        <svg
          aria-hidden
          viewBox="0 0 10 10"
          className="h-2.5 w-2.5 shrink-0 text-muted-foreground/70"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        >
          <path d="M5 0v10M0 5h10" />
        </svg>
        <span className="text-destructive">{index}</span>
        <span aria-hidden className="text-muted-foreground/60">
          &middot;
        </span>
        <span className="text-muted-foreground">{kicker}</span>
      </p>
      <h2
        id={id}
        className="mt-3 font-display text-xl font-semibold leading-snug tracking-[-0.01em] text-balance sm:text-2xl"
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
