"""Read-only catalogue and filter facets for the storefront."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler

from web_demo import catalogue_payload


class handler(BaseHTTPRequestHandler):
    def log_message(self, format_string, *args):
        return

    def do_GET(self):
        body = json.dumps(catalogue_payload(), ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400")
        self.end_headers()
        self.wfile.write(body)
