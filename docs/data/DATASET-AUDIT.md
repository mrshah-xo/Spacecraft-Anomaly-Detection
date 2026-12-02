# Dataset audit — NASA SMAP / MSL telemetry anomaly labels

Source-grounded from the uploaded Space Machine Learning Project Guides (Project 3).
This audit records what is actually on disk, how it was validated, and every
discrepancy found between the mirror we can fetch and the canonical Kaggle package.

## Provenance

| Item | Value |
| --- | --- |
| Canonical dataset | [patrickfleith/nasa-anomaly-detection-dataset-smap-msl](https://www.kaggle.com/datasets/patrickfleith/nasa-anomaly-detection-dataset-smap-msl) |
| Actually fetched from | HuggingFace mirror `appleparan/telemanom` (`scripts/download_data.sh`); see the 2026-12-02 re-acquisition note below |
| Labels file | `data/labeled_anomalies.csv`, sha256 head `057ce2d6c8875982` |
| Downloaded | 2026-12-01 (restore after sandbox data loss; re-downloadable any time) |
| Original producers | NASA/JPL Telemanom team; Hundman et al., "Detecting Spacecraft Anomalies Using LSTMs and Nonparametric Dynamic Thresholding" (2018) |
| Storage | `data/` is gitignored; raw telemetry never committed (SYSTEM-ARCHITECTURE-DOC section 9) |

### 2026-12-02 re-acquisition note

The sandbox reset wiped `data/` again; the HuggingFace mirror answered
HTTP 429 to every request (both direct and via a proxy), so the dataset
was re-acquired from the `imperial-qore/TranAD` repository (branch
`main`, path `data/SMAP_MSL/`), which vendors the raw canonical files:

- `labeled_anomalies.csv`: 82 rows, identical content to the previous
  copy (P-2 duplicated with conflicting bounds — first row wins).
- 162 npy files fetched (81 unique channels x 2 splits); every file
  validated: 2-D, finite, feature width 25 or 55 per channel, train
  length >= 312 steps. D-12's short train split (312 steps, 62 KB) is a
  legitimate short channel, not a truncated download.
- Channel inventory and label counts are unchanged from the audit below.

## Inventory

- CSV rows: **82**; unique channels: **81** (SMAP 54, MSL 27)
- npy files: **81 train + 81 test**, dtype(s) {'float64': 81}, total 172.9 MB
- Channel id prefixes: SMAP uses P/S/A/D/E/F/G/M/T/R families; MSL uses C/M/P/R/S/T/D/A/B/E families
- Train steps: min 312; test steps: min 1,096; feature columns: [(25, 54), (55, 27)] (column 0 = telemetry value, columns 1..n-1 = encoded commands)

## Labels

- Labeled anomaly sequences across unique channels: **104** (point 61, contextual 43)
- The guide (canonical package) claims 82 channels (55 SMAP + 27 MSL) and 105 anomalies (62 point + 43 contextual).

## Findings and discrepancies

1. **Duplicate P-2 rows with conflicting labels.** The mirror CSV lists `P-2` twice:
   `[[5350, 6575]]` (row order 2, matches the canonical Kaggle labels) and `[[5300, 6420]]`.
   Policy adopted: **first row wins, later duplicates dropped, never merged.** Implemented in
   `web/src/lib/telemetry/labels.ts` (dashboard) and already implicit in the Python pipeline
   (`labels[labels.chan_id == cid].iloc[0]`, and `run_all.py` iterates `chan_id.unique()`).
   The seeded database was repaired to carry only the canonical interval.
2. **One SMAP channel short of the canonical claim.** Unique channels on disk: 54 SMAP + 27 MSL = 81,
   vs the guide’s 82 (55 SMAP + 27 MSL). The missing channel cannot be identified from the mirror;
   flagged for verification against the Kaggle original before any cross-publication comparison.
3. **Guide’s "105 anomalies" counts both P-2 rows.** After de-duplication we score against 104
   labeled intervals on 81 channels (61 point + 43 contextual). Published SpaceGuard results must
   state this denominator explicitly (SYSTEM-ARCHITECTURE-DOC: publish our own results, not paper values).
4. `num_values` equals test-file length for all 81 channels (no mismatches found).

## Data quality checks (all passed)

- Every array is 2-D `(steps, features)`, finite (no NaN/Inf), and at least 250 steps long
  (min train 312, min test 1,096), so the 250-step window is always feasible.
- No shape/finite violations detected: none
- Channels shorter than the window: none
- `num_values` vs test-length mismatches: none

## Indexing rule (repeated from the guide; verified in code)

Prediction errors begin 250 steps into each test file (window `src/data.py:WINDOW = 250`).
Flagged sequence positions are converted back to original test indices by adding the
250-step offset before comparison with `anomaly_sequences` (`src/run_channel.py`, `src/detection.py`).

## Reproducibility

```bash
# fetch the whole dataset into data/ (public mirror, no Kaggle account needed)
bash scripts/download_data.sh
```

Per-channel inventory:

| Channel | Spacecraft | Train steps | Features | Test steps | Labeled seqs | Kinds |
| --- | --- | --- | --- | --- | --- | --- |
| A-1 | SMAP | 2,880 | 25 | 8,640 | 1 | poin |
| A-2 | SMAP | 2,648 | 25 | 7,914 | 1 | cont |
| A-3 | SMAP | 2,736 | 25 | 8,205 | 1 | cont |
| A-4 | SMAP | 2,690 | 25 | 8,080 | 1 | cont |
| A-5 | SMAP | 705 | 25 | 4,693 | 1 | poin |
| A-6 | SMAP | 682 | 25 | 4,453 | 1 | poin |
| A-7 | SMAP | 2,879 | 25 | 8,631 | 1 | cont |
| A-8 | SMAP | 762 | 25 | 8,375 | 1 | cont |
| A-9 | SMAP | 762 | 25 | 8,434 | 1 | cont |
| B-1 | SMAP | 2,435 | 25 | 8,044 | 1 | poin |
| C-1 | MSL | 2,158 | 55 | 2,264 | 2 | poin,cont |
| C-2 | MSL | 764 | 55 | 2,051 | 2 | poin,cont |
| D-1 | SMAP | 2,849 | 25 | 8,509 | 1 | poin |
| D-11 | SMAP | 2,611 | 25 | 7,431 | 1 | poin |
| D-12 | SMAP | 312 | 25 | 7,918 | 1 | poin |
| D-13 | SMAP | 1,490 | 25 | 7,663 | 1 | poin |
| D-14 | MSL | 3,675 | 55 | 2,625 | 2 | poin,poin |
| D-15 | MSL | 2,074 | 55 | 2,158 | 1 | poin |
| D-16 | MSL | 1,451 | 55 | 2,191 | 1 | cont |
| D-2 | SMAP | 2,880 | 25 | 8,595 | 1 | poin |
| D-3 | SMAP | 2,880 | 25 | 8,640 | 1 | poin |
| D-4 | SMAP | 2,833 | 25 | 8,473 | 1 | poin |
| D-5 | SMAP | 2,561 | 25 | 7,628 | 1 | poin |
| D-6 | SMAP | 2,594 | 25 | 7,884 | 1 | poin |
| D-7 | SMAP | 2,583 | 25 | 7,642 | 1 | poin |
| D-8 | SMAP | 2,602 | 25 | 7,874 | 1 | poin |
| D-9 | SMAP | 2,583 | 25 | 7,406 | 1 | poin |
| E-1 | SMAP | 2,880 | 25 | 8,516 | 2 | cont,cont |
| E-10 | SMAP | 2,880 | 25 | 8,505 | 2 | cont,cont |
| E-11 | SMAP | 2,880 | 25 | 8,514 | 2 | cont,cont |
| E-12 | SMAP | 2,880 | 25 | 8,512 | 2 | cont,cont |
| E-13 | SMAP | 2,880 | 25 | 8,640 | 3 | cont,cont,cont |
| E-2 | SMAP | 2,880 | 25 | 8,532 | 1 | poin |
| E-3 | SMAP | 2,880 | 25 | 8,307 | 1 | poin |
| E-4 | SMAP | 2,880 | 25 | 8,354 | 1 | poin |
| E-5 | SMAP | 2,880 | 25 | 8,294 | 1 | poin |
| E-6 | SMAP | 2,880 | 25 | 8,300 | 1 | poin |
| E-7 | SMAP | 2,769 | 25 | 8,310 | 1 | poin |
| E-8 | SMAP | 2,880 | 25 | 8,532 | 1 | poin |
| E-9 | SMAP | 2,880 | 25 | 8,302 | 1 | poin |
| F-1 | SMAP | 2,869 | 25 | 8,584 | 1 | poin |
| F-2 | SMAP | 2,861 | 25 | 8,626 | 1 | poin |
| F-3 | SMAP | 2,880 | 25 | 8,376 | 1 | cont |
| F-4 | MSL | 2,244 | 55 | 3,422 | 1 | poin |
| F-5 | MSL | 2,598 | 55 | 3,922 | 1 | poin |
| F-7 | MSL | 2,511 | 55 | 5,054 | 3 | cont,cont,cont |
| F-8 | MSL | 3,342 | 55 | 2,487 | 1 | cont |
| G-1 | SMAP | 2,820 | 25 | 8,469 | 1 | cont |
| G-2 | SMAP | 2,478 | 25 | 7,361 | 1 | poin |
| G-3 | SMAP | 2,624 | 25 | 7,907 | 1 | poin |
| G-4 | SMAP | 2,551 | 25 | 7,632 | 1 | poin |
| G-6 | SMAP | 2,881 | 25 | 8,640 | 1 | poin |
| G-7 | SMAP | 2,446 | 25 | 8,029 | 3 | cont,poin,cont |
| M-1 | MSL | 2,209 | 55 | 2,277 | 1 | cont |
| M-2 | MSL | 2,208 | 55 | 2,277 | 1 | cont |
| M-3 | MSL | 2,037 | 55 | 2,127 | 1 | cont |
| M-4 | MSL | 2,076 | 55 | 2,038 | 1 | cont |
| M-5 | MSL | 2,032 | 55 | 2,303 | 1 | cont |
| M-6 | MSL | 1,565 | 55 | 2,049 | 1 | poin |
| M-7 | MSL | 1,587 | 55 | 2,156 | 1 | poin |
| P-1 | SMAP | 2,872 | 25 | 8,505 | 3 | cont,cont,cont |
| P-10 | MSL | 4,308 | 55 | 6,100 | 1 | poin |
| P-11 | MSL | 3,969 | 55 | 3,535 | 2 | poin,poin |
| P-14 | MSL | 2,880 | 55 | 6,100 | 1 | poin |
| P-15 | MSL | 3,682 | 55 | 2,856 | 1 | poin |
| P-2 | SMAP | 2,821 | 25 | 8,209 | 1 | poin |
| P-3 | SMAP | 2,855 | 25 | 8,493 | 1 | poin |
| P-4 | SMAP | 2,609 | 25 | 7,783 | 3 | poin,poin,poin |
| P-7 | SMAP | 2,853 | 25 | 8,071 | 1 | cont |
| R-1 | SMAP | 2,874 | 25 | 7,244 | 1 | poin |
| S-1 | SMAP | 2,818 | 25 | 7,331 | 1 | poin |
| S-2 | MSL | 926 | 55 | 1,827 | 1 | poin |
| T-1 | SMAP | 2,875 | 25 | 8,612 | 2 | poin,cont |
| T-12 | MSL | 1,145 | 55 | 2,430 | 1 | cont |
| T-13 | MSL | 1,145 | 55 | 2,430 | 2 | cont,cont |
| T-2 | SMAP | 2,855 | 25 | 8,625 | 1 | poin |
| T-3 | SMAP | 2,876 | 25 | 8,579 | 2 | poin,poin |
| T-4 | MSL | 2,272 | 55 | 2,217 | 1 | poin |
| T-5 | MSL | 2,272 | 55 | 2,218 | 1 | poin |
| T-8 | MSL | 748 | 55 | 1,519 | 2 | cont,cont |
| T-9 | MSL | 439 | 55 | 1,096 | 2 | poin,poin |
