"use client";

import { useEffect, useState } from "react";
import { Satellite } from "lucide-react";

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
      <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" />
      {utc ?? "--:--:--"} UTC
    </span>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-background/80 backdrop-blur-md">
      {/* Gradient hairline replaces the flat border (premium reskin, DESIGN.md
          section 12): teal core warming to amber, fading at both ends. */}
      <div aria-hidden className="hairline-gradient w-full" />
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-4 sm:flex-row sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Satellite className="h-3.5 w-3.5 text-cyan-400/80" aria-hidden />
          Telemetry: NASA JPL SMAP + MSL (Telemanom dataset) — Hundman et al. 2018
        </p>
        <div className="flex items-center gap-4">
          <MissionClock />
          <span className="text-xs text-muted-foreground">Built with Next.js 16</span>
        </div>
      </div>
    </footer>
  );
}
