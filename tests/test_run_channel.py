"""Unit tests for the dashboard CLI (src/run_channel.py): the training
presets, severity bands, alert building and a full baseline run that
writes every artifact file the dashboard reads. The end-to-end run uses
the deterministic z-score detector on a synthetic channel, so no torch
training is involved and no dataset download is needed."""

import json

import numpy as np
import pandas as pd
import pytest

from src.config import MAX_EPOCHS
from src.run_channel import (build_alerts, resolve_max_epochs, run, severity,
                             value_stats)


def test_resolve_max_epochs_presets():
    # the dashboard 'turbo' preset caps the budget at 10 epochs
    assert resolve_max_epochs(quick=True) == 10
    assert resolve_max_epochs(quick=True, epochs=25) == 10
    assert resolve_max_epochs(epochs=7) == 7
    # no arguments -> the paper budget from config.py
    assert resolve_max_epochs() == MAX_EPOCHS


def test_severity_bands_and_scores():
    assert severity(10.0, 2.0) == ("high", 100)   # ratio 5.0, score capped
    assert severity(3.0, 2.0) == ("high", 68)     # ratio 1.5
    assert severity(2.2, 2.0) == ("medium", 35)   # ratio 1.1
    assert severity(2.0, 2.0) == ("low", 28)      # ratio 1.0
    assert severity(0.0, 2.0) == ("low", 5)       # ratio 0 floors at 5


def test_value_stats_segment_inclusive_end():
    signal = np.array([1.0, 2.0, 3.0, 4.0, 5.0])
    s = value_stats(signal, 1, 3, train_mean=0.0, train_std=1.0)
    assert s["mean"] == 3.0 and s["min"] == 2.0 and s["max"] == 4.0
    assert s["trainMean"] == 0.0 and s["trainStd"] == 1.0


def test_build_alerts_verdicts_nature_and_evidence():
    pred = [[10, 20], [100, 110]]
    true = [[10, 20]]
    classes = ["point"]
    smoothed = np.zeros(200)
    alerts = build_alerts(pred, true, classes, signal=np.zeros(200),
                          threshold=1.0, smoothed=smoothed, offset=0,
                          train_mean=0.0, train_std=1.0)
    assert alerts[0]["verdict"] == "true-positive"
    assert alerts[0]["nature"] == "point"
    assert alerts[0]["duration"] == 11
    assert alerts[0]["matchedLabels"] == [[10, 20]]
    assert "Overlaps expert-labeled anomaly" in alerts[0]["evidence"][1]
    assert alerts[1]["verdict"] == "false-alarm"
    assert alerts[1]["nature"] == "unknown"
    assert "No expert-labeled anomaly" in alerts[1]["evidence"][1]
    # every alert explains itself against the threshold
    assert "dynamic threshold" in alerts[0]["evidence"][0]


@pytest.fixture()
def baseline_channel(tmp_path):
    """A synthetic channel whose test file contains one unmistakable spike."""
    rng = np.random.default_rng(11)
    data_dir = tmp_path / "data"
    (data_dir / "train").mkdir(parents=True)
    (data_dir / "test").mkdir(parents=True)
    train = rng.normal(0, 1.0, size=(600, 2))
    test = rng.normal(0, 1.0, size=(500, 2))
    test[200:210, 0] += 12.0  # z ~= 12: far above the 3-sigma baseline
    np.save(data_dir / "train" / "TST-9.npy", train)
    np.save(data_dir / "test" / "TST-9.npy", test)
    pd.DataFrame({
        "chan_id": ["TST-9"],
        "spacecraft": ["SMAP"],
        "anomaly_sequences": ["[[200, 209]]"],
        "class": ["[point]"],
        "num_values": [500],
    }).to_csv(data_dir / "labeled_anomalies.csv", index=False)
    return data_dir


def test_baseline_run_writes_all_artifacts(tmp_path, baseline_channel):
    artifacts = tmp_path / "artifacts"
    run("TST-9", "run-1", baseline_channel, tmp_path / "models", artifacts,
        model="baseline")

    result = json.loads((artifacts / "run-1.result.json").read_text())
    assert result["status"] == "done"
    assert result["metrics"]["tp"] == 1 and result["metrics"]["fn"] == 0
    # the artifact carries the point-wise companion view too
    assert result["metrics"]["stepwise"]["tp"] >= 8
    assert result["metrics"]["perType"]["point"]["tp"] == 1
    assert (artifacts / "run-1.json").exists()

    alerts = json.loads((artifacts / "run-1.pipeline-alerts.json").read_text())
    assert alerts["channelId"] == "TST-9"
    assert alerts["spacecraft"] == "SMAP"
    assert alerts["model"] == "baseline"
    assert any(a["verdict"] == "true-positive" for a in alerts["alerts"])
    assert all("Peak reconstruction error" in a["evidence"][0]
               for a in alerts["alerts"])
