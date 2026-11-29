"""Per-channel training.

One small LSTM per channel, trained on nominal training data to predict
the next telemetry value, with the last part of the training file held
out for validation and early stopping. Random seeds are fixed so every
run is reproducible.
"""

import random

import numpy as np
import torch
from torch import nn

from .data import WINDOW, apply_scaling, fit_scaling, load_train, make_windows
from .model import ChannelLSTM

SEED = 42
BATCH_SIZE = 64
MAX_EPOCHS = 25
PATIENCE = 5
LR = 1e-3
VAL_FRACTION = 0.1
# training windows overlap heavily; stride-sampling to this many keeps the
# shape diversity while keeping a full 82-channel sweep inside an hour
MAX_TRAIN_WINDOWS = 600


def set_seed(seed: int = SEED):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def _as_tensor(a: np.ndarray) -> torch.Tensor:
    return torch.tensor(np.ascontiguousarray(a), dtype=torch.float32)


def train_channel(chan_id: str, data_root=None, window: int = WINDOW,
                  max_epochs: int = MAX_EPOCHS, patience: int = PATIENCE,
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
    opt = torch.optim.Adam(model.parameters(), lr=LR)
    loss_fn = nn.MSELoss()

    # windows materialized once; batches are plain tensor indexing, which is
    # several times faster than converting every window per epoch on CPU
    X_tr_t, y_tr_t = _as_tensor(X_tr), _as_tensor(y_tr)
    X_va_t, y_va_t = _as_tensor(X_va), _as_tensor(y_va)
    n_train = len(y_tr_t)

    best_val, best_train, best_state, best_epoch = np.inf, float("nan"), None, 0
    for epoch in range(1, max_epochs + 1):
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
        "epochsRun": int(best_epoch),
        "window": int(window),
        "nFeatures": int(train.shape[1]),
        "seed": SEED,
    }
    return model, info


def models_dir(models_root=None):
    from pathlib import Path

    return Path(models_root) if models_root \
        else Path(__file__).resolve().parent.parent / "models"


def save_model(model, info: dict, path):
    torch.save({"state_dict": model.state_dict(), **info}, path)


def load_model(path, device: str = "cpu"):
    ckpt = torch.load(path, map_location=device, weights_only=False)
    model = ChannelLSTM(int(ckpt["nFeatures"]))
    model.load_state_dict(ckpt["state_dict"])
    model.to(device).eval()
    info = {k: ckpt[k] for k in
            ("trainLoss", "valLoss", "epochsRun", "window", "nFeatures", "seed")}
    return model, info
