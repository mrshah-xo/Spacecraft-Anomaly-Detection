"""Error smoothing, dynamic thresholding, pruning and event-level scoring.

This follows the NASA JPL paper's method (Hundman et al., 2018):

  - absolute prediction errors smoothed with an exponentially weighted
    moving average (span 30) so single noisy steps do not trigger alarms;
  - a nonparametric dynamic threshold picked WITHOUT looking at labels:
    scan z-scores from 2.5 up to 10 and keep the cut with the best score
    (relative mean/std change of the errors kept below the cut, penalized
    by flagged volume and sequence count -- the paper's eq. 2);
  - pruning of false positives: sequences are sorted by peak error
    (strongest first) and a sequence is discarded when its peak is less
    than 13% below the peak of the PREVIOUS sequence in that sorted order;
    the strongest sequence is discarded when it does not exceed the largest
    below-threshold (normal) error by 13%, so a lone weak sequence can be
    pruned too;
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

from .config import (PRUNE_DROP, SMOOTHING_SPAN, Z_GRID_START, Z_GRID_STOP,
                     Z_GRID_STEP)

SMOOTH_SPAN = SMOOTHING_SPAN
THRESHOLD_ZGRID = np.arange(Z_GRID_START, Z_GRID_STOP, Z_GRID_STEP)
PRUNE_DROP = PRUNE_DROP


def smooth_errors(errors, span: int = SMOOTH_SPAN) -> np.ndarray:
    return pd.Series(np.abs(errors)).ewm(span=span).mean().values


def threshold_score(e: np.ndarray, eps: float) -> float:
    """The paper's threshold score (eq. 2): the RELATIVE mean change and the
    relative std change of the errors kept below the cut, divided by the
    flagged volume plus the squared number of separate sequences."""
    above = e > eps
    below = e[~above]
    if not above.any() or len(below) < 2 or below.std() == 0:
        return -np.inf
    if e.mean() <= 0 or e.std() <= 0:
        return -np.inf
    n_seq = int(np.sum(np.diff(above.astype(int)) == 1) + above[0])
    return (
        (e.mean() - below.mean()) / e.mean()
        + (e.std() - below.std()) / e.std()
    ) / (above.sum() + n_seq ** 2)


def dynamic_threshold(e: np.ndarray, zs=None) -> float:
    """The paper's nonparametric dynamic threshold (no labels involved)."""
    zs = THRESHOLD_ZGRID if zs is None else zs
    best = float(e.mean() + zs[-1] * e.std())
    best_score = -np.inf
    for z in zs:
        eps = e.mean() + z * e.std()
        score = threshold_score(e, eps)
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


def prune_sequences(seqs: list, peaks: list, drop: float = PRUNE_DROP,
                    normal_peak: float | None = None) -> list:
    """Prune false positives (the paper's 13% rule).

    Sequences are sorted by peak error, strongest first. A sequence is
    discarded when its peak is less than `drop` (13%) below the peak of
    the PREVIOUS sequence in that sorted order (adjacent comparison,
    whether or not the previous one survived -- the paper compares
    neighbouring sequences, not the last kept one).

    The strongest sequence has no previous sequence, so it is compared
    against `normal_peak`, the largest error that stayed below the
    threshold: if it does not exceed the normal error by at least `drop`,
    it is discarded too. Without this, a lone weak sequence could never
    be pruned (the first sequence used to be kept unconditionally).

    `normal_peak=None` keeps the old keep-first behaviour (used by tests
    and callers that have no error series at hand).
    """
    order = sorted(range(len(seqs)), key=lambda i: -peaks[i])
    if not order:
        return []
    kept: list[int] = []
    for pos, i in enumerate(order):
        if pos == 0:
            # strongest sequence: its reference is the largest NORMAL error,
            # which sits BELOW the peak -- it survives only when it exceeds
            # the normal error by at least `drop`
            if normal_peak is not None and normal_peak > 0 \
                    and (peaks[i] - normal_peak) / normal_peak < drop:
                continue
            kept.append(i)
            continue
        ref = peaks[order[pos - 1]]
        if ref <= 0 or (ref - peaks[i]) / ref >= drop:
            kept.append(i)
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
    """Score point and contextual anomalies separately (per-type view).

    Per class: tp = flagged sequences overlapping at least one labeled
    sequence of THAT class; fn = labeled sequences of that class no
    flagged sequence overlaps; fp = flagged sequences that overlap NO
    labeled sequence of ANY class. A detection that correctly flags a
    point anomaly is therefore never counted against the contextual
    class (it used to be, which understated per-class precision).
    """
    unmatched = [p for p in pred_seqs if not any(_overlaps(p, t) for t in true_seqs)]
    out = {}
    for kind in ("point", "contextual"):
        seqs = [t for t, c in zip(true_seqs, classes) if c == kind]
        if seqs:
            tp = int(sum(any(_overlaps(p, t) for t in seqs) for p in pred_seqs))
            fn = int(sum(not any(_overlaps(p, t) for p in pred_seqs) for t in seqs))
            fp = len(unmatched)
        else:
            tp, fp, fn, _ = 0, 0, 0, len(seqs)
        out[kind] = {"tp": tp, "fp": fp, "fn": fn, "total": len(seqs), **_rates(tp, fp, fn)}
    return out


def build_metrics(pred_seqs: list, true_seqs: list, classes: list) -> dict:
    """Event-level metrics for one channel: overall + per anomaly class.

    Lives here (not in evaluate.py) so the scoring glue can be unit-tested
    without importing torch.
    """
    tp, fp, fn = event_score(pred_seqs, true_seqs)
    return {
        "tp": tp, "fp": fp, "fn": fn,
        "totalAnomalies": len(true_seqs),
        **_rates(tp, fp, fn),
        "perType": event_score_by_class(pred_seqs, true_seqs, classes),
    }


def rates(tp, fp, fn) -> dict:
    return _rates(tp, fp, fn)
