"""Baseline: a simple z-score threshold on the raw signal.

Flag every test step where the raw telemetry value is more than 3
standard deviations away from the training mean, then score it exactly
like the model (event level). It catches spikes but misses most
contextual anomalies, which is the number to beat.
"""

import numpy as np

from . import detection
from .data import anomaly_classes, anomaly_sequences

Z_SCORE = 3.0


def baseline_sequences(train: np.ndarray, test: np.ndarray, z: float = Z_SCORE) -> list:
    mean, std = train[:, 0].mean(), train[:, 0].std()
    std = std if std > 1e-8 else 1.0
    flags = np.abs((test[:, 0] - mean) / std) > z
    return detection.to_sequences(flags, offset=0)


def detect_baseline(train: np.ndarray, test: np.ndarray, z: float = Z_SCORE):
    """Full baseline detection: flag raw z-score outliers, then prune with
    the same 13% rule the LSTM uses, so both detectors get identical
    post-processing and the sweep and the dashboard score the baseline the
    same way.

    Returns (pred_seqs, unpruned, zscores, threshold).
    """
    mean, std = train[:, 0].mean(), train[:, 0].std()
    std = std if std > 1e-8 else 1.0
    zscores = np.abs((test[:, 0] - mean) / std)
    unpruned = detection.to_sequences(zscores > z, offset=0)
    peaks = [float(zscores[s:e + 1].max()) for s, e in unpruned]
    below = zscores[zscores <= z]
    normal_peak = float(below.max()) if below.size else None
    pred_seqs = (detection.prune_sequences(unpruned, peaks, normal_peak=normal_peak)
                 if unpruned else [])
    return pred_seqs, unpruned, zscores, float(z)


def run_baseline(train: np.ndarray, test: np.ndarray, true_seqs: list):
    """Returns (pred_seqs, tp, fp, fn)."""
    pred_seqs = baseline_sequences(train, test)
    tp, fp, fn = detection.event_score(pred_seqs, true_seqs)
    return pred_seqs, tp, fp, fn


def score_channel(row, train=None, test=None, data_root=None) -> dict:
    """Convenience wrapper used by evaluate.py: takes a labeled_anomalies
    row and returns the baseline metrics for that channel."""
    from .data import load_test, load_train

    train = load_train(row["chan_id"], data_root) if train is None else train
    test = load_test(row["chan_id"], data_root) if test is None else test
    true_seqs = anomaly_sequences(row)
    pred_seqs, tp, fp, fn = run_baseline(train, test, true_seqs)
    return {
        "pred_seqs": pred_seqs,
        "tp": tp, "fp": fp, "fn": fn,
        "perType": detection.event_score_by_class(pred_seqs, true_seqs, anomaly_classes(row)),
    }
