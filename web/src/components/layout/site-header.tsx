"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { Satellite, Sun, Moon, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { useStatus } from "@/hooks/use-mission-data";

const NAV_ITEMS = [
  { href: "#overview", label: "Overview" },
  { href: "#guide", label: "Guide" },
  { href: "#explorer", label: "Explorer" },
  { href: "#alerts", label: "Alerts" },
  { href: "#channels", label: "Channels" },
  { href: "#results", label: "Results" },
  { href: "#method", label: "Method" },
  { href: "#design", label: "Design" },
  { href: "#readme", label: "README" },
];

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-9 w-9"
      aria-label="Toggle color theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* icon driven by the theme class to avoid mounted-state hydration juggling */}
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden />
      <Moon className="h-4 w-4 dark:hidden" aria-hidden />
    </Button>
  );
}

function PipelinePill() {
  const { data: status, isLoading } = useStatus();

  if (isLoading || !status) {
    return (
      <div
        className="hidden h-7 items-center gap-2 whitespace-nowrap rounded-full border border-border px-3 text-[11px] text-muted-foreground sm:flex"
        aria-hidden
      >
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
        SYNCING&hellip;
      </div>
    );
  }

  const { lstmDone, lstmQueued, lstmRunning } = status.jobs;
  const busy = lstmRunning + lstmQueued > 0;
  const label = busy
    ? `${lstmDone} done · ${lstmRunning} running · ${lstmQueued} queued`
    : `${lstmDone} done`;

  return (
    <div
      className="hidden h-7 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-muted/40 px-3 text-[11px] font-medium text-muted-foreground xl:flex"
      title={`LSTM pipeline: ${lstmDone} done, ${lstmQueued} queued, ${lstmRunning} running`}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span
          className={`relative inline-flex h-1.5 w-1.5 rounded-full ${busy ? "bg-cyan-400" : "bg-emerald-500/80"}`}
        />
      </span>
      <span className="font-mono tabular-nums">LSTM {label}</span>
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border">
      {/* Real liquid glass replaces the generic backdrop-blur bar (DESIGN.md
          section 11 revision). Refraction bends only what scrolls behind the
          bar; text above it stays crisp. Fallbacks are handled by the
          primitive: frosted glass without url() backdrop-filter support, an
          opaque surface under prefers-reduced-transparency. */}
      <LiquidGlass
        radius={0}
        bevelDepth={10}
        scale={22}
        aberration={1.5}
        frost={1.0}
        tint={0.06}
        className="pointer-events-none absolute inset-0 bg-background/75"
        aria-hidden
      />
      <div className="relative mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <Link
          href="#overview"
          className="flex min-w-0 items-center gap-2.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Spacecraft Anomaly Detection — back to overview"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cyan-500/30 bg-cyan-500/10">
            <Satellite className="h-4 w-4 text-cyan-400" aria-hidden />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13px] font-semibold tracking-tight">
              Spacecraft Anomaly Detection
            </span>
            <span className="hidden truncate font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground sm:block">
              Mission Control
            </span>
          </span>
        </Link>

        <nav aria-label="Sections" className="ml-2 hidden items-center gap-0.5 lg:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative rounded-md px-1.5 py-1.5 text-sm text-muted-foreground transition-colors after:absolute after:inset-x-2 after:bottom-0.5 after:h-px after:bg-gradient-to-r after:from-cyan-400/80 after:to-transparent after:opacity-0 after:transition-opacity hover:bg-accent hover:text-foreground hover:after:opacity-100"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Badge
            variant="outline"
            className="hidden border-cyan-500/40 bg-cyan-500/10 font-mono text-[10px] uppercase tracking-wider text-cyan-400 xl:flex xl:items-center xl:gap-1.5 h-7 whitespace-nowrap"
          >
            <Radio className="h-3 w-3" aria-hidden />
            REAL NASA TELEMETRY
          </Badge>
          <PipelinePill />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
