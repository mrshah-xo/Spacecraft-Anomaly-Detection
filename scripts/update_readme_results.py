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
# the SMAP/MSL labeled_anomalies.csv has 82 rows with P-2 shipped twice, so a
# complete sweep covers exactly 81 unique channels
EXPECTED_CHANNELS = 81


def fmt(m: dict) -> str:
    return f"**{m['precision'] * 100:.1f}%** | **{m['recall'] * 100:.1f}%** | {m['tp']} | {m['fp']} | {m['fn']}"


def main() -> int:
    summary = json.loads((ROOT / "results" / "summary.json").read_text())
    o = summary["overall"]
    sc = summary["spacecraft"]
    cl = summary["class"]
    n_anoms = o["baseline"]["tp"] + o["baseline"]["fn"]
    n_chans = summary["channels"]
    failed = summary.get("failedChannels", 0)

    # never publish a partial or partly-failed sweep as if it were final
    if failed:
        print(f"ERROR: results/summary.json reports {failed} failed channel(s); "
              "refusing to update README.md. Re-run `python3 -m src.run_all` "
              "until every channel succeeds, then retry.", file=sys.stderr)
        return 1
    if n_chans != EXPECTED_CHANNELS:
        print(f"ERROR: results/summary.json covers {n_chans} channel(s), "
              f"expected {EXPECTED_CHANNELS}; refusing to update README.md "
              "with a partial sweep. Run the full sweep with "
              "`python3 -m src.run_all` first.", file=sys.stderr)
        return 1

    def sc_row(name: str, key: str, m: str) -> str:
        # a partial sweep (e.g. the smoke test) may not cover both spacecraft
        if key not in sc or m not in sc[key]:
            return f"| {name} | n/a | n/a | - | - | - |"
        v = sc[key][m]
        return f"| {name} | {v['precision'] * 100:.1f}% | {v['recall'] * 100:.1f}% | {v['tp']} | {v['fp']} | {v['fn']} |"

    def cl_row(cls: str, m: str) -> str:
        c = cl[cls][m]
        return f"| {cls}, {m} | {c['precision'] * 100:.1f}% | {c['recall'] * 100:.1f}% | {c['tp']} | {c['fp']} | {c['total']} |"

    n_point = cl["point"]["baseline"]["total"]
    n_contextual = cl["contextual"]["baseline"]["total"]

    # point-wise (per test step) companion table, pooled over all channels
    sw = summary.get("stepwise", {})
    step_md = ""
    if sw:
        def sw_row(name: str, m: dict) -> str:
            return (f"| {name} | {m['precision'] * 100:.1f}% | {m['recall'] * 100:.1f}% | "
                    f"{m['tp']:,} | {m['fp']:,} | {m['total']:,} |")
        step_md = f"""Point-wise view ({sw['baseline']['total']:,} labeled test steps; a step counts as
found when it is flagged, unlike the event-level table above):

| Detector | Precision | Recall | TP steps | FP steps | Labeled steps |
| --- | --- | --- | --- | --- | --- |
{sw_row('z-score baseline (3 sigma)', sw['baseline'])}
{sw_row('LSTM + dynamic threshold', sw['lstm'])}

"""

    # seed robustness: pooled event-level numbers per LSTM training seed
    seeds = summary.get("seeds", {})
    spread = summary.get("seedSpread")
    seed_md = ""
    if seeds and spread:
        seed_rows = "\n".join(
            f"| {s} | {seeds[s]['precision'] * 100:.1f}% | {seeds[s]['recall'] * 100:.1f}% | "
            f"{seeds[s]['tp']} | {seeds[s]['fp']} | {seeds[s]['fn']} |"
            for s in sorted(seeds, key=int))
        seed_md = f"""Seed robustness (the LSTM re-trained with each of {len(seeds)} seeds):

| Seed | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
{seed_rows}

Across seeds: precision {spread['precisionMean'] * 100:.1f}% +/- {spread['precisionStd'] * 100:.1f},
recall {spread['recallMean'] * 100:.1f}% +/- {spread['recallStd'] * 100:.1f}
(recall {spread['recallMin'] * 100:.1f}% to {spread['recallMax'] * 100:.1f}%).
The headline tables use the first seed only.

"""

    md = f"""<!-- RESULTS_TABLE -->
Event-level precision and recall over all {n_chans} channels ({n_anoms} labeled anomalies).
An anomaly counts as found when any flagged sequence overlaps it.
{f"{failed} channel(s) failed and are excluded from the pooled numbers." if failed else ""}

| Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | {o['baseline']['precision'] * 100:.1f}% | {o['baseline']['recall'] * 100:.1f}% | {o['baseline']['tp']} | {o['baseline']['fp']} | {o['baseline']['fn']} |
| LSTM + dynamic threshold | **{o['lstm']['precision'] * 100:.1f}%** | **{o['lstm']['recall'] * 100:.1f}%** | {o['lstm']['tp']} | {o['lstm']['fp']} | {o['lstm']['fn']} |

{step_md}Per spacecraft (the paper saw the same pattern: MSL is the harder spacecraft):

| Spacecraft / Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
{sc_row('SMAP, baseline', 'SMAP', 'baseline')}
{sc_row('SMAP, LSTM', 'SMAP', 'lstm')}
{sc_row('MSL, baseline', 'MSL', 'baseline')}
{sc_row('MSL, LSTM', 'MSL', 'lstm')}

Per anomaly class ({n_point} point, {n_contextual} contextual):

| Class / Detector | Precision | Recall | TP | FP | Total |
| --- | --- | --- | --- | --- | --- |
{cl_row('point', 'baseline')}
{cl_row('point', 'lstm')}
{cl_row('contextual', 'baseline')}
{cl_row('contextual', 'lstm')}

*The class table splits the same event-level scoring by anomaly class; the
point-wise table above is the per-step companion view.*

{seed_md}*Reference: the NASA JPL paper reports 87.5% precision / 80.0% recall with this
method across both spacecraft (Hundman et al., 2018).*

*Reproduce: `python3 -m src.run_all` (full sweep; add `--seeds 42,7,2026` for
the seed-robustness table) then `python3 scripts/update_readme_results.py`.*
<!-- /RESULTS_TABLE -->"""

    readme = ROOT / "README.md"
    text = readme.read_text()
    if not MARKER.search(text):
        has_open = "<!-- RESULTS_TABLE -->" in text
        print("ERROR: README.md needs BOTH <!-- RESULTS_TABLE --> and "
              "<!-- /RESULTS_TABLE --> markers"
              + ("" if has_open else " (the opening marker is missing too)"),
              file=sys.stderr)
        return 1
    readme.write_text(MARKER.sub(md.replace("\\", "\\\\"), text))
    print("README results table updated")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
