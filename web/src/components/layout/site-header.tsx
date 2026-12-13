"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTheme } from "next-themes";
import { ArrowLeft, LayoutDashboard, Menu, Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useStatus } from "@/hooks/use-mission-data";
import { useMissionStore } from "@/lib/store";

/*
 * ASTRO header (DESIGN.md section 6): a 64px flat navbar on a hairline —
 * the ASTRO wordmark (black artwork on light, white artwork on dark),
 * seven in-page links, one primary button. No glass, no glow; the pipeline
 * pill is real pipeline state and stays. Below lg the nav collapses into a
 * Sheet behind a hamburger (phones otherwise have no way to reach sections).
 *
 * Console mode swaps the narrative anchors for an app frame: section links
 * hide, the primary CTA becomes the exit, and the mobile Sheet lists the
 * console actions instead of page sections.
 */

const NAV_ITEMS = [
  { href: "#overview", label: "Overview" },
  { href: "#channels", label: "Channels" },
  { href: "#method", label: "Method" },
  { href: "#results", label: "Results" },
  { href: "#alerts", label: "Alerts" },
  { href: "#explorer", label: "Explorer" },
  { href: "#guide", label: "Guide" },
];

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle color theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* icon driven by the theme class to avoid mounted-state hydration juggling */}
      <Sun className="hidden dark:block" aria-hidden />
      <Moon className="dark:hidden" aria-hidden />
    </Button>
  );
}

function PipelinePill() {
  const { data: status, isLoading } = useStatus();

  if (isLoading || !status) {
    return (
      <div
        className="hidden h-7 items-center gap-2 whitespace-nowrap rounded-full border border-border px-3 text-[11px] text-muted-foreground lg:flex"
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
      className="hidden h-7 items-center gap-2 whitespace-nowrap rounded-full border border-border bg-muted/40 px-3 text-[11px] font-medium text-muted-foreground lg:flex"
      title={`LSTM pipeline: ${lstmDone} done, ${lstmQueued} queued, ${lstmRunning} running`}
    >
      {/* amber = work in progress; red stays reserved for errors, muted = idle */}
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          busy ? "bg-amber-500 motion-safe:animate-pulse" : "bg-muted-foreground/50"
        }`}
      />
      <span className="font-mono tabular-nums">LSTM {label}</span>
    </div>
  );
}

function MobileNav({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const consoleOpen = useMissionStore((s) => s.consoleOpen);
  const toggleConsole = useMissionStore((s) => s.toggleConsole);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle className="text-base">Navigation</SheetTitle>
          <SheetDescription>
            {consoleOpen ? "Console actions" : "Jump to a section"}
          </SheetDescription>
        </SheetHeader>
        <nav aria-label="Site sections" className="flex flex-col gap-1 p-4 pt-0">
          {consoleOpen ? (
            <Button
              variant="outline"
              className="justify-start"
              onClick={() => {
                toggleConsole();
                onOpenChange(false);
              }}
            >
              <ArrowLeft aria-hidden />
              Exit console
            </Button>
          ) : (
            <>
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onOpenChange(false)}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.label}
                </Link>
              ))}
              <Button
                variant="outline"
                className="mt-3 justify-start"
                onClick={() => {
                  toggleConsole();
                  onOpenChange(false);
                }}
              >
                <LayoutDashboard aria-hidden />
                Open console
              </Button>
            </>
          )}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const consoleOpen = useMissionStore((s) => s.consoleOpen);
  const toggleConsole = useMissionStore((s) => s.toggleConsole);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      {/* First focusable element on the page: keyboard users can jump past
          the seven-link nav straight to the content. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6">
        <Link
          href="#overview"
          className="flex min-w-0 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={consoleOpen ? "ASTRO — exit console to overview" : "ASTRO — back to overview"}
        >
          {/* Brand wordmark: black artwork on the light canvas, white
              artwork on Deep Space. Pure logo swap — same box both themes. */}
          <span className="relative block h-6 w-[78px] sm:h-7 sm:w-[91px]">
            <Image
              src="/astro-logo-black.png"
              alt=""
              fill
              sizes="91px"
              className="object-contain object-left dark:hidden"
              priority
            />
            <Image
              src="/astro-logo-white.png"
              alt=""
              fill
              sizes="91px"
              className="hidden object-contain object-left dark:block"
              priority
            />
          </span>
          <span className="sr-only">ASTRO</span>
        </Link>

        {!consoleOpen && (
          <nav aria-label="Sections" className="ml-4 hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-md px-3 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="ml-auto flex items-center gap-2">
          <p className="hidden font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground xl:block">
            Real NASA telemetry
          </p>
          <PipelinePill />
          <ThemeToggle />
          {consoleOpen ? (
            <Button variant="outline" onClick={toggleConsole}>
              <ArrowLeft aria-hidden />
              Exit console
            </Button>
          ) : (
            <>
              <Button onClick={toggleConsole} title="Dedicated analysis workspace (adds #console to the URL)">
                <LayoutDashboard aria-hidden />
                Console
              </Button>
              <Button asChild variant="ghost" className="hidden sm:inline-flex">
                <a href="#alerts">Live alerts</a>
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu aria-hidden />
          </Button>
        </div>
      </div>
      <MobileNav open={menuOpen} onOpenChange={setMenuOpen} />
    </header>
  );
}
