"""Unit tests for the per-channel LSTM model (src/model.py) -- the other
module the external review found untested."""

import numpy as np
import torch

from src import model as model_mod
from src.model import ChannelLSTM, predict


def test_forward_returns_one_value_per_window():
    model = ChannelLSTM(n_features=3, hidden=8, layers=1, dropout=0.0)
    x = torch.randn(5, 30, 3)
    out = model(x)
    assert out.shape == (5,)


def test_defaults_read_from_config(monkeypatch):
    # the architecture constants come from config.py through module globals;
    # editing the config must change the built model
    monkeypatch.setattr(model_mod, "LSTM_UNITS", 17)
    monkeypatch.setattr(model_mod, "LSTM_LAYERS", 1)
    monkeypatch.setattr(model_mod, "LSTM_DROPOUT", 0.0)
    model = ChannelLSTM(n_features=2)
    assert model.lstm.hidden_size == 17
    assert model.lstm.num_layers == 1
    assert model.lstm.input_size == 2


def test_explicit_arguments_override_config(monkeypatch):
    monkeypatch.setattr(model_mod, "LSTM_UNITS", 99)
    model = ChannelLSTM(n_features=2, hidden=5, layers=3, dropout=0.0)
    assert model.lstm.hidden_size == 5
    assert model.lstm.num_layers == 3


def test_predict_batches_and_handles_empty_input():
    model = ChannelLSTM(n_features=1, hidden=4, layers=1, dropout=0.0)
    x = np.random.default_rng(0).normal(size=(37, 10, 1)).astype(np.float32)
    out = predict(model, x, batch_size=10)
    assert out.shape == (37,)
    assert np.isfinite(out).all()
    empty = predict(model, np.empty((0, 10, 1), dtype=np.float32))
    assert empty.size == 0
