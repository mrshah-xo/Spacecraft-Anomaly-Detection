"""Unit tests for the detection/scoring layer (src/detection.py).

These are regression tests for the bugs found in the external code review:
per-class false positives, the pruning rule, and the dynamic-threshold
score formula. Everything here imports numpy/pandas only -- no torch.
"""

import numpy as np
import pytest

from src.detection import (build_metrics, dynamic_threshold,
                           dynamic_thresholds, event_score,
                           event_score_by_class, map_events_to_test,
                           point_score, prune_sequences, smooth_errors,
                           threshold_score, to_sequences)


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
    # a detection overlapping nothing is attributed to its NEAREST labeled
    # sequence and counted exactly once across the two class rows (third
    # review: the old code duplicated every FP into BOTH class rows)
    m2 = build_metrics([[500, 510]], true, classes)
    assert m2["perType"]["point"]["fp"] == 0    # 380 steps away from [100,120]
    assert m2["perType"]["contextual"]["fp"] == 1  # only 120 steps from [300,380]
    assert m2["fp"] == 1


def test_per_class_fp_attribution_partitions_the_overall_fp():
    # every unexplained detection lands in exactly one class row, so the
    # per-class FP counts sum to the overall FP count (the old double
    # attribution inflated the pooled per-class FP totals up to 2x)
    pred = [[600, 610], [900, 910], [50, 60]]
    true = [[1000, 1010], [200, 260]]
    classes = ["point", "contextual"]
    m = build_metrics(pred, true, classes)
    assert m["fp"] == 3
    assert m["perType"]["point"]["fp"] == 1       # [900,910] is 90 steps from the point label
    assert m["perType"]["contextual"]["fp"] == 2  # the other two sit nearest the contextual label
    assert m["perType"]["point"]["fp"] + m["perType"]["contextual"]["fp"] == m["fp"]


def test_fp_tie_keeps_the_earlier_labeled_sequence():
    # equidistant labels: the earlier one wins, so attribution is deterministic
    pred = [[400, 410]]
    true = [[300, 310], [500, 510]]
    classes = ["contextual", "point"]
    m = build_metrics(pred, true, classes)
    assert m["perType"]["contextual"]["fp"] == 1
    assert m["perType"]["point"]["fp"] == 0


def test_no_labeled_anomalies_cannot_attribute_fp():
    # a channel with no labels cannot blame an FP on any class: the false
    # alarms stay in the overall event score only
    m = build_metrics([[0, 5], [50, 60]], [], [])
    assert m["fp"] == 2
    assert m["perType"]["point"]["fp"] == 0
    assert m["perType"]["contextual"]["fp"] == 0
    assert m["perType"]["point"]["total"] == 0


def test_point_score_counts_steps():
    # event-level says 'both labeled intervals were found'; point-wise says
    # 8 of 20 flagged steps were labeled, 8 of 13 labeled steps were flagged
    out = point_score([[0, 9], [50, 59]], [[5, 14], [52, 54]])
    assert out["tp"] == 8 and out["fp"] == 12 and out["total"] == 13
    assert out["precision"] == 0.4
    # rates come back unrounded from point_score; the sweep rounds at pooling
    assert round(out["recall"], 4) == 0.6154


def test_point_score_degenerate_inputs():
    assert point_score([[10, 19]], [[10, 19]])["recall"] == 1.0
    missed = point_score([], [[0, 5]])
    assert missed["tp"] == 0 and missed["total"] == 6 and missed["recall"] == 0.0
    spurious = point_score([[0, 5]], [])
    assert spurious["fp"] == 6 and spurious["total"] == 0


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
# Bug 1 (second review): per-class tp counted FLAGGED sequences overlapping a
# labeled sequence of that class, while the overall event_score counts
# LABELED anomalies that were found. Three flagged stretches over one long
# labeled anomaly scored per-class tp=3 against total=1 -> recall 3.0 (300%)
# --------------------------------------------------------------------------

def test_per_class_recall_cannot_exceed_one():
    # regression: the old code returned perType point recall = 3.0 here
    pred = [[0, 10], [2, 8], [4, 6]]
    true = [[0, 10]]
    classes = ["point"]
    m = build_metrics(pred, true, classes)
    assert m["perType"]["point"]["tp"] == 1
    assert m["perType"]["point"]["total"] == 1
    assert m["perType"]["point"]["recall"] == 1.0
    assert 0.0 <= m["perType"]["point"]["precision"] <= 1.0
    # the overall event score was already correct: one labeled anomaly found
    assert m["tp"] == 1 and m["totalAnomalies"] == 1


def test_per_class_metrics_are_bounded_for_both_classes():
    pred = [[0, 10], [1, 9], [2, 8], [200, 210]]
    true = [[0, 10], [50, 70]]
    classes = ["contextual", "point"]
    m = build_metrics(pred, true, classes)
    for kind in ("point", "contextual"):
        view = m["perType"][kind]
        assert 0.0 <= view["precision"] <= 1.0
        assert 0.0 <= view["recall"] <= 1.0
        assert view["tp"] <= view["total"]
    # one labeled contextual anomaly found, the labeled point missed
    assert m["perType"]["contextual"]["tp"] == 1
    assert m["perType"]["point"]["fn"] == 1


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
# Bug 2 (second review): Telemanom resets earlier removals when the sorted
# peaks drop substantially later in the list (khundman/telemanom
# Errors.prune_anoms: the removal queue is cleared on a large ratio drop)
# --------------------------------------------------------------------------

def test_prune_reset_restores_earlier_removals():
    # peaks 10, 9.5, 9.0 over a normal level of 2.0: the small drops inside
    # the cluster queue the stronger sequences for removal, then the cliff
    # down to the normal level (78% >= 13%) RESETS the queue, so all three
    # survive as distinct anomalies (the old adjacent rule kept only 10.0)
    seqs = [[0, 1], [10, 11], [20, 21]]
    peaks = [10.0, 9.5, 9.0]
    assert prune_sequences(seqs, peaks, normal_peak=2.0) == seqs


def test_prune_cluster_fading_into_noise_is_pruned():
    # without a cliff before the noise floor the queue survives to the end:
    # the 9.0 -> 2.15 drop resets earlier removals, but 2.15 is only 7%
    # above the normal level 2.0, so it stays queued and is dropped
    seqs = [[0, 1], [10, 11], [20, 21], [30, 31]]
    peaks = [10.0, 9.5, 9.0, 2.15]
    assert prune_sequences(seqs, peaks, normal_peak=2.0) == \
        [[0, 1], [10, 11], [20, 21]]


def test_prune_lone_sequence_close_to_normal_is_dropped():
    # telemanom's sentinel pair: a lone sequence within 13% of the largest
    # below-threshold error is not distinct from noise
    assert prune_sequences([[5, 9]], [0.35], normal_peak=0.32) == []
    assert prune_sequences([[5, 9]], [3.0], normal_peak=0.5) == [[5, 9]]


# --------------------------------------------------------------------------
# Threshold batching (config.THRESHOLD_BATCH): 0 = one cut over the whole
# series (committed-results behaviour), > 0 = telemanom-style per-batch cut
# --------------------------------------------------------------------------

def test_dynamic_thresholds_global_default_matches_scalar():
    rng = np.random.default_rng(11)
    e = np.abs(rng.normal(0, 1, 800))
    e[300:330] += 10
    t = dynamic_threshold(e)
    arr = dynamic_thresholds(e)
    assert arr.shape == e.shape
    assert np.all(arr == t)
    # an explicit batch larger than the series degrades to the global cut
    assert np.all(dynamic_thresholds(e, batch=10_000) == t)


def test_dynamic_thresholds_batch_tracks_local_error_level():
    # two regimes: quiet noise (sigma 1) then loud noise (sigma 8). One
    # global cut sits far above almost all quiet-region errors; per-batch
    # selection picks a low cut for the quiet batches and a high one for
    # the loud batches
    rng = np.random.default_rng(5)
    quiet = np.abs(rng.normal(0, 1, 500))
    loud = np.abs(rng.normal(0, 8, 500))
    e = np.concatenate([quiet, loud])
    arr = dynamic_thresholds(e, batch=250)
    assert arr.shape == e.shape
    # one threshold per batch: constant within a batch, low for quiet,
    # high for loud
    assert arr[0] == arr[249] and arr[250] == arr[499]
    assert arr[0] < arr[250]
    # and the batched cut flags quiet-region errors the global cut misses
    global_flags = e > dynamic_threshold(e)
    batch_flags = e > arr
    assert batch_flags[:250].sum() > global_flags[:250].sum()


def test_dynamic_thresholds_batch_handles_degenerate_chunks():
    # constant chunks have zero std; the fallback cut must not crash and
    # must not flag anything
    e = np.ones(10)
    arr = dynamic_thresholds(e, batch=4)
    assert arr.shape == e.shape
    assert not np.any(e > arr)


# --------------------------------------------------------------------------
# scoring context: events detected over the concatenated (context + test)
# series are dropped inside the prepended context and mapped onto test steps
# --------------------------------------------------------------------------

def test_map_events_to_test_drops_context_and_shifts():
    # window = context length = 250: detected events are in concatenated-
    # series steps; the context region is steps [0, 250)
    cat = [[0, 10], [240, 300], [400, 410]]  # inside, straddling, pure test
    assert map_events_to_test(cat, context_len=250) == [[0, 50], [150, 160]]
    # no context at all: identity
    assert map_events_to_test([[5, 9]], context_len=0) == [[5, 9]]
    assert map_events_to_test([], 250) == []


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
