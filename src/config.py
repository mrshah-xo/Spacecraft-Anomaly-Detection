"""Shared configuration for the spacecraft anomaly detection project.

All constants follow the NASA JPL Telemanom paper (Hundman et al., 2018)
as specified in the project guide:
  - window length L = 250 (the length the paper used)
  - LSTM: 2 layers x 80 units, 0.3 dropout
  - EWMA smoothing span = 30
  - dynamic threshold scanned over z in [2.5, 10]
  - false-alarm pruning: 13% peak-drop rule
  - baseline: flag steps more than 3 std devs from the training mean
"""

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
# src/train.py, src/detection.py and src/data.py import from here, so there
# is exactly one place where epochs/patience/window can drift.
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

SMOOTHING_SPAN = 30      # EWMA span so single noisy steps do not trigger alarms
Z_GRID_START = 2.5       # dynamic threshold scan: mean + z * std, z in [2.5, 10]
Z_GRID_STOP = 10.5
Z_GRID_STEP = 0.5
PRUNE_DROP = 0.13        # prune a flagged sequence when peak error drops < 13%
BASELINE_Z = 3.0         # baseline: |value - train mean| > 3 * train std

MAX_TORCH_THREADS = 1    # keep per-process threads at 1 so parallel channels scale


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
