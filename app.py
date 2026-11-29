from __future__ import annotations

import argparse
import json
import threading
import traceback
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from my_agent import Agent
from search import load_catalogue, search as catalogue_search


ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
SESSIONS: dict[str, "DemoSession"] = {}
SESSIONS_LOCK = threading.RLock()
CATALOGUE_LOCK = threading.Lock()
CATALOGUE_PAYLOAD: dict | None = None


class DemoTools:
    """The same counted local search interface used by the benchmark evaluator."""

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


class DemoHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format_string, *args):
        # Keep the terminal focused on the one command needed to run the demo.
        return

    def _json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _catalogue(self) -> dict:
        global CATALOGUE_PAYLOAD
        if CATALOGUE_PAYLOAD is None:
            with CATALOGUE_LOCK:
                if CATALOGUE_PAYLOAD is None:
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
                    CATALOGUE_PAYLOAD = {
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
        return CATALOGUE_PAYLOAD

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/health":
            self._json(200, {"ok": True, "service": "AgentX local demo"})
            return
        if path == "/api/catalogue":
            self._json(200, self._catalogue())
            return
        if path.startswith("/api/"):
            self._json(404, {"error": "That demo route was not found."})
            return
        super().do_GET()

    def do_POST(self):
        path = urlsplit(self.path).path
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > 16_384:
                self._json(413, {"error": "That request is too large. Shorten it and try again."})
                return
            payload = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(payload, dict):
                raise ValueError("Send a JSON object for this demo action.")

            if path == "/api/start":
                session = DemoSession()
                with SESSIONS_LOCK:
                    SESSIONS[session.session_id] = session
                    while len(SESSIONS) > 24:
                        SESSIONS.pop(next(iter(SESSIONS)))
                self._json(200, session.snapshot())
                return

            session_id = payload.get("session_id")
            with SESSIONS_LOCK:
                session = SESSIONS.get(str(session_id))
                if not session:
                    self._json(404, {"error": "This demo session has expired. Start the request again."})
                    return
                if path == "/api/observe":
                    word = payload.get("word")
                    if not isinstance(word, str) or not word.strip():
                        raise ValueError("Send one non-empty word to the agent.")
                    result = session.observe(word)
                elif path == "/api/finish":
                    result = session.finish()
                else:
                    self._json(404, {"error": "That demo route was not found."})
                    return
            self._json(200, result)
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._json(400, {"error": "The demo could not read that request. Try it again."})
        except ValueError as exc:
            self._json(400, {"error": str(exc)})
        except Exception:
            traceback.print_exc()
            self._json(500, {"error": "The local agent hit a problem. Check the terminal, then restart the request."})


def main():
    parser = argparse.ArgumentParser(description="Run the AgentX shopping agent browser demo.")
    parser.add_argument("--host", default="127.0.0.1", help="Local interface to bind (default: 127.0.0.1).")
    parser.add_argument("--port", type=int, default=8000, help="Port to serve on (default: 8000).")
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), DemoHandler)
    print(f"AgentX demo ready at http://{args.host}:{args.port}")
    print("Press Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nAgentX demo stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
