"""Single-channel CLI used by the web dashboard.

Trains (or loads a cached model for) one channel, runs the full
detection pipeline on its test file, scores it against the expert
labels and writes the artifacts the dashboard reads.

Usage (run from the repository root):

    python3 -m src.run_channel --channel P-1 --run-id <id> \
        --data-dir ./data --models-dir ./models --artifacts-dir ./data/runs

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
from .data import (WINDOW, anomaly_classes, anomaly_sequences, apply_scaling,
                   fit_scaling, load_labels, load_test, load_train, make_windows)
from .model import predict as model_predict
from .train import load_model, models_dir, save_model, train_channel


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


def run(chan_id, run_id, data_dir, models_dir_, artifacts_dir,
        epochs=None, quick=False, model="lstm"):
    labels = load_labels(data_dir)
    row = labels[labels["chan_id"] == chan_id].iloc[0]
    spacecraft = row["spacecraft"]
    true_seqs = anomaly_sequences(row)
    classes = anomaly_classes(row)
    train = load_train(chan_id, data_dir)
    test = load_test(chan_id, data_dir)
    signal = test[:, 0]
    mean, std = fit_scaling(train)

    artifacts = Path(artifacts_dir)
    artifacts.mkdir(parents=True, exist_ok=True)

    progress(3, "loading channel")
    if model == "baseline":
        # z-score baseline on the raw signal, scored the same way
        z = np.abs((signal - mean[0]) / max(std[0], 1e-8))
        smoothed_z = detection.smooth_errors(z)
        unpruned = detection.to_sequences(z > 3.0, offset=0)
        peaks = [float(z[s:e + 1].max()) for s, e in unpruned]
        pred_seqs = detection.prune_sequences(unpruned, peaks) if unpruned else []
        tp, fp, fn = detection.event_score(pred_seqs, true_seqs)
        per_type = detection.event_score_by_class(pred_seqs, true_seqs, classes)
        metrics = {"tp": tp, "fp": fp, "fn": fn,
                   **detection.rates(tp, fp, fn), "perType": per_type}
        run_json = {
            "offset": 0, "predictions": [], "errors": [float(v) for v in z],
            "smoothed": [float(v) for v in smoothed_z],
            "flagged": pred_seqs, "unpruned": unpruned,
            "trainLoss": None, "valLoss": None, "epochsRun": 0,
        }
        alerts = build_alerts(pred_seqs, true_seqs, classes, signal, 3.0,
                              smoothed_z, 0, float(mean[0]), float(std[0]))
        result = {"threshold": 3.0, "metrics": metrics,
                  "sequences": {"predicted": pred_seqs,
                                "true": [list(t) for t in true_seqs]},
                  "trainLoss": None, "valLoss": None, "epochsRun": 0,
                  "offset": 0, "windowLength": 0, "status": "done"}
        extra = {"model": "baseline", "preset": "zscore3"}
        window, threshold = 0, 3.0
    else:
        ckpt = models_dir(models_dir_) / f"{chan_id}.pt"
        if ckpt.exists():
            progress(10, "loading cached model")
            net, info = load_model(ckpt)
        else:
            progress(5, "training model")
            kwargs = {}
            if epochs:
                kwargs["max_epochs"] = epochs
            if quick:
                kwargs["max_epochs"] = min(epochs or 10, 10)

            def on_epoch(ep, total, tl, vl):
                progress(5 + 60 * ep / max(1, total),
                         f"training model (epoch {ep}/{total})")

            net, info = train_channel(chan_id, data_dir, on_epoch=on_epoch, **kwargs)
            models_dir(models_dir_).mkdir(parents=True, exist_ok=True)
            save_model(net, info, ckpt)

        window = int(info.get("window", WINDOW))
        progress(70, "scoring test telemetry")
        X, _ = make_windows(apply_scaling(test, mean, std), window)
        prediction = model_predict(net, X)
        errors = np.abs(prediction - signal[window:])
        smoothed = detection.smooth_errors(errors)
        threshold = detection.dynamic_threshold(smoothed)
        unpruned = detection.to_sequences(smoothed > threshold, offset=window)
        peaks = detection.sequence_peaks(unpruned, smoothed, window)
        pred_seqs = detection.prune_sequences(unpruned, peaks)
        progress(90, "writing artifacts")

        tp, fp, fn = detection.event_score(pred_seqs, true_seqs)
        per_type = detection.event_score_by_class(pred_seqs, true_seqs, classes)
        metrics = {"tp": tp, "fp": fp, "fn": fn,
                   **detection.rates(tp, fp, fn), "perType": per_type}
        run_json = {
            "offset": window,
            "predictions": [round(float(v), 6) for v in prediction],
            "errors": [round(float(v), 6) for v in errors],
            "smoothed": [round(float(v), 6) for v in smoothed],
            "flagged": pred_seqs, "unpruned": unpruned,
            "trainLoss": info["trainLoss"], "valLoss": info["valLoss"],
            "epochsRun": info["epochsRun"],
        }
        alerts = build_alerts(pred_seqs, true_seqs, classes, signal, threshold,
                              smoothed, window, float(mean[0]), float(std[0]))
        result = {"threshold": threshold, "metrics": metrics,
                  "sequences": {"predicted": pred_seqs,
                                "true": [list(t) for t in true_seqs]},
                  "trainLoss": info["trainLoss"], "valLoss": info["valLoss"],
                  "epochsRun": info["epochsRun"], "offset": window,
                  "windowLength": window, "status": "done"}
        extra = {"model": "lstm", "preset": "paper"}

    (artifacts / f"{run_id}.json").write_text(json.dumps(run_json))
    (artifacts / f"{run_id}.alerts.json").write_text(json.dumps({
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
    ap.add_argument("--model", default="lstm", choices=["lstm", "baseline"])
    args = ap.parse_args()

    root = Path(__file__).resolve().parent.parent
    data_dir = args.data_dir or str(root / "data")
    models_dir_ = args.models_dir or str(root / "models")
    artifacts_dir = args.artifacts_dir or str(root / "data" / "runs")
    run(args.channel, args.run_id, data_dir, models_dir_, artifacts_dir,
        epochs=args.epochs, quick=args.quick, model=args.model)


if __name__ == "__main__":
    main()
