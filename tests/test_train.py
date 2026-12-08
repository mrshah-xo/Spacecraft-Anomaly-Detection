"""Unit tests for the training layer (src/train.py) -- the module the
external review found untested.

The checkpoint signature is the critical surface: it decides which cached
model a run may reuse, so every training constant (including the layer
count, which used to be missing) must move the hash. The training smoke
tests run on a tiny synthetic channel so the suite stays fast and needs
no dataset download.
"""

import numpy as np
import pytest
import torch

from src import train as train_mod
from src.config import VAL_FRACTION
from src.data import (apply_scaling, effective_window, fit_scaling,
                      make_windows, split_train_val)
from src.model import predict as model_predict
from src.train import (checkpoint_path, load_model, save_model,
                       train_channel, train_signature)


@pytest.fixture()
def tiny_channel(tmp_path):
    """A synthetic training channel laid out like the real dataset."""
    rng = np.random.default_rng(3)
    data_dir = tmp_path / "data"
    (data_dir / "train").mkdir(parents=True)
    # a smooth, mildly trending series: the LSTM has something to learn fast
    steps = np.arange(700, dtype=np.float32)
    series = np.stack(
        [np.sin(steps / 20.0) + rng.normal(0, 0.05, 700),
         rng.normal(0, 0.1, 700),
         (steps % 37 == 0).astype(np.float32)],  # a quasi-command column
        axis=1)
    np.save(data_dir / "train" / "TST-1.npy", series)
    return data_dir


# --------------------------------------------------------------------------
# regression: the checkpoint signature used to omit LSTM_LAYERS, so changing
# the layer count in config.py kept reusing models trained with a different
# architecture (which then failed to load with a state-dict shape mismatch)
# --------------------------------------------------------------------------

def test_signature_changes_with_layer_count():
    base = train_signature(window=250, max_epochs=25, patience=5, seed=42)
    one_layer = train_signature(window=250, max_epochs=25, patience=5, seed=42,
                                lstm_layers=1)
    assert base != one_layer
    # the default mirrors the config constant (LSTM_LAYERS=2)
    assert base == train_signature(window=250, max_epochs=25, patience=5,
                                   seed=42, lstm_layers=2)


def test_signature_is_stable_and_covers_every_knob():
    base = train_signature(window=250, max_epochs=25, patience=5, seed=42)
    # deterministic: same arguments, same hash
    assert base == train_signature(window=250, max_epochs=25, patience=5, seed=42)
    changed = [
        train_signature(window=100, max_epochs=25, patience=5, seed=42),
        train_signature(window=250, max_epochs=10, patience=5, seed=42),
        train_signature(window=250, max_epochs=25, patience=2, seed=42),
        train_signature(window=250, max_epochs=25, patience=5, seed=7),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        learning_rate=0.01),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        batch_size=32),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        lstm_units=40),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        lstm_dropout=0.1),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        max_train_windows=100),
        train_signature(window=250, max_epochs=25, patience=5, seed=42,
                        val_fraction=0.2),
    ]
    assert len({base, *changed}) == len(changed) + 1


def test_checkpoint_path_embeds_signature(tmp_path):
    path = checkpoint_path(tmp_path, "P-1", "abc12345")
    assert path.name == "P-1.abc12345.pt"
    assert path.parent == tmp_path


def test_train_channel_smoke(tiny_channel):
    model, info = train_channel("TST-1", data_root=tiny_channel,
                                window=25, max_epochs=2, patience=5)
    assert info["epochsRun"] == 2
    assert info["bestEpoch"] >= 1
    assert info["seed"] == 42  # the config default
    assert info["window"] == 25
    assert info["nFeatures"] == 3
    assert info["nTrainWindows"] > 0 and info["nValWindows"] > 0
    assert np.isfinite(info["trainLoss"]) and np.isfinite(info["valLoss"])
    # the reported signature matches this exact training configuration
    assert info["signature"] == train_signature(window=25, max_epochs=2,
                                                patience=5, seed=42)
    # and the model actually predicts one value per window
    series = np.load(tiny_channel / "train" / "TST-1.npy")
    mean, std = fit_scaling(series)
    X, y = make_windows(apply_scaling(series, mean, std), 25)
    out = model_predict(model, X[:8])
    assert out.shape == (8,)


def test_train_channel_threads_the_seed_through(tiny_channel):
    _, info = train_channel("TST-1", data_root=tiny_channel, window=25,
                            max_epochs=1, patience=5, seed=7)
    assert info["seed"] == 7
    # the seed is part of the signature: per-seed checkpoints never collide
    assert info["signature"] == train_signature(window=25, max_epochs=1,
                                                patience=5, seed=7)


def test_train_window_cap_stride_samples(tiny_channel, monkeypatch):
    # >cap training windows are stride-sampled down to the cap (keeps the
    # last window; the sweep's runtime budget depends on this)
    monkeypatch.setattr(train_mod, "MAX_TRAIN_WINDOWS", 40)
    _, info = train_channel("TST-1", data_root=tiny_channel, window=25,
                            max_epochs=1)
    assert info["nTrainWindows"] == 40


def test_checkpoint_roundtrip(tiny_channel, tmp_path):
    model, info = train_channel("TST-1", data_root=tiny_channel, window=25,
                                max_epochs=1)
    path = tmp_path / "TST-1.sig.pt"
    save_model(model, info, path)
    loaded, info2 = load_model(path)
    for key in ("epochsRun", "window", "nFeatures", "seed", "signature"):
        assert info2[key] == info[key]
    # the reloaded model must produce identical predictions
    series = np.load(tiny_channel / "train" / "TST-1.npy")
    mean, std = fit_scaling(series)
    X, _ = make_windows(apply_scaling(series, mean, std), 25)
    a = model_predict(model, X[:4])
    b = model_predict(loaded, X[:4])
    assert np.allclose(a, b, atol=1e-6)


def test_load_model_tolerates_old_checkpoints(tiny_channel, tmp_path):
    """Checkpoints written before bestEpoch/signature existed still load."""
    model, info = train_channel("TST-1", data_root=tiny_channel, window=25,
                                max_epochs=1)
    path = tmp_path / "old.pt"
    save_model(model, info, path)
    stripped = torch.load(path, weights_only=True)
    for key in ("bestEpoch", "signature", "nTrainWindows", "nValWindows"):
        stripped.pop(key, None)
    torch.save(stripped, path)
    loaded, info2 = load_model(path)
    assert "signature" not in info2 and "bestEpoch" not in info2
    assert info2["window"] == 25 and info2["nFeatures"] == 3


# --------------------------------------------------------------------------
# regression: D-12 (312 training steps) and T-9 (439) crashed the sweep with
# "channel too short ... for a leakage-free train/val split with window 250".
# The adaptive window shrinks to fit instead of dropping the channel.
# --------------------------------------------------------------------------

def test_effective_window_shrinks_only_for_tiny_channels():
    assert effective_window(20_000) == 250   # the paper window fits comfortably
    assert effective_window(502) == 250      # exactly enough for L=250
    assert effective_window(501) == 249      # one step short
    assert effective_window(312) == 155      # D-12
    assert effective_window(439) == 218      # T-9
    assert effective_window(4) == 1          # degenerate floor


def test_short_channel_trains_with_adaptive_window(tmp_path):
    # D-12 ships 312 training steps; with the adaptive window the
    # leakage-free split must produce at least one window on BOTH sides
    rng = np.random.default_rng(0)
    data_dir = tmp_path / "data"
    (data_dir / "train").mkdir(parents=True)
    series = rng.normal(0, 1.0, size=(312, 2)).astype(np.float32)
    np.save(data_dir / "train" / "TST-2.npy", series)
    window = effective_window(len(series))
    _, info = train_channel("TST-2", data_root=data_dir, window=window,
                            max_epochs=1)
    assert info["window"] == window
    assert info["nTrainWindows"] >= 1 and info["nValWindows"] >= 1
    assert np.isfinite(info["valLoss"])
    # the split sides cannot form windows when the caller ignores the
    # adaptive rule: the guard in split_train_val still fires
    with pytest.raises(ValueError):
        split_train_val(series, VAL_FRACTION, 250)
