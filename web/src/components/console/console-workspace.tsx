"use client";

/**
 * PART IV alternative entry — the mission console.
 *
 * A dedicated, OpenMCT-style workspace for analysis, layered over the same
 * route as `#console`. The narrative page stays the newcomer front door; the
 * console is the operator surface: status strip on top, channels on the left,
 * telemetry + detection in the center, inspector on the right.
 *
 * Research basis (docs/decisions/0011-console-workspace.md): NASA separates
 * mission-control tooling (OpenMCT, DSN Now) from public content pages; the
 * familiar three-pane telemetry layout is what operators already know from
 * OpenMCT / Grafana.
 */

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Database, PanelLeftOpen, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ChannelList } from "@/components/channels/channel-list";
import { ChannelDetail } from "@/components/channels/channel-detail";
import { ConsoleInspector } from "@/components/console/console-inspector";
import { cn } from "@/lib/utils";
import { useMissionStore } from "@/lib/store";
import { useChannels, useStatus } from "@/hooks/use-mission-data";

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="rounded border border-border bg-muted/40 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
      {children}
    </kbd>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="font-mono text-sm font-semibold tabular-nums">{value}</span>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </span>
  );
}

function StatusStrip({ onToggleList }: { onToggleList: () => void }) {
  const { data: status, isLoading } = useStatus();
  // Total telemetry rows across the fleet (train + test), from the shared
  // channels cache — the real "how much data are we watching" number.
  const { data: channels, dataUpdatedAt } = useChannels();
  const telemetrySteps =
    channels?.reduce((acc, ch) => acc + ch.trainSteps + ch.testSteps, 0) ?? null;
  // DSN-Now-style last-updated clock — the feed refreshes every few seconds,
  // so this quietly proves the console is live.
  const updatedLabel =
    dataUpdatedAt > 0
      ? `updated ${new Date(dataUpdatedAt).toISOString().slice(11, 19)} UTC`
      : null;

  return (
    <div className="flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-muted/20 px-3 py-2 sm:px-4">
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 xl:hidden"
        onClick={onToggleList}
        aria-label="Toggle channel list"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
        Channels
      </Button>

      <p className="hidden items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground md:flex">
        {/* live dot — meaningful: the channels feed really is refetching */}
        <span
          aria-hidden
          className="h-1.5 w-1.5 rounded-full bg-success motion-safe:animate-pulse"
        />
        Mission console
      </p>

      {isLoading || !status ? (
        <span className="flex items-center gap-3" aria-hidden>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
        </span>
      ) : (
        <span
          className="flex flex-wrap items-center gap-x-4 gap-y-1"
          aria-label="Mission status summary"
        >
          <Stat label="channels" value={String(status.dataset.channels)} />
          <Stat label="labeled anomalies" value={String(status.dataset.labeledAnomalies)} />
          <Stat label="LSTM done" value={String(status.jobs.lstmDone)} />
          {status.jobs.lstmRunning + status.jobs.lstmQueued > 0 && (
            <Stat
              label="active"
              value={String(status.jobs.lstmRunning + status.jobs.lstmQueued)}
            />
          )}
          {telemetrySteps !== null && (
            <Stat
              label="telemetry steps"
              value={
                telemetrySteps >= 1000
                  ? `${(telemetrySteps / 1_000_000).toFixed(2)}M`
                  : telemetrySteps.toLocaleString()
              }
            />
          )}
        </span>
      )}

      <span className="ml-auto flex items-center gap-3">
        {updatedLabel && (
          <span
            className="hidden font-mono text-[10px] tabular-nums text-muted-foreground lg:block"
            aria-label={`Channel data last updated ${updatedLabel}`}
          >
            {updatedLabel}
          </span>
        )}
        <Badge
          variant="outline"
          className="gap-1.5 border-border bg-background px-2 py-0 font-mono text-[10px] text-muted-foreground"
        >
          <Database className="h-3 w-3" aria-hidden />
          real SMAP / MSL
        </Badge>
        <Kbd>Esc</Kbd>
      </span>
    </div>
  );
}

/**
 * Console footer — the IDE-style status bar that anchors the app frame:
 * keycap shortcuts on the left, data provenance on the right. Replaces the
 * "unfinished" empty edge below the panes.
 */
function ConsoleFooter() {
  return (
    <footer className="flex h-9 shrink-0 items-center gap-x-4 border-t border-border bg-muted/20 px-3 sm:px-4">
      <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
        <Kbd>Esc</Kbd>
        exit console
      </span>
      <span className="hidden shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
        <Kbd>/</Kbd>
        search channels
      </span>
      <span
        aria-hidden
        className="ml-auto hidden truncate font-mono text-[10px] tracking-wide text-muted-foreground md:block"
      >
        NASA SMAP · MSL telemetry — Telemanom expert labels
      </span>
      <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground md:ml-4">
        ASTRO console
      </span>
    </footer>
  );
}

export function ConsoleWorkspace() {
  const [listOpen, setListOpen] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const toggleConsole = useMissionStore((s) => s.toggleConsole);

  // Selecting a channel closes the drawer below xl so the charts take over
  // the screen (the selection is visible in the header chip either way).
  useEffect(() => {
    let prevId = useMissionStore.getState().selectedChannelId;
    return useMissionStore.subscribe((s) => {
      if (s.selectedChannelId && s.selectedChannelId !== prevId) {
        prevId = s.selectedChannelId;
        setListOpen(false);
      }
    });
  }, []);

  // Move focus into the workspace on mount so keyboard users land inside the
  // app frame, and Esc is a first-class exit (OpenMCT/Grafana convention).
  // "/" focuses the channel search, like every file/save dialog.
  useEffect(() => {
    workspaceRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggleConsole();
        return;
      }
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const t = e.target as HTMLElement | null;
        if (
          t &&
          (t.tagName === "INPUT" ||
            t.tagName === "TEXTAREA" ||
            t.tagName === "SELECT" ||
            t.isContentEditable)
        ) {
          return; // already typing somewhere
        }
        e.preventDefault();
        document.getElementById("channel-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleConsole]);

  return (
    <motion.div
      ref={workspaceRef}
      tabIndex={-1}
      role="region"
      aria-label="ASTRO mission console"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      <StatusStrip onToggleList={() => setListOpen((v) => !v)} />

      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        {/* Left — channels. Always visible from xl up; a toggleable drawer
            below so phones still reach the full list without a modal. While
            the drawer is open on mobile it takes over the pane (flex-1) and
            the center pane steps aside, so the list scrolls inside the frame
            instead of running under the console footer. */}
        <aside
          aria-label="Channel list"
          className={cn(
            "relative min-h-0 flex-col xl:flex xl:w-[280px] xl:shrink-0 xl:border-r xl:border-border",
            listOpen ? "flex max-xl:flex-1" : "hidden",
          )}
        >
          <div className="scroll-slim min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 xl:p-3">
            <div className="mb-1 flex justify-end xl:hidden">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Close channel list"
                onClick={() => setListOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <ChannelList variant="console" />
          </div>
        </aside>

        {/* Center — telemetry, run panel, detection charts (reused verbatim
            from the Channel Explorer so both surfaces share one code path). */}
        <div
          role="region"
          aria-label="Channel analysis"
          className={cn(
            "scroll-slim relative min-h-0 flex-1 overflow-y-auto p-3 sm:p-4",
            listOpen && "max-xl:hidden",
          )}
        >
          <div className="mx-auto max-w-4xl space-y-4">
            <ChannelDetail stickyHeader />
            {/* Inspector moves into the flow below xl; same component, cached
                queries — zero extra requests. */}
            <div className="xl:hidden" aria-label="Channel inspector">
              <ConsoleInspector />
            </div>
          </div>
        </div>

        {/* Right — inspector (xl only). */}
        <aside
          aria-label="Channel inspector"
          className="scroll-slim relative hidden min-h-0 w-[340px] shrink-0 overflow-y-auto border-l border-border p-3 xl:block"
        >
          <ConsoleInspector />
        </aside>
      </div>

      <ConsoleFooter />
    </motion.div>
  );
}
