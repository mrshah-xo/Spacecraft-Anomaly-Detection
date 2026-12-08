"""Error smoothing, dynamic thresholding, pruning and event-level scoring.

This follows the NASA JPL paper's method (Hundman et al., 2018):

  - absolute prediction errors smoothed with an exponentially weighted
    moving average (span 30) so single noisy steps do not trigger alarms;
  - a nonparametric dynamic threshold picked WITHOUT looking at labels:
    scan z-scores from 2.5 up to 12 (the paper's sd_lim) and keep the cut
    with the best score (relative mean/std change of the errors kept below
    the cut, penalized by flagged volume and sequence count -- the paper's
    eq. 2). By default one threshold is selected over the whole series;
    config.THRESHOLD_BATCH switches to the paper's per-batch selection;
  - pruning of false positives: sequences are sorted by peak error
    (strongest first) and scanned together with the largest below-threshold
    (normal) error, Telemanom-style: peaks less than 13% apart queue the
    stronger one for removal, and a large ratio drop between consecutive
    peaks RESETS the queue (see prune_sequences);
  - event-level scoring: an anomaly counts as found if ANY flagged
    sequence overlaps it. Scoring point by point would let long
    anomalies count far more than short ones, and the numbers would not
    be comparable with the paper.

Flagged step numbers can be relative to the window predictions; callers
shift them by the window length (and, when scoring with a prepended
training context, map them back onto true test steps via
map_events_to_test) before comparing with anomaly_sequences.
"""

import numpy as np
import pandas as pd

from .config import (PRUNE_DROP, SMOOTHING_SPAN, THRESHOLD_BATCH,
                     Z_GRID_START, Z_GRID_STOP, Z_GRID_STEP)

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


def dynamic_thresholds(e, zs=None, batch: int | None = None) -> np.ndarray:
    """Per-step detection thresholds for a (smoothed) error series.

    Two modes, selected by config.THRESHOLD_BATCH (or the `batch` override):

      batch == 0 (default): ONE dynamic threshold is selected over the whole
        series and broadcast to every step. This preserves the behaviour the
        committed results were produced with, so numbers stay comparable.

      batch > 0: Telemanom-style batch selection, as the paper does -- the
        series is cut into consecutive batches of that many steps (the last
        batch may be short) and each batch picks its own best z cut from its
        OWN mean/std. Thresholding per batch lets the cut track slow drifts
        in the error level instead of being dominated by the loudest region.

    Returns an array the same length as `e`; callers flag with e > thresholds.
    Pruning stays a single global 13% pass in both modes (a deviation from
    Telemanom, which prunes per batch, but it keeps one scoring path).
    """
    e = np.asarray(e, dtype=float)
    batch = THRESHOLD_BATCH if batch is None else batch
    if batch and batch > 0 and len(e) > batch:
        out = np.empty_like(e)
        for start in range(0, len(e), batch):
            out[start:start + batch] = dynamic_threshold(e[start:start + batch], zs)
        return out
    return np.full(len(e), dynamic_threshold(e, zs))


def to_sequences(flags: np.ndarray, offset: int = 0) -> list:
    """Group consecutive flagged steps into [start, end] intervals and
    shift them back into original test-file step numbers via `offset`."""
    idx = np.flatnonzero(flags)
    if len(idx) == 0:
        return []
    splits = np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1)
    return [[int(s[0] + offset), int(s[-1] + offset)] for s in splits]


def map_events_to_test(seqs: list, context_len: int) -> list:
    """Map flagged [start, end] intervals from concatenated-series steps back
    onto true test-step indices.

    Scoring context: the first `window` test steps cannot form a full window
    of test history, so the series handed to the detector is the last
    `window` TRAINING steps followed by the test series. Without it the
    first window-length test steps were never scored and anomalies there
    always counted as misses. Detected events that fall entirely inside the
    prepended context region (training data, not test telemetry) are DROPPED;
    events straddling the boundary are clipped to the first test step.
    Labels only cover the test region, so the mapping keeps scoring aligned
    (concatenated-series step s corresponds to test step s - context_len).
    """
    out = []
    for s, e in seqs:
        t_start = max(int(s), context_len) - context_len
        t_end = int(e) - context_len
        if t_end < 0:
            continue  # entirely inside the prepended training context
        out.append([t_start, t_end])
    return out


def prune_sequences(seqs: list, peaks: list, drop: float = PRUNE_DROP,
                    normal_peak: float | None = None) -> list:
    """Prune false positives (the paper's 13% rule, with Telemanom's reset).

    Sequences are sorted by peak error, strongest first.

    With `normal_peak` (the largest error that stayed below the threshold --
    the production path always provides it) the scan mirrors Telemanom's
    ``Errors.prune_anoms`` (khundman/telemanom, telemanom/errors.py): the
    sorted peaks are walked WITH the normal level appended as a sentinel,
    and for every consecutive pair whose relative drop is below `drop` the
    STRONGER member is queued for removal; when a pair instead drops
    substantially (ratio >= drop) the queue is RESET -- Telemanom undoes the
    earlier removals at that point, because a large drop between
    consecutive candidates marks them as distinct anomalies rather than one
    cluster fading away. Whatever is still queued at the end is discarded.
    The reset is what keeps peaks like 10, 9.5, 9.0 above a normal level of
    2.0 all alive: the small drops inside the cluster queue removals, then
    the cliff down to the normal level wipes the queue -- while a cluster
    that fades gradually into the normal level is pruned entirely. NOTE: the
    exact ratio and the mark-the-stronger rule follow the original
    implementation's spirit; our scan marks by sorted position, where the
    original matches peaks by float equality (which misfires on duplicate
    peaks).

    `normal_peak=None` keeps the old legacy behaviour (used by tests and
    callers that have no error series at hand): the strongest sequence is
    kept unconditionally and each later one survives when its peak is at
    least `drop` below the PREVIOUS sequence in that sorted order (adjacent
    comparison, whether or not the previous one survived).
    """
    order = sorted(range(len(seqs)), key=lambda i: -peaks[i])
    if not order:
        return []

    if normal_peak is None:
        kept: list[int] = []
        for pos, i in enumerate(order):
            if pos == 0:
                kept.append(i)
                continue
            ref = peaks[order[pos - 1]]
            if ref <= 0 or (ref - peaks[i]) / ref >= drop:
                kept.append(i)
        return [seqs[i] for i in sorted(kept)]

    # Telemanom-style scan: candidate peaks strongest-first, with the normal
    # level as the final sentinel candidate.
    scan = [peaks[i] for i in order] + [normal_peak]
    to_remove: set[int] = set()
    for k in range(len(scan) - 1):
        stronger, weaker = scan[k], scan[k + 1]
        ratio = (stronger - weaker) / stronger if stronger > 0 else 0.0
        if ratio < drop:
            # not distinct from its weaker neighbour: queue the stronger
            to_remove.add(order[k])
        else:
            # Telemanom reset: a large ratio drop means everything queued so
            # far (all scored above the current, weaker candidate) is a set
            # of distinct anomalies -- restore them.
            to_remove.clear()
    return [seqs[i] for i in sorted(set(order) - to_remove)]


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


def _nearest_class(pred_seq: list, true_seqs: list, classes: list) -> str:
    """Class of the labeled sequence nearest to a flagged sequence.

    Distance is the gap in steps between the two intervals (0 when they
    touch or overlap). Ties keep the earlier labeled sequence, so the
    attribution is deterministic.
    """
    best_gap, best_kind = None, "contextual"
    for t, kind in zip(true_seqs, classes):
        gap = max(t[0] - pred_seq[1], pred_seq[0] - t[1], 0)
        if best_gap is None or gap < best_gap:
            best_gap, best_kind = gap, kind
    return best_kind


def event_score_by_class(pred_seqs: list, true_seqs: list, classes: list) -> dict:
    """Score point and contextual anomalies separately (per-type view).

    Per class: tp = LABELED sequences of that class that any flagged
    sequence overlaps -- the same direction as `event_score`. (The old code
    counted flagged sequences instead, so 3 flagged stretches overlapping
    one long labeled anomaly scored tp=3 against a total of 1 and run_all
    reported 300% recall.) fn = labeled sequences of that class that no
    flagged sequence overlaps.

    False positives (flagged sequences that overlap NO labeled sequence of
    ANY class) are attributed to the class of their NEAREST labeled
    sequence in test steps, so every false alarm is counted exactly once
    across the two per-class rows. (Before this fix each false positive
    was duplicated into BOTH rows, which inflated the pooled per-class FP
    counts up to 2x and forced the point and contextual precisions to move
    together.) Channels without labeled anomalies cannot attribute
    anything: their false positives stay only in the overall event score
    and both per-class rows report fp=0. tp <= total by construction, so
    per-class precision and recall are bounded [0, 1].
    """
    found = [any(_overlaps(p, t) for p in pred_seqs) for t in true_seqs]
    fp_seqs = [p for p in pred_seqs
               if not any(_overlaps(p, t) for t in true_seqs)]
    out = {}
    for kind in ("point", "contextual"):
        tp = int(sum(f for f, c in zip(found, classes) if c == kind))
        total = int(sum(1 for c in classes if c == kind))
        fp = sum(1 for p in fp_seqs
                 if true_seqs and _nearest_class(p, true_seqs, classes) == kind)
        out[kind] = {"tp": tp, "fp": fp, "fn": total - tp, "total": total,
                     **_rates(tp, fp, total - tp)}
    return out


def _step_set(seqs: list) -> set:
    steps: set = set()
    for s, e in seqs:
        steps.update(range(int(s), int(e) + 1))
    return steps


def point_score(pred_seqs: list, true_seqs: list) -> dict:
    """Point-wise (per test step) scoring, the companion to event_score.

    Event-level scoring asks 'was each labeled INTERVAL found at all';
    this view asks 'was each labeled STEP flagged'. A long contextual
    anomaly only partially covered by a flagged stretch counts once at the
    event level but fractionally here, so the two numbers answer different
    questions and belong side by side. Returns pooled counts over steps:
    tp = steps both flagged and labeled, fp = flagged but not labeled,
    total = labeled steps; precision = tp / flagged, recall = tp / total.
    """
    pred = _step_set(pred_seqs)
    true = _step_set(true_seqs)
    tp = len(pred & true)
    fp = len(pred - true)
    total = len(true)
    return {"tp": tp, "fp": fp, "total": total, **_rates(tp, fp, total - tp)}


def build_metrics(pred_seqs: list, true_seqs: list, classes: list) -> dict:
    """Event-level metrics for one channel: overall + per anomaly class
    + the point-wise (per step) companion view.

    Lives here (not in evaluate.py) so the scoring glue can be unit-tested
    without importing torch.
    """
    tp, fp, fn = event_score(pred_seqs, true_seqs)
    return {
        "tp": tp, "fp": fp, "fn": fn,
        "totalAnomalies": len(true_seqs),
        **_rates(tp, fp, fn),
        "perType": event_score_by_class(pred_seqs, true_seqs, classes),
        "stepwise": point_score(pred_seqs, true_seqs),
    }


def rates(tp, fp, fn) -> dict:
    return _rates(tp, fp, fn)
