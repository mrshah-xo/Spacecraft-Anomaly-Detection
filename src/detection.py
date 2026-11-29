"""Error smoothing, dynamic thresholding, pruning and event-level scoring.

This follows the NASA JPL paper's method:

  - absolute prediction errors smoothed with an exponentially weighted
    moving average (span 30) so single noisy steps do not trigger alarms;
  - a nonparametric dynamic threshold picked WITHOUT looking at labels:
    scan z-scores from 2.5 up to 10 and keep the cut that removes the
    most extreme errors while flagging as few points and as few separate
    sequences as possible;
  - pruning of flagged sequences whose peak error drops less than 13%
    below the previous (stronger) sequence, which raises precision;
  - event-level scoring: an anomaly counts as found if ANY flagged
    sequence overlaps it. Scoring point by point would let long
    anomalies count far more than short ones, and the numbers would not
    be comparable with the paper.

Flagged step numbers are relative to the window predictions, so they are
shifted by the window length before being compared with
anomaly_sequences (whose indices are test-file steps).
"""

import numpy as np
import pandas as pd

SMOOTH_SPAN = 30
THRESHOLD_ZGRID = np.arange(2.5, 10.5, 0.5)
PRUNE_DROP = 0.13


def smooth_errors(errors, span: int = SMOOTH_SPAN) -> np.ndarray:
    return pd.Series(np.abs(errors)).ewm(span=span).mean().values


def dynamic_threshold(e: np.ndarray, zs=None) -> float:
    """The paper's nonparametric dynamic threshold (no labels involved)."""
    zs = THRESHOLD_ZGRID if zs is None else zs
    best = float(e.mean() + zs[-1] * e.std())
    best_score = -np.inf
    for z in zs:
        eps = e.mean() + z * e.std()
        above = e > eps
        below = e[~above]
        if not above.any() or len(below) < 2 or below.std() == 0:
            continue
        n_seq = int(np.sum(np.diff(above.astype(int)) == 1) + above[0])
        score = ((e.mean() - below.mean()) + (e.std() - below.std()) / e.std()) \
            / (above.sum() + n_seq ** 2)
        if score > best_score:
            best, best_score = float(eps), score
    return best


def to_sequences(flags: np.ndarray, offset: int = 0) -> list:
    """Group consecutive flagged steps into [start, end] intervals and
    shift them back into original test-file step numbers via `offset`."""
    idx = np.flatnonzero(flags)
    if len(idx) == 0:
        return []
    splits = np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1)
    return [[int(s[0] + offset), int(s[-1] + offset)] for s in splits]


def prune_sequences(seqs: list, peaks: list, drop: float = PRUNE_DROP) -> list:
    """Sort flagged sequences by their highest error (strongest first).

    When the drop from one sequence to the next is under `drop` (13%),
    treat the smaller ones as normal and discard them.
    """
    order = sorted(range(len(seqs)), key=lambda i: -peaks[i])
    kept, ref = [], None
    for i in order:
        if ref is None or ref <= 0 or (ref - peaks[i]) / ref >= drop:
            kept.append(i)
            ref = peaks[i]
    return [seqs[i] for i in sorted(kept)]


def sequence_peaks(seqs: list, smoothed: np.ndarray, offset: int) -> list:
    """Peak smoothed error of each [start, end] sequence (in test steps)."""
    return [float(smoothed[max(0, s - offset):e - offset + 1].max()) for s, e in seqs]


def _overlaps(a, b) -> bool:
    return a[0] <= b[1] and b[0] <= a[1]


def event_score(pred_seqs: list, true_seqs: list):
    """Event-level scoring: an anomaly counts as found if ANY flagged
    sequence overlaps it. Returns (tp, fp, fn)."""
    found = [any(_overlaps(p, t) for p in pred_seqs) for t in true_seqs]
    tp = int(sum(found))
    fn = len(found) - tp
    fp = int(sum(1 for p in pred_seqs if not any(_overlaps(p, t) for t in true_seqs)))
    return tp, fp, fn


def _rates(tp, fp, fn):
    return {
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "recall": tp / (tp + fn) if tp + fn else 0.0,
    }


def event_score_by_class(pred_seqs: list, true_seqs: list, classes: list) -> dict:
    """Score point and contextual anomalies separately (per-type view)."""
    out = {}
    for kind in ("point", "contextual"):
        seqs = [t for t, c in zip(true_seqs, classes) if c == kind]
        tp, fp, fn = event_score(pred_seqs, seqs) if seqs else (0, 0, 0)
        out[kind] = {"tp": tp, "fp": fp, "fn": fn, **_rates(tp, fp, fn)}
    return out


def rates(tp, fp, fn) -> dict:
    return _rates(tp, fp, fn)
