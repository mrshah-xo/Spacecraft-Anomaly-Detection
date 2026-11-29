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
  const isSmap = spacecraft === "SMAP";
  return (
    <Badge
      variant="outline"
      className={cn(
        "px-1.5 py-0 text-[10px] font-semibold tracking-wide",
        isSmap
          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
          : "border-amber-500/40 bg-amber-500/10 text-amber-400",
      )}
    >
      {spacecraft}
    </Badge>
  );
}

function StatusDots({ channel }: { channel: ChannelListItem }) {
  const anyActive = channel.lstmRuns.some((r) => isRunActive(r.status));
  const anyDone = channel.lstmRuns.some((r) => r.status === "done");
  const anyError = channel.lstmRuns.some((r) => r.status === "error");

  const lstmClass = anyActive
    ? "bg-amber-400 animate-pulse"
    : anyDone
      ? "bg-emerald-400"
      : anyError
        ? "bg-rose-500"
        : "bg-zinc-600";

  return (
    <span className="flex items-center gap-1.5" aria-hidden>
      <span
        title="z-score baseline available"
        aria-label="Baseline status"
        className={cn("h-1.5 w-1.5 rounded-full", channel.baseline ? "bg-emerald-400" : "bg-zinc-600")}
      />
      <span
        title={
          anyActive
            ? "LSTM run in progress"
            : anyDone
              ? "LSTM results available"
              : anyError
                ? "LSTM run failed"
                : "No LSTM runs yet"
        }
        aria-label="LSTM status"
        className={cn("h-1.5 w-1.5 rounded-full", lstmClass)}
      />
    </span>
  );
}

export function ChannelList() {
  const channelsQuery = useChannels();
  const [search, setSearch] = useState("");
  const [spacecraft, setSpacecraft] = useState<SpacecraftFilter>("all");
  const [anomalyType, setAnomalyType] = useState<AnomalyFilter>("all");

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
    <Card className="flex h-fit flex-col">
      <CardHeader className="gap-3 pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Radar className="h-4 w-4 text-emerald-400" aria-hidden />
          Channel Explorer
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
      <CardContent className="pt-0">
        {channelsQuery.isLoading ? (
          <div className="space-y-2" aria-hidden>
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : channelsQuery.isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <AlertTriangle className="h-5 w-5 text-rose-500" aria-hidden />
            <p className="text-sm text-muted-foreground">
              Failed to load channels: {channelsQuery.error.message}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => channelsQuery.refetch()}
              className="min-h-11"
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
          <ChannelRows channels={filtered} />
        )}
      </CardContent>
    </Card>
  );
}

function ChannelRows({ channels }: { channels: ChannelListItem[] }) {
  const selectedId = useMissionStore((s) => s.selectedChannelId);
  const selectChannel = useMissionStore((s) => s.selectChannel);

  return (
    <div
      className="scroll-slim max-h-[520px] space-y-1 overflow-y-auto pr-1"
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
              "flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-2 text-left transition-colors",
              selected
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-transparent hover:border-border hover:bg-accent",
            )}
          >
            <span className="font-mono text-sm font-medium tabular-nums">{ch.id}</span>
            <SpacecraftBadge spacecraft={ch.spacecraft} />
            <span className="ml-auto flex items-center gap-1.5">
              {ch.pointCount > 0 && (
                <Badge
                  variant="outline"
                  className="border-rose-500/40 bg-rose-500/10 px-1.5 text-[10px] tabular-nums text-rose-400"
                >
                  {ch.pointCount} P
                </Badge>
              )}
              {ch.contextualCount > 0 && (
                <Badge
                  variant="outline"
                  className="border-violet-500/40 bg-violet-500/10 px-1.5 text-[10px] tabular-nums text-violet-400"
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
