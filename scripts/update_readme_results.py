#!/usr/bin/env python3
"""Inject the final results table from results/summary.json into README.md.

Replaces the <!-- RESULTS_TABLE --> placeholder with the committed results
so the README always matches results/ exactly. Run after src.run_all:

    python3 scripts/update_readme_results.py
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MARKER = re.compile(r"<!-- RESULTS_TABLE -->.*?<!-- /RESULTS_TABLE -->", re.DOTALL)


def fmt(m: dict) -> str:
    return f"**{m['precision'] * 100:.1f}%** | **{m['recall'] * 100:.1f}%** | {m['tp']} | {m['fp']} | {m['fn']}"


def main() -> int:
    summary = json.loads((ROOT / "results" / "summary.json").read_text())
    o = summary["overall"]
    sc = summary["spacecraft"]
    cl = summary["class"]
    n_anoms = o["baseline"]["tp"] + o["baseline"]["fn"]
    n_chans = summary["channels"]

    md = f"""<!-- RESULTS_TABLE -->
Event-level precision and recall over all {n_chans} channels ({n_anoms} labeled anomalies).
An anomaly counts as found when any flagged sequence overlaps it.

| Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | {o['baseline']['precision'] * 100:.1f}% | {o['baseline']['recall'] * 100:.1f}% | {o['baseline']['tp']} | {o['baseline']['fp']} | {o['baseline']['fn']} |
| LSTM + dynamic threshold | **{o['lstm']['precision'] * 100:.1f}%** | **{o['lstm']['recall'] * 100:.1f}%** | {o['lstm']['tp']} | {o['lstm']['fp']} | {o['lstm']['fn']} |

Per spacecraft (the paper saw the same pattern: MSL is the harder spacecraft):

| Spacecraft / Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| SMAP, baseline | {sc['SMAP']['baseline']['precision'] * 100:.1f}% | {sc['SMAP']['baseline']['recall'] * 100:.1f}% | {sc['SMAP']['baseline']['tp']} | {sc['SMAP']['baseline']['fp']} | {sc['SMAP']['baseline']['fn']} |
| SMAP, LSTM | **{sc['SMAP']['lstm']['precision'] * 100:.1f}%** | **{sc['SMAP']['lstm']['recall'] * 100:.1f}%** | {sc['SMAP']['lstm']['tp']} | {sc['SMAP']['lstm']['fp']} | {sc['SMAP']['lstm']['fn']} |
| MSL, baseline | {sc['MSL']['baseline']['precision'] * 100:.1f}% | {sc['MSL']['baseline']['recall'] * 100:.1f}% | {sc['MSL']['baseline']['tp']} | {sc['MSL']['baseline']['fp']} | {sc['MSL']['baseline']['fn']} |
| MSL, LSTM | **{sc['MSL']['lstm']['precision'] * 100:.1f}%** | **{sc['MSL']['lstm']['recall'] * 100:.1f}%** | {sc['MSL']['lstm']['tp']} | {sc['MSL']['lstm']['fp']} | {sc['MSL']['lstm']['fn']} |

Per anomaly class (62 point, 43 contextual):

| Class / Detector | Precision | Recall | TP | FP | Total |
| --- | --- | --- | --- | --- | --- |
| point, baseline | {cl['point']['baseline']['precision'] * 100:.1f}% | {cl['point']['baseline']['recall'] * 100:.1f}% | {cl['point']['baseline']['tp']} | {cl['point']['baseline']['fp']} | {cl['point']['baseline']['total']} |
| point, LSTM | {cl['point']['lstm']['precision'] * 100:.1f}% | {cl['point']['lstm']['recall'] * 100:.1f}% | {cl['point']['lstm']['tp']} | {cl['point']['lstm']['fp']} | {cl['point']['lstm']['total']} |
| contextual, baseline | {cl['contextual']['baseline']['precision'] * 100:.1f}% | {cl['contextual']['baseline']['recall'] * 100:.1f}% | {cl['contextual']['baseline']['tp']} | {cl['contextual']['baseline']['fp']} | {cl['contextual']['baseline']['total']} |
| contextual, LSTM | {cl['contextual']['lstm']['precision'] * 100:.1f}% | {cl['contextual']['lstm']['recall'] * 100:.1f}% | {cl['contextual']['lstm']['tp']} | {cl['contextual']['lstm']['fp']} | {cl['contextual']['lstm']['total']} |

*Reference: the NASA JPL paper reports 87.5% precision / 80.0% recall with this
method across both spacecraft (Hundman et al., 2018).*
<!-- /RESULTS_TABLE -->"""

    readme = ROOT / "README.md"
    text = readme.read_text()
    if not MARKER.search(text):
        print("ERROR: RESULTS_TABLE marker not found in README.md", file=sys.stderr)
        return 1
    readme.write_text(MARKER.sub(md.replace("\\", "\\\\"), text))
    print("README results table updated")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
