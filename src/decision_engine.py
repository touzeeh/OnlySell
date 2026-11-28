"""Catalogue-grounded early-commit rules and tunable safety thresholds."""

from __future__ import annotations

import os
import string
from dataclasses import dataclass


DANGLING_TOKENS = frozenset({
    "under", "below", "less", "around", "within", "upto", "up", "to", "max", "min",
    "maximum", "minimum", "budget", "not", "no", "wait", "actually", "except", "without",
    "but", "or", "size", "colour", "color", "in", "from", "by", "brand", "for", "rs",
    "rupees", "nahi", "se", "ke", "wala", "chahiye", "more", "than", "between",
})


def is_dangling(word: str) -> bool:
    token = str(word).casefold().strip(string.punctuation + "₹")
    return token in DANGLING_TOKENS


@dataclass(frozen=True)
class CommitPolicy:
    min_slots: int = 3
    min_stability_words: int = 2
    min_words: int = 6
    threshold: float = 0.90
    max_searches: int = 2

    @classmethod
    def from_environment(cls) -> "CommitPolicy":
        def integer(name: str, default: int, low: int, high: int) -> int:
            try:
                value = int(os.environ.get(name, default))
            except (TypeError, ValueError):
                return default
            return max(low, min(high, value))

        try:
            threshold = float(os.environ.get("AGENTX_COMMIT_THRESHOLD", "0.90"))
        except (TypeError, ValueError):
            threshold = 0.90
        threshold = max(0.0, min(1.0, threshold))
        return cls(
            min_slots=integer("AGENTX_MIN_SLOTS", 3, 1, 5),
            min_stability_words=integer("AGENTX_STABILITY_WORDS", 2, 0, 8),
            min_words=integer("AGENTX_MIN_WORDS", 6, 1, 50),
            threshold=threshold,
            max_searches=integer("AGENTX_MAX_SEARCHES", 2, 1, 10),
        )

    @staticmethod
    def confidence(candidate_count: int, slot_count: int, stable_words: int) -> float:
        """Score observable evidence; uniqueness is required, coverage and stability calibrate it."""
        if candidate_count != 1:
            return 0.0
        catalogue_signal = 0.72
        coverage_signal = 0.18 * min(1.0, max(0, slot_count) / 5)
        stability_signal = 0.10 * min(1.0, max(0, stable_words) / 2)
        return round(catalogue_signal + coverage_signal + stability_signal, 4)

    def should_commit(
        self,
        *,
        candidate_count: int,
        slot_count: int,
        stable_words: int,
        word_count: int,
        last_word: str,
        correction_open: bool,
    ) -> bool:
        if candidate_count != 1 or slot_count < self.min_slots:
            return False
        if stable_words < self.min_stability_words or word_count < self.min_words:
            return False
        if is_dangling(last_word) or correction_open:
            return False
        confidence = self.confidence(candidate_count, slot_count, stable_words)
        return confidence >= self.threshold
