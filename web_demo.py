"""Shared shopping-demo logic for the local server and Vercel functions."""

from __future__ import annotations

import difflib
import re
import threading
import time
import uuid

from my_agent import CATEGORY_ALIASES, COLOR_ALIASES, Agent
from search import FILTER_FIELDS, load_catalogue, search as catalogue_search

VALID_OVERRIDE_FIELDS = (*FILTER_FIELDS, "max_price")

_CATALOGUE_PAYLOAD: dict | None = None
_CATALOGUE_LOCK = threading.Lock()
_STYLE_CATALOGUE: list[dict] | None = None

# Known out-of-catalogue brands & flagship sneaker/apparel models so we abstain honestly
EXTERNAL_BRANDS = {
    "nike": "Nike",
    "adidas": "Adidas",
    "puma": "Puma",
    "reebok": "Reebok",
    "jordan": "Air Jordan",
    "zara": "Zara",
    "h&m": "H&M",
    "hm": "H&M",
    "uniqlo": "Uniqlo",
    "levis": "Levi's",
    "levi": "Levi's",
    "converse": "Converse",
    "vans": "Vans",
    "asics": "ASICS",
    "skechers": "Skechers",
    "new balance": "New Balance",
    "sony": "Sony",
    "bose": "Bose",
    "apple": "Apple",
    "samsung": "Samsung",
    "jbl": "JBL",
    "gucci": "Gucci",
    "prada": "Prada",
    "woodland": "Woodland",
    "bata": "Bata",
    "allen solly": "Allen Solly",
    "van heusen": "Van Heusen",
    "peter england": "Peter England",
    "fabindia": "Fabindia",
    "manyavar": "Manyavar",
    "rayban": "Ray-Ban",
    "casio": "Casio",
    "timex": "Timex",
    "fossil": "Fossil",
    "titan": "Titan",
}

EXTERNAL_PRODUCT_PHRASES = {
    "air jordan": ("Nike Air Jordan", "sneakers"),
    "air force": ("Nike Air Force", "sneakers"),
    "air max": ("Nike Air Max", "running shoes"),
    "stan smith": ("Adidas Stan Smith", "sneakers"),
    "ultraboost": ("Adidas Ultraboost", "running shoes"),
    "chuck taylor": ("Converse Chuck Taylor", "sneakers"),
    "airpods": ("Apple AirPods", "headphones"),
}

# Context cues for incomplete / ambiguous shopping prompts
AMBIGUOUS_CATEGORY_CUES = {
    "shoes": ("running shoes", "sneakers", "sandals"),
    "shoe": ("running shoes", "sneakers", "sandals"),
    "footwear": ("running shoes", "sneakers", "sandals"),
    "tops": ("t-shirts", "shirts", "hoodies"),
    "top": ("t-shirts", "shirts", "hoodies"),
    "bottoms": ("track pants", "jeans"),
    "pants": ("track pants", "jeans"),
    "gym": ("track pants", "t-shirts", "running shoes"),
    "workout": ("track pants", "t-shirts", "running shoes"),
    "running": ("running shoes", "track pants", "t-shirts"),
    "office": ("shirts", "watches", "wallets"),
    "wedding": ("kurtas", "dresses", "watches"),
    "travel": ("backpacks", "jackets", "sneakers"),
}

REFINE_CHEAPER_RE = re.compile(r"\b(?:cheaper|less|lower|reduce|affordable|sasta|budget down)\b", re.IGNORECASE)


def _style_key(product: dict) -> tuple:
    return (
        product.get("title", ""),
        product.get("brand", ""),
        product.get("category", ""),
        product.get("colour", ""),
        int(product.get("price", 0)),
    )


def _get_unique_styles() -> list[dict]:
    global _STYLE_CATALOGUE
    if _STYLE_CATALOGUE is None:
        seen = {}
        for row in load_catalogue():
            k = _style_key(row)
            if k not in seen:
                seen[k] = dict(row, sizes=[row["size"]] if row["size"] else [])
            elif row["size"] and row["size"] not in seen[k]["sizes"]:
                seen[k]["sizes"].append(row["size"])
        _STYLE_CATALOGUE = list(seen.values())
    return _STYLE_CATALOGUE


def _count_matching_styles(filters: dict) -> int:
    active = _active_dict(filters)
    if not active:
        return len(_get_unique_styles())
    hits = catalogue_search("", active, k=2000)
    return len({_style_key(h) for h in hits})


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
                reasons.append(f"₹{price - int(wanted):,} over budget")
        else:
            actual = str(product.get(field, "")).strip()
            if actual.casefold() == str(wanted).strip().casefold():
                matched.append(field)
            else:
                differing.append(field)
                if field == "brand":
                    reasons.append(f"Different brand ({actual})")
                elif field == "colour":
                    reasons.append(f"In {actual} instead")
                elif field == "size":
                    reasons.append(f"Size {actual}" if actual else "One size")
                elif field == "category":
                    reasons.append(actual.title())
    return matched, differing, reasons


def _detect_unknown_and_fuzzy(text: str, parsed_filters: dict, agent: Agent) -> dict:
    """Detect out-of-catalogue brands/models, typos, and ambiguous category cues."""
    lower = text.casefold()
    tokens = re.findall(r"[a-z0-9&']+", lower)

    unknown_brand = None
    inferred_category = parsed_filters.get("category")
    fuzzy_corrections: dict[str, tuple[str, str]] = {}

    # 1. Check multi-word external product models like "air jordan"
    for phrase, (label, cat) in EXTERNAL_PRODUCT_PHRASES.items():
        if re.search(rf"\b{re.escape(phrase)}\b", lower):
            unknown_brand = label
            if not inferred_category:
                inferred_category = cat
            break

    # 2. Check known external brand names if no catalogue brand matched
    if not unknown_brand and not parsed_filters.get("brand"):
        for ext_key, ext_label in EXTERNAL_BRANDS.items():
            if re.search(rf"\b{re.escape(ext_key)}\b", lower):
                unknown_brand = ext_label
                if ext_key in {"nike", "adidas", "puma", "reebok", "jordan", "converse", "vans", "asics", "skechers", "new balance"} and not inferred_category:
                    inferred_category = "sneakers"
                break

    # 3. Fuzzy typo recovery for brands and categories (e.g. "pacvo trackpnts XXL")
    brand_map = {b.casefold(): b for b in agent.brands}
    cat_alias_map = {k.casefold(): v for k, v in agent.category_aliases.items()}
    # Common singular/shorthand category roots
    for cat in agent.categories:
        cat_alias_map.setdefault(cat.casefold(), cat)
        cat_alias_map.setdefault(cat.casefold().replace(" ", ""), cat)
    cat_alias_map.setdefault("trackpnts", "track pants")
    cat_alias_map.setdefault("trakpants", "track pants")
    cat_alias_map.setdefault("trackpant", "track pants")
    cat_alias_map.setdefault("runningshoes", "running shoes")
    cat_alias_map.setdefault("headphnes", "headphones")

    if not parsed_filters.get("brand") and not unknown_brand:
        for tok in tokens:
            if len(tok) < 4 or tok in COLOR_ALIASES or tok in EXTERNAL_BRANDS:
                continue
            matches = difflib.get_close_matches(tok, list(brand_map.keys()), n=1, cutoff=0.76)
            if matches:
                resolved = brand_map[matches[0]]
                parsed_filters["brand"] = resolved
                fuzzy_corrections["brand"] = (tok, resolved)
                break

    if not parsed_filters.get("category"):
        for tok in tokens:
            if len(tok) < 4:
                continue
            if tok in cat_alias_map:
                parsed_filters["category"] = cat_alias_map[tok]
                fuzzy_corrections["category"] = (tok, cat_alias_map[tok])
                break
            matches = difflib.get_close_matches(tok, [k for k in cat_alias_map if " " not in k], n=1, cutoff=0.80)
            if matches:
                resolved = cat_alias_map[matches[0]]
                parsed_filters["category"] = resolved
                fuzzy_corrections["category"] = (tok, resolved)
                break

    # 4. Ambiguous cues (e.g. "shoes", "gym", "office") when category is still blank
    ambiguous_categories: list[str] = []
    if not parsed_filters.get("category"):
        for cue, cats in AMBIGUOUS_CATEGORY_CUES.items():
            if re.search(rf"\b{re.escape(cue)}\b", lower):
                ambiguous_categories = list(cats)
                break

    return {
        "unknown_brand": unknown_brand,
        "inferred_category": inferred_category,
        "fuzzy_corrections": fuzzy_corrections,
        "ambiguous_categories": ambiguous_categories,
    }


def _resolve_corrections_and_negations(
    text: str,
    parsed_filters: dict,
    agent: Agent,
    stream_transitions: list[dict],
) -> list[dict]:
    """Ensure 'actually X, not Y' keeps X authoritative and return clean per-field corrections."""
    lower = text.casefold()
    neg_re = re.compile(r"\b(?:not|instead of|rather than|no more)\s+(?:size\s+|in\s+|under\s+|₹\s*)?([a-z0-9,₹]+)\b")
    color_map = {**agent.colour_by_lower, **COLOR_ALIASES}
    size_map = dict(agent.size_by_lower)
    brand_map = dict(agent.brand_by_lower)

    def resolve_token(tok: str) -> tuple[str | None, object]:
        t = tok.strip(",.?! ").casefold()
        if t in color_map:
            return "colour", color_map[t]
        if t in size_map:
            return "size", size_map[t]
        if t in brand_map:
            return "brand", brand_map[t]
        num_str = t.lstrip("₹").replace(",", "")
        if num_str.isdigit() and int(num_str) >= 100:
            return "max_price", int(num_str)
        return None, None

    # Find negated field values ("not navy", "instead of M", etc.)
    negated_ranges: list[tuple[int, int, str, object]] = []
    for m in neg_re.finditer(lower):
        field, val = resolve_token(m.group(1))
        if field and val is not None:
            negated_ranges.append((m.start(), m.end(), field, val))

    if negated_ranges:
        word_re = re.compile(r"[a-z0-9,₹]+")
        for _, _, neg_field, neg_val in negated_ranges:
            candidates: list[object] = []
            for wm in word_re.finditer(lower):
                if any(s <= wm.start() < e for s, e, _, _ in negated_ranges):
                    continue
                f, v = resolve_token(wm.group(0))
                if f == neg_field and v is not None and v != neg_val:
                    candidates.append(v)
            if candidates:
                parsed_filters[neg_field] = candidates[-1]
            elif parsed_filters.get(neg_field) == neg_val:
                parsed_filters[neg_field] = None

    # Collapse per-field transitions into clean old -> final pairs
    first_from: dict[str, object] = {}
    for tr in stream_transitions:
        f = tr["field"]
        if f not in first_from:
            first_from[f] = tr["from"]

    for _, _, neg_field, neg_val in negated_ranges:
        if neg_field not in first_from and parsed_filters.get(neg_field) not in (None, "", neg_val):
            first_from[neg_field] = neg_val

    clean_corrections: list[dict] = []
    for field in ("category", "colour", "size", "brand", "max_price"):
        old_v = first_from.get(field)
        new_v = parsed_filters.get(field)
        if old_v is not None and new_v is not None and str(old_v).casefold() != str(new_v).casefold():
            clean_corrections.append({"field": field, "from": old_v, "to": new_v})
    return clean_corrections


def _compute_alternatives(
    query: str,
    filters: dict,
    chosen_product: dict | None,
    limit: int = 3,
    fallback_category: str | None = None,
) -> list[dict]:
    """Return up to `limit` distinct runner-up styles with clear comparison notes."""
    active = _active_dict(filters)
    if fallback_category and "category" not in active:
        active = {**active, "category": fallback_category}

    seen_styles = {_style_key(chosen_product)} if chosen_product else set()
    alternatives: list[dict] = []

    def collect(hits: list[dict], exact_tier: bool, custom_note: str | None = None) -> None:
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
            if custom_note:
                entry["match_note"] = custom_note
            elif not differing:
                if chosen_product and int(hit["price"]) > int(chosen_product["price"]):
                    entry["match_note"] = f"₹{int(hit['price']) - int(chosen_product['price']):,} higher"
                else:
                    entry["match_note"] = "Matches all stated details"
            else:
                entry["match_note"] = " · ".join(reasons)
            alternatives.append(entry)

    exact_hits = catalogue_search(query, active, k=40)
    collect(exact_hits, exact_tier=True, custom_note="Same category · similar price" if fallback_category else None)
    if len(alternatives) >= limit:
        return alternatives

    relax_orders: list[dict] = []
    for field in ("brand", "max_price", "colour", "size"):
        if field not in active:
            continue
        relaxed = dict(active)
        if field == "max_price":
            relaxed["max_price"] = int(int(active["max_price"]) * 2.5)
        else:
            relaxed.pop(field, None)
        relax_orders.append(relaxed)

    if "category" in active:
        relax_orders.append({"category": active["category"]})

    for relaxed_filters in relax_orders:
        if len(alternatives) >= limit:
            break
        hits = catalogue_search(query, relaxed_filters, k=30)
        note = "Same category, similar style" if fallback_category else None
        collect(hits, exact_tier=False, custom_note=note)

    return alternatives


def _compute_confidence(
    product: dict | None,
    filters: dict,
    unknown_brand: str | None,
    ambiguous_categories: list[str],
    candidate_styles_count: int,
) -> tuple[float, list[str], list[str]]:
    """Compute honest calibrated confidence [0..1] + satisfied/unmet checks."""
    if unknown_brand:
        return 0.08, [], ["brand"]
    active = _active_dict(filters)
    if not active or not product:
        return 0.0, [], []

    matched, differing, _ = _evaluate_match(product, active)
    weights = {"category": 0.34, "brand": 0.24, "colour": 0.16, "size": 0.14, "max_price": 0.12}
    total_w = sum(weights.get(k, 0.1) for k in active)
    matched_w = sum(weights.get(k, 0.1) for k in matched)
    ratio = matched_w / total_w if total_w > 0 else 0.0

    # Penalize any hard constraint violation heavily
    hard_violations = [f for f in differing if f in ("brand", "category", "size", "max_price")]
    if hard_violations:
        ratio = min(ratio, 0.48)
    elif differing:
        ratio = min(ratio, 0.68)

    # Bonus for specificity when >=2 constraints match and candidate pool is tight
    if not differing:
        specificity = min(1.0, len(active) / 3.0)
        narrowness = 0.12 if candidate_styles_count <= 3 else (0.06 if candidate_styles_count <= 12 else 0.0)
        score = min(0.99, 0.55 * ratio + 0.33 * specificity + narrowness)
    else:
        score = ratio

    if ambiguous_categories and not active.get("category"):
        score = min(score, 0.42)

    return round(max(0.0, min(0.99, score)), 2), matched, differing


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
        base_filters: dict | None = None,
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
        self.base_filters = _clean_filters(base_filters) if base_filters else {}
        self._override_product: dict | None = None
        self._effective_filters: dict | None = None
        self._alternatives: list[dict] = []
        self._diagnostics: dict = {}
        self._prev_raw_filters: dict = {}
        self._stream_transitions: list[dict] = []

    def _apply_user_adjustments(self, raw_filters: dict) -> dict:
        adjusted = _clean_filters(self.base_filters) if self.base_filters else {}
        for key in VALID_OVERRIDE_FIELDS:
            val = raw_filters.get(key)
            if val is not None and val != "":
                adjusted[key] = val
            elif key not in adjusted:
                adjusted[key] = None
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
        curr = dict(self.agent.filters)
        for field in VALID_OVERRIDE_FIELDS:
            prev_v = self._prev_raw_filters.get(field)
            new_v = curr.get(field)
            if prev_v not in (None, "") and new_v not in (None, "") and str(prev_v).casefold() != str(new_v).casefold():
                self._stream_transitions.append({"field": field, "from": prev_v, "to": new_v})
        self._prev_raw_filters = curr
        commit_id = output.get("commit")
        if commit_id and commit_id != self.commit_id and not (self.overrides or self.removed_fields or self.base_filters):
            self.commit_id = commit_id
            self.events.append({"word": len(self.words), "product_id": commit_id})
        return self.snapshot(output)

    def finish(self) -> dict:
        if not self.finished:
            t0 = time.perf_counter()
            self.final_id = self.agent.finish() or self.commit_id
            text = " ".join(self.words)
            parsed = dict(self.agent.filters)
            corrections = _resolve_corrections_and_negations(text, parsed, self.agent, self._stream_transitions)
            diag = _detect_unknown_and_fuzzy(text, parsed, self.agent)
            effective = self._apply_user_adjustments(parsed)

            # Handle follow-up "make it cheaper"
            if REFINE_CHEAPER_RE.search(text) and self.base_filters:
                current_max = effective.get("max_price")
                if current_max:
                    effective["max_price"] = max(350, int(int(current_max) * 0.75))
                else:
                    # Pick below the median category price
                    cat = effective.get("category")
                    if cat:
                        q = self.agent.catalogue_index.category_price_quantile(cat, 0.35)
                        if q:
                            effective["max_price"] = q

            # If user passed overrides/removed_fields, clear external brand conflict if brand was edited/removed
            if "brand" in self.overrides or "brand" in self.removed_fields:
                diag["unknown_brand"] = None

            self._effective_filters = effective
            active = _active_dict(effective)
            query_parts = [text] + [str(v) for v in active.values()]
            query = " ".join(query_parts)

            # Progressive narrowing steps across filled slots
            total_styles = len(_get_unique_styles())
            narrowing = [total_styles]
            prog: dict = {}
            for f in ("category", "brand", "colour", "size", "max_price"):
                if f in active:
                    prog[f] = active[f]
                    narrowing.append(_count_matching_styles(prog))

            # Determine honest product match & state
            unknown_brand = diag["unknown_brand"]
            ambiguous_cats = diag["ambiguous_categories"]
            chosen_product = None
            candidate_styles_count = narrowing[-1] if narrowing else total_styles
            clarification = None
            action = "abstain"
            result_state = "no_match"

            if unknown_brand:
                # Never commit a random item for an out-of-catalogue brand
                fallback_cat = diag["inferred_category"] or "sneakers"
                self._alternatives = _compute_alternatives(
                    query,
                    {"category": fallback_cat, **{k: v for k, v in active.items() if k != "brand"}},
                    None,
                    limit=3,
                    fallback_category=fallback_cat,
                )
                self.final_id = None
                self._override_product = None
                action = "abstain"
                result_state = "no_match"
                confidence = 0.08
                matched, differing = [], ["brand"]
            elif not active:
                # 0 details recognized
                if ambiguous_cats:
                    action = "clarify"
                    result_state = "needs_clarification"
                    clarification = {
                        "field": "category",
                        "question": "Which type of piece are you looking for?",
                        "options": ambiguous_cats,
                    }
                else:
                    action = "clarify"
                    result_state = "needs_clarification"
                    clarification = {
                        "field": "category",
                        "question": "Pick a category or add a colour, size, or budget to start.",
                        "options": ["running shoes", "track pants", "t-shirts", "kurtas", "backpacks"],
                    }
                self.final_id = None
                self._override_product = None
                self._alternatives = []
                confidence = 0.0
                matched, differing = [], []
            elif ambiguous_cats and "category" not in active:
                # Ambiguous request like "black shoes size 9" or "something navy for the gym"
                action = "clarify"
                result_state = "needs_clarification"
                clarification = {
                    "field": "category",
                    "question": "Multiple categories fit that note — which one did you mean?",
                    "options": ambiguous_cats,
                }
                # Still provide top preview candidates so the UI can inspect/pick
                preview_hits = []
                for cat in ambiguous_cats:
                    cat_hits = catalogue_search(query, {**active, "category": cat}, k=2)
                    if cat_hits:
                        preview_hits.append(cat_hits[0])
                self._alternatives = [
                    {
                        **_product_summary(h),
                        "matched_fields": _evaluate_match(h, active)[0],
                        "differing_fields": _evaluate_match(h, active)[1],
                        "match_type": "close",
                        "match_note": f"Category: {h['category']}",
                    }
                    for h in preview_hits[:3]
                ]
                self.final_id = None
                self._override_product = None
                confidence = 0.42
                matched, differing = list(active.keys()), ["category"]
            else:
                # Run exact catalogue search first
                exact_hits = catalogue_search(query, active, k=20)
                if exact_hits:
                    chosen_product = exact_hits[0]
                    self.final_id = chosen_product["product_id"]
                    self._override_product = chosen_product
                    confidence, matched, differing = _compute_confidence(
                        chosen_product, effective, None, [], candidate_styles_count
                    )
                    # If single vague constraint leaves 15+ styles, ask 1 helpful follow-up or match closely
                    if len(active) == 1 and candidate_styles_count > 12 and "category" in active:
                        action = "clarify"
                        result_state = "needs_clarification"
                        clarification = {
                            "field": "size" if chosen_product.get("size") else "colour",
                            "question": f"Found {candidate_styles_count} {active['category']}. Narrow by size or colour?",
                            "options": ["S", "M", "L", "XL"] if chosen_product.get("size") else ["black", "navy", "olive", "beige"],
                        }
                    else:
                        action = "commit"
                        result_state = "confident_match"
                    self._alternatives = _compute_alternatives(query, effective, chosen_product, limit=3)
                else:
                    # Exact constraints yielded 0 results (e.g. Sonquil headphones under ₹500)
                    relaxed_hit = None
                    relaxed_pool = []
                    for field in ("max_price", "size", "colour", "brand"):
                        if field not in active:
                            continue
                        relaxed = dict(active)
                        relaxed.pop(field, None)
                        hits = catalogue_search(query, relaxed, k=20)
                        if hits:
                            relaxed_hit = hits[0]
                            relaxed_pool = hits
                            break
                    if relaxed_hit:
                        chosen_product = relaxed_hit
                        self.final_id = relaxed_hit["product_id"]
                        self._override_product = relaxed_hit
                        confidence, matched, differing = _compute_confidence(
                            relaxed_hit, effective, None, [], len({_style_key(h) for h in relaxed_pool})
                        )
                        action = "commit"
                        result_state = "close_match"
                        self._alternatives = _compute_alternatives(query, effective, relaxed_hit, limit=3)
                    else:
                        chosen_product = None
                        self.final_id = None
                        self._override_product = None
                        confidence = 0.0
                        matched, differing = [], list(active.keys())
                        action = "abstain"
                        result_state = "no_match"
                        self._alternatives = _compute_alternatives(
                            query, {"category": active.get("category", "sneakers")}, None, limit=3
                        )

            latency_ms = max(1, round((time.perf_counter() - t0) * 1000))
            self._diagnostics = {
                "slots": effective,
                "corrections": corrections,
                "unknown_brand": unknown_brand,
                "inferred_category": diag["inferred_category"],
                "fuzzy_corrections": diag["fuzzy_corrections"],
                "ambiguous_categories": ambiguous_cats,
                "narrowing_counts": narrowing,
                "confidence": confidence,
                "matched_fields": matched,
                "unmet_fields": differing,
                "action": action,
                "result_state": result_state,
                "clarification": clarification,
                "query": query,
                "latency_ms": latency_ms,
                "searches": max(1, self.tools.searches),
                "candidates_count": candidate_styles_count,
                "chosen_id": self.final_id,
            }
            self.finished = True
        return self.snapshot({"commit": self.final_id} if self.final_id else {})

    def _product(self, product_id: str | None):
        if self.finished:
            return _product_summary(self._override_product)
        if not product_id:
            return None
        return _product_summary(self.tools.products.get(product_id))

    def snapshot(self, output: dict | None = None) -> dict:
        output = output or {}
        if self.finished and self._effective_filters is not None:
            filters = dict(self._effective_filters)
            product_id = self.final_id
        else:
            raw = output.get("filters", dict(self.agent.filters))
            filters = self._apply_user_adjustments(raw)
            product_id = self.commit_id if not (self.overrides or self.removed_fields or self.base_filters) else None

        product = self._product(product_id)
        payload = {
            "session_id": self.session_id,
            "word_count": len(self.words),
            "filters": filters,
            "confidence": self._diagnostics.get("confidence", output.get("confidence", self.agent.last_confidence)),
            "search_count": max(1, self.tools.searches) if self.finished else self.tools.searches,
            "commit_id": None if (self.overrides or self.removed_fields or self.base_filters) else self.commit_id,
            "product_id": product_id,
            "product": product,
            "events": list(self.events),
            "finished": self.finished,
        }
        if self.finished:
            payload.update(
                {
                    "slots": dict(filters),
                    "corrections": self._diagnostics.get("corrections", []),
                    "chosen_id": product_id,
                    "action": self._diagnostics.get("action", "abstain"),
                    "result_state": self._diagnostics.get("result_state", "no_match"),
                    "unknown_brand": self._diagnostics.get("unknown_brand"),
                    "inferred_category": self._diagnostics.get("inferred_category"),
                    "fuzzy_corrections": self._diagnostics.get("fuzzy_corrections", {}),
                    "ambiguous_categories": self._diagnostics.get("ambiguous_categories", []),
                    "narrowing_counts": self._diagnostics.get("narrowing_counts", []),
                    "matched_fields": self._diagnostics.get("matched_fields", []),
                    "unmet_fields": self._diagnostics.get("unmet_fields", []),
                    "clarification": self._diagnostics.get("clarification"),
                    "query": self._diagnostics.get("query", ""),
                    "latency_ms": self._diagnostics.get("latency_ms", 1),
                    "searches": self._diagnostics.get("searches", 1),
                    "candidates_count": self._diagnostics.get("candidates_count", 0),
                    "alternatives": list(self._alternatives),
                    "candidates": [
                        *(
                            [{**product, "matched_fields": self._diagnostics.get("matched_fields", []), "unmet_fields": self._diagnostics.get("unmet_fields", [])}]
                            if product
                            else []
                        ),
                        *self._alternatives,
                    ],
                    "reasons": [
                        f"Parsed {sum(v is not None for v in filters.values())} of 5 slots",
                        f"Matched {self._diagnostics.get('candidates_count', 0)} catalogue styles",
                        f"Decision: {self._diagnostics.get('action', 'abstain')}",
                    ],
                }
            )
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
    base_filters: dict | None = None,
    mode: str = "final",
) -> dict:
    """Run the real streaming agent once and return its inspectable snapshots & trace."""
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
    if base_filters is not None and not isinstance(base_filters, dict):
        raise ValueError("Base filters must be an object.")

    session = DemoSession(overrides=overrides, removed_fields=removed_fields, base_filters=base_filters)
    words = request.split()
    if mode == "preview":
        for word in words:
            session.observe(word)
        final = session.finish()
        return {"steps": [final], "result": final}

    steps = [session.snapshot()]
    for word in words:
        steps.append(session.observe(word))
    final = session.finish()
    steps.append(final)
    return {"steps": steps, "result": final}
