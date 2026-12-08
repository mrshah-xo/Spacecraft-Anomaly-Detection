"""Single-channel CLI used by the web dashboard.

Trains (or loads a cached model for) one channel, runs the full
detection pipeline on its test file, scores it against the expert
labels and writes the artifacts the dashboard reads.

Usage (run from the repository root):

    python3 -m src.run_channel --channel P-1 --run-id <id> \
        --data-dir ./data --models-dir ./models --artifacts-dir ./data/runs

Pass --retrain to force a fresh training run even when a cached
checkpoint exists (mirrors src.run_all --retrain).

Progress goes to stdout as "PROGRESS <0-100>" lines. On success a
<artifacts-dir>/<run-id>.result.json sidecar is written with the metrics.
"""

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

from . import detection
from .baseline import detect_baseline
from .config import EARLY_STOP_PATIENCE, MAX_EPOCHS, SEED
from .data import (WINDOW, anomaly_classes, anomaly_sequences, apply_scaling,
                   effective_window, fit_scaling, load_labels, load_test,
                   load_train, make_windows)
from .detection import build_metrics
from .model import predict as model_predict
from .train import (checkpoint_path, load_model, models_dir, save_model,
                    train_channel, train_signature)


def progress(pct, stage):
    print(f"PROGRESS {int(pct)}", flush=True)
    if stage:
        print(f"STAGE {stage}", flush=True)


def severity(peak, threshold):
    ratio = peak / max(threshold, 1e-9)
    if ratio >= 1.5:
        return "high", min(100, int(round(ratio * 45)))
    if ratio >= 1.1:
        return "medium", min(100, int(round(ratio * 32)))
    return "low", max(5, int(round(ratio * 28)))


def value_stats(signal, start, end, train_mean, train_std):
    seg = signal[start:end + 1]
    return {"mean": float(seg.mean()), "min": float(seg.min()),
            "max": float(seg.max()), "trainMean": float(train_mean),
            "trainStd": float(train_std)}


def build_alerts(pred_seqs, true_seqs, classes, signal, threshold,
                 smoothed, offset, train_mean, train_std):
    """Explainable alerts: verdict, nature, severity and plain-language
    evidence for every flagged sequence."""
    alerts = []
    for i, (s, e) in enumerate(pred_seqs):
        matched = [j for j, t in enumerate(true_seqs) if t[0] <= e and s <= t[1]]
        if matched:
            verdict, nature = "true-positive", classes[matched[0]]
        else:
            verdict, nature = "false-alarm", "unknown"
        peak = float(smoothed[max(0, s - offset):e - offset + 1].max())
        sev, score = severity(peak, threshold)
        evidence = [
            f"Peak reconstruction error {peak:.3f} is {peak / max(threshold, 1e-9):.1f}x "
            f"the dynamic threshold ({threshold:.3f}) - the LSTM failed to predict this stretch.",
        ]
        if matched:
            evidence.append(f"Overlaps expert-labeled anomaly sequence(s) "
                            f"{[true_seqs[j] for j in matched]}.")
        else:
            evidence.append("No expert-labeled anomaly overlaps this window "
                            "(false alarm).")
        alerts.append({
            "index": i, "start": int(s), "end": int(e),
            "duration": int(e - s + 1),
            "verdict": verdict, "nature": nature,
            "matchedLabels": [true_seqs[j] for j in matched],
            "peakError": peak, "threshold": float(threshold),
            "severity": sev, "severityScore": score,
            "valueStats": value_stats(signal, s, e, train_mean, train_std),
            "evidence": evidence,
        })
    return alerts


def resolve_max_epochs(epochs=None, quick=False) -> int:
    """Dashboard presets map to a training budget; the budget is part of the
    checkpoint signature, so a 'paper' run after a 'turbo' run trains its
    own model instead of silently reusing the cached one."""
    if quick:
        return min(epochs or 10, 10)
    return epochs if epochs else MAX_EPOCHS


def run(chan_id, run_id, data_dir, models_dir_, artifacts_dir,
        epochs=None, quick=False, model="lstm", retrain=False):
    labels = load_labels(data_dir)
    row = labels[labels["chan_id"] == chan_id].iloc[0]
    spacecraft = row["spacecraft"]
    true_seqs = anomaly_sequences(row)
    classes = anomaly_classes(row, n_sequences=len(true_seqs))
    train = load_train(chan_id, data_dir)
    test = load_test(chan_id, data_dir)
    signal = test[:, 0]
    mean, std = fit_scaling(train)

    artifacts = Path(artifacts_dir)
    artifacts.mkdir(parents=True, exist_ok=True)

    progress(3, "loading channel")
    if model == "baseline":
        # z-score baseline on the raw signal, pruned and scored exactly like
        # the sweep does it (src/baseline.detect_baseline is the shared path)
        pred_seqs, unpruned, zscores, threshold = detect_baseline(train, test)
        smoothed_z = detection.smooth_errors(zscores)
        metrics = build_metrics(pred_seqs, true_seqs, classes)
        run_json = {
            "offset": 0, "predictions": [], "errors": [float(v) for v in zscores],
            "smoothed": [float(v) for v in smoothed_z],
            "flagged": pred_seqs, "unpruned": unpruned,
            "trainLoss": None, "valLoss": None, "epochsRun": 0, "bestEpoch": None,
        }
        alerts = build_alerts(pred_seqs, true_seqs, classes, signal, threshold,
                              smoothed_z, 0, float(mean[0]), float(std[0]))
        result = {"threshold": threshold, "metrics": metrics,
                  "sequences": {"predicted": pred_seqs,
                                "true": [list(t) for t in true_seqs]},
                  "trainLoss": None, "valLoss": None, "epochsRun": 0,
                  "offset": 0, "windowLength": 0, "status": "done"}
        extra = {"model": "baseline", "preset": "zscore3"}
        window, threshold = 0, threshold
    else:
        max_epochs = resolve_max_epochs(epochs=epochs, quick=quick)
        # short channels (D-12: 312 training steps, T-9: 439) cannot afford
        # the paper's L=250 window with a leakage-free split; the sweep and
        # the dashboard must agree on the adaptive window (it is part of the
        # checkpoint signature, so both paths cache identically)
        window_eff = effective_window(len(train))
        signature = train_signature(window=window_eff, max_epochs=max_epochs,
                                    patience=EARLY_STOP_PATIENCE, seed=SEED)
        ckpt_file = checkpoint_path(models_dir_, chan_id, signature)
        if ckpt_file.exists() and not retrain:
            progress(10, "loading cached model")
            net, info = load_model(ckpt_file)
        else:
            progress(5, "training model")

            def on_epoch(ep, total, tl, vl):
                progress(5 + 60 * ep / max(1, total),
                         f"training model (epoch {ep}/{total})")

            net, info = train_channel(chan_id, data_dir, window=window_eff,
                                      max_epochs=max_epochs, on_epoch=on_epoch)
            models_dir(models_dir_).mkdir(parents=True, exist_ok=True)
            save_model(net, info, ckpt_file)

        window = int(info.get("window", WINDOW))
        progress(70, "scoring test telemetry")
        scaled_test = apply_scaling(test, mean, std)

        # Scoring context: the first `window` test steps have no full-width
        # window of test history and were never scored (anomalies there
        # always counted as misses). Prepend the last `window` TRAINING
        # steps so every test step gets a full window, run detection over
        # the concatenated series, then drop events inside the prepended
        # context region and map the survivors back onto true test-step
        # indices before scoring (labels only cover the test region -- see
        # detection.map_events_to_test).
        context = apply_scaling(train[-window:], mean, std)
        series_cat = np.concatenate([context, scaled_test])
        X, _ = make_windows(series_cat, window)
        prediction = model_predict(net, X)
        # errors are computed in the SCALED space the model was trained on;
        # this used to mix scaled predictions with the raw signal, so the
        # dashboard scored the same model differently from the sweep
        # error k belongs to concatenated-series step k + window; with a
        # full window of context the first error lands on test step 0
        errors = np.abs(prediction - series_cat[window:, 0])
        smoothed = detection.smooth_errors(errors)
        thresholds = detection.dynamic_thresholds(smoothed)
        # scalar reported to the dashboard: the per-step thresholds are all
        # equal in the default global mode; with THRESHOLD_BATCH > 0 the max
        # (most conservative cut) stands in for the batch-varying line
        threshold = float(thresholds.max())
        flags = smoothed > thresholds
        unpruned_cat = detection.to_sequences(flags, offset=window)
        peaks = detection.sequence_peaks(unpruned_cat, smoothed, window)
        normal = smoothed[~flags]
        normal_peak = float(normal.max()) if normal.size else None
        pred_seqs_cat = detection.prune_sequences(unpruned_cat, peaks,
                                                  normal_peak=normal_peak)
        unpruned = detection.map_events_to_test(unpruned_cat, len(context))
        pred_seqs = detection.map_events_to_test(pred_seqs_cat, len(context))
        progress(90, "writing artifacts")

        metrics = build_metrics(pred_seqs, true_seqs, classes)
        offset = window - len(context)
        # raw-scale predictions so dashboard charts overlay the raw telemetry
        preds_raw = prediction * float(std[0]) + float(mean[0])
        run_json = {
            "offset": offset,
            "predictions": [round(float(v), 6) for v in preds_raw],
            "errors": [round(float(v), 6) for v in errors],
            "smoothed": [round(float(v), 6) for v in smoothed],
            "flagged": pred_seqs, "unpruned": unpruned,
            # .get: older checkpoints may not carry these keys
            "trainLoss": info.get("trainLoss"), "valLoss": info.get("valLoss"),
            "epochsRun": info.get("epochsRun"), "bestEpoch": info.get("bestEpoch"),
        }
        alerts = build_alerts(pred_seqs, true_seqs, classes, signal, threshold,
                              smoothed, offset, float(mean[0]), float(std[0]))
        result = {"threshold": threshold, "metrics": metrics,
                  "sequences": {"predicted": pred_seqs,
                                "true": [list(t) for t in true_seqs]},
                  "trainLoss": info.get("trainLoss"), "valLoss": info.get("valLoss"),
                  "epochsRun": info.get("epochsRun"), "bestEpoch": info.get("bestEpoch"),
                  "offset": offset,
                  "windowLength": window, "status": "done"}
        extra = {"model": "lstm", "preset": "paper",
                 "signature": signature, "maxEpochs": max_epochs}

    (artifacts / f"{run_id}.json").write_text(json.dumps(run_json))
    # NOTE: `.pipeline-alerts.json` on purpose - the dashboard keeps its own
    # `.alerts.json` sidecar (enriched review alerts) under the same run id.
    (artifacts / f"{run_id}.pipeline-alerts.json").write_text(json.dumps({
        "runId": run_id, "channelId": chan_id, "spacecraft": spacecraft,
        **extra, "threshold": threshold, "windowLength": window,
        "alerts": alerts, "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }))
    (artifacts / f"{run_id}.result.json").write_text(json.dumps(result))
    progress(100, "done")
    print("DONE", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--channel", required=True)
    ap.add_argument("--run-id", required=True)
    ap.add_argument("--data-dir", default=None)
    ap.add_argument("--models-dir", default=None)
    ap.add_argument("--artifacts-dir", default=None)
    ap.add_argument("--epochs", type=int, default=None)
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--retrain", action="store_true",
                    help="force a fresh training run even when a cached "
                         "checkpoint exists (like src.run_all --retrain)")
    ap.add_argument("--model", default="lstm", choices=["lstm", "baseline"])
    args = ap.parse_args()

    root = Path(__file__).resolve().parent.parent
    data_dir = args.data_dir or str(root / "data")
    models_dir_ = args.models_dir or str(root / "models")
    artifacts_dir = args.artifacts_dir or str(root / "data" / "runs")
    run(args.channel, args.run_id, data_dir, models_dir_, artifacts_dir,
        epochs=args.epochs, quick=args.quick, model=args.model,
        retrain=args.retrain)


if __name__ == "__main__":
    main()
