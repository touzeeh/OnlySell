"""Exact in-memory catalogue counts used to decide when a counted search is useful."""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import defaultdict
from math import ceil


CATEGORICAL_FIELDS = ("category", "colour", "size", "brand")
PRICE_FIELDS = ("min_price", "max_price")


class CatalogueIndex:
    """Fast exact candidate counting without replacing the official search tool."""

    def __init__(self, rows: list[dict]):
        self.rows_by_id = {str(row["product_id"]): row for row in rows}
        indexes = {field: defaultdict(set) for field in CATEGORICAL_FIELDS}
        for product_id, row in self.rows_by_id.items():
            for field in CATEGORICAL_FIELDS:
                value = row.get(field)
                if value not in (None, ""):
                    indexes[field][str(value).casefold()].add(product_id)
        self.by_field_value = {
            field: {value: frozenset(ids) for value, ids in values.items()}
            for field, values in indexes.items()
        }
        self._priced_rows = sorted(
            (int(row["price"]), product_id)
            for product_id, row in self.rows_by_id.items()
        )
        self._prices = [price for price, _ in self._priced_rows]
        self._category_prices: dict[str, list[int]] = defaultdict(list)
        for row in rows:
            if row.get("category"):
                self._category_prices[str(row["category"]).casefold()].append(int(row["price"]))
        for prices in self._category_prices.values():
            prices.sort()
        self.all_ids = frozenset(self.rows_by_id)

    def candidate_ids(self, filters: dict) -> set[str]:
        """Return product IDs matching exact search.py filter semantics."""
        sets: list[set[str] | frozenset[str]] = []
        for field in CATEGORICAL_FIELDS:
            value = filters.get(field)
            if value not in (None, ""):
                matches = self.by_field_value[field].get(str(value).casefold())
                if matches is None:
                    return set()
                sets.append(matches)

        lower = filters.get("min_price")
        upper = filters.get("max_price")
        if lower is not None or upper is not None:
            start = bisect_left(self._priced_rows, (int(lower or 0), ""))
            end = bisect_right(self._priced_rows, (int(upper) if upper is not None else 10**18, chr(0x10FFFF)))
            sets.append({product_id for _, product_id in self._priced_rows[start:end]})

        if not sets:
            return set(self.all_ids)
        sets.sort(key=len)
        candidates = set(sets[0])
        for matches in sets[1:]:
            candidates.intersection_update(matches)
            if not candidates:
                break
        return candidates

    def count(self, filters: dict, stop_after: int | None = None) -> int:
        """Count exact candidates; optionally stop once a decision threshold is exceeded."""
        count = len(self.candidate_ids(filters))
        return min(count, stop_after + 1) if stop_after is not None and count > stop_after else count

    def unique_product_id(self, filters: dict) -> str | None:
        candidates = self.candidate_ids(filters)
        return next(iter(candidates)) if len(candidates) == 1 else None

    def product(self, product_id: str) -> dict | None:
        return self.rows_by_id.get(str(product_id))

    def category_price_quantile(self, category: str, quantile: float = 0.25) -> int | None:
        """Return a deterministic category price quantile for vague budget words."""
        prices = self._category_prices.get(str(category).casefold(), [])
        if not prices:
            return None
        position = max(0, min(len(prices) - 1, ceil((len(prices) - 1) * quantile)))
        return prices[position]
