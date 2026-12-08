"""Shared configuration for the spacecraft anomaly detection project.

All constants follow the NASA JPL Telemanom paper (Hundman et al., 2018)
as specified in the project guide:
  - window length L = 250 (the length the paper used)
  - LSTM: 2 layers x 80 units, 0.3 dropout
  - EWMA smoothing span = 30
  - dynamic threshold scanned over z in [2.5, 12] (the paper's sd_lim = 12)
  - false-alarm pruning: 13% peak-drop rule with Telemanom's reset
  - baseline: flag steps more than 3 std devs from the training mean
"""

import hashlib
from pathlib import Path

# ---------------------------------------------------------------------------
# Paths (repo layout: data/ ignored by git, src/ for the code, results/ output)
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
TRAIN_DIR = DATA_DIR / "train"
TEST_DIR = DATA_DIR / "test"
LABELS_CSV = DATA_DIR / "labeled_anomalies.csv"

RESULTS_DIR = ROOT / "results"
FIGURES_DIR = RESULTS_DIR / "figures"
RUN_ARTIFACTS_DIR = RESULTS_DIR / "runs"
MODELS_DIR = ROOT / "models"

# ---------------------------------------------------------------------------
# Method constants (guide / paper settings)
# ---------------------------------------------------------------------------
# NOTE: this module is the SINGLE source of truth for the training settings.
# src/train.py, src/model.py, src/detection.py and src/data.py import from
# here, so there is exactly one place where any of them can drift.
SEED = 42
WINDOW_LENGTH = 250      # L: model sees the last 250 steps, predicts the next value
LSTM_UNITS = 80          # hidden units per layer (paper setting)
LSTM_LAYERS = 2          # (paper setting)
LSTM_DROPOUT = 0.3       # (paper setting)
BATCH_SIZE = 64
LEARNING_RATE = 1e-3
MAX_EPOCHS = 25
EARLY_STOP_PATIENCE = 5  # epochs without validation improvement before stopping
VAL_FRACTION = 0.1       # last part of the training file held out for validation
# training windows overlap heavily; stride-sampling to this many keeps the
# shape diversity while keeping a full 82-channel sweep inside an hour
MAX_TRAIN_WINDOWS = 600

SMOOTHING_SPAN = 30      # EWMA span so single noisy steps do not trigger alarms
# dynamic threshold scan: mean + z * std, z in [2.5, 12]. Telemanom scans
# np.arange(2.5, sd_lim, 0.5) with sd_lim = 12 (so up to 11.5) and falls back
# to mean + 12 * std when nothing wins; our grid includes the 12.0 cut itself,
# which makes the fallback identical.
Z_GRID_START = 2.5
Z_GRID_STOP = 12.5
Z_GRID_STEP = 0.5
# Threshold selection mode over the test error series:
#   0 (default)  one dynamic threshold selected over the WHOLE series -- this
#                is what the committed results use, so numbers stay comparable
#   positive int Telemanom-style batch selection: the series is cut into
#                consecutive batches of that many steps and each batch picks
#                its own z cut from its own mean/std, as the paper does
# (documented in detection.dynamic_thresholds; pruning stays global in both
# modes)
THRESHOLD_BATCH = 0
PRUNE_DROP = 0.13        # prune a flagged sequence when peak error drops < 13%
BASELINE_Z = 3.0         # baseline: |value - train mean| > 3 * train std

MAX_TORCH_THREADS = 1    # keep per-process threads at 1 so parallel channels scale


def eval_signature(seed: int = SEED) -> str:
    """Fingerprint of every setting that affects a cached per-channel result.

    results/runs/<chan>.<model>.json artifacts are stamped with this at write
    time; src/run_all.py reuses a cached artifact ONLY when its stamp equals
    the current signature, so editing any constant above (training OR
    detection) invalidates stale caches instead of silently mixing results
    from different configs. Artifacts without a stamp (written before this
    existed) are always recomputed. Covers the same training settings as
    train.train_signature plus the detection constants, in one string, so the
    cache is invalidated by either side. The seed is a parameter because a
    multi-seed sweep caches one artifact per seed: results/runs/<chan>.lstm
    .s<seed>.json files stamped with their own seed must never satisfy a
    lookup for a different seed.
    """
    settings = (
        ("window", WINDOW_LENGTH), ("epochs", MAX_EPOCHS),
        ("patience", EARLY_STOP_PATIENCE), ("seed", seed),
        ("lr", LEARNING_RATE), ("batch", BATCH_SIZE),
        ("units", LSTM_UNITS), ("layers", LSTM_LAYERS),
        ("dropout", LSTM_DROPOUT), ("maxTrainWindows", MAX_TRAIN_WINDOWS),
        ("valFraction", VAL_FRACTION), ("smoothSpan", SMOOTHING_SPAN),
        ("zStart", Z_GRID_START), ("zStop", Z_GRID_STOP),
        ("zStep", Z_GRID_STEP), ("pruneDrop", PRUNE_DROP),
        ("baselineZ", BASELINE_Z), ("thresholdBatch", THRESHOLD_BATCH),
    )
    raw = "eval2|" + "|".join(f"{k}={v}" for k, v in settings)
    return hashlib.sha1(raw.encode()).hexdigest()[:8]


def set_seed(seed: int = SEED) -> None:
    """Fix every random source so runs are reproducible (guide rule #6)."""
    import random

    import numpy as np

    random.seed(seed)
    np.random.seed(seed)
    try:
        import torch

        torch.manual_seed(seed)
    except ImportError:
        pass


def ensure_dirs() -> None:
    for d in (RESULTS_DIR, FIGURES_DIR, RUN_ARTIFACTS_DIR, MODELS_DIR):
        d.mkdir(parents=True, exist_ok=True)
