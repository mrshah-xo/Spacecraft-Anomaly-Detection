"""Unit tests for the detection/scoring layer (src/detection.py).

These are regression tests for the bugs found in the external code review:
per-class false positives, the pruning rule, and the dynamic-threshold
score formula. Everything here imports numpy/pandas only -- no torch.
"""

import numpy as np
import pytest

from src.detection import (build_metrics, dynamic_threshold, event_score,
                           event_score_by_class, prune_sequences,
                           smooth_errors, threshold_score, to_sequences)


# --------------------------------------------------------------------------
# Bug 1: per-class precision counted cross-class detections as false positives
# --------------------------------------------------------------------------

def test_point_detection_is_not_a_contextual_false_positive():
    # regression: one detection overlapping a point anomaly used to be
    # scored as contextual fp=1, understating the per-class table
    pred = [[100, 120]]
    true = [[100, 120], [300, 380]]
    classes = ["point", "contextual"]
    m = build_metrics(pred, true, classes)
    assert m["perType"]["point"]["tp"] == 1
    assert m["perType"]["point"]["fp"] == 0
    assert m["perType"]["contextual"]["tp"] == 0
    assert m["perType"]["contextual"]["fn"] == 1
    # a detection overlapping nothing is a false alarm for BOTH classes
    m2 = build_metrics([[500, 510]], true, classes)
    assert m2["perType"]["point"]["fp"] == 1
    assert m2["perType"]["contextual"]["fp"] == 1


def test_event_score_by_class_reports_totals():
    seqs = [[0, 10], [50, 60], [100, 110]]
    classes = ["point", "contextual", "point"]
    out = event_score_by_class([[0, 10]], seqs, classes)
    assert out["point"]["total"] == 2
    assert out["contextual"]["total"] == 1
    assert out["point"]["tp"] == 1
    assert out["contextual"]["fn"] == 1


def test_build_metrics_conserves_anomaly_count():
    m = build_metrics([[0, 5]], [[0, 5], [50, 60], [100, 110]],
                      ["point", "contextual", "point"])
    assert m["tp"] + m["fn"] == m["totalAnomalies"] == 3


# --------------------------------------------------------------------------
# Bug 2: the pruning rule
# --------------------------------------------------------------------------

def test_prune_compares_adjacent_sequences_in_sorted_order():
    # paper rule: each sequence is compared with the PREVIOUS sequence in
    # peak-sorted order (not with the last kept one). [1.0, 0.95, 0.5]:
    # 0.95 is 5% below 1.0 -> dropped; 0.5 is 47% below its neighbour 0.95
    # -> kept.
    seqs = [[0, 1], [10, 11], [20, 21]]
    peaks = [1.0, 0.95, 0.5]
    assert prune_sequences(seqs, peaks) == [[0, 1], [20, 21]]


def test_prune_cascade_differs_from_last_kept_comparison():
    # where adjacent and last-kept semantics actually diverge:
    # [1.0, 0.9, 0.8] -- 0.9 is 10% below 1.0 (dropped), and 0.8 is 11%
    # below ITS NEIGHBOUR 0.9 (dropped too), although it is 20% below the
    # last kept peak (the old code kept it)
    seqs = [[0, 1], [10, 11], [20, 21]]
    peaks = [1.0, 0.9, 0.8]
    assert prune_sequences(seqs, peaks) == [[0, 1]]


def test_prune_lone_weak_sequence_against_normal_error():
    # a single sequence whose peak barely exceeds the largest below-threshold
    # error is pruned (it used to be kept unconditionally)
    assert prune_sequences([[5, 9]], [0.35], normal_peak=0.32) == []
    assert prune_sequences([[5, 9]], [3.0], normal_peak=0.5) == [[5, 9]]
    # legacy behaviour preserved when no error series is available
    assert prune_sequences([[5, 9]], [0.35]) == [[5, 9]]


def test_prune_empty_and_unsorted_input():
    assert prune_sequences([], []) == []
    # input need not be sorted by peak; 0.5 is 50% below its stronger
    # neighbour, so both sequences survive (returned in input order)
    seqs = [[20, 21], [0, 1]]
    peaks = [0.5, 1.0]
    assert prune_sequences(seqs, peaks) == [[20, 21], [0, 1]]


# --------------------------------------------------------------------------
# Bug 10: the dynamic-threshold score is the paper's RELATIVE mean change
# --------------------------------------------------------------------------

def test_threshold_score_uses_relative_mean_change():
    # dividing the mean change by the mean makes the score invariant under
    # uniform scaling of the error series (the old raw-mean version scaled
    # linearly with the data)
    rng = np.random.default_rng(7)
    e = np.abs(rng.normal(0, 1, 500))
    e[50:60] += 15
    eps = e.mean() + 4 * e.std()
    assert threshold_score(e, eps) > 0
    # the cut must scale with the series for the invariance to hold
    assert np.isclose(threshold_score(e, eps),
                      threshold_score(e * 10, eps * 10), rtol=1e-9)


def test_threshold_score_rejects_degenerate_cuts():
    e = np.ones(10)
    assert threshold_score(e, 0.5) == -np.inf  # everything above, no below


def test_dynamic_threshold_flags_outlier_stretch():
    rng = np.random.default_rng(3)
    e = np.abs(rng.normal(0, 1, 1000))
    e[200:230] += 12
    t = dynamic_threshold(e)
    assert e.mean() + 2.5 * e.std() - 1e-9 <= t <= e.mean() + 10 * e.std() + 1e-9
    flagged = to_sequences(e > t)
    assert any(s <= 200 and end >= 229 for s, end in flagged)


# --------------------------------------------------------------------------
# sequence grouping and smoothing
# --------------------------------------------------------------------------

def test_to_sequences_groups_and_offsets():
    flags = np.array([0, 1, 1, 0, 0, 1, 0], dtype=bool)
    assert to_sequences(flags) == [[1, 2], [5, 5]]
    assert to_sequences(flags, offset=250) == [[251, 252], [255, 255]]
    assert to_sequences(np.zeros(5, dtype=bool)) == []


def test_smooth_errors_absolute_and_shaped():
    out = smooth_errors(np.array([3.0, -4.0, 0.0, 0.0]))
    assert out.shape == (4,)
    assert np.all(out >= 0)
    assert np.isclose(out[0], 3.0)


def test_event_score_counts_overlap_once():
    pred = [[0, 10], [50, 60]]
    true = [[5, 8]]
    assert event_score(pred, true) == (1, 1, 0)
    assert event_score([], true) == (0, 0, 1)
    assert event_score([[0, 10]], []) == (0, 1, 0)
