## Results

Event-level precision and recall over all 3 channels (3 labeled anomalies). An anomaly counts as found when any flagged sequence overlaps it.

| Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| z-score baseline (3 sigma) | 100.0% | 33.3% | 1 | 0 | 2 |
| LSTM + dynamic threshold | 100.0% | 66.7% | 2 | 0 | 1 |

### Per spacecraft

| Spacecraft / Detector | Precision | Recall | TP | FP | FN |
| --- | --- | --- | --- | --- | --- |
| SMAP, baseline | 100.0% | 33.3% | 1 | 0 | 2 |
| SMAP, LSTM | 100.0% | 66.7% | 2 | 0 | 1 |

### Per anomaly class

| Class / Detector | Precision | Recall | TP | FP | Total |
| --- | --- | --- | --- | --- | --- |
| point, baseline | 100.0% | 33.3% | 1 | 0 | 3 |
| point, lstm | 100.0% | 66.7% | 2 | 0 | 3 |
| contextual, baseline | 0.0% | 0.0% | 0 | 0 | 0 |
| contextual, lstm | 0.0% | 0.0% | 0 | 0 | 0 |
