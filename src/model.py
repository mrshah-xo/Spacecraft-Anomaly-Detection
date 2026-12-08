"""The per-channel LSTM model.

Two layers of 80 units with 0.3 dropout, the settings from the NASA JPL
paper (Hundman et al., 2018). The architecture constants are read from
config.py (the single source of truth), so editing LSTM_UNITS,
LSTM_LAYERS or LSTM_DROPOUT there changes the model everywhere -- and
train_signature picks the change up, invalidating stale checkpoints. The
model reads the last `window` steps of every column (telemetry and command
features) and predicts the NEXT telemetry value.
"""

import numpy as np
import torch
from torch import nn

from .config import LSTM_DROPOUT, LSTM_LAYERS, LSTM_UNITS


class ChannelLSTM(nn.Module):
    """Defaults come from config.py so editing the config has effect."""

    def __init__(self, n_features: int, hidden: int | None = None,
                 layers: int | None = None, dropout: float | None = None):
        super().__init__()
        hidden = LSTM_UNITS if hidden is None else hidden
        layers = LSTM_LAYERS if layers is None else layers
        dropout = LSTM_DROPOUT if dropout is None else dropout
        self.lstm = nn.LSTM(n_features, hidden, num_layers=layers,
                            dropout=dropout, batch_first=True)
        self.fc = nn.Linear(hidden, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)
        return self.fc(out[:, -1, :]).squeeze(-1)


def predict(model: nn.Module, X, device: str = "cpu", batch_size: int = 256) -> np.ndarray:
    """Forward pass over all sliding windows; one prediction per window."""
    model.eval()
    chunks = []
    with torch.no_grad():
        for i in range(0, len(X), batch_size):
            xb = torch.tensor(np.ascontiguousarray(X[i:i + batch_size]),
                              dtype=torch.float32, device=device)
            chunks.append(model(xb).cpu().numpy())
    return np.concatenate(chunks) if chunks else np.array([])
