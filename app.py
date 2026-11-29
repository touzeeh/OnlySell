from __future__ import annotations

import argparse
import json
import threading
import traceback
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from web_demo import DemoSession, catalogue_payload, run_anticipation


ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"
SESSIONS: dict[str, "DemoSession"] = {}
SESSIONS_LOCK = threading.RLock()


class DemoHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".avif": "image/avif",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def log_message(self, format_string, *args):
        # Keep the terminal focused on the one command needed to run the demo.
        return

    def end_headers(self):
        if "Cache-Control" not in str(self._headers_buffer):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, status: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _catalogue(self) -> dict:
        return catalogue_payload()

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/health":
            self._json(200, {"ok": True, "service": "OnlySell local demo"})
            return
        if path == "/api/catalogue":
            self._json(200, self._catalogue())
            return
        if path.startswith("/api/"):
            self._json(404, {"error": "That demo route was not found."})
            return
        if path == "/evaluation":
            self.path = "/evaluation.html"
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

            if path == "/api/anticipate":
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
                return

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
