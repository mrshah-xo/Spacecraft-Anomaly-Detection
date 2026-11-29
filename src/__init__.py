"""Spacecraft anomaly detection on NASA SMAP / MSL telemetry.

Pipeline (see the project guide):

    src/data.py         loading, windowing, scaling (fit on train only)
    src/model.py        the per-channel LSTM (2 x 80 units, dropout 0.3)
    src/train.py        training with early stopping on a held-out tail
    src/detection.py    error smoothing, dynamic threshold, pruning, event scoring
    src/baseline.py     the z-score baseline on the raw signal
    src/evaluate.py     per-channel runs against the labeled anomalies
    src/run_all.py      sweep every channel, write the results tables
    src/run_channel.py  single-channel CLI used by the web dashboard
    src/visualize.py    matplotlib figures for the README

Run everything from the repository root, e.g.

    python -m src.run_all          # baseline + LSTM over all 82 channels
    python src/visualize.py        # README figures from the run artifacts
"""
