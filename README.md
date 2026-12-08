# ASTRO — Spacecraft Anomaly Detection

![ASTRO banner](docs/assets/astro-banner.png)

An LSTM anomaly detector with dynamic thresholding on real NASA SMAP satellite and Curiosity rover telemetry, with explainable alerts and a browser-based mission console — built for mission-operations engineers who need to review every flagged event, not just a score.

Trained an LSTM to predict **normal** telemetry, then flagged the moments where reality stops matching the prediction. Evaluated with honest event-level scoring against the expert labels — the dataset ships 105 labeled anomalies across 81 channels (62 point, 43 contextual). **The committed results table below is a 3-channel smoke test**, not the full sweep; run `python3 -m src.run_all` to reproduce the full table.

![Detection example](results/figures/A-8.png)

## Results

<!-- RESULTS_TABLE -->
Event-level precision and recall over all 3 channels (3 labeled anomalies).
An anomaly counts as found when any flagged sequence overlaps it.


| Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | 100.0% | 33.3% | 1 | 0 | 2 |
| LSTM + dynamic threshold | **100.0%** | **66.7%** | 2 | 0 | 1 |

Per spacecraft (the paper saw the same pattern: MSL is the harder spacecraft):

| Spacecraft / Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| SMAP, baseline | 100.0% | 33.3% | 1 | 0 | 2 |
| SMAP, LSTM | 100.0% | 66.7% | 2 | 0 | 1 |
| MSL, baseline | n/a | n/a | - | - | - |
| MSL, LSTM | n/a | n/a | - | - | - |

Per anomaly class (3 point, 0 contextual):

| Class / Detector | Precision | Recall | TP | FP | Total |
| --- | --- | --- | --- | --- | --- |
| point, baseline | 100.0% | 33.3% | 1 | 0 | 3 |
| point, lstm | 100.0% | 66.7% | 2 | 0 | 3 |
| contextual, baseline | 0.0% | 0.0% | 0 | 0 | 0 |
| contextual, lstm | 0.0% | 0.0% | 0 | 0 | 0 |

*Reference: the NASA JPL paper reports 87.5% precision / 80.0% recall with this
method across both spacecraft (Hundman et al., 2018).*

*Reproduce: `python3 -m src.run_all` (full sweep) then `python3 scripts/update_readme_results.py`.*
<!-- /RESULTS_TABLE -->

These numbers come from `results/` and are refreshed by `python3 scripts/update_readme_results.py` after a sweep.

## The method

1. **Load and plot one channel** — raw `.npy` train/test telemetry per channel, labeled anomalies shaded ([notebook](notebooks/01_channel_exploration.ipynb)).
2. **Sliding windows** — the model sees the last 250 steps of every column (telemetry + commands) and predicts the next telemetry value. 250 is the window length the NASA JPL paper used.
3. **Baseline first** — flag every step where the raw value is more than 3 standard deviations from the training mean, score it exactly like the model. It catches spikes but misses most contextual anomalies.
4. **One LSTM per channel** — two layers of 80 units with 0.3 dropout (the paper's settings), trained on normal data to predict the next value, with the last part of the training file held out for validation and early stopping.
5. **Compute and smooth the errors** — absolute prediction error on the test file, smoothed with an exponentially weighted moving average (span 30) so single noisy steps do not trigger alarms.
6. **Pick the threshold without labels** — scan thresholds of mean error + 2.5 up to 12 standard deviations (the paper's `sd_lim` = 12) and keep the one that removes the most extreme error mass while flagging as few points and separate sequences as possible. The paper's nonparametric dynamic threshold — never tuned on the labeled anomalies.
7. **Prune false alarms** — sort flagged sequences by their highest error and scan them strongest-first together with the largest below-threshold (normal) error: candidates whose peaks are less than 13% apart queue the stronger for removal, and a large drop (13% or more) between consecutive candidates RESETS the queue (Telemanom's reset — a big drop marks distinct anomalies rather than one cluster fading into noise). A sequence that barely rises above the normal level is pruned; distinct strong peaks all survive.
8. **Evaluate on every channel** — event-level precision and recall (an anomaly counts as found if any flagged sequence overlaps it), reported for SMAP and MSL separately and for point vs contextual anomalies.
9. **Visualize it** — telemetry, prediction, smoothed error and the threshold line, with the true anomaly shaded.

Every run is reproducible: random seeds are fixed and each channel's metrics land in [`results/metrics.csv`](results/metrics.csv).

## Repository layout

```
data/                     NASA SMAP/MSL telemetry — NOT in git (see below)
  train/                  82 .npy files, one per channel (normal periods)
  test/                   82 .npy files with the labeled anomalies
  labeled_anomalies.csv   105 expert-labeled anomaly windows (62 point, 43 contextual)
notebooks/                Exploration: point vs contextual anomalies, raw plots
src/                      The pipeline (Python + PyTorch)
  config.py               Paper settings, paths, seeds
  data.py                 Labels, loading, train-only scaling, windows
  baseline.py             The z-score baseline on the raw signal
  detection.py            EWMA smoothing, dynamic threshold, 13% pruning, event scoring
  model.py                Per-channel PyTorch LSTM (2 x 80, dropout 0.3)
  train.py                Training with early stopping on a held-out tail
  evaluate.py             Full per-channel detection run vs the labels
  run_all.py              Sweep every channel, aggregate the results tables
  run_channel.py          Single-channel CLI (also drives the dashboard)
  visualize.py            Matplotlib figures for the README
web/                      ASTRO mission console (Next.js) — reads the same
                          data and spawns src/run_channel.py for on-demand runs
results/                  metrics.csv, summary tables and figures (committed)
models/                   Trained per-channel weights (gitignored)
```

## Getting started

Any laptop works — you train one small model per channel.

Requirements: **Python 3.10+** (the pipeline uses PEP 604 type hints) and ~420 MB of disk for the dataset.

```bash
# 1. Python environment
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt          # kagglehub is included

# 2. Data — NASA SMAP/MSL telemetry, ~420 MB. Either way, the files must
#    land as data/train/<chan>.npy, data/test/<chan>.npy and
#    data/labeled_anomalies.csv
python3 -c "import kagglehub; kagglehub.dataset_download('patrickfleith/nasa-anomaly-detection-dataset-smap-msl')"
# then copy train/, test/ and labeled_anomalies.csv into data/
#   OR, with no Kaggle account, pull the public mirrors:
bash scripts/download_data.sh

# 3. Baseline + LSTM evaluation over all channels (writes results/)
python3 -m src.run_all          # ~1-3 min per channel on CPU
python3 src/visualize.py        # README figures

# 4. The dashboard (optional, for alert review)
cd web && bun install && bunx prisma db push && bun run dev
# If torch is not on the default python3, point the dashboard at your venv:
#   echo 'PYTHON_BIN=../.venv/bin/python' >> web/.env
```

The dashboard lets you browse every channel's raw telemetry and labeled anomalies, queue a detection run (it spawns `src/run_channel.py`), watch progress live, and review each flagged sequence with quantitative evidence: peak error vs the dynamic threshold, raw-value sigma from the training distribution, command activity around the event, recovery time, and a plain-language narrative per alert.

### Deployed (serverless) dashboard

On a serverless deployment (no `data/` directory, no writable SQLite) the dashboard cannot seed or train, so it serves a **committed snapshot bundle** instead: the 81-channel catalog, full-resolution real telemetry per channel, a z-score baseline run per channel computed with the app's own math, every LSTM artifact under `results/runs/`, and the explainable alerts for all of it. The UI states this in place of the run-queue controls; run queuing and LLM notes answer 503 with instructions to run locally. Regenerate the bundle after new runs:

```bash
cd web && bun run build:bundle   # writes src/data/bundle + public/data (committed)
```

See `docs/decisions/0011-snapshot-bundle-for-serverless.md`.

## Dataset

Real telemetry from NASA's SMAP satellite and the MSL Curiosity rover, released by NASA JPL for the Telemanom work (Hundman et al., 2018): 82 channels (55 SMAP, 27 MSL; the CSV ships P-2 twice, so 81 unique channels) with 105 anomalies labeled by mission experts — 62 point anomalies (values far outside the normal range) and 43 contextual ones (values that look normal on their own but are wrong for that moment). Each channel file has the telemetry value in column 0 and command columns alongside; `labeled_anomalies.csv` maps each channel to its labeled anomaly windows in the test file. The duplicated P-2 rows are merged on load, so all 105 windows are scored (taking the first row would silently score 104).

## Limitations

- The committed LSTM results cover a **partial sweep** (17 of 81 channels under `results/runs/`; the z-score baseline covers all 81 and is recomputed for the deployment bundle with the app's own math). `results/summary.json` and `results/metrics.csv` predate that partial sweep and need regeneration — `python3 -m src.run_all` rewrites both.
- Training is capped at 600 stride-sampled windows per channel (`MAX_TRAIN_WINDOWS` in `src/config.py`) so a full sweep stays fast; the validation split is a chronological tail of the raw series taken BEFORE windowing, so no validation target ever appears inside a training window.
- Scaled values are clipped at ±100 training standard deviations (`apply_scaling` in `src/data.py`); near-constant training columns would otherwise blow the error scale into the thousands (D-5's dynamic threshold reached ~9.5e3 before the guard).
- The pruning step implements the paper's 13% rule as a strongest-first scan with the largest below-threshold error as the final candidate: candidates less than 13% apart queue the stronger for removal, a large drop between consecutive candidates resets the queue (Telemanom's reset), so a cluster that fades gradually into the normal level is pruned while distinct strong peaks survive.
- Two missions only — the per-channel models do not transfer to other spacecraft.
- One model per channel: 81 separate LSTMs, no cross-channel or cross-mission transfer.
- Event-level scoring credits any overlap, so flagged intervals can be much larger than the true anomaly span.
- The threshold is picked from the error distribution itself (no labels), so channels with unusual-but-normal error profiles can drift toward over- or under-flagging.
- The telemetry comes from two missions in the 2010s; no guarantee the dynamics represent current spacecraft.

## Reference

Hundman, K., Constantinou, V., Laporte, C., Colwell, I. and Soderstrom, T., "Detecting Spacecraft Anomalies Using LSTMs and Nonparametric Dynamic Thresholding" (NASA JPL, 2018). The paper reports 87.5% precision / 80.0% recall with this method; the Gaussian-threshold variant reaches 91.7% precision but only 62.9% recall.
