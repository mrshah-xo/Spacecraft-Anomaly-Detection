/**
 * Shared frontend types mirroring the backend API contract.
 * Source of truth: src/app/api/** route handlers.
 */

export type Spacecraft = "SMAP" | "MSL";
export type AnomalyClass = "point" | "contextual";
export type RunStatus = "queued" | "running" | "done" | "error";
export type LstmPreset = "turbo" | "fast" | "paper";

/**
 * Which data layer the backend is serving:
 *  - pipeline: dataset + SQLite on disk; runs can be queued and trained live
 *  - snapshot: serverless deployment serving the committed bundle baked from
 *    the real dataset and real run artifacts (run queuing unavailable)
 */
export type DeploymentMode = "pipeline" | "snapshot";

export interface AnomalyInterval {
  start: number;
  end: number;
  class: AnomalyClass;
}

export interface BaselineSummary {
  id: string;
  status: string;
  precision: number;
  recall: number;
  tp: number;
  fp: number;
  fn: number;
}

export interface LstmRunSummary {
  id: string;
  preset: string;
  status: RunStatus;
  progress: number;
  stage: string;
  precision: number | null;
  recall: number | null;
  tp: number | null;
  fp: number | null;
  fn: number | null;
  threshold: number | null;
}

/** GET /api/channels */
export interface ChannelsPayload {
  deployment: DeploymentMode;
  channels: ChannelListItem[];
}

/** GET /api/channels -> channels[] */
export interface ChannelListItem {
  id: string;
  spacecraft: Spacecraft;
  numFeatures: number;
  trainSteps: number;
  testSteps: number;
  anomalies: AnomalyInterval[];
  pointCount: number;
  contextualCount: number;
  baseline: BaselineSummary | null;
  lstmRuns: LstmRunSummary[];
}

/** GET /api/channels/{id} */
export interface ChannelDetail {
  channel: {
    id: string;
    spacecraft: Spacecraft;
    numFeatures: number;
    trainSteps: number;
    testSteps: number;
    pointCount: number;
    contextualCount: number;
  };
  anomalies: AnomalyInterval[];
  train: { values: number[] };
  test: { values: number[] };
  commandActivity: { values: number[]; stride: number };
  trainStats: { mean: number; std: number };
  testStats: { mean: number; std: number };
}

export interface TypeMetrics {
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  total: number;
}

export interface RunMetrics {
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  totalAnomalies: number;
  perType: Record<AnomalyClass, TypeMetrics>;
}

/** GET /api/runs/{id} */
export interface RunDetail {
  id: string;
  channelId: string;
  spacecraft: Spacecraft;
  model: "baseline" | "lstm";
  preset: string;
  status: RunStatus;
  stage: string;
  progress: number;
  config: Record<string, unknown>;
  threshold: number | null;
  metrics: RunMetrics | null;
  sequences: {
    predicted: Array<[number, number]>;
    true: Array<[number, number, AnomalyClass]>;
  } | null;
  error: string | null;
  createdAt?: string;
}

/** GET /api/runs/{id}/series — LSTM runs */
export interface LstmSeries {
  model: "lstm";
  offset: number;
  predictions: number[];
  errors: number[];
  smoothed: number[];
  threshold: number;
  flagged: Array<[number, number]>;
  unpruned?: Array<[number, number]>;
  trainLoss?: number;
  valLoss?: number;
  epochsRun?: number;
}

/** GET /api/runs/{id}/series — baseline runs */
export interface BaselineSeries {
  model: "baseline";
  offset: 0;
  z: number[];
  threshold: number;
  flagged: Array<[number, number]>;
}

export type RunSeries = LstmSeries | BaselineSeries;

export interface SpacecraftAggregate {
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
}

export interface Aggregate {
  channelsEvaluated: number;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  bySpacecraft: Record<Spacecraft, SpacecraftAggregate>;
  byClass: Record<AnomalyClass, TypeMetrics>;
}

export interface PerChannelRow {
  channelId: string;
  spacecraft: Spacecraft;
  model: "baseline" | "lstm";
  preset: string;
  runId: string;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  threshold: number | null;
}

/** GET /api/results */
export interface ResultsPayload {
  baseline: Aggregate | null;
  lstm: Aggregate | null;
  perChannel: PerChannelRow[];
}

/** Pipeline reference numbers from the NASA JPL Telemanom paper (Hundman et al. 2018). */
export interface ReferenceResults {
  paperPrecision: number;
  paperRecall: number;
  gaussianPrecision: number;
  gaussianRecall: number;
  smapRecall: number;
  mslRecall: number;
}

/**
 * Mission status. NOTE: the backend currently does not expose GET /api/status,
 * so this shape is derived client-side from GET /api/channels (see
 * src/hooks/use-mission-data.ts). The contract shape is kept identical so the
 * hook can be swapped to a real /api/status fetch without touching consumers.
 */
export interface MissionStatus {
  dataSource: "real";
  dataset: {
    channels: number;
    spacecraft: { SMAP: number; MSL: number };
    labeledAnomalies: number;
    point: number;
    contextual: number;
  };
  reference: ReferenceResults;
  jobs: {
    baselineDone: number;
    lstmDone: number;
    lstmQueued: number;
    lstmRunning: number;
    lstmError: number;
    lstmTotal: number;
  };
  pipelineReady: boolean;
}

/** POST /api/channels/{id}/run */
export interface StartRunResponse {
  runId: string;
  reused: boolean;
}

/* ------------------------------------------------------------------ */
/* Explainable alerts                                                  */
/* ------------------------------------------------------------------ */

export type AlertVerdict = "confirmed" | "false-alarm" | "missed";
export type AlertNature = "point" | "contextual";
export type AlertShape = "spike" | "shift" | "drift";
export type AlertSeverity = "critical" | "high" | "medium" | "low";
export type AlertDirection = "above" | "below" | "none";

/**
 * One reviewable alert: a flagged sequence (confirmed / false alarm) or a
 * labeled anomaly the detector missed, with quantitative evidence of WHY it
 * was flagged and a deterministic plain-language summary.
 */
export interface AlertExplanation {
  /** Alert number within the run (0-based, chronological). */
  index: number;
  /** Test-file step range [start, end] inclusive. */
  start: number;
  end: number;
  duration: number;
  verdict: AlertVerdict;
  nature: AlertNature;
  shape: AlertShape;
  /** Raw-value direction relative to the training mean. */
  direction: AlertDirection;
  severity: AlertSeverity;
  /** 0-100 composite of signal ratio, duration, raw z and verdict. */
  severityScore: number;
  /** Peak smoothed reconstruction error (LSTM) or peak |z| (baseline). */
  peakSignal: number | null;
  threshold: number | null;
  /** peakSignal / threshold; > 1 means over the dynamic threshold. */
  signalRatio: number | null;
  /** Max |z| of the raw telemetry value vs the training distribution. */
  rawZMax: number;
  rawZMean: number;
  /** (mean value during alert − train mean) in training σ units. */
  meanDeviation: number;
  valueStats: {
    mean: number;
    min: number;
    max: number;
    trainMean: number;
    trainStd: number;
  };
  /** Steps between the last command activity and alert onset (null if none). */
  commandLead: number | null;
  /** Steps inside the alert window that had command activity. */
  commandOverlap: number;
  /** Steps after the alert for telemetry to return within 1σ of train mean. */
  recoverySteps: number | null;
  matchedLabels: Array<{ start: number; end: number; kind: AnomalyClass }>;
  /** Steps to the nearest flagged sequence (only for missed alerts). */
  nearestFlagGap: number | null;
  /** Deterministic bullet points of quantitative evidence. */
  evidence: string[];
  /** Deterministic plain-language narrative (2-3 sentences). */
  summary: string;
  /** Display window in test-file steps for the mini context chart. */
  windowStart: number;
  windowEnd: number;
}

/** GET /api/runs/{id}/alerts */
export interface RunAlertsPayload {
  runId: string;
  channelId: string;
  spacecraft: Spacecraft;
  model: "lstm" | "baseline";
  preset: string;
  threshold: number | null;
  windowLength: number | null;
  alerts: AlertExplanation[];
  generatedAt: string;
}

/** Alert row in the cross-channel feed (subset, compact). */
export interface FeedAlert {
  runId: string;
  channelId: string;
  spacecraft: Spacecraft;
  model: "lstm" | "baseline";
  preset: string;
  index: number;
  start: number;
  end: number;
  duration: number;
  verdict: AlertVerdict;
  nature: AlertNature;
  shape: AlertShape;
  severity: AlertSeverity;
  severityScore: number;
  signalRatio: number | null;
  rawZMax: number;
  summary: string;
}

/** GET /api/alerts — cross-channel alert feed */
export interface AlertFeedPayload {
  alerts: FeedAlert[];
  summary: {
    total: number;
    confirmed: number;
    falseAlarms: number;
    missed: number;
    runsIncluded: number;
    bySpacecraft: Record<
      Spacecraft,
      { total: number; confirmed: number; falseAlarms: number; missed: number }
    >;
  };
}

/** POST /api/runs/{id}/narrate */
export interface NarrateResponse {
  text: string;
  generatedAt: string;
  cached: boolean;
}
