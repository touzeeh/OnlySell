"""Tune safe early-commit settings on a deterministic 80/20 public-dev split."""

from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import evaluate  # noqa: E402
from my_agent import Agent  # noqa: E402
from src.decision_engine import CommitPolicy  # noqa: E402


def read_requests(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def validation_split(requests: list[dict], seed: int) -> tuple[list[dict], list[dict]]:
    buckets: dict[tuple, list[dict]] = {}
    for request in requests:
        key = tuple(sorted(request.get("tags", []))) or ("plain",)
        buckets.setdefault(key, []).append(request)
    rng = random.Random(seed)
    train, validation = [], []
    for key in sorted(buckets):
        rows = buckets[key][:]
        rng.shuffle(rows)
        holdout = max(1, round(len(rows) * 0.2)) if len(rows) > 1 else 0
        validation.extend(rows[:holdout])
        train.extend(rows[holdout:])
    return train, validation


def evaluate_policy(requests: list[dict], policy: CommitPolicy) -> dict:
    class ConfiguredAgent(Agent):
        def __init__(self, tools):
            super().__init__(tools)
            self.commit_policy = policy

    results, _per_word = evaluate.run(ConfiguredAgent, requests)
    return evaluate.summarise(results)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "dev.jsonl")
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--output", type=Path, default=ROOT / "tuning_results.json")
    args = parser.parse_args()

    requests = read_requests(args.data)
    train, validation = validation_split(requests, args.seed)
    trials = []
    for threshold in (0.80, 0.85, 0.90, 0.93, 0.95, 0.98):
        for min_slots in (2, 3):
            for max_searches in (1, 2, 3, 5):
                for stable_words in (1, 2):
                    policy = CommitPolicy(
                        min_slots=min_slots,
                        min_stability_words=stable_words,
                        min_words=6,
                        threshold=threshold,
                        max_searches=max_searches,
                    )
                    scores = evaluate_policy(validation, policy)
                    trials.append({
                        "policy": {
                            "threshold": threshold,
                            "min_slots": min_slots,
                            "max_searches": max_searches,
                            "stable_words": stable_words,
                            "min_words": 6,
                        },
                        "validation": scores,
                    })

    ranked = sorted(
        trials,
        key=lambda trial: (
            trial["validation"]["wrong_commits"] == 0,
            trial["validation"]["score"],
            -trial["validation"]["searches"],
            trial["policy"]["threshold"],
            trial["policy"]["min_slots"],
            trial["policy"]["stable_words"],
            -trial["policy"]["max_searches"],
        ),
        reverse=True,
    )
    winner = None
    for trial in ranked:
        policy = CommitPolicy(
            min_slots=trial["policy"]["min_slots"],
            min_stability_words=trial["policy"]["stable_words"],
            min_words=trial["policy"]["min_words"],
            threshold=trial["policy"]["threshold"],
            max_searches=trial["policy"]["max_searches"],
        )
        trial["train"] = evaluate_policy(train, policy)
        if trial["validation"]["wrong_commits"] == 0 and trial["train"]["wrong_commits"] == 0:
            winner = trial
            break
    winner = winner or ranked[0]
    selected = winner["policy"]
    final_policy = CommitPolicy(
        min_slots=selected["min_slots"],
        min_stability_words=selected["stable_words"],
        min_words=selected["min_words"],
        threshold=selected["threshold"],
        max_searches=selected["max_searches"],
    )
    full_score = evaluate_policy(requests, final_policy)
    report = {
        "seed": args.seed,
        "data": str(args.data.name),
        "train_requests": len(train),
        "validation_requests": len(validation),
        "selected_policy": selected,
        "validation": winner["validation"],
        "train": winner.get("train") or evaluate_policy(train, final_policy),
        "full_public_dev": full_score,
        "zero_wrong_validation_candidates": sum(
            trial["validation"]["wrong_commits"] == 0 for trial in trials
        ),
        "trial_count": len(trials),
        "top_trials": ranked[:10],
        "all_trials": trials,
    }
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"split              {len(train)} train / {len(validation)} validation (seed {args.seed})")
    print(f"trials             {len(trials)}")
    print(f"selected           {json.dumps(selected, sort_keys=True)}")
    for label in ("validation", "train", "full_public_dev"):
        stats = report[label]
        print(
            f"{label:18} score={stats['score']:.1f} accuracy={stats['accuracy']:.3f} "
            f"wrong={stats['wrong_commits']} early={stats['early_share']:.1%} "
            f"searches={stats['searches']:.2f}"
        )
    print(f"saved              {args.output}")


if __name__ == "__main__":
    main()
