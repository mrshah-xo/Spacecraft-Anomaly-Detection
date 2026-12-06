"""Unit tests for data handling (src/data.py): label merging, scaling guards
and windowing. No torch required."""

import numpy as np
import pytest

from src.data import (anomaly_classes, anomaly_sequences, apply_scaling,
                      fit_scaling, load_labels, make_windows)


def _write_labels(tmp_path, rows):
    import pandas as pd

    pd.DataFrame(rows).to_csv(tmp_path / "labeled_anomalies.csv", index=False)
    return tmp_path


# --------------------------------------------------------------------------
# Bug 5: P-2 ships twice in labeled_anomalies.csv; .iloc[0] scored 104
# anomalies instead of 105
# --------------------------------------------------------------------------

def test_load_labels_merges_duplicate_channels(tmp_path):
    root = _write_labels(tmp_path, [
        {"chan_id": "P-2", "spacecraft": "SMAP",
         "anomaly_sequences": "[[3423, 3464]]", "class": "[point]",
         "num_values": 42},
        {"chan_id": "P-2", "spacecraft": "SMAP",
         "anomaly_sequences": "[[9019, 9076]]", "class": "[point]",
         "num_values": 58},
        {"chan_id": "P-1", "spacecraft": "SMAP",
         "anomaly_sequences": "[[100, 150]]", "class": "[contextual]",
         "num_values": 51},
    ])
    labels = load_labels(root)
    assert len(labels) == 2  # one row per unique channel
    p2 = labels[labels.chan_id == "P-2"].iloc[0]
    seqs = anomaly_sequences(p2)
    assert seqs == [[3423, 3464], [9019, 9076]]
    assert anomaly_classes(p2, n_sequences=len(seqs)) == ["point", "point"]
    # the non-duplicated channel is untouched
    p1 = labels[labels.chan_id == "P-1"].iloc[0]
    assert anomaly_sequences(p1) == [[100, 150]]


def test_load_labels_passthrough_without_duplicates(tmp_path):
    root = _write_labels(tmp_path, [
        {"chan_id": "T-1", "spacecraft": "MSL",
         "anomaly_sequences": "[[5, 9]]", "class": "[point]", "num_values": 5},
    ])
    labels = load_labels(root)
    assert len(labels) == 1
    assert anomaly_sequences(labels.iloc[0]) == [[5, 9]]


# --------------------------------------------------------------------------
# Bug 4: near-constant training columns blew the scaled values (and the
# D-5 threshold, which reached ~9.5e3) through the weak std guard
# --------------------------------------------------------------------------

def test_apply_scaling_guards_zero_std_columns():
    train = np.array([[1.0, 5.0], [1.0, 5.0], [1.0, 6.0]])
    mean, std = fit_scaling(train)
    scaled = apply_scaling(np.array([[1.0, 5.0]]), mean, std)
    assert np.all(np.isfinite(scaled))


def test_apply_scaling_bounds_near_constant_columns():
    train = np.full((10, 1), 2.0) + np.arange(10).reshape(-1, 1) * 1e-7
    mean, std = fit_scaling(train)
    assert std[0] > 1e-8  # the old guard would NOT have caught this
    scaled = float(apply_scaling(np.array([[10.0]]), mean, std)[0, 0])
    assert abs(scaled) <= 100.0


def test_apply_scaling_keeps_ordinary_values_unscaled():
    train = np.arange(100.0).reshape(-1, 1)
    mean, std = fit_scaling(train)
    x = np.array([[train.mean()]])
    assert float(apply_scaling(x, mean, std)[0, 0]) == pytest.approx(0.0, abs=1e-9)
    # a 2-sigma deviation is not clipped or distorted
    two_sigma = float(train.mean() + 2 * std[0])
    assert float(apply_scaling(np.array([[two_sigma]]), mean, std)[0, 0]) == \
        pytest.approx(2.0, rel=1e-6)


def test_apply_scaling_scales_test_with_train_statistics():
    train = np.arange(100.0).reshape(-1, 1)
    mean, std = fit_scaling(train)
    test = np.array([[100.0]])  # one sigma above the training max
    scaled = float(apply_scaling(test, mean, std)[0, 0])
    assert scaled == pytest.approx((100.0 - mean[0]) / std[0], rel=1e-6)


# --------------------------------------------------------------------------
# windowing and label parsing
# --------------------------------------------------------------------------

def test_make_windows_shapes_and_content():
    x = np.arange(20.0).reshape(-1, 1)
    X, y = make_windows(x, window=5)
    assert X.shape == (15, 5, 1)
    assert y.shape == (15,)
    assert float(X[0, 0, 0]) == 0.0
    assert float(y[0]) == 5.0


def test_make_windows_rejects_short_channels():
    with pytest.raises(ValueError):
        make_windows(np.arange(4.0).reshape(-1, 1), window=5)


def test_anomaly_classes_padding():
    row = {"class": "[contextual, point]"}
    assert anomaly_classes(row) == ["contextual", "point"]
    assert anomaly_classes(row, n_sequences=4) == \
        ["contextual", "point", "contextual", "point"]
    empty = {"class": "[]"}
    assert anomaly_classes(empty, n_sequences=2) == ["contextual", "contextual"]
