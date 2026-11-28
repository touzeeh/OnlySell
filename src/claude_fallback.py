"""Optional, ambiguity-only Claude extraction using Anthropic's Messages API."""

from __future__ import annotations

import json
import os
import re
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


FILTER_FIELDS = ("category", "colour", "size", "brand", "max_price")
CORRECTION_FIELDS = ("category", "colour", "size", "brand", "max_price")
AMBIGUOUS_LANGUAGE = re.compile(
    r"\b(?:kind of|sort of|something like|similar to|not sure|ish|a bit like|more like)\b",
    re.IGNORECASE,
)


class ClaudeFallback:
    """Disabled unless both an API key and AGENTX_USE_CLAUDE=1 are present."""

    def __init__(self):
        self.api_key = os.environ.get("ANTHROPIC_API_KEY", "").strip()
        self.enabled = os.environ.get("AGENTX_USE_CLAUDE", "0").casefold() in {"1", "true", "yes"} and bool(self.api_key)
        self.model = os.environ.get("ANTHROPIC_MODEL", "claude-haiku-5-5")
        self.api_version = os.environ.get("ANTHROPIC_VERSION", "2026-10-21")
        try:
            self.timeout = max(0.2, min(4.0, float(os.environ.get("ANTHROPIC_TIMEOUT_SECONDS", "1.5"))))
        except (TypeError, ValueError):
            self.timeout = 1.5
        self.max_calls_per_request = 1
        self.calls_this_request = 0
        self.total_calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
        self.latency_ms: list[float] = []
        self.last_error: str | None = None

    def should_call(
        self,
        text: str,
        *,
        correction_resolved: bool = False,
        unresolved_cue: bool = False,
    ) -> bool:
        if not self.enabled or self.calls_this_request >= self.max_calls_per_request:
            return False
        return correction_resolved or unresolved_cue or bool(AMBIGUOUS_LANGUAGE.search(text))

    def start_request(self) -> None:
        self.calls_this_request = 0
        self.last_error = None

    def resolve(self, text: str, vocabularies: dict[str, list[str]]) -> dict | None:
        if not self.enabled or self.calls_this_request >= self.max_calls_per_request:
            return None
        schema = {
            "type": "object",
            "properties": {
                "category": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                "colour": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                "size": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                "brand": {"anyOf": [{"type": "string"}, {"type": "null"}]},
                "max_price": {"anyOf": [{"type": "integer"}, {"type": "null"}]},
                "corrected_fields": {
                    "type": "array",
                    "items": {"enum": list(CORRECTION_FIELDS)},
                },
            },
            "required": [*FILTER_FIELDS, "corrected_fields"],
            "additionalProperties": False,
        }
        system = (
            "Extract only explicit shopping constraints from the request prefix. Use these exact canonical values:\n"
            + "categories: " + ", ".join(vocabularies.get("category", [])) + "\n"
            + "colours: " + ", ".join(vocabularies.get("colour", [])) + "\n"
            + "sizes: " + ", ".join(vocabularies.get("size", [])) + "\n"
            + "brands: " + ", ".join(vocabularies.get("brand", [])) + "\n"
            + "Return null for unstated or uncertain fields. Convert Hinglish and commerce shorthand only when the meaning is explicit. "
            "Put a field in corrected_fields only when the wording clearly corrects an earlier value. Never invent a preference."
        )
        payload = {
            "model": self.model,
            "max_tokens": 220,
            "system": system,
            "messages": [{"role": "user", "content": f"Request prefix: {text}"}],
            "output_config": {"format": {"type": "json_schema", "schema": schema}},
        }
        request = Request(
            "https://api.anthropic.com/v1/messages",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={
                "content-type": "application/json",
                "x-api-key": self.api_key,
                "anthropic-version": self.api_version,
            },
            method="POST",
        )
        self.calls_this_request += 1
        self.total_calls += 1
        started = time.perf_counter()
        try:
            with urlopen(request, timeout=self.timeout) as response:
                body = json.loads(response.read().decode("utf-8"))
            self.latency_ms.append((time.perf_counter() - started) * 1000)
            usage = body.get("usage", {})
            self.input_tokens += int(usage.get("input_tokens", 0))
            self.output_tokens += int(usage.get("output_tokens", 0))
            text_block = next((block.get("text") for block in body.get("content", []) if block.get("type") == "text"), None)
            parsed = json.loads(text_block) if text_block else None
            return parsed if isinstance(parsed, dict) else None
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, TypeError):
            self.latency_ms.append((time.perf_counter() - started) * 1000)
            self.last_error = "Claude fallback request failed or returned invalid JSON"
            return None
