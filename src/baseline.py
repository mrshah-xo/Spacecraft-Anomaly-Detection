"""Baseline: a simple z-score threshold on the raw signal.

Flag every test step where the raw telemetry value is more than 3
standard deviations away from the training mean, then score it exactly
like the model (event level, via detection.build_metrics). It catches
spikes but misses most contextual anomalies, which is the number to beat.

`detect_baseline` is the single entry point, shared by the sweep
(src.evaluate) and the dashboard CLI (src.run_channel) so both score the
baseline identically, pruning included.
"""

import numpy as np

from . import detection

Z_SCORE = 3.0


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
