"""Unit tests for the sweep script (src/run_all.py): row extraction,
pooled metrics, the headline-vs-seed split in write_summary, and the
README markdown. No torch or dataset needed -- everything runs on
synthetic rows."""

import pytest

from src import run_all
from src.config import SEED


def make_row(chan="P-1", sc="SMAP", model="baseline", seed=None, tp=1, fp=0,
             fn=0, point=(0, 0, 0), contextual=(0, 0, 0), step=(0, 0, 0)):
    """A minimal metrics.csv row (the shape _row_with_seed returns).

    point/contextual/step tuples are (tp, fp, total).
    """
    return {
        "chan_id": chan, "spacecraft": sc, "model": model,
        "threshold": 3.0,
        "tp": tp, "fp": fp, "fn": fn,
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "recall": tp / (tp + fn) if tp + fn else 0.0,
        "totalAnomalies": tp + fn,
        "pointTotal": point[2], "pointTp": point[0], "pointFp": point[1],
        "contextualTotal": contextual[2], "contextualTp": contextual[0],
        "contextualFp": contextual[1],
        "stepTp": step[0], "stepFp": step[1], "stepTotal": step[2],
        "seed": seed if model == "lstm" else "",
    }


def test_row_with_seed_extracts_counts_and_stamps_seed():
    artifact = {
        "chan_id": "P-1", "spacecraft": "SMAP", "model": "lstm",
        "threshold": 2.5,
        "metrics": {
            "tp": 2, "fp": 1, "fn": 3, "totalAnomalies": 5,
            "precision": 2 / 3, "recall": 0.4,
            "perType": {
                "point": {"tp": 1, "fp": 1, "total": 2},
                "contextual": {"tp": 1, "fp": 0, "total": 3},
            },
            "stepwise": {"tp": 30, "fp": 10, "total": 50},
        },
    }
    row = run_all._row_with_seed(artifact, "lstm", 42)
    assert row["tp"] == 2 and row["fp"] == 1 and row["fn"] == 3
    assert row["pointTp"] == 1 and row["pointFp"] == 1
    assert row["contextualTp"] == 1 and row["contextualFp"] == 0
    assert row["stepTp"] == 30 and row["stepFp"] == 10 and row["stepTotal"] == 50
    assert row["seed"] == 42
    # the baseline row records no seed: the detector is deterministic
    base = run_all._row_with_seed(artifact, "baseline", 42)
    assert base["seed"] == ""


def test_pooled_sums_counts_and_rates():
    rows = [make_row(tp=2, fp=1, fn=1),
            make_row(chan="P-2", tp=0, fp=1, fn=2)]
    p = run_all.pooled(rows)
    assert p["tp"] == 2 and p["fp"] == 2 and p["fn"] == 3
    assert p["precision"] == round(2 / 4, 4)
    assert p["recall"] == round(2 / 5, 4)


def test_std_is_sample_deviation():
    assert run_all._std([1.0]) == 0.0
    # sample std (ddof=1) of [1, 3]: sqrt(((1-2)^2 + (3-2)^2) / (2-1)) = sqrt(2)
    assert run_all._std([1.0, 3.0]) == pytest.approx(2 ** 0.5)


def test_write_summary_headline_uses_first_seed_only():
    rows = [
        make_row(model="baseline", tp=1, fp=0, fn=1),
        make_row(model="lstm", seed=42, tp=1, fp=0, fn=1),
        make_row(model="lstm", seed=7, tp=0, fp=2, fn=2),
    ]
    s = run_all.write_summary(rows, seeds=[42, 7])
    # headline LSTM numbers come from the first seed ONLY
    assert s["overall"]["lstm"]["tp"] == 1 and s["overall"]["lstm"]["fn"] == 1
    assert s["overall"]["baseline"]["tp"] == 1
    # every seed lands in the variance block, pooled over the same channels
    assert s["seeds"]["42"]["tp"] == 1 and s["seeds"]["7"]["tp"] == 0
    sp = s["seedSpread"]
    assert sp["recallMean"] == round((0.5 + 0.0) / 2, 4)
    assert sp["recallMin"] == 0.0 and sp["recallMax"] == 0.5
    assert sp["recallStd"] > 0.0
    # channel counting is unaffected by the extra seed rows
    assert s["channels"] == 1


def test_write_summary_single_seed_has_no_variance_block():
    rows = [make_row(model="baseline"), make_row(model="lstm", seed=SEED)]
    s = run_all.write_summary(rows, seeds=[SEED])
    assert "seeds" not in s and "seedSpread" not in s


def test_write_summary_pointwise_view_pools_steps():
    rows = [
        make_row(model="baseline", step=(10, 5, 20)),
        make_row(chan="P-2", model="baseline", step=(2, 3, 10)),
        make_row(model="lstm", seed=42, step=(14, 1, 20)),
        make_row(model="lstm", seed=7, step=(0, 9, 20)),
    ]
    s = run_all.write_summary(rows, seeds=[42, 7])
    sw = s["stepwise"]
    assert sw["baseline"]["tp"] == 12 and sw["baseline"]["fp"] == 8
    assert sw["baseline"]["total"] == 30
    # the LSTM view pools the headline seed only
    assert sw["lstm"]["tp"] == 14 and sw["lstm"]["fp"] == 1
    assert sw["lstm"]["recall"] == round(14 / 20, 4)


def test_write_markdown_renders_all_views(tmp_path):
    rows = [
        make_row(model="baseline", tp=1, fp=1, fn=1, step=(10, 5, 20)),
        make_row(model="lstm", seed=42, tp=1, fp=0, fn=1, step=(12, 3, 20)),
        make_row(model="lstm", seed=7, tp=0, fp=1, fn=2, step=(8, 6, 20)),
    ]
    s = run_all.write_summary(rows, seeds=[42, 7])
    out = tmp_path / "summary.md"
    run_all.write_markdown(s, out)
    text = out.read_text()
    # event-level headline...
    assert "Event-level precision and recall over all 1 channels" in text
    # ...the point-wise companion...
    assert "Point-wise view (20 labeled test steps" in text
    # ...the per-class split...
    assert "### Per anomaly class" in text
    # ...and the seed table
    assert "### Seed robustness" in text
    assert "| seed 7 |" in text
    assert "recall range 0.0% to 50.0%" in text
