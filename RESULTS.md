# Public development set results

Run on 2026-11-28 with the supplied `evaluate.py` and `dev.jsonl` (300 requests). Claude was disabled; these are local parser and catalogue results.

| Measure | Agent | Supplied baseline |
|---|---:|---:|
| Final accuracy | 100.0% (300 / 300) | 52.7% |
| AgentX score | 42.2 / 100 | 20.0 / 100 |
| Incorrect product commitments | 0 | 0 |
| Counted searches / request | 1.00 | baseline retries fallback searches |
| Wasted searches / request | 0.00 | — |
| Average earliness | 0.53 words (3.7%) | 0 |
| Local parser latency | 0.54 ms / word mean; 0.91 ms p95 | — |

The development-set oracle average is 16.3% earliness. The score uses 40% final product correctness and up to 60% correct early commitment; wrong commitments and extra searches reduce it.

| Request type | Count | Accuracy | Wrong commits | Score |
|---|---:|---:|---:|---:|
| Code mixed | 25 | 100.0% | 0 | 42.1 |
| Corrections | 55 | 100.0% | 0 | 41.8 |
| Late constraints | 50 | 100.0% | 0 | 41.7 |
| Plain | 177 | 100.0% | 0 | 42.5 |

All five reported filters matched the development labels on all 300 requests. The evaluator's per-request output is saved in `dev_results.jsonl`. `search_cap_results.json` records the total search-cap sweep:

| Search cap | Score | Accuracy | Wrong commits | Early share | Searches / request |
|---:|---:|---:|---:|---:|---:|
| 1 | 40.0 | 100.0% | 0 | 0.0% | 1.00 |
| 2 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |
| 3 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |
| 5 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |

These results cover the public development set only. The official hidden evaluation set is separate, so these figures do not predict hidden-set performance.
