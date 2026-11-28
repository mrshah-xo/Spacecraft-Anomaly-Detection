
<p align="center">
  <img
    src="assets/“Spacecraft-Anomaly-Detection”.png"
    alt="Spacecraft Anomaly Detection"
    width="100%"
  />
</p>


# Spacecraft Anomaly Detection

LSTM-based anomaly detection over real NASA SMAP and MSL Curiosity rover telemetry, paired with explainable alerts and a browser-based mission dashboard.

## Why

Spacecraft produce enormous volumes of telemetry, and subtle faults hide in it easily. The usual approaches each fall short on their own:

- Simple limit checks only catch obvious threshold violations and miss slow drift.
- Standard recurrent models flag deviations but never tell you *why* an alert fired, so every one of them needs manual investigation.

This project combines the two halves that are usually kept separate: **accurate detection** plus **clear explanation**, wrapped in a lightweight web interface so an engineer can review alerts and timelines without installing anything.

## Approach

1. **Detection model** — a Long Short-Term Memory (LSTM) network is trained per telemetry channel on nominal data. Reconstruction error over sliding windows drives a dynamic threshold, and deviations are scored at the event level against the expert-labeled anomaly set rather than per noisy time step.
2. **Explainable alerts** — every alert carries its score history, the channel statistics around the event window, and a short plain-language narrative, so a reviewer can accept or dismiss it in seconds.
3. **Mission dashboard** — a Next.js dashboard with a channel explorer, detection charts, an alert feed with review actions, and aggregate metrics across runs.

The detector is evaluated against `data/raw/labeled_anomalies.csv`, the 105 expert-labeled anomalies from the NASA SMAP/MSL corpus (82 channels).

## Repository layout

```
data/raw/                 SMAP/MSL telemetry (.npy per channel) + labeled anomalies
data/runs/                Detection run outputs: scores, alerts, narratives
prisma/                   Database schema (SQLite)
scripts/                  Training, validation and experiment utilities
src/lib/telemetry/        .npy parsing, channel loading, label handling
src/lib/anomaly/          LSTM model, detection pipeline, thresholding, explanations
src/lib/                  Run persistence, job orchestration, alert service
src/app/api/              REST endpoints for channels, runs, alerts, narratives
src/components/           Dashboard UI (sections, charts, channel views)
db/                       SQLite database file
```

## Getting started

Requirements: [Bun](https://bun.sh) (or Node 20+ with npm), no external services — everything runs locally.

```bash
bun install
cp .env.example .env
bun run db:push    # create the SQLite database
bun run dev        # start the dashboard on http://localhost:3000
```

From the dashboard, pick a channel in the explorer, run detection, and the results land in the alert feed with per-alert explanations. Run artifacts are written to `data/runs/` so past detections stay reviewable.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/channels` | List telemetry channels with dataset metadata |
| `POST /api/channels/:id/run` | Start a detection run for a channel |
| `GET /api/runs/:id` | Run metadata, scores and summary |
| `GET /api/runs/:id/alerts` | Alerts for a run, with explanations |
| `GET /api/runs/:id/series` | Reconstruction error series for charts |
| `POST /api/runs/:id/narrate` | Generate a plain-language narrative for a run |
| `GET /api/alerts` | Cross-run alert feed for review |
| `GET /api/status` | Service health and dataset status |

## Dataset

The telemetry comes from the public NASA SMAP/MSL anomaly dataset (the corpus used for the Telemanom work): 82 channels from the Soil Moisture Active Passive satellite and the Curiosity rover, with expert-labeled anomalous ranges used as ground truth for evaluation. Channel arrays are stored as NumPy `.npy` files under `data/raw/train/`, and `labeled_anomalies.csv` maps each channel to its labeled anomaly windows.

## Status

- [x] Detection pipeline validated against expert labels
- [x] Alert explanations with event-level scoring
- [x] Browser dashboard with channel explorer and alert review
