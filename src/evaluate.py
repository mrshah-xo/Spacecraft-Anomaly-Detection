"""Per-channel detection runs and scoring (guide build steps 5-8).

`evaluate_channel` is the single entry point the sweep (src.run_all) and
the dashboard CLI (src.run_channel) build on:

  - baseline: flag steps more than 3 std devs from the training mean on the
    raw signal, score at the event level
  - lstm: train (or load a cached) per-channel model, predict the next
    telemetry value over every test window -- prepending the last training
    steps as scoring context so the first test steps are scored too --
    smooth the absolute error with an EWMA, pick the dynamic threshold from
    the errors themselves (labels are never touched), prune weak sequences
    with the 13% rule and score

Every artifact records the exact config, the training info and the error
series so figures can be regenerated afterwards.
"""

from __future__ import annotations

import numpy as np

from . import detection
from .baseline import detect_baseline
from .config import EARLY_STOP_PATIENCE, MAX_EPOCHS, SEED
from .data import (WINDOW, anomaly_classes, anomaly_sequences, apply_scaling,
                   effective_window, fit_scaling, load_labels, load_test,
                   load_train, make_windows)
from .model import predict as model_predict
from .train import (checkpoint_path, load_model, models_dir, save_model,
                    train_channel, train_signature)

# scoring glue lives in detection.py (testable without torch); re-exported
# here because run_channel.py and older callers import it from this module
from .detection import build_metrics  # noqa: F401  (re-export)


def evaluate_channel(chan_id: str, model: str = "lstm", data_root=None,
                     models_root=None, retrain: bool = False,
                     seed: int | None = None, verbose: bool = False) -> dict:
    """Run one detector on one channel and return a JSON-able artifact.

    `seed` fixes the LSTM training RNG (default: the config SEED); the
    multi-seed sweep passes each seed through so per-seed artifacts and
    checkpoints are reproducible. The baseline detector is deterministic,
    so the seed only affects cached-artifact stamping there.
    """
    seed = SEED if seed is None else int(seed)
    labels = load_labels(data_root)
    row = labels[labels.chan_id == chan_id].iloc[0]
    spacecraft = str(row["spacecraft"])
    true_seqs = anomaly_sequences(row)
    classes = anomaly_classes(row, n_sequences=len(true_seqs))

    train = load_train(chan_id, data_root)
    test = load_test(chan_id, data_root)

    if model == "baseline":
        # z-score baseline on the raw signal, pruned and scored exactly like
        # the LSTM (identical post-processing on both detectors)
        pred_seqs, unpruned, _zscores, threshold = detect_baseline(train, test)
        return {
            "chan_id": chan_id, "spacecraft": spacecraft, "model": "baseline",
            "threshold": threshold,
            "metrics": build_metrics(pred_seqs, true_seqs, classes),
            "sequences": {"true": true_seqs, "pred": pred_seqs,
                          "unpruned": unpruned},
            "series": None,
        }

    # ---------------------------------------------------------------- lstm
    mean, std = fit_scaling(train)
    # two channels (D-12: 312 training steps, T-9: 439) cannot afford the
    # paper's L=250 window with a leakage-free split; shrink the window to
    # fit instead of dropping the channel from the sweep (the shrunken
    # window is part of the checkpoint signature, so caching stays correct)
    window_eff = effective_window(len(train))
    signature = train_signature(window=window_eff, max_epochs=MAX_EPOCHS,
                                patience=EARLY_STOP_PATIENCE, seed=seed)
    ckpt_file = checkpoint_path(models_root, chan_id, signature)
    if ckpt_file.exists() and not retrain:
        model_obj, info = load_model(ckpt_file)
    else:
        model_obj, info = train_channel(chan_id, data_root, window=window_eff,
                                        seed=seed, verbose=verbose)
        models_dir(models_root).mkdir(parents=True, exist_ok=True)
        save_model(model_obj, info, ckpt_file)

    window = int(info.get("window", WINDOW))
    scaled_test = apply_scaling(test, mean, std)

    # Scoring context: the first `window` test steps have no full-width
    # window of test history. Without help they were never scored, so any
    # anomaly there counted as a miss. Prepend the last `window` TRAINING
    # steps (scaled with the same training statistics) so every test step
    # gets a full window, run detection over the concatenated series, then
    # drop detected events that fall inside the prepended context region and
    # map the survivors back onto true test-step indices before scoring
    # (labels only cover the test region -- see detection.map_events_to_test).
    context = apply_scaling(train[-window:], mean, std)
    series_cat = np.concatenate([context, scaled_test])
    X, _ = make_windows(series_cat, window)

    # stream the windows through the model so long test files stay memory-safe
    n_windows = len(X)
    preds_scaled = np.empty(n_windows, dtype=np.float32)
    chunk = 512
    for i in range(0, n_windows, chunk):
        preds_scaled[i:i + chunk] = model_predict(
            model_obj, np.ascontiguousarray(X[i:i + chunk]))

    # error k belongs to concatenated-series step k + window; with a full
    # window of context the first error lands exactly on test step 0
    errors = np.abs(preds_scaled - series_cat[window:, 0])
    smoothed = detection.smooth_errors(errors)
    thresholds = detection.dynamic_thresholds(smoothed)
    flags = smoothed > thresholds
    unpruned_cat = detection.to_sequences(flags, offset=window)
    peaks = detection.sequence_peaks(unpruned_cat, smoothed, window)
    # the largest error that stayed below the threshold bounds the strongest
    # sequence in the prune rule (so a lone weak sequence can be pruned too)
    normal = smoothed[~flags]
    normal_peak = float(normal.max()) if normal.size else None
    pred_seqs_cat = detection.prune_sequences(unpruned_cat, peaks,
                                              normal_peak=normal_peak)

    # concatenated-series steps -> true test steps; events inside the
    # prepended training context are dropped here
    pred_seqs = detection.map_events_to_test(pred_seqs_cat, len(context))
    unpruned = detection.map_events_to_test(unpruned_cat, len(context))

    preds_raw = preds_scaled * float(std[0]) + float(mean[0])
    return {
        "chan_id": chan_id, "spacecraft": spacecraft, "model": "lstm",
        "threshold": float(thresholds.max()),
        "metrics": build_metrics(pred_seqs, true_seqs, classes),
        "train": {"epochsRun": info.get("epochsRun"), "valLoss": info.get("valLoss"),
                  "trainLoss": info.get("trainLoss"), "seed": info.get("seed"),
                  "nFeatures": info.get("nFeatures"),
                  "bestEpoch": info.get("bestEpoch"),
                  "signature": info.get("signature")},
        "sequences": {"true": true_seqs, "pred": pred_seqs, "unpruned": unpruned},
        "series": {
            # offset of the first error/prediction within the TEST series:
            # error k sits at test step k + window - len(context) (0 with a
            # full window of context)
            "offset": window - len(context),
            "smoothed": smoothed.tolist(),
            "predictions": preds_raw.tolist(),
            "flagged": pred_seqs,
        },
    }
