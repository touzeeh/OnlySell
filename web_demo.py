"""Shared shopping-demo logic for the local server and Vercel functions."""

from __future__ import annotations

import uuid
import threading

from my_agent import Agent
from search import load_catalogue, search as catalogue_search


_CATALOGUE_PAYLOAD: dict | None = None
_CATALOGUE_LOCK = threading.Lock()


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
    def __init__(self) -> None:
        self.session_id = uuid.uuid4().hex
        self.tools = DemoTools()
        self.agent = Agent(self.tools)
        self.agent.start(self.session_id)
        self.words: list[str] = []
        self.commit_id: str | None = None
        self.final_id: str | None = None
        self.finished = False
        self.events: list[dict] = []

    def observe(self, word: str) -> dict:
        if self.finished:
            raise ValueError("This request is already complete. Start a new one to continue.")
        self.words.append(word)
        output = self.agent.observe(word) or {}
        commit_id = output.get("commit")
        if commit_id and commit_id != self.commit_id:
            self.commit_id = commit_id
            self.events.append({"word": len(self.words), "product_id": commit_id})
        return self.snapshot(output)

    def finish(self) -> dict:
        if not self.finished:
            self.final_id = self.agent.finish() or self.commit_id
            self.finished = True
        return self.snapshot({"commit": self.final_id} if self.final_id else {})

    def _product(self, product_id: str | None):
        if not product_id:
            return None
        product = self.tools.products.get(product_id)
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

    def snapshot(self, output: dict | None = None) -> dict:
        output = output or {}
        product_id = self.final_id or self.commit_id
        return {
            "session_id": self.session_id,
            "word_count": len(self.words),
            "filters": output.get("filters", dict(self.agent.filters)),
            "confidence": output.get("confidence", self.agent.last_confidence),
            "search_count": self.tools.searches,
            "commit_id": self.commit_id,
            "product_id": product_id,
            "product": self._product(product_id),
            "events": list(self.events),
            "finished": self.finished,
        }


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


def run_anticipation(request: str) -> dict:
    """Run the real streaming agent once and return its inspectable snapshots."""
    if not isinstance(request, str):
        raise ValueError("Write a shopping request as text.")
    request = request.strip()
    if not request:
        raise ValueError("Add a few words about the item you want, then try again.")
    if len(request) > 400:
        raise ValueError("Keep the shopping request under 400 characters.")

    session = DemoSession()
    steps = [session.snapshot()]
    for word in request.split():
        steps.append(session.observe(word))
    final = session.finish()
    steps.append(final)
    return {"steps": steps, "result": final}
