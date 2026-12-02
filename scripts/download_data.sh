#!/usr/bin/env bash
# Download the NASA SMAP / MSL telemetry dataset into data/.
#
# Canonical source (guide, dataset card):
#   kaggle.com/datasets/patrickfleith/nasa-anomaly-detection-dataset-smap-msl
#   (needs a free Kaggle account; copy train/, test/ and labeled_anomalies.csv
#    into data/)
#
# This script pulls from public mirrors of the same files so the whole
# dataset can be fetched from the command line (82 CSV rows / 81 unique
# channels, one .npy per channel in train/ and test/):
#   1. imperial-qore/TranAD on GitHub (vendors the raw canonical npy files)
#   2. HuggingFace mirror appleparan/telemanom (fallback; often 429-limited)

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$ROOT/data"
MIRRORS=(
  "https://raw.githubusercontent.com/imperial-qore/TranAD/main/data/SMAP_MSL"
  "https://huggingface.co/datasets/appleparan/telemanom/resolve/main"
)

mkdir -p "$DATA/train" "$DATA/test"

echo "Fetching labeled_anomalies.csv ..."
if [ ! -f "$DATA/labeled_anomalies.csv" ]; then
  for base in "${MIRRORS[@]}"; do
    if curl -fsSL "$base/labeled_anomalies.csv" -o "$DATA/labeled_anomalies.csv"; then
      echo "  from $base"
      break
    fi
    echo "  mirror failed: $base"
  done
fi

[ -f "$DATA/labeled_anomalies.csv" ] || { echo "no mirror served labeled_anomalies.csv"; exit 1; }

python3 - "$DATA" "${MIRRORS[@]}" << 'PY'
import concurrent.futures as cf
import os
import sys
import urllib.request

import pandas as pd

data, bases = sys.argv[1], sys.argv[2:]

labels = pd.read_csv(os.path.join(data, "labeled_anomalies.csv"))


def fetch(pair):
    chan, split = pair
    dst = os.path.join(data, split, f"{chan}.npy")
    if os.path.exists(dst) and os.path.getsize(dst) > 50_000:
        return split, chan, "cached"
    for base in bases:
        url = f"{base}/{split}/{chan}.npy" + ("?download=true" if "huggingface" in base else "")
        for attempt in range(3):
            try:
                urllib.request.urlretrieve(url, dst)
                return split, chan, "ok"
            except Exception:
                continue
    return split, chan, "FAIL"


pairs = [(c, s) for s in ("train", "test") for c in labels.chan_id.unique()]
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
