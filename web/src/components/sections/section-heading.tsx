"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared section header for the premium reskin (DESIGN.md section 12):
 * gradient hairline tick + mono kicker, large tracking-tight title,
 * optional lede. Used by every dashboard section so the page keeps one
 * consistent editorial rhythm.
 */
export function SectionHeading({
  id,
  kicker,
  title,
  description,
  className,
}: {
  /** id for the <h2>, so aria-labelledby targets keep working. */
  id?: string;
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
      <p className="flex items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-cyan-400">
        <span
          aria-hidden
          className="h-px w-7 shrink-0 bg-gradient-to-r from-cyan-400 to-transparent"
        />
        {kicker}
      </p>
      <h2
        id={id}
        className="mt-2.5 text-2xl font-bold tracking-tight text-balance sm:text-3xl"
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
