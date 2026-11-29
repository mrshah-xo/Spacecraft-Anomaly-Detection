"""Data loading and windowing for SMAP / MSL telemetry channels.

Expected layout (created by scripts/download_data.sh):

    data/
        train/{chan_id}.npy        shape (train steps, features)
        test/{chan_id}.npy         shape (test steps, features)
        labeled_anomalies.csv      expert labels for the test files

Column 0 of every .npy file is the telemetry value; the remaining
columns encode commands sent to the spacecraft. labeled_anomalies.csv
has chan_id, spacecraft (SMAP or MSL), anomaly_sequences (start and end
step of each anomaly in the test file), class and num_values.
"""

import ast
from pathlib import Path

import numpy as np
import pandas as pd

WINDOW = 250  # input length the NASA JPL paper used


def data_dir() -> Path:
    return Path(__file__).resolve().parent.parent / "data"


def load_labels(data_root=None) -> pd.DataFrame:
    root = Path(data_root) if data_root else data_dir()
    return pd.read_csv(root / "labeled_anomalies.csv")


def load_train(chan_id: str, data_root=None) -> np.ndarray:
    root = Path(data_root) if data_root else data_dir()
    return np.load(root / "train" / f"{chan_id}.npy")


def load_test(chan_id: str, data_root=None) -> np.ndarray:
    root = Path(data_root) if data_root else data_dir()
    return np.load(root / "test" / f"{chan_id}.npy")


def anomaly_sequences(row) -> list:
    """[[start, end], ...] expert-labeled intervals in test-file steps."""
    return [list(s) for s in ast.literal_eval(row["anomaly_sequences"])]


def anomaly_classes(row, n_sequences: int | None = None) -> list:
    """'point' or 'contextual' per labeled sequence, in the same order.

    The class column is not valid Python (bare identifiers like
    [contextual, point]), so it is parsed as text. When n_sequences is
    given, the list is padded/trimmed to match."""
    text = str(row["class"]).strip().strip("[]").strip()
    kinds = [c.strip().lower() for c in text.split(",") if c.strip()]
    kinds = ["contextual" if k.startswith("context") else "point" for k in kinds]
    if n_sequences is not None:
        kinds = (kinds * n_sequences)[:n_sequences] if kinds else ["contextual"] * n_sequences
    return kinds


def fit_scaling(train: np.ndarray):
    """Per-column mean/std fitted on the TRAINING file only.

    Scaling the test file with its own statistics would leak information
    and inflate the results, so the test file is transformed with the
    training statistics.
    """
    return train.mean(axis=0), train.std(axis=0)


def apply_scaling(x: np.ndarray, mean, std) -> np.ndarray:
    std = np.where(std < 1e-8, 1.0, std)
    return (x - mean) / std


def make_windows(x: np.ndarray, window: int = WINDOW):
    """Sliding windows over every column.

    X[i] = x[i : i + window] (all columns), y[i] = x[i + window, 0] (the
    next telemetry value). Returns memory views: X has shape
    (len(x) - window, window, features).
    """
    if len(x) <= window:
        raise ValueError(f"channel too short ({len(x)} steps) for window {window}")
    shape = (len(x) - window, window, x.shape[1])
    strides = (x.strides[0], x.strides[0], x.strides[1])
    X = np.lib.stride_tricks.as_strided(x, shape=shape, strides=strides)
    y = x[window:, 0]
    return X, y
