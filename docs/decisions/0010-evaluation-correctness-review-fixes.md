# ADR-0010: Evaluation correctness fixes from the external code review

Date: 2026-02 (post-ASTRO rebrand). Trigger: an external code review of the
Python pipeline and the dashboard API layer confirmed ten bugs and several
credibility gaps. This record captures the decisions taken in response, in
the order of the review's findings.

## Context

The review confirmed: (1) per-class scoring counted a correct point-anomaly
detection as a contextual false positive; (2) the 13% pruning rule compared
each sequence to the last KEPT peak instead of the previous sequence in
peak-sorted order, and never pruned a lone weak sequence; (3) committed
results are a 3-channel smoke test while the README claimed the full 105
anomalies, and `scripts/update_readme_results.py` failed because the README
had only one RESULTS_TABLE marker; (4) `apply_scaling`'s `std < 1e-8` guard
let near-constant columns blow the scaled values up (D-5's dynamic threshold
reached ~9.5e3); (5) the CSV ships P-2 twice and `.iloc[0]` scored 104
anomalies; (6) `run_all.py` dropped failed channels, exited 0 and computed
`channels = len(all_rows) // 2`; (7) the dashboard and the sweep scored the
baseline differently; (8) checkpoints keyed only by channel name made
presets silently ignored after the first run; (9) `epochsRun` stored the
best epoch; (10) the threshold score used a raw instead of relative mean
change. Setup gaps: kagglehub missing from requirements, Python 3.10+
unstated, `tests/` gitignored, unsafe `torch.load`, config duplication.
Dashboard gaps: unbounded run queue, raw `e.message` in 500 responses,
`ignoreBuildErrors: true`.

Verification additionally found a bug the review missed: the dashboard's
LSTM scoring mixed scaled predictions with the raw signal
(`run_channel.py` computed errors against `signal[window:]`), so dashboard
numbers were not just inconsistent with the sweep — they were wrong.

## Decisions

- Per-class false positives are attributed only to flagged sequences that
  overlap NO labeled anomaly of any class; `build_metrics` moved into
  `src/detection.py` (testable without torch) and `evaluate.py` re-exports it.
- The pruning rule follows the paper's literal wording: adjacent comparison
  in peak-sorted order, plus a comparison of the strongest sequence against
  the largest below-threshold error so lone weak sequences can be pruned.
  Note: the reviewer's [1.0, 0.95, 0.5] example still drops the 0.95 peak
  under the paper's rule; the structural deviation (last-kept vs adjacent)
  and the lone-sequence gap were the real defects.
- The threshold score divides the mean change by the mean (the paper's
  relative change), exposed as `detection.threshold_score`.
- `apply_scaling` clips the scaled space at ±100 training std devs.
- `load_labels` merges duplicate `chan_id` rows so all 105 windows score.
- Checkpoints are keyed `<channel>.<signature>.pt` where the signature
  fingerprints window/epochs/patience/seed; switching presets or editing
  config can never reuse a stale model.
- `epochsRun` reports the epochs actually executed; `bestEpoch` is reported
  alongside it.
- The baseline detection path (`baseline.detect_baseline`) is shared by the
  sweep and the dashboard, including pruning.
- `run_all.py` records failures in `summary.json` (`failures`,
  `failedChannels`, `requestedChannels`), prints them, and exits 1; the
  channel count comes from distinct baseline rows.
- README now states the committed results are a 3-channel smoke test, both
  RESULTS_TABLE markers exist, setup documents Python 3.10+ and the
  `scripts/download_data.sh` mirror path, kagglehub is in requirements, and
  the Limitations section covers the 600-window cap, the overlapping
  validation split, the scaling clip, and the pruning interpretation.
- Dashboard: `POST /api/channels/[id]/run` rejects with 429 when 20 runs are
  already queued (the worker trains one at a time); every catch-all API
  error is logged server-side and returns a fixed client message via
  `lib/api-error.ts`; `typescript.ignoreBuildErrors` was removed after
  `tsc --noEmit` passed clean (it was masking nothing).
- `tests/` is un-ignored and holds pytest suites for detection/data; CI runs
  them plus the web lint and typecheck.

## Consequences

Committed smoke-test numbers were produced by the pre-fix pipeline, so the
README labels them as a smoke test and the results tables must be
regenerated with `python3 -m src.run_all` once the dataset is available
locally. Old `<channel>.pt` checkpoints are orphaned (gitignored) and
retrain on the next run. The queue cap and error sanitization trade
convenience for safety on a self-hosted, unauthenticated tool.

Reopen triggers: if the actual Telemanom source (unreachable from this
environment) shows a materially different pruning implementation, revisit
the adjacent-comparison interpretation; if the ±100 clip distorts a real
channel, revisit `apply_scaling`.
