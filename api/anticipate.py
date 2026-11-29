"""Stateless request endpoint for the hosted shopping demo."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler

from web_demo import run_anticipation


MAX_BODY_BYTES = 16_384


class handler(BaseHTTPRequestHandler):
    def log_message(self, format_string, *args):
        # Request text is intentionally not written to function logs.
        return

    def _json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 0 or length > MAX_BODY_BYTES:
                self._json(413, {"error": "That request is too large. Shorten it and try again."})
                return
            payload = json.loads(self.rfile.read(length) or b"{}")
            if not isinstance(payload, dict):
                raise ValueError("Send a JSON object for this demo action.")
            self._json(
                200,
                run_anticipation(
                    payload.get("request"),
                    overrides=payload.get("overrides"),
                    removed_fields=payload.get("removed_fields"),
                    base_filters=payload.get("base_filters"),
                    mode=str(payload.get("mode") or "final"),
                ),
            )
        except (json.JSONDecodeError, UnicodeDecodeError):
            self._json(400, {"error": "The demo could not read that request. Try it again."})
        except ValueError as exc:
            self._json(400, {"error": str(exc)})
        except Exception:
            self._json(500, {"error": "The shopping agent hit a problem. Try the request again."})
