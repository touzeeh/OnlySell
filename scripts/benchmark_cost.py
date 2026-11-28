"""Measure word latency, search use, and optional Claude usage on public dev data."""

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


def percentile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    return ordered[max(0, min(len(ordered) - 1, int(q * (len(ordered) - 1))))]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "dev.jsonl")
    parser.add_argument("--enable-claude", action="store_true", help="allow the optional fallback (requires ANTHROPIC_API_KEY)")
    parser.add_argument("--input-price-per-million", type=float, help="provider's current USD input-token price")
    parser.add_argument("--output-price-per-million", type=float, help="provider's current USD output-token price")
    args = parser.parse_args()
    if args.enable_claude:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            parser.error("--enable-claude requires ANTHROPIC_API_KEY to be set in the environment")
        os.environ["AGENTX_USE_CLAUDE"] = "1"

    class InstrumentedAgent(Agent):
        instances = []

        def __init__(self, tools):
            super().__init__(tools)
            self.instances.append(self)

    requests = [json.loads(line) for line in args.data.read_text(encoding="utf-8").splitlines() if line.strip()]
    results, per_word = evaluate.run(InstrumentedAgent, requests)
    summary = evaluate.summarise(results)
    fallback = InstrumentedAgent.instances[-1].claude_fallback if InstrumentedAgent.instances else None
    total_tokens = (fallback.input_tokens + fallback.output_tokens) if fallback else 0
    cost = None
    if fallback and args.input_price_per_million is not None and args.output_price_per_million is not None:
        cost = (
            fallback.input_tokens * args.input_price_per_million
            + fallback.output_tokens * args.output_price_per_million
        ) / 1_000_000
    report = {
        "requests": len(requests),
        "fallback_enabled": bool(fallback and fallback.enabled),
        "model": fallback.model if fallback else None,
        "fallback_calls": fallback.total_calls if fallback else 0,
        "input_tokens": fallback.input_tokens if fallback else 0,
        "output_tokens": fallback.output_tokens if fallback else 0,
        "mean_calls_per_1000_requests": (fallback.total_calls * 1000 / len(requests)) if fallback else 0,
        "usd_per_1000_requests": (cost * 1000 / len(requests)) if cost is not None else None,
        "mean_ms_per_word": 1000 * sum(per_word) / len(per_word) if per_word else 0,
        "p50_ms_per_word": 1000 * percentile(per_word, 0.50),
        "p95_ms_per_word": 1000 * percentile(per_word, 0.95),
        "searches_per_request": summary["searches"],
        "wasted_searches_per_request": summary["wasted"],
        "score": summary["score"],
        "accuracy": summary["accuracy"],
        "wrong_commits": summary["wrong_commits"],
        "total_tokens": total_tokens,
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
