"use client";

import React, { useRef, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Vendored from the Aceternity registry (@aceternity/magnetic-button-demo,
 * installed via `npx shadcn add` on 2026-12-02) and adapted for Direction A:
 * - `className` passthrough with tailwind-merge on both layers
 * - `showField` to disable the dashed "magnetic field" demo box (hero CTA)
 * - the field color is the token-true `--primary` instead of hardcoded blue
 * The spring physics (stiffness 150, damping 25, mass 0.1) are unchanged.
 */
export const MagneticButton = ({
  children,
  strength = 0.8,
  maxDistance = 100,
  showField = true,
  fieldColor = "var(--primary)",
  className,
  contentClassName,
}: {
  children: React.ReactNode;
  strength?: number;
  maxDistance?: number;
  /** Show the dashed hover field around the button (demo affordance). */
  showField?: boolean;
  /** CSS color for the hover field tint. */
  fieldColor?: string;
  className?: string;
  contentClassName?: string;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;

    const { width, height, left, top } = ref.current.getBoundingClientRect();
    const { clientX, clientY } = e;

    let x = (clientX - (left + width / 2)) * strength;
    let y = (clientY - (top + height / 2)) * strength;

    const distance = Math.hypot(x, y);
    if (distance > maxDistance) {
      const scale = maxDistance / distance;
      x *= scale;
      y *= scale;
    }

    setPosition({ x, y });
  };

  const handleMouseLeave = () => {
    setPosition({ x: 0, y: 0 });
  };

  const hasMoved = position.x !== 0 || position.y !== 0;
  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn(
        "cursor-pointer rounded-lg border border-dashed transition-colors duration-150",
        className,
      )}
      style={{
        borderColor: showField && hasMoved ? fieldColor : "transparent",
        backgroundColor:
          showField && hasMoved
            ? `color-mix(in srgb, ${fieldColor} 18%, transparent)`
            : "transparent",
      }}
    >
      <motion.div
        ref={ref}
        animate={{ x: position.x, y: position.y }}
        transition={{ type: "spring", stiffness: 150, damping: 25, mass: 0.1 }}
        className={cn(contentClassName)}
      >
        {children}
      </motion.div>
    </div>
  );
};
