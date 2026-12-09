#!/usr/bin/env python3
"""Reconstruct the LSTM artifacts (results/runs/<chan>.lstm.json) from the
COMMITTED snapshot bundle.

Used to restore artifacts after a sandbox wipe without re-running the
multi-hour training sweep: the committed bundle (web/src/data/bundle/runs.json
+ web/public/data/runs/snap-lstm-<chan>.json) was built from the real
seed-42 artifacts and carries every field the bundle builder reads
(metrics incl. perType, threshold, sequences, series, train info). The
reconstructed artifacts are byte-equivalent inputs for bun
scripts/build-bundle.ts, so a rebuild reproduces the committed LSTM runs.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "results" / "runs"
BUNDLE = ROOT / "web" / "src" / "data" / "bundle" / "runs.json"
PUBLIC = ROOT / "web" / "public" / "data" / "runs"


def main() -> int:
    entries = json.loads(BUNDLE.read_text())["runs"]
    RUNS.mkdir(parents=True, exist_ok=True)
    count = 0
    for run in entries:
        if run["model"] != "lstm":
            continue
        chan = run["channelId"]
        series = json.loads((PUBLIC / f"snap-lstm-{chan}.json").read_text())
        artifact = {
            "chan_id": chan,
            "spacecraft": run["spacecraft"],
            "model": "lstm",
            "threshold": run["threshold"],
            "metrics": run["metrics"],
            "train": {
                "epochsRun": series.get("epochsRun"),
                "valLoss": series.get("valLoss"),
                "trainLoss": series.get("trainLoss"),
            },
            "sequences": {
                "true": [[s, e] for s, e, *_ in run["sequences"]["true"]],
                "pred": run["sequences"]["predicted"],
                "unpruned": series.get("unpruned", []),
            },
            "series": {
                "offset": series["offset"],
                "smoothed": series["smoothed"],
                "predictions": series["predictions"],
                "flagged": series["flagged"],
            },
        }
        (RUNS / f"{chan}.lstm.json").write_text(json.dumps(artifact))
        count += 1
    print(f"{count} LSTM artifacts reconstructed under {RUNS}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
