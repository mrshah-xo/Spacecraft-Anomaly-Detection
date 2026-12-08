"""Per-channel training.

One small LSTM per channel, trained on nominal training data to predict
the next telemetry value, with the last part of the training file held
out for validation and early stopping. The train/validation split is
chronological on the RAW series (before windowing), so no window
straddles the split and validation targets never appear inside training
windows. Random seeds are fixed so every run is reproducible.

All training settings live in config.py (single source of truth): the
window, epochs, patience, seed, learning rate, batch size, LSTM size and
dropout, the training-window cap and the validation fraction. A
checkpoint is keyed by (channel, config signature), so editing any of
them invalidates stale caches instead of silently reusing a model
trained with different settings.
"""

import hashlib
from pathlib import Path

import numpy as np
import torch
from torch import nn

from .config import (BATCH_SIZE, EARLY_STOP_PATIENCE, LEARNING_RATE,
                     LSTM_DROPOUT, LSTM_LAYERS, LSTM_UNITS, MAX_EPOCHS,
                     MAX_TRAIN_WINDOWS, SEED, VAL_FRACTION, set_seed)
from .data import (WINDOW, apply_scaling, fit_scaling, load_train,
                   make_windows, split_train_val)
from .model import ChannelLSTM


def train_signature(window: int, max_epochs: int, patience: int, seed: int,
                    learning_rate: float = LEARNING_RATE,
                    batch_size: int = BATCH_SIZE,
                    lstm_units: int = LSTM_UNITS,
                    lstm_layers: int = LSTM_LAYERS,
                    lstm_dropout: float = LSTM_DROPOUT,
                    max_train_windows: int = MAX_TRAIN_WINDOWS,
                    val_fraction: float = VAL_FRACTION) -> str:
    """Short fingerprint of a training config.

    Checkpoints are named <channel>.<signature>.pt: choosing the 'paper'
    preset after a 'turbo' run can never reuse the turbo-trained model, and
    editing ANY training setting in config.py (learning rate, batch size,
    LSTM size, LAYER COUNT, dropout, the window cap, the validation
    fraction -- not just window/epochs/patience/seed) invalidates old
    caches automatically. The layer count matters as much as the unit
    count: a checkpoint trained with LSTM_LAYERS=1 cannot load into a
    2-layer model (state-dict shapes mismatch), so it must never be
    selected after the config changes.
    """
    raw = (
        "v3"
        f"|window={window}|epochs={max_epochs}|patience={patience}|seed={seed}"
        f"|lr={learning_rate}|batch={batch_size}|units={lstm_units}"
        f"|layers={lstm_layers}"
        f"|dropout={lstm_dropout}|cap={max_train_windows}|val={val_fraction}"
    )
    return hashlib.sha1(raw.encode()).hexdigest()[:8]


def checkpoint_path(models_root, chan_id: str, signature: str) -> Path:
    return models_dir(models_root) / f"{chan_id}.{signature}.pt"


def _as_tensor(a: np.ndarray) -> torch.Tensor:
    return torch.tensor(np.ascontiguousarray(a), dtype=torch.float32)


def train_channel(chan_id: str, data_root=None, window: int = WINDOW,
                  max_epochs: int = MAX_EPOCHS,
                  patience: int = EARLY_STOP_PATIENCE,
                  device: str = "cpu", verbose: bool = False, on_epoch=None,
                  seed: int = SEED):
    """Train the LSTM for one channel. Returns (model, info).

    `seed` fixes every RNG before training starts; it defaults to the
    config SEED so the plain sweep is unchanged, and the sweep passes each
    --seeds value through so per-seed checkpoints and artifacts stay
    reproducible (the seed is part of the checkpoint signature).
    """
    set_seed(seed)
    train = load_train(chan_id, data_root)
    mean, std = fit_scaling(train)

    # Leakage-free validation: split the RAW series chronologically FIRST,
    # then window each side independently (data.split_train_val). The old
    # window-then-split order put validation targets inside training inputs
    # (overlapping windows share window-1 steps), so early stopping was
    # optimistic.
    train_part, val_part = split_train_val(train, VAL_FRACTION, window)
    X, y = make_windows(apply_scaling(train_part, mean, std), window)
    X_va, y_va = make_windows(apply_scaling(val_part, mean, std), window)

    # stride-sample the overlapping TRAINING windows (keeps the last one)
    if len(y) > MAX_TRAIN_WINDOWS:
        keep = np.linspace(0, len(y) - 1, MAX_TRAIN_WINDOWS).astype(int)
        X, y = X[keep], y[keep]

    model = ChannelLSTM(train.shape[1]).to(device)
    opt = torch.optim.Adam(model.parameters(), lr=LEARNING_RATE)
    loss_fn = nn.MSELoss()

    # windows materialized once; batches are plain tensor indexing, which is
    # several times faster than converting every window per epoch on CPU
    X_tr_t, y_tr_t = _as_tensor(X), _as_tensor(y)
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
        "nTrainWindows": int(len(y)),
        "nValWindows": int(len(y_va)),
        "seed": int(seed),
        "signature": train_signature(window, max_epochs, patience, seed),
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
    Old checkpoints (without bestEpoch/signature/nTrainWindows) still load.
    """
    ckpt = torch.load(path, map_location=device, weights_only=True)
    model = ChannelLSTM(int(ckpt["nFeatures"]))
    model.load_state_dict(ckpt["state_dict"])
    model.to(device).eval()
    info = {k: ckpt[k] for k in
            ("trainLoss", "valLoss", "epochsRun", "bestEpoch", "window",
             "nFeatures", "nTrainWindows", "nValWindows", "seed",
             "signature") if k in ckpt}
    return model, info
