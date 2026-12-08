"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bot,
  CheckCheck,
  ChevronDown,
  FileText,
  Loader2,
  RefreshCw,
  ScanSearch,
  Undo2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertWindowChart } from "@/components/charts/alert-window-chart";
import { useNarrate, useRunAlerts } from "@/hooks/use-mission-data";
import { useMissionStore } from "@/lib/store";
import type { AlertExplanation, AlertSeverity, AlertVerdict } from "@/lib/types";
import { cn } from "@/lib/utils";

const SEVERITY_STYLES: Record<AlertSeverity, { dot: string; text: string }> = {
  critical: { dot: "bg-destructive", text: "text-destructive" },
  high: { dot: "bg-destructive/80", text: "text-destructive" },
  medium: { dot: "bg-destructive/60", text: "text-destructive/80" },
  low: { dot: "bg-muted-foreground/50", text: "text-muted-foreground" },
};

const VERDICT_BADGE: Record<AlertVerdict, { className: string; label: string }> = {
  confirmed: {
    className: "border-success/30 bg-success/10 text-success/80",
    label: "Confirmed",
  },
  "false-alarm": {
    className: "border-destructive/40 bg-destructive/10 text-destructive",
    label: "False alarm",
  },
  missed: {
    className: "border-destructive/40 bg-destructive/10 text-destructive",
    label: "Missed",
  },
};

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function fmtSteps(n: number): string {
  return n.toLocaleString("en-US");
}

function VerdictChip({ verdict }: { verdict: AlertVerdict }) {
  const v = VERDICT_BADGE[verdict];
  return (
    <Badge variant="outline" className={cn("px-2 py-0 text-[10px]", v.className)}>
      {v.label}
    </Badge>
  );
}

function EvidenceGrid({ alert, model }: { alert: AlertExplanation; model: "lstm" | "baseline" }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <StatCell
        label="signal ratio"
        value={alert.signalRatio !== null ? `${alert.signalRatio.toFixed(2)}× thr` : "n/a"}
      />
      <StatCell
        label={model === "lstm" ? "peak error" : "peak |z|"}
        value={alert.peakSignal !== null ? String(alert.peakSignal) : "n/a"}
      />
      <StatCell label="raw z peak" value={`${alert.rawZMax.toFixed(1)}σ`} />
      <StatCell
        label="mean deviation"
        value={`${alert.meanDeviation > 0 ? "+" : ""}${alert.meanDeviation.toFixed(1)}σ`}
      />
      <StatCell
        label="command lead"
        value={alert.commandLead !== null ? `${alert.commandLead} steps` : "none"}
      />
      <StatCell
        label="recovery"
        value={alert.recoverySteps !== null ? `${alert.recoverySteps} steps` : "no recovery"}
      />
    </div>
  );
}

interface AlertRowProps {
  alert: AlertExplanation;
  expanded: boolean;
  onToggle: () => void;
  runId: string;
  model: "lstm" | "baseline";
  testValues: number[];
}

function AlertRow({ alert, expanded, onToggle, runId, model, testValues }: AlertRowProps) {
  const [narrative, setNarrative] = useState<string | null>(null);
  const [narrativeAt, setNarrativeAt] = useState<string | null>(null);
  const [narrativeError, setNarrativeError] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const narrate = useNarrate(runId);
  const reviewStatus = useMissionStore(
    (s) => s.reviewStatus[`${runId}:${alert.index}`] ?? null,
  );
  const setReviewStatus = useMissionStore((s) => s.setReviewStatus);
  const clearReviewStatus = useMissionStore((s) => s.clearReviewStatus);

  const sev = SEVERITY_STYLES[alert.severity];

  const generateNarrative = () => {
    setPendingKey(`alert:${alert.index}`);
    setNarrativeError(null);
    narrate.mutate(
      { mode: "alert", index: alert.index },
      {
        onSuccess: (data) => {
          setNarrative(data.text);
          setNarrativeAt(data.generatedAt);
          toast.success(data.cached ? "Narrative loaded from cache" : "AI narrative generated");
        },
        onError: (err) => {
          // inline message too — toasts vanish, reviewers need the failure visible
          setNarrativeError(err.message);
          toast.error("AI narrative failed", {
            description: `${err.message} — the deterministic summary and evidence below remain available.`,
          });
        },
        onSettled: () => setPendingKey(null),
      },
    );
  };

  return (
    <div
      className={cn(
        "rounded-lg border transition-colors",
        expanded ? "border-foreground/30 bg-muted/30" : "border-border",
      )}
    >
      {/* Collapsed header */}
      <button
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex min-h-11 w-full flex-wrap items-center gap-2 px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Alert ${alert.index} — ${VERDICT_BADGE[alert.verdict].label}, ${alert.nature}, severity ${alert.severity}`}
      >
        <span
          className={cn("h-2 w-2 shrink-0 rounded-full", sev.dot)}
          aria-label={`Severity ${alert.severity}`}
        />
        <span className="font-mono text-xs font-semibold tabular-nums text-muted-foreground">
          #{alert.index}
        </span>
        <VerdictChip verdict={alert.verdict} />
        <Badge variant="outline" className="px-2 py-0 text-[10px] text-muted-foreground">
          {alert.nature}
        </Badge>
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          steps {fmtSteps(alert.start)}–{fmtSteps(alert.end)} · {alert.duration} step
          {alert.duration === 1 ? "" : "s"} · {alert.shape}
        </span>
        {alert.signalRatio !== null && (
          <span
            className={cn(
              "font-mono text-[11px] font-semibold tabular-nums",
              sev.text,
            )}
          >
            {alert.signalRatio.toFixed(1)}× thr
          </span>
        )}
        {reviewStatus && (
          <Badge
            variant="outline"
            className="px-2 py-0 text-[10px] text-muted-foreground"
          >
            {reviewStatus === "acknowledged" ? "acknowledged" : "dismissed"}
          </Badge>
        )}
        <ChevronDown
          className={cn(
            "ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {/* Expanded body */}
      {expanded && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="space-y-3 border-t border-border px-3 pb-3 pt-3"
        >
          <EvidenceGrid alert={alert} model={model} />

          <AlertWindowChart testValues={testValues} alert={alert} />

          <ul className="space-y-2" aria-label="Quantitative evidence">
            {alert.evidence.map((ev, i) => (
              <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
                <span>{ev}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-lg border border-border bg-muted/20 p-3">
            <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold text-muted-foreground">
              <ScanSearch className="h-3 w-3" aria-hidden />
              Deterministic summary
            </p>
            <p className="text-sm leading-relaxed">{alert.summary}</p>
          </div>

          {narrative && (
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold text-muted-foreground">
                AI incident note
                {narrativeAt && (
                  <span className="ml-auto font-mono text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                    {new Date(narrativeAt).toLocaleString()}
                  </span>
                )}
              </p>
              <p className="whitespace-pre-line text-sm leading-relaxed">{narrative}</p>
            </div>
          )}

          {narrativeError && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
            >
              AI incident note failed: {narrativeError} The deterministic summary and
              evidence above stay available.
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={generateNarrative}
              disabled={pendingKey === `alert:${alert.index}`}
              aria-label="Generate AI incident note for this alert"
            >
              {pendingKey === `alert:${alert.index}` ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Bot className="text-muted-foreground" aria-hidden />
              )}
              AI incident note
            </Button>
            {reviewStatus ? (
              <Button
                variant="ghost"
                onClick={() => clearReviewStatus(runId, alert.index)}
              >
                <Undo2 aria-hidden />
                Undo {reviewStatus}
              </Button>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={() => setReviewStatus(runId, alert.index, "acknowledged")}
                  aria-label={`Acknowledge alert ${alert.index}`}
                >
                  <CheckCheck className="text-muted-foreground" aria-hidden />
                  Acknowledge
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setReviewStatus(runId, alert.index, "dismissed")}
                  aria-label={`Dismiss alert ${alert.index}`}
                >
                  <XCircle className="text-muted-foreground" aria-hidden />
                  Dismiss
                </Button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}

interface AlertReviewProps {
  runId: string;
  model: "lstm" | "baseline";
  testValues: number[];
  testSteps: number;
}

export function AlertReview({ runId, model, testValues, testSteps }: AlertReviewProps) {
  const alertsQuery = useRunAlerts(runId, true);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<"all" | AlertVerdict>("all");
  const [natureFilter, setNatureFilter] = useState<"all" | "point" | "contextual">("all");
  const [logText, setLogText] = useState<string | null>(null);
  const [logAt, setLogAt] = useState<string | null>(null);
  const [logPending, setLogPending] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);
  const narrate = useNarrate(runId);

  const payload = alertsQuery.data ?? null;
  const counts = useMemo(() => {
    if (!payload) return null;
    const confirmed = payload.alerts.filter((a) => a.verdict === "confirmed").length;
    const falseAlarms = payload.alerts.filter((a) => a.verdict === "false-alarm").length;
    const missed = payload.alerts.filter((a) => a.verdict === "missed").length;
    return { confirmed, falseAlarms, missed, total: payload.alerts.length };
  }, [payload]);

  const filtered = useMemo(() => {
    if (!payload) return [];
    return payload.alerts.filter(
      (a) =>
        (verdictFilter === "all" || a.verdict === verdictFilter) &&
        (natureFilter === "all" || a.nature === natureFilter),
    );
  }, [payload, verdictFilter, natureFilter]);

  const generateLog = () => {
    setLogPending(true);
    setLogError(null);
    narrate.mutate(
      { mode: "log" },
      {
        onSuccess: (data) => {
          setLogText(data.text);
          setLogAt(data.generatedAt);
          toast.success(data.cached ? "Mission log loaded from cache" : "AI mission log generated");
        },
        onError: (err) => {
          // inline message too — the toast alone disappears too fast
          setLogError(err.message);
          toast.error("Mission log failed", { description: err.message });
        },
        onSettled: () => setLogPending(false),
      },
    );
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <ScanSearch className="h-4 w-4 text-muted-foreground" aria-hidden />
          Explainable alerts
          <Badge variant="outline" className="px-2 py-0 text-[10px] uppercase text-muted-foreground">
            {model}
          </Badge>
          <span className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              onClick={generateLog}
              disabled={logPending || (counts !== null && counts.total === 0)}
              aria-label="Generate AI mission log for this run"
            >
              {logPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <FileText className="text-muted-foreground" aria-hidden />
              )}
              AI mission log
            </Button>
          </span>
        </CardTitle>
        <CardDescription>
          Every flagged sequence (and every labeled anomaly the detector missed) with
          quantitative evidence, verdicts against expert labels, and review actions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Mission log output */}
        {logText && (
          <div className="rounded-lg border border-border bg-muted/30 p-3">
            <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold text-muted-foreground">
              AI mission log — run {runId.slice(0, 8)}
              {logAt && (
                <span className="ml-auto font-mono text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                  {new Date(logAt).toLocaleString()}
                </span>
              )}
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed">{logText}</p>
          </div>
        )}

        {logError && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
          >
            AI mission log failed: {logError}
          </p>
        )}

        {alertsQuery.isError ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
            <p className="text-sm text-muted-foreground">
              Failed to load alerts: {alertsQuery.error?.message}
            </p>
            <Button
              variant="outline"
              onClick={() => alertsQuery.refetch()}
            >
              <RefreshCw aria-hidden />
              Retry
            </Button>
          </div>
        ) : !payload ? (
          <div className="space-y-2" aria-hidden>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : (
          <>
            {/* Verdict summary + filters */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {counts?.confirmed ?? 0} confirmed · {counts?.falseAlarms ?? 0} false alarms ·{" "}
                {counts?.missed ?? 0} missed
              </span>
              <span className="ml-auto flex flex-wrap items-center gap-2">
                <Select
                  value={verdictFilter}
                  onValueChange={(v) => setVerdictFilter(v as "all" | AlertVerdict)}
                >
                  <SelectTrigger
                    className="h-10 w-[150px] text-xs"
                    aria-label="Filter alerts by verdict"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All verdicts</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="false-alarm">False alarms</SelectItem>
                    <SelectItem value="missed">Missed</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={natureFilter}
                  onValueChange={(v) => setNatureFilter(v as "all" | "point" | "contextual")}
                >
                  <SelectTrigger
                    className="h-10 w-[150px] text-xs"
                    aria-label="Filter alerts by nature"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All natures</SelectItem>
                    <SelectItem value="point">Point</SelectItem>
                    <SelectItem value="contextual">Contextual</SelectItem>
                  </SelectContent>
                </Select>
              </span>
            </div>

            {/* Alert list */}
            {payload.alerts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                This run produced no alerts and the channel has no labeled anomalies here.
              </p>
            ) : filtered.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No alerts match the current filters.
              </p>
            ) : (
              <div
                className="scroll-slim max-h-[520px] space-y-2 overflow-y-auto pr-1"
                aria-label="Alert review list"
              >
                {filtered.map((alert) => (
                  <AlertRow
                    key={`${runId}:${alert.index}`}
                    alert={alert}
                    runId={runId}
                    model={model}
                    testValues={testValues}
                    expanded={expandedIndex === alert.index}
                    onToggle={() =>
                      setExpandedIndex((cur) => (cur === alert.index ? null : alert.index))
                    }
                  />
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default AlertReview;
