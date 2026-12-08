"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";

/*
 * Back-to-top affordance for the long one-page scroll. Appears only after
 * real scrolling, and jumps instantly (behavior "auto") — same rationale as
 * the html scroll-behavior rule: instant is the honest default and is
 * inherently prefers-reduced-motion friendly. z-40 sits below the sticky
 * header (z-50); print:hidden keeps it off paper.
 */
const SHOW_AFTER = 600;

export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > SHOW_AFTER);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: "auto" })}
      className={`fixed right-4 bottom-4 z-40 rounded-full border-border bg-background text-muted-foreground shadow-sm transition-opacity hover:text-foreground sm:right-6 sm:bottom-6 print:hidden ${
        visible ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <ArrowUp aria-hidden />
    </Button>
  );
}
