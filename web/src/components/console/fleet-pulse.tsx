"use client";

/**
 * Console right pane, bottom card — the "fleet pulse".
 *
 * NASA's DSN Now keeps a live aggregate of the whole network next to the
 * selected object's inspector; this card is that idea scaled to ASTRO: one
 * glance at how much of the fleet is flagged, what the labeled ground truth
 * looks like, and which channels carry the most anomalies — with quick-jump
 * into any of them.
 *
 * Everything is derived from the shared /api/channels cache (same TanStack
 * Query key as the list and the status strip), so this card costs no extra
 * requests and never disagrees with the rest of the console.
 *
 * ASTRO flat style: hairline cards, mono numerals, red reserved for anomalies.
 */

import { ArrowUpRight } from "lucide-react";
import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMissionStore } from "@/lib/store";
import { useChannels } from "@/hooks/use-mission-data";
import type { ChannelListItem } from "@/lib/types";

function FleetPulseSkeleton() {
  return (
    <Card className="border-dashed">
      <CardContent className="space-y-3 py-6" aria-hidden>
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-1.5 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-24 w-full" />
      </CardContent>
    </Card>
  );
}

export function FleetPulse() {
  const { data: channels, isLoading } = useChannels();
  const selectChannel = useMissionStore((s) => s.selectChannel);

  if (isLoading || !channels) return <FleetPulseSkeleton />;

  const total = channels.length;
  const flagged = channels.filter(
    (ch) => ch.pointCount + ch.contextualCount > 0,
  );
  const nominal = total - flagged.length;
  const pointTotal = channels.reduce((acc, ch) => acc + ch.pointCount, 0);
  const contextualTotal = channels.reduce(
    (acc, ch) => acc + ch.contextualCount,
    0,
  );
  const labeledTotal = pointTotal + contextualTotal;
  const lstmCovered = channels.filter((ch) =>
    ch.lstmRuns.some((r) => r.status === "done"),
  ).length;
  const baselineCovered = channels.filter(
    (ch) => ch.baseline?.status === "done",
  ).length;

  const flaggedShare = total === 0 ? 0 : (flagged.length / total) * 100;

  // Most-flagged channels first; ties break by id so the order is stable.
  const ranked = [...flagged]
    .sort(
      (a, b) =>
        b.pointCount + b.contextualCount - (a.pointCount + a.contextualCount) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 5);
  const maxFlagged = ranked[0]
    ? ranked[0].pointCount + ranked[0].contextualCount
    : 1;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
          Fleet pulse
        </CardTitle>
        <CardDescription>
          All {total} channels across SMAP and MSL, expert ground truth
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-0">
        {/* Flagged vs nominal — one quiet segmented bar, red only where it
            means "anomalous". */}
        <div>
          <div
            className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${flagged.length} of ${total} channels carry labeled anomalies`}
          >
            <div
              className="h-full bg-destructive/70 transition-[width] duration-500"
              style={{ width: `${flaggedShare}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-destructive/70" />
              flagged
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {flagged.length}
              </span>
            </span>
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
              nominal
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {nominal}
              </span>
            </span>
          </div>
        </div>

        {/* Ground-truth split + detection coverage. */}
        <div className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-muted/20 py-2">
          <div className="px-3 text-center">
            <p className="font-mono text-sm font-semibold tabular-nums">{labeledTotal}</p>
            <p className="text-[10px] text-muted-foreground">labeled</p>
          </div>
          <div className="px-3 text-center">
            <p className="font-mono text-sm font-semibold tabular-nums">
              {lstmCovered}
              <span className="text-[10px] font-normal text-muted-foreground">/{total}</span>
            </p>
            <p className="text-[10px] text-muted-foreground">LSTM done</p>
          </div>
          <div className="px-3 text-center">
            <p className="font-mono text-sm font-semibold tabular-nums">
              {baselineCovered}
              <span className="text-[10px] font-normal text-muted-foreground">/{total}</span>
            </p>
            <p className="text-[10px] text-muted-foreground">baseline</p>
          </div>
        </div>

        {/* Ranked quick-jump list — the secondary view is a list with thin
            bars, deliberately a different kind from the big charts. */}
        {flagged.length > 0 ? (
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
              Most flagged channels
            </p>
            <div className="space-y-1">
              {ranked.map((ch) => (
                <FleetRow
                  key={ch.id}
                  channel={ch}
                  max={maxFlagged}
                  onSelect={() => selectChannel(ch.id)}
                />
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Ranked by expert-labeled anomalies on the test window. Click one
              to inspect it.
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No channel in the fleet carries a labeled anomaly.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function FleetRow({
  channel,
  max,
  onSelect,
}: {
  channel: ChannelListItem;
  max: number;
  onSelect: () => void;
}) {
  const selectedId = useMissionStore((s) => s.selectedChannelId);
  const count = channel.pointCount + channel.contextualCount;
  const selected = selectedId === channel.id;

  return (
    <button
      onClick={onSelect}
      aria-label={`Inspect channel ${channel.id}, ${count} labeled anomalies`}
      className={cn(
        "group flex w-full min-h-11 items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-foreground/40 bg-accent"
          : "border-transparent hover:border-border hover:bg-accent",
      )}
    >
      <span className="w-14 shrink-0 font-mono text-xs font-medium tabular-nums">
        {channel.id}
      </span>
      <Badge
        variant="outline"
        className="border-border bg-muted/40 px-1.5 py-0 font-mono text-[10px] font-semibold text-muted-foreground"
      >
        {channel.spacecraft}
      </Badge>
      {/* thin ranked bar */}
      <span aria-hidden className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-destructive/70 transition-[width] duration-500"
          style={{ width: `${Math.max((count / max) * 100, 6)}%` }}
        />
      </span>
      <span className="w-5 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground group-hover:text-foreground">
        {count}
      </span>
      <ArrowUpRight
        aria-hidden
        className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  );
}
