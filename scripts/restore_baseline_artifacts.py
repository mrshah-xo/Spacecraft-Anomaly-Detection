#!/usr/bin/env python3
"""Regenerate the python baseline artifacts (results/runs/<chan>.baseline.json).

Used to restore the artifacts after a sandbox wipe: the baseline sweep is
pure z-score + pruning (no training), so all 81 channels run in minutes.
Artifacts are stamped with the same eval signature the sweep worker uses
(eval_signature(42)) so src.run_all reuses them on the next full run.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.config import SEED, ensure_dirs, eval_signature, set_seed  # noqa: E402
from src.data import load_labels  # noqa: E402
from src.evaluate import evaluate_channel  # noqa: E402

RUNS = Path(__file__).resolve().parents[1] / "results" / "runs"


def main() -> int:
    ensure_dirs()
    set_seed(SEED)
    signature = eval_signature(SEED)
    labels = load_labels()
    channels = sorted(labels.chan_id.unique())
    done = 0
    for chan in channels:
        path = RUNS / f"{chan}.baseline.json"
        if path.exists():
            done += 1
            continue
        artifact = evaluate_channel(chan, model="baseline")
        artifact["configSignature"] = signature
        path.write_text(json.dumps(artifact))
        done += 1
        print(f"[{done}/{len(channels)}] {chan} baseline artifact written", flush=True)
    print(f"{done} baseline artifacts ready under {RUNS}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
