"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useStatus } from "@/hooks/use-mission-data";

/*
 * Armstrong header (DESIGN.md section 6): quiet chrome on a hairline —
 * reticle mark, wordmark, five in-page links, one button. No glass, no
 * gradient underline; the pipeline pill is real pipeline state and stays.
 */

const NAV_ITEMS = [
  { href: "#overview", label: "Dataset" },
  { href: "#method", label: "Method" },
  { href: "#results", label: "Results" },
  { href: "#explorer", label: "Explorer" },
  { href: "#guide", label: "Guide" },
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
        Syncing&hellip;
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
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          busy ? "bg-destructive" : "bg-muted-foreground/50"
        }`}
      />
      <span className="font-mono tabular-nums">LSTM {label}</span>
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <Link
          href="#overview"
          className="flex min-w-0 items-center gap-2.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Armstrong — back to dataset"
        >
          {/* Reticle mark: the crosshair signature with a red center lamp. */}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-foreground/25">
            <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-display text-[15px] font-semibold tracking-[-0.01em]">
              Armstrong
            </span>
            <span className="hidden truncate font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground sm:block">
              Anomaly console
            </span>
          </span>
        </Link>

        <nav aria-label="Sections" className="ml-3 hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <p className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground xl:block">
            Real NASA telemetry
          </p>
          <PipelinePill />
          <ThemeToggle />
          <Button size="sm" className="h-9" asChild>
            <a href="#alerts">Live alerts</a>
          </Button>
        </div>
      </div>
    </header>
  );
}
