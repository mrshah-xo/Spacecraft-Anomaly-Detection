"use client";

import Image from "next/image";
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
 * ASTRO footer (DESIGN.md section 6): a hairline sheet edge on a muted
 * surface with the wordmark, the attribution line, the live UTC clock and
 * the credit — nothing else. mt-auto keeps it pinned to the viewport edge
 * on short pages and pushed down naturally on long ones.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-muted/50">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] py-5 sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="relative block h-4 w-[52px]">
            <Image
              src="/astro-logo-black.png"
              alt=""
              fill
              sizes="52px"
              className="object-contain object-left dark:hidden"
            />
            <Image
              src="/astro-logo-white.png"
              alt=""
              fill
              sizes="52px"
              className="hidden object-contain object-left dark:block"
            />
          </span>
          <span aria-hidden className="hidden text-border sm:inline">
            |
          </span>
          <p className="text-xs text-muted-foreground">
            Spacecraft anomaly detection — Telemetry: NASA JPL SMAP + MSL
            (Telemanom dataset), Hundman et al. 2018
          </p>
        </div>
        <div className="flex items-center gap-4">
          <MissionClock />
          <span className="text-xs text-muted-foreground">mrshah-xo</span>
        </div>
      </div>
    </footer>
  );
}
