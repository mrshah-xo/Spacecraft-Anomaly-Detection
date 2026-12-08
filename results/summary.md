## Results

Event-level precision and recall over all 81 channels (105 labeled anomalies). An anomaly counts as found when any flagged sequence overlaps it.

| Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | 5.6% | 30.5% | 32 | 543 | 73 |
| LSTM + dynamic threshold | 62.2% | 21.9% | 23 | 14 | 82 |

Point-wise view (63738 labeled test steps; a step counts as found when it is flagged, unlike the event-level view above):

| Detector | Precision | Recall | TP steps | FP steps | Labeled steps |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | 35.0% | 18.4% | 11700 | 21766 | 63738 |
| LSTM + dynamic threshold | 89.2% | 1.6% | 991 | 120 | 63738 |

### Per spacecraft

| Spacecraft / Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| SMAP, baseline | 3.5% | 26.1% | 18 | 504 | 51 |
| SMAP, LSTM | 59.3% | 23.2% | 16 | 11 | 53 |
| MSL (Curiosity rover), baseline | 26.4% | 38.9% | 14 | 39 | 22 |
| MSL (Curiosity rover), LSTM | 70.0% | 19.4% | 7 | 3 | 29 |

### Per anomaly class

| Class / Detector | Precision | Recall | TP | FP | Total |
| --- | --- | --- | --- | --- | --- |
| point, baseline | 5.2% | 43.5% | 27 | 491 | 62 |
| point, lstm | 74.1% | 32.3% | 20 | 7 | 62 |
| contextual, baseline | 8.8% | 11.6% | 5 | 52 | 43 |
| contextual, lstm | 30.0% | 7.0% | 3 | 7 | 43 |

### Seed robustness (LSTM re-trained per seed)

| Seed | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| seed 7 | 61.8% | 20.0% | 21 | 13 | 84 |
| seed 42 | 62.2% | 21.9% | 23 | 14 | 82 |
| seed 2026 | 61.8% | 20.0% | 21 | 13 | 84 |

Pooled over 3 seeds: precision 61.9% +/- 0.2, recall 20.6% +/- 1.1 (recall range 20.0% to 21.9%). The headline tables above use the first seed only.
