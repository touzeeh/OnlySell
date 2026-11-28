from __future__ import annotations

import re
from pathlib import Path

from search import FILTER_FIELDS, load_catalogue


FILTER_KEYS = (*FILTER_FIELDS, "max_price")
STOPWORDS = {
    "a", "about", "also", "am", "an", "and", "any", "are", "as", "at", "be", "by",
    "can", "do", "for", "from", "get", "give", "have", "hey", "hi", "i", "if", "in",
    "is", "it", "me", "mere", "mujhe", "my", "na", "need", "of", "on", "only", "or",
    "please", "show", "some", "that", "the", "there", "this", "to", "want", "what", "with",
    "would", "you", "your", "hai", "kya", "chahiye", "milega", "dikhao", "bhaiya", "kya",
    "aapke", "paas", "ek", "mere", "liye", "brand", "size", "uk", "waist", "number",
    "under", "below", "less", "than", "within", "budget", "max", "maximum", "up", "upto",
    "rs", "rupees", "only", "and", "ha", "haan", "please", "thanks", "thank", "for", "my",
}

CATEGORY_ALIASES: dict[str, tuple[str, ...]] = {
    "backpacks": ("backpacks", "backpack", "rucksack", "rucksacks", "bag pack", "bag packs", "bagpack", "bagpacks"),
    "caps": ("caps", "cap"),
    "dresses": ("dresses", "dress", "gown", "gowns"),
    "headphones": ("headphones", "headphone", "headset", "headsets", "earphones"),
    "hoodies": ("hoodies", "hoodie", "hooded sweatshirt", "hooded sweatshirts", "sweatshirt", "sweatshirts"),
    "jackets": ("jackets", "jacket", "windcheater", "windcheaters"),
    "jeans": ("jeans", "jean", "denim", "denims", "pair of jeans"),
    "kurtas": ("kurtas", "kurta"),
    "running shoes": ("running shoes", "running shoe", "jogging shoes", "jogging shoe", "running sneakers", "running sneaker", "jogging sneakers", "jogging sneaker", "runners", "runner"),
    "sandals": ("sandals", "sandal", "slides", "slide", "floaters", "floater", "flip flops", "flip flop", "flipflops", "slippers", "slipper"),
    "shirts": ("shirts", "shirt", "button up shirt", "button-up shirt"),
    "sneakers": ("sneakers", "sneaker", "casual sneakers", "casual sneaker", "casual shoes", "casual shoe", "trainers", "trainer"),
    "t-shirts": ("t-shirts", "t-shirt", "t shirts", "t shirt", "tshirts", "tshirt", "tees", "tee"),
    "track pants": ("track pants", "track pant", "trackpants", "trackpant", "joggers", "jogger", "jogging pants", "jogging pant", "track bottoms"),
    "wallets": ("wallets", "wallet"),
    "watches": ("watches", "watch", "wrist watch", "wrist watches"),
}

COLOR_ALIASES: dict[str, str] = {
    "navy blue": "navy",
    "olive green": "olive",
    "gray": "grey",
    "grey": "grey",
    "black": "black",
    "kaala": "black",
    "kala": "black",
    "kaali": "black",
    "white": "white",
    "safed": "white",
    "blue": "blue",
    "neela": "blue",
    "neeli": "blue",
    "navy": "navy",
    "red": "red",
    "laal": "red",
    "maroon": "maroon",
    "olive": "olive",
    "green": "green",
    "hara": "green",
    "hari": "green",
    "pink": "pink",
    "gulabi": "pink",
    "brown": "brown",
    "bhura": "brown",
    "bhoora": "brown",
    "tan": "tan",
    "beige": "beige",
    "yellow": "yellow",
    "peela": "yellow",
    "gold": "gold",
    "golden": "gold",
    "silver": "silver",
}

SIZE_ALIASES: dict[str, str] = {
    "extra small": "XS", "x small": "XS", "x-small": "XS", "xsmall": "XS", "xs": "XS",
    "small": "S", "sm": "S", "s": "S",
    "medium": "M", "med": "M", "m": "M", "l": "L",
    "large": "L",
    "extra large": "XL", "x large": "XL", "x-large": "XL", "xlarge": "XL", "xl": "XL",
    "double xl": "XXL", "2xl": "XXL", "xxl": "XXL",
    "six": "6", "seven": "7", "eight": "8", "nine": "9", "ten": "10", "eleven": "11",
    "chhe": "6", "saat": "7", "aath": "8", "nau": "9", "das": "10", "gyarah": "11",
    "twenty eight": "28", "twenty-eight": "28", "thirty": "30", "thirty two": "32", "thirty-two": "32",
    "thirty four": "34", "thirty-four": "34", "thirty six": "36", "thirty-six": "36",
}

CORRECTION_RE = re.compile(
    r"\b(?:oops|sorry|actually|rather|wait|hold on|i mean|i meant|make that|make it|change that|no wait|no no|"
    r"nahi|matlab|or rather)\b|\bno\s*,",
    re.IGNORECASE,
)
LATE_RE = re.compile(
    r"\b(?:also|one more thing|one more|oh and|and make sure|make sure|ek aur baat|aur haan)\b",
    re.IGNORECASE,
)
TOKEN_RE = re.compile(r"[a-z]+|\d+(?:[.,]\d+)?", re.IGNORECASE)

NUMBER_WORDS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "chhe": 6,
    "saat": 7, "aath": 8, "nau": 9, "das": 10, "gyarah": 11, "barah": 12,
    "pandrah": 15, "satrah": 17, "bees": 20, "pachis": 25, "pachchis": 25,
}


def _phrase_pattern(phrase: str) -> re.Pattern[str]:
    return re.compile(rf"(?<![a-z0-9]){_phrase_body(phrase)}(?![a-z0-9])", re.IGNORECASE)


def _phrase_body(phrase: str) -> str:
    pieces = [re.escape(part) for part in re.split(r"[\s-]+", phrase.strip()) if part]
    return r"[\s\-]*".join(pieces)


def _mentions(text: str, aliases: dict[str, str]) -> list[tuple[int, int, str]]:
    found: list[tuple[int, int, str]] = []
    for alias, canonical in aliases.items():
        for match in _phrase_pattern(alias).finditer(text):
            found.append((match.start(), match.end(), canonical))
    found.sort(key=lambda item: (item[0], -(item[1] - item[0])))
    kept: list[tuple[int, int, str]] = []
    for mention in found:
        start, end, _ = mention
        overlapping = [i for i, prior in enumerate(kept) if start < prior[1] and prior[0] < end]
        if not overlapping:
            kept.append(mention)
            continue
        # Prefer the longest phrase for combinations such as "navy blue" and "olive green".
        prior_index = overlapping[0]
        prior = kept[prior_index]
        if (end - start) > (prior[1] - prior[0]):
            kept[prior_index] = mention
    return sorted(kept, key=lambda item: (item[1], item[0]))


def _last_mention(text: str, aliases: dict[str, str]) -> tuple[str | None, int | None]:
    matches = _mentions(text, aliases)
    if not matches:
        return None, None
    _, end, value = matches[-1]
    return value, end


def _number_at(text: str) -> tuple[int | None, int]:
    """Read an English/Hindi numeric amount at the beginning of text."""
    source = text.lstrip(" \t\r\n:,.₹")
    prefix_removed = len(text) - len(source)
    source = re.sub(r"^(?:rs\.?|rupees?)\s*", "", source, flags=re.IGNORECASE)
    prefix_removed += len(text) - prefix_removed - len(source)

    numeric = re.match(r"(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|hundred)?", source, re.IGNORECASE)
    if numeric:
        raw = numeric.group(1).replace(",", "")
        try:
            value = float(raw)
        except ValueError:
            return None, 0
        unit = (numeric.group(2) or "").lower()
        if unit in {"k", "thousand"}:
            value *= 1000
        elif unit == "hundred":
            value *= 100
        return int(round(value)), prefix_removed + numeric.end()

    tokens = list(TOKEN_RE.finditer(source.lower()))
    if not tokens:
        return None, 0
    total = 0
    current = 0
    saw_number = False
    end = 0
    half_thousand = False
    for token_match in tokens[:9]:
        if end and "." in source[end:token_match.start()]:
            break
        token = token_match.group(0)
        if token == "and":
            end = token_match.end()
            continue
        if token == "saadhe":
            half_thousand = True
            saw_number = True
            end = token_match.end()
            continue
        if token == "dhai":
            current = 2
            half_thousand = True
            saw_number = True
            end = token_match.end()
            continue
        if token in NUMBER_WORDS:
            current += NUMBER_WORDS[token]
            saw_number = True
            end = token_match.end()
        elif token in {"hundred", "sau"}:
            current = max(1, current) * 100
            saw_number = True
            end = token_match.end()
        elif token in {"thousand", "hazaar", "hazar"}:
            unit = 1000
            amount = current or 1
            total += amount * unit
            current = 0
            if half_thousand:
                total += 500
                half_thousand = False
            saw_number = True
            end = token_match.end()
        elif token == "lakh":
            total += (current or 1) * 100000
            current = 0
            saw_number = True
            end = token_match.end()
        else:
            break
    if not saw_number:
        return None, 0
    value = total + current
    if half_thousand and not total:
        value = current * 1000 + 500
    return int(value), prefix_removed + end


def _budget_value(text: str) -> tuple[int | None, int | None]:
    matches: list[tuple[int, int]] = []
    cue = re.compile(
        r"(?:\bnot\s+more\s+than\b|\bno\s+more\s+than\b|\bless\s+than\b|\bup\s+to\b|\bupto\b|"
        r"\bunder\b|\bbelow\b|\bwithin\b|\bmaximum\b|\bmax\b|\bbudget\b|\brupees?\b|\brs\.?\b|₹)",
        re.IGNORECASE,
    )
    for match in cue.finditer(text):
        value, consumed = _number_at(text[match.end():])
        if value is not None:
            matches.append((match.end() + consumed, value))

    # Hindi price phrases often place the limit word after the amount.
    suffix = re.compile(r"\b(?:se\s+kam|tak|ke\s+andar)\b", re.IGNORECASE)
    for ending in suffix.finditer(text):
        start_floor = max(0, ending.start() - 48)
        prefix = text[start_floor:ending.start()]
        words = list(TOKEN_RE.finditer(prefix))
        suffix_candidates: list[tuple[int, int, int]] = []
        for token in words[-5:]:
            value, consumed = _number_at(prefix[token.start():])
            if value is not None and consumed > 0:
                absolute_end = start_floor + token.start() + consumed
                if absolute_end <= ending.start() + 1:
                    suffix_candidates.append((absolute_end, token.start(), value))
        if suffix_candidates:
            latest_end = max(candidate[0] for candidate in suffix_candidates)
            earliest_start = min(candidate[1] for candidate in suffix_candidates if candidate[0] == latest_end)
            value = next(candidate[2] for candidate in suffix_candidates
                         if candidate[0] == latest_end and candidate[1] == earliest_start)
            matches.append((ending.end(), value))

    if not matches:
        return None, None
    end, value = max(matches, key=lambda item: item[0])
    return value, end


def _size_value(text: str, allowed_sizes: set[str]) -> tuple[str | None, int | None]:
    aliases = {alias: value for alias, value in SIZE_ALIASES.items() if value in allowed_sizes}
    # Single-letter sizes are parsed separately so a contraction such as "I'm"
    # cannot accidentally become size M.
    letter_aliases = {
        alias: value for alias, value in aliases.items()
        if not value.isdigit() and len(alias) > 1
    }
    mentions: list[tuple[int, int, str]] = _mentions(text, letter_aliases)

    for alias, canonical in aliases.items():
        if len(alias) != 1 or canonical.isdigit():
            continue
        pattern = re.compile(rf"(?<![a-z0-9']){re.escape(alias)}(?![a-z0-9'])", re.IGNORECASE)
        mentions.extend((match.start(), match.end(), canonical) for match in pattern.finditer(text))

    number_aliases = {
        **{str(value): str(value) for value in allowed_sizes if value.isdigit()},
        **{word: value for word, value in SIZE_ALIASES.items() if value.isdigit() and value in allowed_sizes},
    }
    aliases_by_body = sorted(
        ((_phrase_body(alias), canonical) for alias, canonical in number_aliases.items()),
        key=lambda item: len(item[0]),
        reverse=True,
    )
    value_pattern = "|".join(f"(?:{pattern})" for pattern, _ in aliases_by_body)
    canonical_by_normalized = {
        re.sub(r"[\s\-]+", " ", alias.lower()).strip(): canonical
        for alias, canonical in number_aliases.items()
    }
    if value_pattern:
        cue_patterns = (
            re.compile(rf"\b(?:size|uk|waist|number)\s*(?:no\.?\s*)?(?P<size>{value_pattern})(?![a-z0-9])", re.IGNORECASE),
            re.compile(rf"(?<![a-z0-9])(?P<size>{value_pattern})\s*(?:uk|waist)\b", re.IGNORECASE),
        )
        for pattern in cue_patterns:
            for match in pattern.finditer(text):
                raw = re.sub(r"[\s\-]+", " ", match.group("size").lower()).strip()
                canonical = canonical_by_normalized.get(raw)
                if canonical:
                    mentions.append((match.start("size"), match.end("size"), canonical))

    # Size words after "number" also occur in Hindi-English requests ("das number").
    for match in re.finditer(r"\b([a-z]+)\s+number\b", text, re.IGNORECASE):
        alias = match.group(1).lower()
        canonical = SIZE_ALIASES.get(alias)
        if canonical in allowed_sizes:
            mentions.append((match.start(1), match.end(1), canonical))

    # A bare number can replace a previously stated numeric size after an
    # explicit correction: "size eight, actually six".
    numeric_words = {
        alias: value for alias, value in aliases.items() if value.isdigit()
    }
    if numeric_words and mentions:
        for correction in CORRECTION_RE.finditer(text):
            if not any(end <= correction.start() for _, end, _ in mentions):
                continue
            tail_start = correction.end()
            lead = re.match(r"[\s,:-]*(?:to\s+)?", text[tail_start:], re.IGNORECASE)
            value_start = tail_start + (lead.end() if lead else 0)
            for alias, canonical in sorted(numeric_words.items(), key=lambda item: len(item[0]), reverse=True):
                match = _phrase_pattern(alias).match(text, value_start)
                if not match:
                    continue
                following = text[match.end():]
                if re.match(r"\s*(?:hundred|thousand|hazaar|hazar|sau|k)\b", following, re.IGNORECASE):
                    continue
                mentions.append((match.start(), match.end(), canonical))
                break

    if not mentions:
        return None, None
    mentions.sort(key=lambda item: (item[1], item[0]))
    return mentions[-1][2], mentions[-1][1]


class Agent:
    """Conservative anticipatory search over the official Rezolve starter catalogue."""

    def __init__(self, tools):
        self.tools = tools
        self.catalogue = load_catalogue()
        self.brands = {row["brand"] for row in self.catalogue if row.get("brand")}
        self.allowed_sizes = {row["size"] for row in self.catalogue if row.get("size")}
        self.category_aliases = {
            alias: category
            for category, aliases in CATEGORY_ALIASES.items()
            for alias in aliases
        }
        self.brand_aliases = {brand: brand for brand in self.brands}
        self.colour_aliases = dict(COLOR_ALIASES)
        self.colour_aliases.update({colour.lower(): colour.lower() for colour in {row["colour"] for row in self.catalogue if row.get("colour")}})

    def start(self, request_id):
        self.request_id = request_id
        self.words: list[str] = []
        self.filters = {key: None for key in FILTER_KEYS}
        self.filter_ends: dict[str, int | None] = {key: None for key in FILTER_KEYS}
        self.last_filter_signature: tuple | None = None
        self.last_filter_change_word = 0
        self.early_attempted = False
        self.last_early_attempt_signature: tuple | None = None
        self.pending_correction_at: int | None = None
        self.pending_late_at: int | None = None
        self.cached_signature: tuple | None = None
        self.cached_hits: list[dict] = []
        self.last_confidence = 0.0

    def _parse(self) -> tuple[dict, dict, str, int | None]:
        text = " ".join(self.words)
        category, category_end = _last_mention(text, self.category_aliases)
        colour, colour_end = _last_mention(text, self.colour_aliases)
        brand, brand_end = _last_mention(text, self.brand_aliases)
        size, size_end = _size_value(text, self.allowed_sizes)
        max_price, budget_end = _budget_value(text)

        values = {
            "category": category,
            "colour": colour,
            "size": size,
            "brand": brand,
            "max_price": max_price,
        }
        ends = {
            "category": category_end,
            "colour": colour_end,
            "size": size_end,
            "brand": brand_end,
            "max_price": budget_end,
        }
        counts = sum(value is not None for value in values.values())
        confidence = counts / len(FILTER_KEYS)
        if category is not None:
            confidence += 0.03
        if brand is not None:
            confidence += 0.03
        if size is not None:
            confidence += 0.02
        confidence = min(1.0, confidence)

        query_parts = [text]
        query_parts.extend(str(value) for value in values.values() if value is not None)
        query = " ".join(query_parts)
        correction = None
        for match in CORRECTION_RE.finditer(text):
            correction = match.end()
        late = None
        for match in LATE_RE.finditer(text):
            late = match.end()
        markers = [position for position in (correction, late) if position is not None]
        return values, ends, query, max(markers) if markers else None

    def _active_filters(self, values: dict) -> dict:
        return {key: value for key, value in values.items() if value is not None}

    def _stable_signature(self, filters: dict) -> tuple:
        return tuple((key, filters.get(key)) for key in FILTER_KEYS)

    def _search(self, query: str, filters: dict, k: int = 10) -> list[dict]:
        return self.tools.search(query=query, filters=filters, k=k)

    def _try_early_commit(self, values: dict, ends: dict, query: str, marker_at: int | None):
        if self.early_attempted:
            return None
        if any(values.get(key) is None for key in FILTER_KEYS):
            return None
        word_count = len(self.words)
        if word_count - self.last_filter_change_word < 2:
            return None
        if marker_at is not None:
            # A correction or a late-constraint lead-in is not resolved until a filter value follows it.
            if not any(end is not None and end > marker_at for end in ends.values()):
                return None
        if word_count < 9:
            return None

        active = self._active_filters(values)
        signature = self._stable_signature(values)
        if signature == self.last_early_attempt_signature:
            return None
        self.last_early_attempt_signature = signature
        hits = self._search(query, active, k=2)
        self.cached_signature = signature
        self.cached_hits = hits
        if len(hits) == 1:
            self.early_attempted = True
            return {"commit": hits[0]["product_id"]}
        return None

    def observe(self, word):
        self.words.append(str(word))
        values, ends, query, marker_at = self._parse()
        signature = self._stable_signature(values)
        if signature != self.last_filter_signature:
            self.last_filter_signature = signature
            self.last_filter_change_word = len(self.words)
        self.filters = values
        self.filter_ends = ends
        self.last_confidence = sum(v is not None for v in values.values()) / len(FILTER_KEYS)

        output = {"filters": dict(values), "confidence": self.last_confidence}
        early = self._try_early_commit(values, ends, query, marker_at)
        if early:
            output.update(early)
        return output

    def _final_search(self, values: dict, query: str) -> list[dict]:
        signature = self._stable_signature(values)
        if signature == self.cached_signature and len(self.cached_hits) == 1:
            return self.cached_hits

        active = self._active_filters(values)
        hits = self._search(query, active, k=20)
        if hits:
            return hits

        # If a phrase was ambiguous, relax the least reliable parsed fields first.
        for field in ("size", "max_price", "brand", "colour", "category"):
            if field not in active:
                continue
            relaxed = dict(active)
            relaxed.pop(field, None)
            hits = self._search(query, relaxed, k=20)
            if hits:
                return hits
        return self._search(query, {}, k=20)

    def finish(self):
        values, _, query, _ = self._parse()
        hits = self._final_search(values, query)
        return hits[0]["product_id"] if hits else None
