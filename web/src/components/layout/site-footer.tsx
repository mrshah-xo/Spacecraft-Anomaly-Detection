"use client";

import { useEffect, useState } from "react";

function MissionClock() {
  const [utc, setUtc] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => {
      setUtc(new Date().toISOString().slice(11, 19));
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <span className="font-mono text-xs tabular-nums text-muted-foreground">
      {utc ?? "--:--:--"} UTC
    </span>
  );
}

/*
 * Armstrong footer (DESIGN.md section 6): a hairline sheet edge with the
 * attribution line, the live UTC clock and the credit — nothing else.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] py-4 sm:flex-row sm:items-center sm:px-6">
        <p className="flex items-baseline gap-2 text-xs text-muted-foreground">
          <span className="font-display text-[13px] font-semibold text-foreground">
            Armstrong
          </span>
          <span aria-hidden className="text-border">
            |
          </span>
          Telemetry: NASA JPL SMAP + MSL (Telemanom dataset) — Hundman et al. 2018
        </p>
        <div className="flex items-center gap-4">
          <MissionClock />
          <span className="text-xs text-muted-foreground">mrshah-xo</span>
        </div>
      </div>
    </footer>
  );
}
