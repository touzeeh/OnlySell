"""Compare counted catalogue-search caps on the public development set."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import evaluate  # noqa: E402
from my_agent import Agent  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "dev.jsonl")
    parser.add_argument("--caps", default="1,2,3,5", help="comma-separated maximum counted searches per request")
    parser.add_argument("--output", type=Path, default=ROOT / "search_cap_results.json")
    args = parser.parse_args()
    caps = [int(value.strip()) for value in args.caps.split(",") if value.strip()]
    if not caps or any(cap < 1 or cap > 10 for cap in caps):
        parser.error("--caps must contain integers from 1 to 10")
    requests = [json.loads(line) for line in args.data.read_text(encoding="utf-8").splitlines() if line.strip()]
    rows = []
    for cap in caps:
        os.environ["AGENTX_MAX_SEARCHES"] = str(cap)
        results, per_word = evaluate.run(Agent, requests)
        summary = evaluate.summarise(results)
        rows.append({
            "max_searches": cap,
            **summary,
            "mean_ms_per_word": 1000 * sum(per_word) / len(per_word) if per_word else 0,
        })
    report = {"data": args.data.name, "requests": len(requests), "results": rows}
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("cap  score  accuracy  wrong  early  searches  wasted  ms/word")
    for row in rows:
        print(
            f"{row['max_searches']:>3}  {row['score']:>5.1f}  {row['accuracy']:>8.3f}  "
            f"{row['wrong_commits']:>5}  {row['early_share']:>5.1%}  {row['searches']:>8.2f}  "
            f"{row['wasted']:>6.2f}  {row['mean_ms_per_word']:>8.3f}"
        )
    print(f"Saved {args.output}")


if __name__ == "__main__":
    main()
