"""Shared shopping-demo logic for the local server and Vercel functions."""

from __future__ import annotations

import threading
import uuid

from my_agent import Agent
from search import FILTER_FIELDS, load_catalogue, search as catalogue_search

VALID_OVERRIDE_FIELDS = (*FILTER_FIELDS, "max_price")


_CATALOGUE_PAYLOAD: dict | None = None
_CATALOGUE_LOCK = threading.Lock()


def _style_key(product: dict) -> tuple:
    return (
        product.get("title", ""),
        product.get("brand", ""),
        product.get("category", ""),
        product.get("colour", ""),
        int(product.get("price", 0)),
    )


def _clean_filters(raw: dict | None) -> dict:
    cleaned = {}
    for key in VALID_OVERRIDE_FIELDS:
        val = (raw or {}).get(key)
        if val is None or val == "":
            cleaned[key] = None
        elif key == "max_price":
            try:
                num = int(val)
                cleaned[key] = num if num > 0 else None
            except (TypeError, ValueError):
                cleaned[key] = None
        else:
            cleaned[key] = str(val).strip()
    return cleaned


def _active_dict(filters: dict) -> dict:
    return {k: v for k, v in filters.items() if v is not None and v != ""}


def _product_summary(product: dict | None) -> dict | None:
    if not product:
        return None
    return {
        "product_id": product["product_id"],
        "title": product["title"],
        "brand": product["brand"],
        "category": product["category"],
        "colour": product["colour"],
        "size": product["size"],
        "price": product["price"],
        "description": product["description"],
    }


def _evaluate_match(product: dict, filters: dict) -> tuple[list[str], list[str], list[str]]:
    """Return (matched_fields, differing_fields, reasons) against requested filters."""
    matched: list[str] = []
    differing: list[str] = []
    reasons: list[str] = []
    active = _active_dict(filters)
    for field in ("category", "colour", "size", "brand", "max_price"):
        wanted = active.get(field)
        if wanted is None:
            continue
        if field == "max_price":
            price = int(product.get("price", 0))
            if price <= int(wanted):
                matched.append(field)
            else:
                differing.append(field)
                reasons.append(f"₹{price - int(wanted):,} above budget")
        else:
            actual = str(product.get(field, "")).strip()
            if actual.casefold() == str(wanted).strip().casefold():
                matched.append(field)
            else:
                differing.append(field)
                if field == "brand":
                    reasons.append(f"By {actual}")
                elif field == "colour":
                    reasons.append(f"In {actual}")
                elif field == "size":
                    reasons.append(f"Size {actual}" if actual else "One size")
                elif field == "category":
                    reasons.append(actual.title())
    return matched, differing, reasons


def _compute_alternatives(
    query: str,
    filters: dict,
    chosen_product: dict | None,
    limit: int = 3,
) -> list[dict]:
    """Return up to `limit` distinct runner-up styles for close or multi-match results."""
    active = _active_dict(filters)
    seen_styles = {_style_key(chosen_product)} if chosen_product else set()
    alternatives: list[dict] = []

    def collect(hits: list[dict], exact_tier: bool) -> None:
        for hit in hits:
            if len(alternatives) >= limit:
                break
            key = _style_key(hit)
            if key in seen_styles:
                continue
            seen_styles.add(key)
            matched, differing, reasons = _evaluate_match(hit, active)
            entry = _product_summary(hit)
            assert entry is not None
            entry["matched_fields"] = matched
            entry["differing_fields"] = differing
            entry["match_type"] = "exact" if exact_tier and not differing else "close"
            entry["match_note"] = (
                "Matches all stated details"
                if not differing
                else " · ".join(reasons)
            )
            alternatives.append(entry)

    # 1. Exact matches (other styles that satisfy all constraints)
    exact_hits = catalogue_search(query, active, k=40)
    collect(exact_hits, exact_tier=True)
    if len(alternatives) >= limit:
        return alternatives

    # 2. Relax one constraint at a time while keeping category primary when stated
    relax_orders: list[dict] = []
    for field in ("brand", "max_price", "colour", "size"):
        if field not in active:
            continue
        relaxed = dict(active)
        if field == "max_price":
            relaxed["max_price"] = int(int(active["max_price"]) * 1.35)
        else:
            relaxed.pop(field, None)
        relax_orders.append(relaxed)

    # Also relax brand + max_price together if still short
    if "category" in active and ("brand" in active or "colour" in active):
        cat_only = {"category": active["category"]}
        if "size" in active:
            cat_only["size"] = active["size"]
        relax_orders.append(cat_only)
        relax_orders.append({"category": active["category"]})

    for relaxed_filters in relax_orders:
        if len(alternatives) >= limit:
            break
        hits = catalogue_search(query, relaxed_filters, k=30)
        collect(hits, exact_tier=False)

    return alternatives


class DemoTools:
    """The same counted catalogue search interface used by the evaluator."""

    def __init__(self) -> None:
        self.searches = 0
        self.products: dict[str, dict] = {}

    def search(self, query="", filters=None, k=10):
        self.searches += 1
        hits = catalogue_search(query, filters, k)
        for product in hits:
            self.products[product["product_id"]] = product
        return hits

    def record_search(self, n=1):
        self.searches += n


class DemoSession:
    def __init__(
        self,
        overrides: dict | None = None,
        removed_fields: list[str] | None = None,
    ) -> None:
        self.session_id = uuid.uuid4().hex
        self.tools = DemoTools()
        self.agent = Agent(self.tools)
        self.agent.start(self.session_id)
        self.words: list[str] = []
        self.commit_id: str | None = None
        self.final_id: str | None = None
        self.finished = False
        self.events: list[dict] = []
        self.overrides = overrides or {}
        self.removed_fields = set(removed_fields or ())
        self._override_product: dict | None = None
        self._effective_filters: dict | None = None
        self._alternatives: list[dict] = []

    def _apply_user_adjustments(self, raw_filters: dict) -> dict:
        adjusted = _clean_filters(raw_filters)
        for field in self.removed_fields:
            if field in adjusted:
                adjusted[field] = None
        for field, value in self.overrides.items():
            if field in adjusted:
                if value is None or value == "":
                    adjusted[field] = None
                elif field == "max_price":
                    try:
                        num = int(value)
                        adjusted[field] = num if num > 0 else None
                    except (TypeError, ValueError):
                        pass
                else:
                    adjusted[field] = str(value).strip()
        return adjusted

    def observe(self, word: str) -> dict:
        if self.finished:
            raise ValueError("This request is already complete. Start a new one to continue.")
        self.words.append(word)
        output = self.agent.observe(word) or {}
        commit_id = output.get("commit")
        if commit_id and commit_id != self.commit_id and not (self.overrides or self.removed_fields):
            self.commit_id = commit_id
            self.events.append({"word": len(self.words), "product_id": commit_id})
        return self.snapshot(output)

    def finish(self) -> dict:
        if not self.finished:
            self.final_id = self.agent.finish() or self.commit_id
            base_filters = dict(self.agent.filters)
            has_adjustments = bool(self.overrides or self.removed_fields)
            effective = self._apply_user_adjustments(base_filters) if has_adjustments else _clean_filters(base_filters)
            self._effective_filters = effective

            text = " ".join(self.words)
            query_parts = [text] + [str(v) for v in effective.values() if v is not None]
            query = " ".join(query_parts)

            if has_adjustments:
                active = _active_dict(effective)
                hits = catalogue_search(query, active, k=20)
                if not hits:
                    for field in ("size", "max_price", "brand", "colour", "category"):
                        if field not in active:
                            continue
                        relaxed = dict(active)
                        relaxed.pop(field, None)
                        hits = catalogue_search(query, relaxed, k=20)
                        if hits:
                            break
                if not hits:
                    hits = catalogue_search(query, {}, k=20)
                if hits:
                    self._override_product = hits[0]
                    self.final_id = hits[0]["product_id"]
                else:
                    self._override_product = None
                    self.final_id = None

            chosen = self._override_product if has_adjustments else self.tools.products.get(self.final_id or "")
            self._alternatives = _compute_alternatives(query, effective, chosen, limit=3)
            self.finished = True
        return self.snapshot({"commit": self.final_id} if self.final_id else {})

    def _product(self, product_id: str | None):
        if self.finished and (self.overrides or self.removed_fields):
            return _product_summary(self._override_product)
        if not product_id:
            return None
        return _product_summary(self.tools.products.get(product_id))

    def snapshot(self, output: dict | None = None) -> dict:
        output = output or {}
        has_adjustments = bool(self.overrides or self.removed_fields)
        product_id = self.final_id if self.finished else (self.final_id or self.commit_id)
        if self.finished and self._effective_filters is not None:
            filters = dict(self._effective_filters)
        else:
            raw = output.get("filters", dict(self.agent.filters))
            filters = self._apply_user_adjustments(raw) if has_adjustments else dict(raw)
        product = self._product(product_id)
        payload = {
            "session_id": self.session_id,
            "word_count": len(self.words),
            "filters": filters,
            "confidence": output.get("confidence", self.agent.last_confidence),
            "search_count": self.tools.searches,
            "commit_id": None if has_adjustments else self.commit_id,
            "product_id": product_id,
            "product": product,
            "events": list(self.events),
            "finished": self.finished,
        }
        if self.finished:
            payload["alternatives"] = list(self._alternatives)
            if product:
                matched, differing, _ = _evaluate_match(product, filters)
                payload["why_matched"] = {
                    "matched": matched,
                    "differing": differing,
                }
        return payload


def catalogue_payload() -> dict:
    """Return the stable storefront catalogue and filter facets."""
    global _CATALOGUE_PAYLOAD
    if _CATALOGUE_PAYLOAD is None:
        with _CATALOGUE_LOCK:
            if _CATALOGUE_PAYLOAD is None:
                products = load_catalogue()
                categories: dict[str, int] = {}
                brands: set[str] = set()
                colours: set[str] = set()
                sizes: set[str] = set()
                for product in products:
                    categories[product["category"]] = categories.get(product["category"], 0) + 1
                    brands.add(product["brand"])
                    colours.add(product["colour"])
                    if product["size"]:
                        sizes.add(product["size"])
                _CATALOGUE_PAYLOAD = {
                    "total_listings": len(products),
                    "categories": [
                        {"name": name, "listing_count": count}
                        for name, count in sorted(categories.items(), key=lambda row: (-row[1], row[0]))
                    ],
                    "brands": sorted(brands, key=str.casefold),
                    "colours": sorted(colours, key=str.casefold),
                    "sizes": sorted(sizes, key=str.casefold),
                    "price_min": min((product["price"] for product in products), default=0),
                    "price_max": max((product["price"] for product in products), default=0),
                    "products": products,
                }
    return _CATALOGUE_PAYLOAD


def run_anticipation(
    request: str,
    overrides: dict | None = None,
    removed_fields: list[str] | None = None,
) -> dict:
    """Run the real streaming agent once and return its inspectable snapshots."""
    if not isinstance(request, str):
        raise ValueError("Write a shopping request as text.")
    request = request.strip()
    if not request:
        raise ValueError("Add a few words about the item you want, then try again.")
    if len(request) > 400:
        raise ValueError("Keep the shopping request under 400 characters.")
    if overrides is not None and not isinstance(overrides, dict):
        raise ValueError("Overrides must be an object.")
    if removed_fields is not None and not isinstance(removed_fields, list):
        raise ValueError("Removed fields must be a list.")

    session = DemoSession(overrides=overrides, removed_fields=removed_fields)
    steps = [session.snapshot()]
    for word in request.split():
        steps.append(session.observe(word))
    final = session.finish()
    steps.append(final)
    return {"steps": steps, "result": final}
