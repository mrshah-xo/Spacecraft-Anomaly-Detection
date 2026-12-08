"""Evaluate every channel and build the results tables (guide build step 8).

Run:
    python3 -m src.run_all                    # all 81 unique channels (82 CSV
                                              # rows; P-2 ships twice)
    python3 -m src.run_all --retrain          # retrain every per-channel LSTM
    python3 -m src.run_all --seeds 42,7,2026  # re-train the LSTM per seed and
                                              # report training variance

The first --seeds value is the HEADLINE sweep: its artifacts keep the legacy
<chan>.lstm.json name that the README updater and the web bundle builder
read, and it alone feeds the overall/spacecraft/class tables. Every extra
seed is written to <chan>.lstm.s<seed>.json and lands in the summary's
"seeds"/"seedSpread" blocks so the README can report variance across seeds
next to the headline numbers.

Outputs (results/):
  runs/<chan>.<model>.json    full per-channel artifacts (gitignored)
  metrics.csv                 per-channel counts for the baseline and the model
  summary.json                pooled metrics, overall + per spacecraft + per class
  summary.md                  the results table for the README

Baseline first (guide rule #4): the z-score baseline is always evaluated so
the LSTM has a bar to beat, using identical event-level scoring.
"""

from __future__ import annotations

import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from src.config import (MAX_TORCH_THREADS, SEED, ensure_dirs, eval_signature,
                        set_seed)  # noqa: E402
from src.data import load_labels  # noqa: E402


def _result_row(artifact: dict, model: str) -> dict:
    """Extract the per-channel aggregate row from a run artifact."""
    return {
        "chan_id": artifact["chan_id"],
        "spacecraft": artifact["spacecraft"],
        "model": model,
        "threshold": artifact["threshold"],
        "tp": artifact["metrics"]["tp"],
        "fp": artifact["metrics"]["fp"],
        "fn": artifact["metrics"]["fn"],
        "precision": artifact["metrics"]["precision"],
        "recall": artifact["metrics"]["recall"],
        "totalAnomalies": artifact["metrics"]["totalAnomalies"],
        "pointTotal": artifact["metrics"]["perType"]["point"]["total"],
        "pointTp": artifact["metrics"]["perType"]["point"]["tp"],
        "pointFp": artifact["metrics"]["perType"]["point"]["fp"],
        "contextualTotal": artifact["metrics"]["perType"]["contextual"]["total"],
        "contextualTp": artifact["metrics"]["perType"]["contextual"]["tp"],
        "contextualFp": artifact["metrics"]["perType"]["contextual"]["fp"],
        "stepTp": artifact["metrics"]["stepwise"]["tp"],
        "stepFp": artifact["metrics"]["stepwise"]["fp"],
        "stepTotal": artifact["metrics"]["stepwise"]["total"],
    }


def _row_with_seed(artifact: dict, model: str, seed: int) -> dict:
    """Aggregate row for the CSV: the seed column tracks which LSTM run
    produced it (empty for the baseline, which is deterministic)."""
    row = _result_row(artifact, model)
    row["seed"] = seed if model == "lstm" else ""
    return row


def _eval_one(job: tuple[str, str, int, str, bool]) -> dict:
    """Worker entry: evaluate one channel/model/seed in its own process.

    The job carries the artifact file name so the FIRST seed keeps the
    legacy <chan>.lstm.json name while extra seeds are suffixed .s<seed>.
    """
    chan_id, model, seed, artifact_name, retrain = job
    # seed the worker's RNGs at start: pool workers inherit (fork) or start
    # fresh (spawn) with arbitrary state, and jobs run in arbitrary order,
    # so every worker starts from its fixed seed to keep runs reproducible
    set_seed(seed)
    artifact_path = Path(__file__).resolve().parents[1] / "results" / "runs" / artifact_name
    signature = eval_signature(seed)
    if artifact_path.exists() and not retrain:
        # restart-safe: reuse the finished artifact instead of recomputing,
        # but ONLY when it was produced by the same config (stamped at write
        # time). Unstamped artifacts (written before the stamp existed) and
        # artifacts stamped by a different config/seed are stale -> recompute.
        cached = json.loads(artifact_path.read_text())
        if cached.get("configSignature") == signature:
            return _row_with_seed(cached, model, seed)
    try:
        import torch

        torch.set_num_threads(MAX_TORCH_THREADS)
    except ImportError:
        pass
    from src.evaluate import evaluate_channel

    artifact = evaluate_channel(chan_id, model=model, seed=seed, retrain=retrain)
    artifact["configSignature"] = signature
    artifact_path.parent.mkdir(parents=True, exist_ok=True)
    artifact_path.write_text(json.dumps(artifact))
    return _row_with_seed(artifact, model, seed)


def pooled(rows: list[dict]) -> dict:
    tp = sum(r["tp"] for r in rows)
    fp = sum(r["fp"] for r in rows)
    fn = sum(r["fn"] for r in rows)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    return {"tp": tp, "fp": fp, "fn": fn, "precision": round(precision, 4), "recall": round(recall, 4)}


def _std(values: list[float]) -> float:
    """Sample standard deviation (ddof=1); 0 for fewer than 2 values."""
    n = len(values)
    if n < 2:
        return 0.0
    mean = sum(values) / n
    return (sum((v - mean) ** 2 for v in values) / (n - 1)) ** 0.5


def write_summary(all_rows: list[dict], seeds: list[int]) -> dict:
    """Pooled metrics over the sweep rows.

    The FIRST seed is the headline sweep: the overall/spacecraft/class
    tables use the baseline rows plus that seed's LSTM rows only, so the
    headline numbers stay tied to exactly one training config. Every extra
    seed lands in the "seeds" block with a "seedSpread" summary so the
    README can report variance across seeds next to the headline numbers.
    """
    models = ("baseline", "lstm")
    primary = seeds[0] if seeds else SEED
    # distinct channels that actually produced a baseline row; counting
    # len(all_rows) // 2 made a partly-failed run look complete
    n_channels = len({r["chan_id"] for r in all_rows if r["model"] == "baseline"})

    def head_rows(m: str) -> list[dict]:
        return [r for r in all_rows if r["model"] == m
                and (m == "baseline" or r.get("seed") == primary)]

    summary: dict = {"overall": {}, "spacecraft": {}, "class": {},
                     "channels": n_channels}
    for m in models:
        summary["overall"][m] = pooled(head_rows(m))

    spacecrafts = sorted({r["spacecraft"] for r in all_rows})
    for sc in spacecrafts:
        summary["spacecraft"][sc] = {
            m: pooled([r for r in head_rows(m) if r["spacecraft"] == sc])
            for m in models
        }

    for cls, prefix in (("point", "point"), ("contextual", "contextual")):
        per_model = {}
        for m in models:
            rows = head_rows(m)
            tp = sum(r[f"{prefix}Tp"] for r in rows)
            fp = sum(r[f"{prefix}Fp"] for r in rows)
            total = sum(r[f"{prefix}Total"] for r in rows)
            per_model[m] = {
                "tp": tp,
                "fp": fp,
                "total": total,
                "precision": round(tp / (tp + fp), 4) if tp + fp else 0.0,
                "recall": round(tp / total, 4) if total else 0.0,
            }
        summary["class"][cls] = per_model

    # point-wise view: per test STEP, pooled across channels, next to the
    # event-level tables (the rating asked for exactly this pairing)
    stepwise = {}
    for m in models:
        rows = head_rows(m)
        tp = sum(r["stepTp"] for r in rows)
        fp = sum(r["stepFp"] for r in rows)
        total = sum(r["stepTotal"] for r in rows)
        stepwise[m] = {
            "tp": tp,
            "fp": fp,
            "total": total,
            "precision": round(tp / (tp + fp), 4) if tp + fp else 0.0,
            "recall": round(tp / total, 4) if total else 0.0,
        }
    summary["stepwise"] = stepwise

    lstm_by_seed: dict[int, dict] = {}
    for seed in seeds:
        rows = [r for r in all_rows if r["model"] == "lstm"
                and r.get("seed") == seed]
        if rows:
            lstm_by_seed[seed] = pooled(rows)
    if len(lstm_by_seed) > 1:
        prec = [v["precision"] for v in lstm_by_seed.values()]
        rec = [v["recall"] for v in lstm_by_seed.values()]
        summary["seeds"] = {str(s): lstm_by_seed[s] for s in sorted(lstm_by_seed)}
        summary["seedSpread"] = {
            "precisionMean": round(sum(prec) / len(prec), 4),
            "precisionStd": round(_std(prec), 4),
            "recallMean": round(sum(rec) / len(rec), 4),
            "recallStd": round(_std(rec), 4),
            "recallMin": round(min(rec), 4),
            "recallMax": round(max(rec), 4),
        }
    return summary


def write_markdown(summary: dict, path: Path) -> None:
    def line(name: str, m: dict) -> str:
        return f"| {name} | {m['precision'] * 100:.1f}% | {m['recall'] * 100:.1f}% | {m['tp']} | {m['fp']} | {m['fn']} |"

    o = summary["overall"]
    sc = summary["spacecraft"]
    cl = summary["class"]
    md = []
    md.append("## Results")
    md.append("")
    md.append("Event-level precision and recall over all "
              f"{summary['channels']} channels ({o['baseline']['tp'] + o['baseline']['fn']} labeled anomalies). "
              "An anomaly counts as found when any flagged sequence overlaps it.")
    md.append("")
    md.append("| Detector | Precision | Recall | TP | FP | FN |")
    md.append("| --- | --- | --- | --- | --- | --- |")
    md.append(line("z-score baseline (3 sigma)", o["baseline"]))
    md.append(line("LSTM + dynamic threshold", o["lstm"]))
    md.append("")
    sw = summary["stepwise"]
    md.append(f"Point-wise view ({sw['baseline']['total']:,} labeled test steps; a step counts "
              "as found when it is flagged, unlike the event-level view above):")
    md.append("")
    md.append("| Detector | Precision | Recall | TP steps | FP steps | Labeled steps |")
    md.append("| --- | --- | --- | --- | --- | --- |")
    for name, m in (("z-score baseline (3 sigma)", sw["baseline"]),
                    ("LSTM + dynamic threshold", sw["lstm"])):
        md.append(f"| {name} | {m['precision'] * 100:.1f}% | {m['recall'] * 100:.1f}% | {m['tp']:,} | {m['fp']:,} | {m['total']:,} |")
    md.append("")
    md.append("### Per spacecraft")
    md.append("")
    md.append("| Spacecraft / Detector | Precision | Recall | TP | FP | FN |")
    md.append("| --- | --- | --- | --- | --- | --- |")
    for name, key in (("SMAP", "SMAP"), ("MSL (Curiosity rover)", "MSL")):
        if key in sc:
            md.append(f"| {name}, baseline | {sc[key]['baseline']['precision'] * 100:.1f}% | {sc[key]['baseline']['recall'] * 100:.1f}% | {sc[key]['baseline']['tp']} | {sc[key]['baseline']['fp']} | {sc[key]['baseline']['fn']} |")
            md.append(f"| {name}, LSTM | {sc[key]['lstm']['precision'] * 100:.1f}% | {sc[key]['lstm']['recall'] * 100:.1f}% | {sc[key]['lstm']['tp']} | {sc[key]['lstm']['fp']} | {sc[key]['lstm']['fn']} |")
    md.append("")
    md.append("### Per anomaly class")
    md.append("")
    md.append("| Class / Detector | Precision | Recall | TP | FP | Total |")
    md.append("| --- | --- | --- | --- | --- | --- |")
    for cls in ("point", "contextual"):
        for m in ("baseline", "lstm"):
            c = cl[cls][m]
            md.append(f"| {cls}, {m} | {c['precision'] * 100:.1f}% | {c['recall'] * 100:.1f}% | {c['tp']} | {c['fp']} | {c['total']} |")
    if "seeds" in summary:
        sp = summary["seedSpread"]
        md.append("")
        md.append("### Seed robustness (LSTM re-trained per seed)")
        md.append("")
        md.append("| Seed | Precision | Recall | TP | FP | FN |")
        md.append("| --- | --- | --- | --- | --- | --- |")
        for s in sorted(summary["seeds"], key=int):
            md.append(line(f"seed {s}", summary["seeds"][s]))
        md.append("")
        md.append(
            f"Pooled over {len(summary['seeds'])} seeds: precision "
            f"{sp['precisionMean'] * 100:.1f}% +/- {sp['precisionStd'] * 100:.1f}, "
            f"recall {sp['recallMean'] * 100:.1f}% +/- {sp['recallStd'] * 100:.1f} "
            f"(recall range {sp['recallMin'] * 100:.1f}% to {sp['recallMax'] * 100:.1f}%). "
            "The headline tables above use the first seed only.")
    path.write_text("\n".join(md) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--retrain", action="store_true")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--channels", type=str, default=None,
                        help="comma-separated subset, e.g. P-1,T-1")
    parser.add_argument("--seeds", type=str, default=None,
                        help="comma-separated LSTM training seeds, e.g. "
                             "42,7,2026 (default: the config SEED). The first "
                             "seed is the headline sweep whose artifacts feed "
                             "the README and dashboard bundle; every extra "
                             "seed reports training variance in summary.json.")
    args = parser.parse_args()

    ensure_dirs()
    labels = load_labels()
    channels = sorted(labels.chan_id.unique())
    if args.channels:
        keep = {c.strip() for c in args.channels.split(",")}
        channels = [c for c in channels if c in keep]
    channels = [c for c in channels if (Path(__file__).resolve().parents[1] / "data" / "test" / f"{c}.npy").exists()]
    # smallest training files first: useful results land early, big channels last
    channels.sort(key=lambda c: (Path(__file__).resolve().parents[1] / "data" / "train" / f"{c}.npy").stat().st_size)
    seeds = ([int(s) for s in args.seeds.split(",") if s.strip()]
             if args.seeds else [SEED])
    print(f"evaluating {len(channels)} channels x {1 + len(seeds)} run(s) "
          f"(baseline + LSTM seeds {seeds}) on {args.workers} workers", flush=True)

    jobs = []
    for c in channels:
        jobs.append((c, "baseline", seeds[0], f"{c}.baseline.json", args.retrain))
        for k, seed in enumerate(seeds):
            # the FIRST seed keeps the legacy <chan>.lstm.json name so the
            # README updater and the web bundle builder keep reading the
            # headline artifacts; extra seeds never shadow them
            name = f"{c}.lstm.json" if k == 0 else f"{c}.lstm.s{seed}.json"
            jobs.append((c, "lstm", seed, name, args.retrain))
    all_rows: list[dict] = []
    failures: list[dict] = []
    done = 0
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        futures = {pool.submit(_eval_one, j): j for j in jobs}
        for fut in as_completed(futures):
            job = futures[fut]
            try:
                row = fut.result()
                all_rows.append(row)
                done += 1
                tag = job[0] + " " + job[1] + (f" s{job[2]}" if job[1] == "lstm" else "")
                print(f"[{done}/{len(jobs)}] {tag}: P={row['precision']:.3f} R={row['recall']:.3f}", flush=True)
            except Exception as e:  # noqa: BLE001
                done += 1
                failures.append({"chan_id": job[0], "model": job[1], "seed": job[2], "error": str(e)[:300]})
                tag = job[0] + " " + job[1] + (f" s{job[2]}" if job[1] == "lstm" else "")
                print(f"[{done}/{len(jobs)}] {tag} FAILED: {e}", flush=True)

    results_dir = Path(__file__).resolve().parents[1] / "results"
    results_dir.mkdir(exist_ok=True)

    import csv

    with (results_dir / "metrics.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(all_rows[0].keys()) if all_rows else ["chan_id"])
        writer.writeheader()
        writer.writerows(sorted(all_rows, key=lambda r: (r["model"], r["chan_id"])))

    summary = write_summary(all_rows, seeds)
    summary["lstmSeeds"] = seeds
    # failed channels are recorded in the summary so a partly-failed sweep
    # can never be mistaken for a complete one
    summary["requestedChannels"] = len(channels)
    summary["failedChannels"] = len({f["chan_id"] for f in failures})
    summary["failures"] = failures
    (results_dir / "summary.json").write_text(json.dumps(summary, indent=2))
    write_markdown(summary, results_dir / "summary.md")

    o = summary["overall"]
    print(
        f"BASELINE  precision={o['baseline']['precision']:.3f} recall={o['baseline']['recall']:.3f}\n"
        f"LSTM      precision={o['lstm']['precision']:.3f} recall={o['lstm']['recall']:.3f}",
        flush=True,
    )
    if "seedSpread" in summary:
        sp = summary["seedSpread"]
        print(
            f"LSTM across {len(summary['seeds'])} seeds: recall "
            f"{sp['recallMean']:.3f} +/- {sp['recallStd']:.3f} "
            f"(range {sp['recallMin']:.3f} to {sp['recallMax']:.3f})",
            flush=True,
        )
    if failures:
        print(f"{len(failures)} job(s) FAILED:", flush=True)
        for f in failures:
            print(f"  {f['chan_id']} {f['model']}: {f['error']}", flush=True)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
