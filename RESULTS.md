# Public development set results

Run on 2026-11-28 with the official `evaluate.py` and `dev.jsonl`.

| Measure | Agent | Official baseline |
|---|---:|---:|
| Requests | 300 | 300 |
| Final accuracy | 100.0% | 52.7% |
| Score | 41.1 | 20.0 |
| Incorrect commits | 0 | 0 |
| Searches per request | 1.00 | — |

Average early commitment was 0.30 words before the end (1.9% of request length; the evaluator's development-set oracle is 16.3%). Mean processing time was 0.45 ms per word, with a 0.69 ms p95 in this run.

| Request type | Count | Accuracy | Wrong commits | Score |
|---|---:|---:|---:|---:|
| Code mixed | 25 | 100.0% | 0 | 40.3 |
| Corrections | 55 | 100.0% | 0 | 41.5 |
| Late constraints | 50 | 100.0% | 0 | 40.9 |
| Plain | 177 | 100.0% | 0 | 41.2 |

All five final reported filters matched the development labels on all 300 requests. `dev_results.jsonl` contains the evaluator's per-request output.

These results are from the public development set only. The official starter kit describes a separate hidden set for competition scoring, so these numbers do not predict hidden-set performance.
