"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Radar, Search, Waves } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMissionStore } from "@/lib/store";
import { isRunActive, useChannels } from "@/hooks/use-mission-data";
import type { ChannelListItem, Spacecraft } from "@/lib/types";

type SpacecraftFilter = "all" | Spacecraft;
type AnomalyFilter = "all" | "point" | "contextual" | "none";

function SpacecraftBadge({ spacecraft }: { spacecraft: Spacecraft }) {
  return (
    <Badge
      variant="outline"
      className="border-border bg-muted/40 px-2 py-0 text-[10px] font-semibold text-muted-foreground"
    >
      {spacecraft}
    </Badge>
  );
}

function StatusDots({ channel }: { channel: ChannelListItem }) {
  const anyActive = channel.lstmRuns.some((r) => isRunActive(r.status));
  const anyDone = channel.lstmRuns.some((r) => r.status === "done");
  const anyError = channel.lstmRuns.some((r) => r.status === "error");

  /* Amber + pulse for "running" so it reads differently from the quiet grey
     "no runs yet"; red stays failure, green stays done. */
  const lstmClass = anyActive
    ? "bg-amber-500 motion-safe:animate-pulse"
    : anyDone
      ? "bg-success/80"
      : anyError
        ? "bg-destructive"
        : "bg-muted-foreground/50";

  const lstmText = anyActive
    ? "LSTM: running"
    : anyDone
      ? "LSTM: done"
      : anyError
        ? "LSTM: failed"
        : "LSTM: no runs yet";
  const baselineText = channel.baseline ? "baseline: done" : "baseline: none";

  return (
    <span className="flex items-center gap-2">
      {/* Dots stay decorative; each state is also carried as sr-only text so
          the list row is meaningful without the title tooltips. */}
      <span className="sr-only">{baselineText}</span>
      <span
        title={baselineText}
        aria-hidden
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          channel.baseline ? "bg-success/80" : "bg-muted-foreground/50",
        )}
      />
      <span className="sr-only">{lstmText}</span>
      <span title={lstmText} aria-hidden className={cn("h-1.5 w-1.5 rounded-full", lstmClass)} />
    </span>
  );
}

export function ChannelList({
  variant = "section",
}: {
  /** "section" fits the narrative page; "console" fills the console pane. */
  variant?: "section" | "console";
}) {
  const channelsQuery = useChannels();
  const [search, setSearch] = useState("");
  const [spacecraft, setSpacecraft] = useState<SpacecraftFilter>("all");
  const [anomalyType, setAnomalyType] = useState<AnomalyFilter>("all");
  const console_ = variant === "console";

  const channels = channelsQuery.data;
  const filtered = useMemo(() => {
    if (!channels) return [];
    const q = search.trim().toLowerCase();
    return channels
      .filter((ch) => (spacecraft === "all" ? true : ch.spacecraft === spacecraft))
      .filter((ch) => {
        if (anomalyType === "all") return true;
        if (anomalyType === "none") return ch.anomalies.length === 0;
        if (anomalyType === "point") return ch.pointCount > 0;
        return ch.contextualCount > 0;
      })
      .filter((ch) => (q ? ch.id.toLowerCase().includes(q) : true))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [channels, search, spacecraft, anomalyType]);

  return (
    <Card
      className={cn(
        "flex h-fit flex-col",
        console_ && "h-full border-none bg-transparent shadow-none",
      )}
    >
      <CardHeader className="gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Radar className="h-4 w-4 text-muted-foreground" aria-hidden />
          Channels
          {channels && (
            <span className="ml-auto font-mono text-xs font-normal tabular-nums text-muted-foreground">
              {filtered.length}/{channels.length}
            </span>
          )}
        </CardTitle>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search channel, e.g. P-1"
            aria-label="Search channels by id"
            className="h-10 pl-9"
            // The console's "/" shortcut jumps here by id (one list per view).
            id={console_ ? "channel-search" : undefined}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select value={spacecraft} onValueChange={(v) => setSpacecraft(v as SpacecraftFilter)}>
            <SelectTrigger aria-label="Filter by spacecraft" className="h-10">
              <SelectValue placeholder="Spacecraft" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All spacecraft</SelectItem>
              <SelectItem value="SMAP">SMAP</SelectItem>
              <SelectItem value="MSL">MSL</SelectItem>
            </SelectContent>
          </Select>
          <Select value={anomalyType} onValueChange={(v) => setAnomalyType(v as AnomalyFilter)}>
            <SelectTrigger aria-label="Filter by anomaly type" className="h-10">
              <SelectValue placeholder="Anomalies" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All channels</SelectItem>
              <SelectItem value="point">Point anomalies</SelectItem>
              <SelectItem value="contextual">Contextual</SelectItem>
              <SelectItem value="none">No anomalies</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className={cn("pt-0", console_ && "flex min-h-0 flex-1 flex-col")}>
        {channelsQuery.isLoading ? (
          <div className="space-y-2" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : channelsQuery.isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
            <p className="text-sm text-muted-foreground">
              Failed to load channels: {channelsQuery.error.message}
            </p>
            <Button
              variant="outline"
              onClick={() => channelsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <Waves className="h-5 w-5 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">No channels match the filters.</p>
          </div>
        ) : (
          <ChannelRows
            channels={filtered}
            scrollClassName={console_ ? "max-h-none min-h-0 flex-1" : undefined}
          />
        )}
      </CardContent>
    </Card>
  );
}

function ChannelRows({
  channels,
  scrollClassName,
}: {
  channels: ChannelListItem[];
  /** Overrides the default 520px cap (console pane fills its column). */
  scrollClassName?: string;
}) {
  const selectedId = useMissionStore((s) => s.selectedChannelId);
  const selectChannel = useMissionStore((s) => s.selectChannel);

  return (
    <div
      className={cn(
        "scroll-slim max-h-[520px] space-y-1 overflow-y-auto pr-1",
        scrollClassName,
      )}
      role="listbox"
      aria-label="Telemetry channels"
    >
      {channels.map((ch) => {
        const selected = ch.id === selectedId;
        return (
          <button
            key={ch.id}
            role="option"
            aria-selected={selected}
            onClick={() => selectChannel(ch.id)}
            className={cn(
              "flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
              selected
                ? "border-foreground/40 bg-accent"
                : "border-transparent hover:border-border hover:bg-accent",
            )}
          >
            <span className="font-mono text-sm font-medium tabular-nums">{ch.id}</span>
            <SpacecraftBadge spacecraft={ch.spacecraft} />
            <span className="ml-auto flex items-center gap-2">
              {ch.pointCount > 0 && (
                <Badge
                  variant="outline"
                  className="border-destructive/40 bg-destructive/10 px-2 text-[10px] tabular-nums text-destructive"
                >
                  {ch.pointCount} P
                </Badge>
              )}
              {ch.contextualCount > 0 && (
                <Badge
                  variant="outline"
                  className="border-border bg-muted/40 px-2 text-[10px] tabular-nums text-muted-foreground"
                >
                  {ch.contextualCount} C
                </Badge>
              )}
              <StatusDots channel={ch} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
