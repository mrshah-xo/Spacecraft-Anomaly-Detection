"""Matplotlib figures for the README (guide build step 9 and shipping rules).

For a point-anomaly channel and a contextual-anomaly channel, plot:
  panel 1: test telemetry with the labeled anomaly shaded
  panel 2: model prediction vs reality
  panel 3: smoothed error with the dynamic threshold line

The combined hero figure (telemetry, threshold line and the anomaly caught)
is the image that sells the project.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # headless
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.config import FIGURES_DIR, RESULTS_DIR, ensure_dirs  # noqa: E402
from src.data import load_labels, load_test  # noqa: E402

INK = "#1c2733"
GRID = "#d8dee6"
SHADE = "#c0392b"
LINE = "#2a7f62"
ERR = "#b3702d"
THRESH = "#8c4b7f"


def _style(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.grid(True, color=GRID, linewidth=0.6, alpha=0.8)
    ax.set_axisbelow(True)
    ax.tick_params(colors=INK, labelsize=8)


def plot_channel(chan_id: str, out_name: str | None = None) -> Path:
    """Full three-panel figure for one channel from its saved run artifact."""
    ensure_dirs()
    labels = load_labels()
    artifact = json.loads((RESULTS_DIR / "runs" / f"{chan_id}.lstm.json").read_text())
    test = load_test(chan_id)
    series = artifact["series"]
    offset = series["offset"]
    smoothed = np.asarray(series["smoothed"])
    threshold = artifact["threshold"]
    flagged = series["flagged"]
    true_seqs = artifact["sequences"]["true"]

    t_test = np.arange(len(test))
    t_err = np.arange(offset, offset + len(smoothed))

    fig, axes = plt.subplots(
        3, 1, figsize=(10, 6.4), sharex=False, gridspec_kw={"height_ratios": [2.2, 1.6, 1.6]}
    )
    fig.patch.set_facecolor("white")

    # panel 1: telemetry + labeled anomalies shaded
    ax = axes[0]
    ax.plot(t_test, test[:, 0], color=INK, lw=0.9, label="test telemetry")
    for s, e, *_ in true_seqs:
        ax.axvspan(s, e, color=SHADE, alpha=0.18)
    for s, e in flagged:
        ax.axvspan(s, e, color=LINE, alpha=0.12)
    ax.set_ylabel("telemetry", fontsize=9, color=INK)
    ax.set_title(
        f"{chan_id} — labeled anomalies shaded red, detector flags green",
        fontsize=10, color=INK, loc="left",
    )
    _style(ax)

    # panel 2: prediction vs reality where the model predicts
    ax = axes[1]
    preds = np.asarray(series["predictions"], dtype=float)
    ax.plot(t_test[offset:], test[offset:, 0], color=INK, lw=0.9, label="actual")
    ax.plot(t_test[offset:], preds, color=LINE, lw=1.0, alpha=0.9, label="LSTM prediction")
    for s, e, *_ in true_seqs:
        ax.axvspan(s, e, color=SHADE, alpha=0.18)
    ax.set_ylabel("value", fontsize=9, color=INK)
    ax.legend(loc="upper left", fontsize=8, frameon=False)
    _style(ax)

    # panel 3: smoothed error + threshold line
    ax = axes[2]
    ax.plot(t_err, smoothed, color=ERR, lw=1.0, label="smoothed error (EWMA 30)")
    ax.axhline(threshold, color=THRESH, lw=1.2, ls="--", label=f"dynamic threshold = {threshold:.4f}")
    for s, e, *_ in true_seqs:
        ax.axvspan(s, e, color=SHADE, alpha=0.18)
    ax.set_xlabel("test step", fontsize=9, color=INK)
    ax.set_ylabel("|error|", fontsize=9, color=INK)
    ax.legend(loc="upper left", fontsize=8, frameon=False)
    _style(ax)

    fig.tight_layout(h_pad=1.4)
    out = FIGURES_DIR / (out_name or f"{chan_id}.png")
    fig.savefig(out, dpi=160, bbox_inches="tight")
    plt.close(fig)
    return out


def pick_example_channels(labels) -> tuple[str, str]:
    """One channel with a labeled point anomaly, one with a contextual one,
    preferring channels whose run artifacts already exist."""

    def has_artifact(chan: str) -> bool:
        return (RESULTS_DIR / "runs" / f"{chan}.lstm.json").exists()

    point_done = ctx_done = None
    point_any = ctx_any = None
    seen: set[str] = set()
    for _, row in labels.iterrows():
        cls = str(row["class"])
        chan = row["chan_id"]
        if chan in seen:
            continue
        seen.add(chan)
        is_point = "point" in cls
        is_ctx = "contextual" in cls
        if is_point and point_any is None:
            point_any = chan
        if is_ctx and ctx_any is None:
            ctx_any = chan
        if has_artifact(chan):
            if is_point and point_done is None:
                point_done = chan
            if is_ctx and ctx_done is None:
                ctx_done = chan

    point = point_done or point_any
    ctx = ctx_done or ctx_any
    if point and not has_artifact(point):
        point = point_done  # fall back to whatever exists
    if ctx and not has_artifact(ctx):
        ctx = ctx_done
    # ensure we return channels that exist if at all possible
    candidates = [c for c in (point, ctx, point_any, ctx_any) if c and has_artifact(c)]
    if not candidates:
        candidates = [c for c in (point_any, ctx_any) if c]
    point = point if point and has_artifact(point) else (candidates[0] if candidates else "P-1")
    ctx = ctx if ctx and has_artifact(ctx) else (candidates[1] if len(candidates) > 1 else (ctx or "T-1"))
    return point, ctx


def main() -> int:
    ensure_dirs()
    labels = load_labels()
    point_ch, ctx_ch = pick_example_channels(labels)
    made = []
    for chan in (point_ch, ctx_ch):
        p = RESULTS_DIR / "runs" / f"{chan}.lstm.json"
        if p.exists():
            out = plot_channel(chan)
            made.append(str(out))
        else:
            print(f"skip {chan}: no artifact at {p} (run src/run_all.py first)")
    print("figures written:", *made, sep="\n  ")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
