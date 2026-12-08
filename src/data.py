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

from .config import VAL_FRACTION, WINDOW_LENGTH

WINDOW = WINDOW_LENGTH  # single source of truth lives in config.py


def effective_window(n_steps: int, window: int = WINDOW) -> int:
    """The largest window a channel of n_steps can afford with a
    leakage-free chronological train/val split.

    split_train_val needs BOTH sides to form at least one full window:
    n_val >= window+1 and n_train >= window+1, i.e. n >= 2*(window+1).
    Two SMAP channels (D-12 ships 312 training steps, T-9 ships 439)
    cannot afford the paper's L=250, so the window shrinks to fit instead
    of the channel crashing out of the sweep. Every channel that can
    afford the full window gets it unchanged, so the committed results,
    checkpoints and signatures for the other 79 channels stay identical.
    The shrunken value flows into train_signature, so per-channel
    checkpoints keep caching correct.
    """
    if n_steps >= 2 * (window + 1):
        return window
    fit = max(1, n_steps // 2 - 1)
    return max(1, min(window, fit))


def data_dir() -> Path:
    return Path(__file__).resolve().parent.parent / "data"


def load_labels(data_root=None) -> pd.DataFrame:
    """Expert labels, one row per channel.

    The released CSV ships P-2 twice with two different sets of windows.
    The duplicates are merged here (sequences and classes concatenated in
    file order) so every labeled window is scored -- 105 anomalies across
    81 unique channels -- instead of .iloc[0] silently dropping the second
    row and scoring 104.
    """
    root = Path(data_root) if data_root else data_dir()
    df = pd.read_csv(root / "labeled_anomalies.csv")
    if not df["chan_id"].duplicated().any():
        return df
    merged_rows = []
    for chan, grp in df.groupby("chan_id", sort=False):
        seqs: list = []
        kinds: list = []
        for _, r in grp.iterrows():
            r_seqs = anomaly_sequences(r)
            seqs.extend(r_seqs)
            kinds.extend(anomaly_classes(r, n_sequences=len(r_seqs)))
        row = grp.iloc[0].copy()
        row["anomaly_sequences"] = repr([[int(s), int(e)] for s, e in seqs])
        row["class"] = "[" + ", ".join(kinds) + "]"
        merged_rows.append(row)
    return pd.DataFrame(merged_rows).reset_index(drop=True)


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
    """Scale with the TRAINING statistics.

    Columns with std == 0 (command columns that are never used) become a
    pure offset. Near-constant columns with a tiny non-zero std would
    otherwise blow the scaled values -- and with them the dynamic
    threshold -- into the thousands (D-5's threshold reached ~9.5e3 this
    way), so the scaled space is bounded at +/-100 training std devs.
    Deviations beyond the cap keep their sign and still flag through the
    error series, just with bounded magnitude.
    """
    std = np.where(std < 1e-8, 1.0, std)
    return np.clip((x - mean) / std, -100.0, 100.0)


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


def split_train_val(x: np.ndarray, val_fraction: float = VAL_FRACTION,
                    window: int = WINDOW):
    """Chronological train/validation split of the RAW series, done BEFORE
    windowing.

    Each side is windowed independently afterwards (src/train.py), so no
    window straddles the split and no validation target ever appears inside
    a training window. The old window-then-split order leaked: consecutive
    windows share window-1 steps, so a validation target was also an input
    of several training windows and early stopping was optimistic.

    The validation side is stretched to at least window+1 steps so it can
    always form at least one full window (VAL_FRACTION of a short channel
    would otherwise be too small to window). Raises ValueError when the
    channel is too short for BOTH sides to form a window.
    """
    n_val = max(window + 1, int(len(x) * val_fraction))
    n_train = len(x) - n_val
    if n_train < window + 1:
        raise ValueError(
            f"channel too short ({len(x)} steps) for a leakage-free "
            f"train/val split with window {window}: both sides need at "
            f"least window+1 = {window + 1} steps")
    return x[:n_train], x[n_train:]
