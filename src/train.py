"""Per-channel training.

One small LSTM per channel, trained on nominal training data to predict
the next telemetry value, with the last part of the training file held
out for validation and early stopping. Random seeds are fixed so every
run is reproducible.

All training settings live in config.py (single source of truth). A
checkpoint is keyed by (channel, config signature), so changing the
window, epochs, patience or seed invalidates stale caches instead of
silently reusing a model trained with different settings.
"""

import hashlib
import random
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .config import (BATCH_SIZE, EARLY_STOP_PATIENCE, LEARNING_RATE,
                     MAX_EPOCHS, SEED, VAL_FRACTION)
from .data import WINDOW, apply_scaling, fit_scaling, load_train, make_windows
from .model import ChannelLSTM

# training windows overlap heavily; stride-sampling to this many keeps the
# shape diversity while keeping a full 82-channel sweep inside an hour
MAX_TRAIN_WINDOWS = 600


def train_signature(window: int, max_epochs: int, patience: int, seed: int) -> str:
    """Short fingerprint of a training config.

    Checkpoints are named <channel>.<signature>.pt: choosing the 'paper'
    preset after a 'turbo' run can never reuse the turbo-trained model,
    and editing the config invalidates old caches automatically.
    """
    raw = f"v1|window={window}|epochs={max_epochs}|patience={patience}|seed={seed}"
    return hashlib.sha1(raw.encode()).hexdigest()[:8]


def checkpoint_path(models_root, chan_id: str, signature: str) -> Path:
    return models_dir(models_root) / f"{chan_id}.{signature}.pt"


def set_seed(seed: int = SEED):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def _as_tensor(a: np.ndarray) -> torch.Tensor:
    return torch.tensor(np.ascontiguousarray(a), dtype=torch.float32)


def train_channel(chan_id: str, data_root=None, window: int = WINDOW,
                  max_epochs: int = MAX_EPOCHS,
                  patience: int = EARLY_STOP_PATIENCE,
                  device: str = "cpu", verbose: bool = False, on_epoch=None):
    """Train the LSTM for one channel. Returns (model, info)."""
    set_seed()
    train = load_train(chan_id, data_root)
    mean, std = fit_scaling(train)
    X, y = make_windows(apply_scaling(train, mean, std), window)

    # stride-sample the overlapping windows (keeps the last one)
    if len(y) > MAX_TRAIN_WINDOWS:
        keep = np.linspace(0, len(y) - 1, MAX_TRAIN_WINDOWS).astype(int)
        X, y = X[keep], y[keep]

    # last part of the training file for validation, chronological split
    n_val = max(1, int(len(y) * VAL_FRACTION))
    X_tr, y_tr = X[:-n_val], y[:-n_val]
    X_va, y_va = X[-n_val:], y[-n_val:]

    model = ChannelLSTM(train.shape[1]).to(device)
    opt = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)
    loss_fn = nn.MSELoss()

    # windows materialized once; batches are plain tensor indexing, which is
    # several times faster than converting every window per epoch on CPU
    X_tr_t, y_tr_t = _as_tensor(X_tr), _as_tensor(y_tr)
    X_va_t, y_va_t = _as_tensor(X_va), _as_tensor(y_va)
    n_train = len(y_tr_t)

    best_val, best_train, best_state, best_epoch = np.inf, float("nan"), None, 0
    epochs_run = 0
    for epoch in range(1, max_epochs + 1):
        epochs_run = epoch
        model.train()
        perm = torch.randperm(n_train)
        running = 0.0
        for i in range(0, n_train, BATCH_SIZE):
            idx = perm[i : i + BATCH_SIZE]
            opt.zero_grad()
            loss = loss_fn(model(X_tr_t[idx]), y_tr_t[idx])
            loss.backward()
            opt.step()
            running += loss.item() * len(idx)
        train_loss = running / max(1, n_train)

        model.eval()
        with torch.no_grad():
            val_loss = float(np.mean(
                (model(X_va_t).numpy() - y_va_t.numpy()) ** 2))

        if val_loss < best_val:
            best_val, best_train, best_epoch = val_loss, train_loss, epoch
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        if verbose:
            print(f"  epoch {epoch:3d}  train {train_loss:.5f}  val {val_loss:.5f}",
                  flush=True)
        if on_epoch:
            on_epoch(epoch, max_epochs, train_loss, val_loss)
        if epoch - best_epoch >= patience:
            break

    if best_state is not None:
        model.load_state_dict(best_state)
    info = {
        "trainLoss": float(best_train),
        "valLoss": float(best_val),
        # epochsRun is the number of epochs actually executed; bestEpoch is
        # the epoch the reported losses come from (these used to be conflated)
        "epochsRun": int(epochs_run),
        "bestEpoch": int(best_epoch),
        "window": int(window),
        "nFeatures": int(train.shape[1]),
        "seed": SEED,
        "signature": train_signature(window, max_epochs, patience, SEED),
    }
    return model, info


def models_dir(models_root=None):
    from pathlib import Path

    return Path(models_root) if models_root \
        else Path(__file__).resolve().parent.parent / "models"


def save_model(model, info: dict, path):
    torch.save({"state_dict": model.state_dict(), **info}, path)


def load_model(path, device: str = "cpu"):
    """Load a checkpoint.

    weights_only=True: save_model only ever writes tensors and plain
    numbers/strings, so a tampered model file cannot execute code on load.
    Old checkpoints (without bestEpoch/signature) still load.
    """
    ckpt = torch.load(path, map_location=device, weights_only=True)
    model = ChannelLSTM(int(ckpt["nFeatures"]))
    model.load_state_dict(ckpt["state_dict"])
    model.to(device).eval()
    info = {k: ckpt[k] for k in
            ("trainLoss", "valLoss", "epochsRun", "bestEpoch", "window",
             "nFeatures", "seed", "signature") if k in ckpt}
    return model, info
