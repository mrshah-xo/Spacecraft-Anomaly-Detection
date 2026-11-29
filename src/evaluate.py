"""Per-channel detection runs and scoring (guide build steps 5-8).

`evaluate_channel` is the single entry point the sweep (src.run_all) and
the dashboard CLI (src.run_channel) build on:

  - baseline: flag steps more than 3 std devs from the training mean on the
    raw signal, score at the event level
  - lstm: train (or load a cached) per-channel model, predict the next
    telemetry value over every test window, smooth the absolute error with
    an EWMA, pick the dynamic threshold from the errors themselves (labels
    are never touched), prune weak sequences with the 13% rule and score

Every artifact records the exact config, the training info and the error
series so figures can be regenerated afterwards.
"""

from __future__ import annotations

import numpy as np

from . import detection
from .baseline import baseline_sequences
from .data import (WINDOW, anomaly_classes, anomaly_sequences, apply_scaling,
                   fit_scaling, load_labels, load_test, load_train,
                   make_windows)
from .model import predict as model_predict
from .train import load_model, models_dir, save_model, train_channel


def build_metrics(pred_seqs: list, true_seqs: list, classes: list) -> dict:
    """Event-level metrics for one channel: overall + per anomaly class."""
    tp, fp, fn = detection.event_score(pred_seqs, true_seqs)
    per_type: dict[str, dict] = {}
    for kind in ("point", "contextual"):
        seqs = [t for t, c in zip(true_seqs, classes) if c == kind]
        k_tp, k_fp, k_fn = detection.event_score(pred_seqs, seqs) if seqs else (0, 0, 0)
        per_type[kind] = {
            "tp": k_tp, "fp": k_fp, "fn": k_fn, "total": len(seqs),
            **detection.rates(k_tp, k_fp, k_fn),
        }
    return {
        "tp": tp, "fp": fp, "fn": fn,
        "totalAnomalies": len(true_seqs),
        **detection.rates(tp, fp, fn),
        "perType": per_type,
    }


def evaluate_channel(chan_id: str, model: str = "lstm", data_root=None,
                     models_root=None, retrain: bool = False,
                     verbose: bool = False) -> dict:
    """Run one detector on one channel and return a JSON-able artifact."""
    labels = load_labels(data_root)
    row = labels[labels.chan_id == chan_id].iloc[0]
    spacecraft = str(row["spacecraft"])
    true_seqs = anomaly_sequences(row)
    classes = anomaly_classes(row, n_sequences=len(true_seqs))

    train = load_train(chan_id, data_root)
    test = load_test(chan_id, data_root)

    if model == "baseline":
        pred_seqs = baseline_sequences(train, test)
        return {
            "chan_id": chan_id, "spacecraft": spacecraft, "model": "baseline",
            "threshold": 3.0,
            "metrics": build_metrics(pred_seqs, true_seqs, classes),
            "sequences": {"true": true_seqs, "pred": pred_seqs},
            "series": None,
        }

    # ---------------------------------------------------------------- lstm
    mean, std = fit_scaling(train)
    ckpt_path = models_dir(models_root) / f"{chan_id}.pt"
    if ckpt_path.exists() and not retrain:
        model_obj, info = load_model(ckpt_path)
    else:
        model_obj, info = train_channel(chan_id, data_root, verbose=verbose)
        models_dir(models_root).mkdir(parents=True, exist_ok=True)
        save_model(model_obj, info, ckpt_path)

    window = int(info.get("window", WINDOW))
    scaled_test = apply_scaling(test, mean, std)
    X, _ = make_windows(scaled_test, window)

    # stream the windows through the model so long test files stay memory-safe
    n_windows = len(X)
    preds_scaled = np.empty(n_windows, dtype=np.float32)
    chunk = 512
    for i in range(0, n_windows, chunk):
        preds_scaled[i:i + chunk] = model_predict(
            model_obj, np.ascontiguousarray(X[i:i + chunk]))

    errors = np.abs(preds_scaled - scaled_test[window:, 0])
    smoothed = detection.smooth_errors(errors)
    threshold = detection.dynamic_threshold(smoothed)
    unpruned = detection.to_sequences(smoothed > threshold, offset=window)
    peaks = detection.sequence_peaks(unpruned, smoothed, window)
    pred_seqs = detection.prune_sequences(unpruned, peaks)

    preds_raw = preds_scaled * float(std[0]) + float(mean[0])
    return {
        "chan_id": chan_id, "spacecraft": spacecraft, "model": "lstm",
        "threshold": float(threshold),
        "metrics": build_metrics(pred_seqs, true_seqs, classes),
        "train": {"epochsRun": info.get("epochsRun"), "valLoss": info.get("valLoss"),
                  "trainLoss": info.get("trainLoss"), "seed": info.get("seed"),
                  "nFeatures": info.get("nFeatures")},
        "sequences": {"true": true_seqs, "pred": pred_seqs, "unpruned": unpruned},
        "series": {
            "offset": window,
            "smoothed": smoothed.tolist(),
            "predictions": preds_raw.tolist(),
            "flagged": pred_seqs,
        },
    }
