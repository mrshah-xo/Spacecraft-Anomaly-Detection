# Getting started — what this project is and why it exists

Written for newcomers. No prior knowledge of the dataset or anomaly
detection is assumed. Reading order: this page, then the dashboard, then
the method notes on the site.

## What this project is

SpaceGuard (repository: Spacecraft-Anomaly-Detection) is an end-to-end,
working reproduction of the method from NASA JPL's paper *"Detecting
Spacecraft Anomalies Using LSTMs and Nonparametric Dynamic Thresholding"*
(Hundman et al., 2018), wrapped in a mission-control dashboard:

1. **The pipeline** (Python, `src/`): for each telemetry channel of NASA's
   SMAP satellite and MSL (Mars Science Laboratory, the Curiosity rover),
   an LSTM is trained only on *normal* telemetry to predict the next
   value. Where the prediction error spikes -- after smoothing (EWMA) and
   thresholding (nonparametric, label-free) and pruning of false alarms --
   the channel is flagged. Flags are scored against expert labels at the
   *event* level.
2. **The dashboard** (Next.js + TypeScript, `web/`): browse all 81 real
   channels, inspect raw train/test telemetry with expert labels, queue
   detection runs and watch them progress live, read every alert with
   evidence (signal ratio, deviation, thresholds), and compare results
   against the paper's reference numbers.

Everything runs on real NASA telemetry -- the public Telemanom dataset
(Kaggle: `patrickfleith/nasa-anomaly-detection-dataset-smap-msl`). No
synthetic data is presented as real anywhere in the product.

## Why it was made

- **To reproduce, honestly.** The paper's numbers (0.87 precision /
  0.80 recall for the LSTM on SMAP+MSL) are a well-known benchmark, but
  reproductions are rarely shown end-to-end with real artifacts. This
  project keeps every stage inspectable: configs, thresholds, pruning,
  per-channel metrics, and the exact command to regenerate them
  (`bun run sweep`, `bun run figures`).
- **To make the method explorable.** A notebook buries the interesting
  questions. A dashboard lets you ask them: what does a "contextual"
  anomaly look like on channel P-2? What does pruning remove? What does
  the threshold do on a quiet channel?
- **To practice engineering discipline.** The SYSTEM-ARCHITECTURE-DOC
  governs scope and non-goals (no real-time monitoring, no invented
  component mappings, no threshold tuning on test labels); the
  DESIGN-DOC governs the interface; ADRs in `docs/decisions/` record the
  deviations (Next.js API routes instead of FastAPI, SQLite instead of a
  server database). The docs are authoritative, not decorative.

## The 60-second tour

| Where | What you learn |
| --- | --- |
| Hero | dataset size (81 channels, 104 expert-labeled events after label dedup) and the paper's reference results |
| Alert Review Board | every detection across the fleet with severity, verdict against expert labels, and filters |
| Channel Explorer | pick a channel, see raw telemetry, queue an LSTM or baseline run, watch it finish |
| Results Dashboard | per-spacecraft and per-model precision/recall computed the way the paper computes them |
| Method | the nine pipeline stages in plain language |
| Design | the visual-system process (three directions compared, one frozen into `docs/DESIGN.md`) |

## Key concepts (glossary)

- **Channel**: one sensor/time series (for example `T-1`), with a train
  split (assumed normal) and a test split (contains the labeled events).
- **Point anomaly**: a single anomalous step. **Contextual anomaly**: a
  sustained pattern that is unusual in context, not in magnitude.
- **Window (250)**: the LSTM sees 250 consecutive steps to predict the
  next one.
- **Prediction error**: absolute difference between predicted and actual
  value, per feature.
- **EWMA (span 30)**: exponentially weighted smoothing of the error
  curve; smooths noise before thresholding.
- **Nonparametric dynamic threshold**: threshold derived from the error
  distribution itself (percentile-based), not a hand-picked constant.
- **Pruning (13%)**: flagged sequences whose peak error falls too close
  to the threshold are discarded; removes most false alarms.
- **Event-level evaluation**: a labeled anomaly counts as found when ANY
  flagged sequence overlaps it; precision/recall are computed over
  events, not points.
- **+250 offset**: test-split coordinates shifted by the window length
  so flagged intervals align with absolute sample indices.
- **Verdicts on the site**: *confirmed* (detection overlapped an expert
  label), *false alarm* (no label), *missed* (label with no detection).
  These are evaluation terms -- an alert being "confirmed" does not mean
  a component failed.

## Honest limitations

- This is not real-time monitoring and not a fault-diagnosis tool: a
  channel anomaly is a statistical event, not a physical fault finding.
- Thresholds are never tuned on test labels; the paper's parameter
  choices are reproduced as-is.
- The public dataset ships 82 CSV rows / 81 unique channels (one known
  duplicate, P-2, resolved by "first row wins"); see
  `docs/data/DATASET-AUDIT.md` for the full audit.
- LSTM checkpoints are cached per channel under `models/`; a fresh clone
  retrains on demand (the first run of a channel takes minutes on CPU).

## Run it locally

Prereqs: Python 3.11+ with `pip install -r requirements.txt`, and
[Bun](https://bun.sh).

```bash
bun run data:download   # fetch the dataset into data/ (public mirrors)
bun run db:push         # create the SQLite schema (web/db/custom.db)
bun run dev             # start the dashboard on http://localhost:3000
```

The dashboard seeds itself from the dataset on first request (channels,
labels, and cheap z-score baselines). LSTM runs are queued per channel
from the Channel Explorer. Batch jobs:

```bash
bun run sweep           # full per-channel pipeline (Python)
bun run figures         # regenerate results/figures
bun run lint            # ESLint for web/
```

More documentation: `README.md` (results), `docs/DESIGN.md` (visual
system), `docs/decisions/` (architecture decisions),
`docs/design-references/REFERENCE-REVIEW.md` (design research),
`docs/data/DATASET-AUDIT.md` (dataset audit).
