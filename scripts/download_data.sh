#!/usr/bin/env bash
# Download the NASA SMAP / MSL telemetry dataset into data/.
#
# Primary source (guide, dataset card):
#   kaggle.com/datasets/patrickfleith/nasa-anomaly-detection-dataset-smap-msl
#   (needs a free Kaggle account; copy train/, test/ and labeled_anomalies.csv
#    into data/)
#
# This script uses a public mirror of the same files instead, so the
# whole dataset can be fetched from the command line:
#   82 channels, 55 SMAP + 27 MSL, one .npy per channel in train/ and test/.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$ROOT/data"
BASE="https://huggingface.co/datasets/appleparan/telemanom/resolve/main"

mkdir -p "$DATA/train" "$DATA/test"

echo "Fetching labeled_anomalies.csv ..."
[ -f "$DATA/labeled_anomalies.csv" ] || curl -fsSL "$BASE/labeled_anomalies.csv" -o "$DATA/labeled_anomalies.csv"

python3 - "$DATA" "$BASE" << 'PY'
import concurrent.futures as cf
import os
import sys
import urllib.request

import pandas as pd

data, base = sys.argv[1], sys.argv[2]
labels = pd.read_csv(os.path.join(data, "labeled_anomalies.csv"))
split_for = {"train": 52, "test": 115}  # approx MB per split, just for progress


def fetch(pair):
    chan, split = pair
    dst = os.path.join(data, split, f"{chan}.npy")
    if os.path.exists(dst) and os.path.getsize(dst) > 100_000:
        return split, chan, "cached"
    url = f"{base}/data/data/{split}/{chan}.npy?download=true"
    for attempt in range(4):
        try:
            urllib.request.urlretrieve(url, dst)
            return split, chan, "ok"
        except Exception:
            if attempt == 3:
                return split, chan, "FAIL"
    return split, chan, "FAIL"


pairs = [(c, s) for s in ("train", "test") for c in labels.chan_id]
done = 0
fails = []
with cf.ThreadPoolExecutor(8) as ex:
    for split, chan, status in ex.map(fetch, pairs):
        done += 1
        print(f"\r[{done}/{len(pairs)}] {split}/{chan}: {status}   ", end="", flush=True)
        if status == "FAIL":
            fails.append((split, chan))
print()
if fails:
    print("FAILED:", fails)
    sys.exit(1)
print("dataset ready under", data)
PY
