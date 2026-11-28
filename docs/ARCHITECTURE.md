# Anticipatory Commerce: system design

## Request path

```mermaid
flowchart LR
    A[Word arrives] --> B[Local parser and correction tracker]
    B --> C{Ambiguous and enabled?}
    C -- no --> D[Update explicit constraints]
    C -- yes --> E[One structured Claude extraction]
    E --> D
    D --> F{Catalogue has one exact candidate?}
    F -- no --> A
    F -- yes --> G{Constraints stable and clause complete?}
    G -- no --> A
    G -- yes --> H[Counted catalogue search]
    H --> I[Early product commitment]
    A --> J[Request ends]
    I --> J
    J --> K[Final counted search or reusable cached result]
    K --> L[Product ID]
```

The official `my_agent.py` entry point preserves the starter evaluator contract. `src/catalogue_index.py` counts exact candidates locally; `src/decision_engine.py` gates early commits; `src/claude_fallback.py` provides optional structured extraction. The parser is deterministic and catalogue-aware. The Claude path is off by default and can make at most one request per shopping request.

## Safety and search policy

The early gate requires one exact catalogue candidate, at least three explicit constraints, two stable words, six total words, no dangling cue, and no unresolved correction. A counted early search happens only after those checks. `AGENTX_MAX_SEARCHES` is a per-request cap on all counted catalogue lookups; one slot is reserved for the final answer. Repeated signatures reuse cached results.

Threshold selection uses a tag-stratified 80/20 public development split. The tuner ranks validation candidates, then rejects any candidate with a wrong commitment on the training portion. It reports the selected policy on both portions and the complete public set. This is calibration evidence, not hidden-set validation.

## Public development measurements

Run date: 2026-11-28. Evaluator: supplied `evaluate.py`. Dataset: 300 public requests.

| Measure | Agent | Supplied baseline |
|---|---:|---:|
| Final accuracy | 100.0% | 52.7% |
| Score | 42.2 / 100 | 20.0 / 100 |
| Wrong commitments | 0 | 0 |
| Counted searches / request | 1.00 | baseline performs multiple fallback searches |
| Mean earliness | 3.7% of request | 0% |
| Local parser latency | 0.54 ms / word mean; 0.91 ms p95 | — |

### Total search-cap comparison

| Maximum searches | Score | Accuracy | Wrong commits | Early share | Searches / request |
|---:|---:|---:|---:|---:|---:|
| 1 | 40.0 | 100.0% | 0 | 0.0% | 1.00 |
| 2 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |
| 3 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |
| 5 | 42.2 | 100.0% | 0 | 3.7% | 1.00 |

The public set reaches 3.7% average earliness against a 16.3% oracle. Raising the cap above two did not help this dataset; the exact-candidate gate and search cache kept measured use to one lookup per request.

![Validation-set early commitment and wrong-commit tradeoff](commit-policy-frontier.svg)

## Latency and model cost

Run `python scripts/benchmark_cost.py` to measure local parser latency and counted searches. Claude is disabled during benchmark runs unless explicitly enabled. When enabled, the adapter records call counts and token usage so cost can be calculated using the current price supplied on the command line. No API cost is attributed to the recorded local-only run.

## Limits

The benchmark provides 300 public requests and a separate hidden evaluation set. Public development scores do not guarantee hidden-set results. The optional Claude adapter is configured but has not been exercised against a live key in this project yet.
