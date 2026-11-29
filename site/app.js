"use strict";

/**
 * OnlySell Storefront & Anticipatory Shopping Agent Console
 * Implements live keystroke parsing (120ms debounce + AbortController),
 * inline slot token highlighting, ghost autocomplete, narrowing funnel,
 * 9-state result machine, 5-step trace, jury JSON inspector, and dev state switcher.
 */

const PAGE_SIZE = 20;
const STORAGE_BAG_KEY = "onlysell-demo-bag";
const STORAGE_BANNER_KEY = "onlysell-banner-dismissed";
const STORAGE_DEV_DETAILS_KEY = "onlysell-agent-details-open";

const EXAMPLE_REQUESTS = [
  "looking for Pacevo trackpants XXL up to 2,500, and in navy blue if you have it",
  "show me olive Urbanyx slides size 6 under 800",
  "maroon Tanaro kurta size XS max 1,500",
  "Sonquil blue headphones under 7,500",
];

const COLOR_SWATCHES = {
  beige: "#c9b89e",
  black: "#303236",
  blue: "#416f9f",
  brown: "#75513e",
  gold: "#c5a13d",
  green: "#477b5f",
  grey: "#87908f",
  maroon: "#743f52",
  navy: "#273c5e",
  olive: "#68734a",
  pink: "#d58ca0",
  red: "#bf493c",
  silver: "#a9afb5",
  tan: "#b48a61",
  white: "#f7f5ef",
  yellow: "#d7b83e",
};

const CATEGORY_PHOTOS = {
  backpacks: ["/images/products/backpacks"],
  caps: ["/images/products/caps"],
  dresses: ["/images/products/dresses"],
  headphones: ["/images/products/headphones"],
  hoodies: ["/images/products/hoodies"],
  jackets: ["/images/products/jackets"],
  jeans: ["/images/products/jeans"],
  kurtas: ["/images/products/kurtas"],
  "running shoes": ["/images/products/running-shoes", "/images/products/running-shoes-2"],
  sandals: ["/images/products/sandals", "/images/products/sandals-2"],
  shirts: ["/images/products/shirts"],
  sneakers: ["/images/products/sneakers"],
  "t-shirts": ["/images/products/t-shirts"],
  "track pants": ["/images/products/track-pants"],
  wallets: ["/images/products/wallets"],
  watches: ["/images/products/watches"],
};

const FILTER_FIELDS = [
  ["category", "Category"],
  ["colour", "Colour"],
  ["size", "Size"],
  ["brand", "Brand"],
  ["max_price", "Budget"],
];

// Local predictive token tables matching backend parser for instant keystroke feedback
const LOCAL_CATEGORY_ALIASES = {
  "track pants": "track pants",
  trackpants: "track pants",
  trackpant: "track pants",
  trackpnts: "track pants",
  joggers: "track pants",
  jogger: "track pants",
  "running shoes": "running shoes",
  runners: "running shoes",
  "jogging shoes": "running shoes",
  sneakers: "sneakers",
  sneaker: "sneakers",
  sandals: "sandals",
  sandal: "sandals",
  slides: "sandals",
  slide: "sandals",
  floaters: "sandals",
  "t-shirts": "t-shirts",
  "t-shirt": "t-shirts",
  tshirt: "t-shirts",
  tshirts: "t-shirts",
  tee: "t-shirts",
  tees: "t-shirts",
  shirts: "shirts",
  shirt: "shirts",
  jeans: "jeans",
  denim: "jeans",
  dresses: "dresses",
  dress: "dresses",
  kurtas: "kurtas",
  kurta: "kurtas",
  hoodies: "hoodies",
  hoodie: "hoodies",
  sweatshirt: "hoodies",
  jackets: "jackets",
  jacket: "jackets",
  windcheater: "jackets",
  backpacks: "backpacks",
  backpack: "backpacks",
  caps: "caps",
  cap: "caps",
  headphones: "headphones",
  headphone: "headphones",
  earphones: "headphones",
  watches: "watches",
  watch: "watches",
  wallets: "wallets",
  wallet: "wallets",
};

const LOCAL_COLOUR_ALIASES = {
  "navy blue": "navy",
  "olive green": "olive",
  gray: "grey",
  kaala: "black",
  kala: "black",
  safed: "white",
  neela: "blue",
  laal: "red",
  hara: "green",
  gulabi: "pink",
  bhura: "brown",
  peela: "yellow",
  golden: "gold",
};

const LOCAL_EXTERNAL_BRANDS = new Set([
  "nike", "adidas", "puma", "reebok", "jordan", "zara", "uniqlo", "levis",
  "converse", "vans", "asics", "skechers", "sony", "bose", "apple", "samsung",
  "jbl", "gucci", "prada", "bata", "woodland", "casio", "timex", "fossil", "titan",
]);

const LOCAL_AMBIGUOUS_WORDS = new Set(["shoes", "shoe", "footwear", "gym", "workout", "office", "wedding", "travel", "tops", "pants"]);

const INFO_CONTENT = {
  contact: {
    eyebrow: "Get in touch",
    title: "Contact OnlySell",
    html: `
      <p>OnlySell is an open-source anticipatory shopping demonstration built by <strong>touzeeh</strong> for AgentX Track 1.</p>
      <p>For questions, bug reports, or evaluation inquiries, please open an issue on <a href="https://github.com/touzeeh/OnlySell/issues" target="_blank" rel="noopener noreferrer">GitHub (touzeeh/OnlySell)</a> or email <a href="mailto:touzeeh@engineer.com">touzeeh@engineer.com</a>.</p>
    `,
  },
  privacy: {
    eyebrow: "Data handling",
    title: "Privacy notice",
    html: `
      <p>Your shopping bag, dismissed banner state, and Agent details toggle are stored locally in your browser.</p>
      <p>Catalogue filtering runs in your browser. Submitting a request sends text to <code>/api/anticipate</code> solely to match catalogue products without user accounts or tracking cookies.</p>
    `,
  },
  terms: {
    eyebrow: "Demo terms",
    title: "Terms of demo use",
    html: `
      <p>OnlySell is a non-commercial research storefront displaying a synthetic 416-style product catalogue.</p>
      <p>No items are sold, shipped, or charged, and checkout displays a preview notice without collecting payment details.</p>
    `,
  },
};

// Mock states for Dev/Jury "State switcher" preview (Section OUTPUT)
const MOCK_STATES = {
  idle: { uiState: "idle", text: "", slots: {}, narrowing_counts: [416] },
  typing: {
    uiState: "typing",
    text: "navy pacevo",
    slots: { colour: "navy", brand: "Pacevo" },
    confidence: 0.62,
    narrowing_counts: [416, 48, 6],
    chosen_id: "P0879",
    product: { product_id: "P0879", title: "Pacevo Lightweight Track Pants, Navy", brand: "Pacevo", category: "track pants", colour: "navy", size: "XXL", price: 1349, description: "Breathable tapered track pants in navy." },
    alternatives: [],
  },
  understanding: {
    uiState: "understanding",
    text: "looking for Pacevo trackpants XXL up to 2,500",
    slots: { brand: "Pacevo", category: "track pants", size: "XXL", max_price: 2500 },
    narrowing_counts: [416, 22, 4],
  },
  searching: {
    uiState: "searching",
    text: "looking for Pacevo trackpants XXL up to 2,500",
    slots: { brand: "Pacevo", category: "track pants", size: "XXL", max_price: 2500 },
    narrowing_counts: [416, 22, 4, 1],
  },
  confident_match: {
    uiState: "confident_match",
    action: "commit",
    text: "looking for Pacevo trackpants XXL up to 2,500, and in navy blue if you have it",
    slots: { category: "track pants", colour: "navy", size: "XXL", brand: "Pacevo", max_price: 2500 },
    confidence: 0.99,
    narrowing_counts: [416, 22, 6, 1, 1, 1],
    matched_fields: ["category", "colour", "size", "brand", "max_price"],
    unmet_fields: [],
    chosen_id: "P0879",
    latency_ms: 11,
    searches: 1,
    query: "Pacevo track pants navy XXL 2500",
    product: { product_id: "P0879", title: "Pacevo Lightweight Track Pants, Navy", brand: "Pacevo", category: "track pants", colour: "navy", size: "XXL", price: 1349, description: "Lightweight tapered track pants in navy." },
    alternatives: [
      { product_id: "P0811", title: "Strydo Lightweight Track Pants, Navy", brand: "Strydo", category: "track pants", colour: "navy", size: "XXL", price: 1499, match_note: "Different brand (Strydo)" },
      { product_id: "P0869", title: "Pacevo Lightweight Track Pants, Black", brand: "Pacevo", category: "track pants", colour: "black", size: "XXL", price: 1349, match_note: "In black instead" },
      { product_id: "P0874", title: "Pacevo Lightweight Track Pants, Grey", brand: "Pacevo", category: "track pants", colour: "grey", size: "XXL", price: 1349, match_note: "In grey instead" },
    ],
  },
  close_match: {
    uiState: "close_match",
    action: "commit",
    text: "Sonquil headphones under ₹500",
    slots: { category: "headphones", brand: "Sonquil", max_price: 500 },
    confidence: 0.48,
    narrowing_counts: [416, 38, 12, 0],
    matched_fields: ["category", "brand"],
    unmet_fields: ["max_price"],
    chosen_id: "P0980",
    latency_ms: 9,
    searches: 1,
    query: "Sonquil headphones 500",
    product: { product_id: "P0980", title: "Sonquil Wireless On-Ear Headphones, Black", brand: "Sonquil", category: "headphones", colour: "black", size: "", price: 749, description: "Compact wireless on-ear headphones." },
    alternatives: [
      { product_id: "P0981", title: "Sonquil Wireless On-Ear Headphones, Blue", brand: "Sonquil", category: "headphones", colour: "blue", size: "", price: 749, match_note: "₹249 over budget" },
      { product_id: "P0985", title: "Sonquil Studio Over-Ear Headphones, Black", brand: "Sonquil", category: "headphones", colour: "black", size: "", price: 4899, match_note: "₹4,399 over budget" },
    ],
  },
  needs_clarification: {
    uiState: "needs_clarification",
    action: "clarify",
    text: "black shoes size 9",
    slots: { colour: "black", size: "9" },
    confidence: 0.42,
    narrowing_counts: [416, 101, 13],
    matched_fields: ["colour", "size"],
    unmet_fields: ["category"],
    chosen_id: null,
    latency_ms: 8,
    searches: 1,
    clarification: {
      field: "category",
      question: "Multiple categories fit that note — which one did you mean?",
      options: ["running shoes", "sneakers", "sandals"],
    },
    alternatives: [
      { product_id: "P0063", title: "Pacevo Strata Running Shoes, Black", brand: "Pacevo", category: "running shoes", colour: "black", size: "9", price: 3299, match_note: "Category: running shoes" },
      { product_id: "P0113", title: "Loomsy Canvas 5 Sneakers, Black", brand: "Loomsy", category: "sneakers", colour: "black", size: "9", price: 2499, match_note: "Category: sneakers" },
      { product_id: "P0170", title: "Urbanyx Strap Sandals, Black", brand: "Urbanyx", category: "sandals", colour: "black", size: "9", price: 899, match_note: "Category: sandals" },
    ],
  },
  no_match: {
    uiState: "no_match",
    action: "abstain",
    text: "nike air jordan",
    slots: {},
    unknown_brand: "Nike Air Jordan",
    inferred_category: "sneakers",
    confidence: 0.08,
    narrowing_counts: [416],
    chosen_id: null,
    latency_ms: 6,
    searches: 1,
    alternatives: [
      { product_id: "P0108", title: "Loomsy Court Sneakers, White", brand: "Loomsy", category: "sneakers", colour: "white", size: "9", price: 2599, match_note: "Same category · similar price" },
      { product_id: "P0111", title: "Loomsy Classic 3 Sneakers, Navy", brand: "Loomsy", category: "sneakers", colour: "navy", size: "8", price: 2799, match_note: "Same category · similar price" },
      { product_id: "P0114", title: "Strydo Street Sneakers, Black", brand: "Strydo", category: "sneakers", colour: "black", size: "9", price: 2999, match_note: "Same category · similar price" },
    ],
  },
  error: {
    uiState: "error",
    text: "navy jacket under 4000",
    errorMessage: "Could not reach the matching service right now. Your note is preserved — click Retry.",
    slots: { colour: "navy", category: "jackets", max_price: 4000 },
  },
};

const state = {
  products: [],
  styles: [],
  stylesById: new Map(),
  productById: new Map(),
  categories: [],
  brands: [],
  colours: [],
  sizes: [],
  minPrice: 350,
  maxPrice: 8899,
  filters: {
    category: "",
    brand: "",
    colour: "",
    size: "",
    query: "",
    maxPrice: 8899,
    sort: "catalogue",
  },
  visibleCount: PAGE_SIZE,
  selectedCardSize: new Map(),
  inlineSizeOpenId: null,
  cart: [],
  toastTimer: null,
  exampleIndex: 0,
  lastDialogTrigger: null,
  sessionStats: {
    searches: 0,
    lastTimeMs: null,
    wrongPicks: 0,
    abstained: 0,
  },
  agent: {
    uiState: "idle", // idle | typing | understanding | searching | confident_match | close_match | needs_clarification | no_match | error
    running: false,
    requestSeq: 0,
    inputFocused: false,
    activeBaseFilters: null,
    typingSimTimer: null,
    debounceTimer: null,
    abortController: null,
    filters: {},
    unknownBrand: null,
    fuzzyCorrections: {},
    overrides: {},
    removedFields: [],
    editingField: null,
    ghostSuffix: "",
    lastPayload: null,
    firstTraceOpened: false,
    traceTimerIds: [],
    lastNarrowingCount: 416,
    feedbackVote: null,
  },
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);

const comparable = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");

const escapeHTML = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
  );

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function photoBaseForProduct(category, seed = "") {
  const key = comparable(category);
  const options = CATEGORY_PHOTOS[key] || ["/images/products/t-shirts"];
  if (options.length === 1) return options[0];
  let hash = 0;
  const s = String(seed || "");
  for (let i = 0; i < s.length; i += 1) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  return options[hash % options.length];
}

function productPictureHTML(product, { eager = false, width = 480, height = 600, className = "" } = {}) {
  const base = photoBaseForProduct(product.category, product.product_id || product.id || product.title);
  const alt = `${product.title} — ${product.brand} ${product.category} in ${product.colour}`;
  const loadAttr = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  const cls = className ? ` class="${escapeHTML(className)}"` : "";
  return `<picture>
    <source srcset="${base}.avif" type="image/avif" />
    <img${cls} src="${base}.webp" alt="${escapeHTML(alt)}" width="${width}" height="${height}" ${loadAttr} decoding="async" />
  </picture>`;
}

function compareSizes(a, b) {
  const ranks = { "": 0, xxs: 1, xs: 2, s: 3, m: 4, l: 5, xl: 6, xxl: 7, xxxl: 8 };
  const x = String(a ?? "").toLowerCase();
  const y = String(b ?? "").toLowerCase();
  if (ranks[x] !== undefined || ranks[y] !== undefined) {
    return (ranks[x] ?? 20) - (ranks[y] ?? 20) || x.localeCompare(y, undefined, { numeric: true });
  }
  return x.localeCompare(y, undefined, { numeric: true });
}

function groupStyles(products) {
  const groups = new Map();
  products.forEach((product) => {
    const key = JSON.stringify([product.title, product.brand, product.category, product.colour, product.price, product.description]);
    let group = groups.get(key);
    if (!group) {
      group = {
        id: product.product_id,
        product_id: product.product_id,
        title: product.title,
        brand: product.brand,
        category: product.category,
        colour: product.colour,
        price: Number(product.price),
        description: product.description,
        variants: [],
      };
      groups.set(key, group);
    }
    group.variants.push(product);
  });

  const queuesMap = new Map();
  [...groups.values()].forEach((s) => {
    if (!queuesMap.has(s.category)) queuesMap.set(s.category, []);
    queuesMap.get(s.category).push(s);
  });
  const queues = [...queuesMap.values()];
  const styles = [];
  while (queues.some((q) => q.length)) {
    queues.forEach((q) => {
      if (q.length) styles.push(q.shift());
    });
  }
  styles.forEach((s) => s.variants.sort((a, b) => compareSizes(a.size, b.size) || a.product_id.localeCompare(b.product_id)));
  return styles;
}

/* --------------------------------------------------------------------------
 * Local Predictive Parser: Token Highlighting, Ghost Autocomplete & Narrowing
 * -------------------------------------------------------------------------- */

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function analyzeTokensLocally(text) {
  const slots = { category: null, colour: null, size: null, brand: null, max_price: null };
  let unknownBrand = null;
  const spans = []; // { start, end, type, label }
  const lower = text.toLowerCase();

  // Multi-word colour phrases
  for (const [phrase, canon] of Object.entries(LOCAL_COLOUR_ALIASES)) {
    if (!phrase.includes(" ")) continue;
    const re = new RegExp(`\\b${phrase}\\b`, "gi");
    let m;
    while ((m = re.exec(text)) !== null) {
      slots.colour = canon;
      spans.push({ start: m.index, end: m.index + m[0].length, type: "colour", label: canon });
    }
  }

  // Multi-word categories
  for (const phrase of ["running shoes", "jogging shoes", "track pants"]) {
    const re = new RegExp(`\\b${phrase}\\b`, "gi");
    let m;
    while ((m = re.exec(text)) !== null) {
      slots.category = LOCAL_CATEGORY_ALIASES[phrase];
      spans.push({ start: m.index, end: m.index + m[0].length, type: "category", label: slots.category });
    }
  }

  // Budget cues e.g. under 2,500 / up to ₹2500 / max 1.5k
  const budgetRe = /(?:under|below|less than|within|up to|upto|max|budget|rs\.?|₹)\s*₹?\s*([\d,]+(?:\.\d+)?)\s*(k)?/gi;
  let bm;
  while ((bm = budgetRe.exec(text)) !== null) {
    let val = parseFloat(bm[1].replace(/,/g, ""));
    if (bm[2]) val *= 1000;
    if (!Number.isNaN(val) && val > 0) {
      slots.max_price = Math.round(val);
      spans.push({ start: bm.index, end: bm.index + bm[0].length, type: "budget", label: slots.max_price });
    }
  }

  // Token-by-token matching
  const wordRe = /[a-z0-9&'₹]+/gi;
  const brandLowerMap = new Map(state.brands.map((b) => [b.toLowerCase(), b]));
  const colourSet = new Set(state.colours.map((c) => c.toLowerCase()));
  const sizeMap = new Map(state.sizes.map((s) => [s.toLowerCase(), s]));

  let wm;
  while ((wm = wordRe.exec(text)) !== null) {
    const start = wm.index;
    const end = start + wm[0].length;
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    const raw = wm[0];
    const tok = raw.toLowerCase();

    if (LOCAL_EXTERNAL_BRANDS.has(tok)) {
      unknownBrand = raw.charAt(0).toUpperCase() + raw.slice(1);
      spans.push({ start, end, type: "unknown", label: unknownBrand });
      continue;
    }
    if (brandLowerMap.has(tok)) {
      slots.brand = brandLowerMap.get(tok);
      spans.push({ start, end, type: "brand", label: slots.brand });
      continue;
    }
    if (LOCAL_CATEGORY_ALIASES[tok]) {
      slots.category = LOCAL_CATEGORY_ALIASES[tok];
      spans.push({ start, end, type: "category", label: slots.category });
      continue;
    }
    if (colourSet.has(tok) || LOCAL_COLOUR_ALIASES[tok]) {
      slots.colour = LOCAL_COLOUR_ALIASES[tok] || tok;
      spans.push({ start, end, type: "colour", label: slots.colour });
      continue;
    }
    if (sizeMap.has(tok) && (tok.length > 1 || /\b(xs|s|m|l|xl|xxl)\b/i.test(raw))) {
      slots.size = sizeMap.get(tok);
      spans.push({ start, end, type: "size", label: slots.size });
      continue;
    }
    // Fuzzy typo detection (<=2 edits) on brand / category
    if (tok.length >= 4 && !LOCAL_AMBIGUOUS_WORDS.has(tok)) {
      for (const [bLow, bName] of brandLowerMap.entries()) {
        if (Math.abs(bLow.length - tok.length) <= 2 && levenshtein(tok, bLow) <= 2) {
          slots.brand = bName;
          spans.push({ start, end, type: "brand", label: bName });
          break;
        }
      }
      if (!spans.some((s) => s.start === start)) {
        for (const [cAlias, cCanon] of Object.entries(LOCAL_CATEGORY_ALIASES)) {
          if (!cAlias.includes(" ") && Math.abs(cAlias.length - tok.length) <= 2 && levenshtein(tok, cAlias) <= 2) {
            slots.category = cCanon;
            spans.push({ start, end, type: "category", label: cCanon });
            break;
          }
        }
      }
    }
  }

  spans.sort((a, b) => a.start - b.start);
  return { slots, spans, unknownBrand };
}

function renderTokenHighlights(text, spans) {
  const backdrop = $("#token-backdrop");
  if (!backdrop) return;
  if (!text) {
    backdrop.innerHTML = "";
    return;
  }
  let html = "";
  let cursor = 0;
  spans.forEach((sp) => {
    if (sp.start < cursor) return;
    if (sp.start > cursor) html += escapeHTML(text.slice(cursor, sp.start));
    const cls = sp.type === "unknown" ? "tok-unknown" : `tok-${sp.type}`;
    html += `<mark class="${cls}">${escapeHTML(text.slice(sp.start, sp.end))}</mark>`;
    cursor = sp.end;
  });
  if (cursor < text.length) html += escapeHTML(text.slice(cursor));
  backdrop.innerHTML = html + "\n";
  backdrop.scrollTop = $("#request-input").scrollTop;
}

function computeGhostAndPredictions(text, slots, unknownBrand) {
  const trimmed = text.trim();
  const ghostEl = $("#ghost-overlay");
  const ghostHint = $("#ghost-hint");
  const predStrip = $("#prediction-strip");
  const predChips = $("#prediction-chips");

  if (!trimmed || unknownBrand || state.agent.running || trimmed.length < 3) {
    state.agent.ghostSuffix = "";
    if (ghostEl) ghostEl.innerHTML = "";
    if (ghostHint) ghostHint.hidden = true;
    if (predStrip) predStrip.hidden = true;
    return;
  }

  // Find matching styles in memory for smart ghost completions
  const matching = state.styles.filter((s) => {
    if (slots.category && comparable(s.category) !== comparable(slots.category)) return false;
    if (slots.brand && comparable(s.brand) !== comparable(slots.brand)) return false;
    if (slots.colour && comparable(s.colour) !== comparable(slots.colour)) return false;
    if (slots.max_price && s.price > slots.max_price) return false;
    if (slots.size && !s.variants.some((v) => comparable(v.size) === comparable(slots.size))) return false;
    return true;
  });

  const filledCount = Object.values(slots).filter((v) => v !== null).length;
  let ghost = "";
  const predictions = [];

  if (filledCount >= 1 && filledCount < 4 && matching.length > 0) {
    const sample = matching[0];
    const parts = [];
    if (!slots.category) parts.push(sample.category);
    if (!slots.size && sample.variants[0]?.size) parts.push(`size ${sample.variants[0].size}`);
    if (!slots.max_price) parts.push(`under ₹${Math.ceil((sample.price + 250) / 500) * 500}`);
    if (parts.length) {
      const sep = /\s$/.test(text) ? "" : " ";
      ghost = sep + parts.slice(0, 2).join(", ");
    }

    // Build 2-3 "Did you mean…" options from top distinct matching facets
    const seenPred = new Set();
    for (const item of matching.slice(0, 12)) {
      const addPart = !slots.category
        ? item.category
        : !slots.colour
        ? `in ${item.colour}`
        : !slots.brand
        ? `by ${item.brand}`
        : !slots.size && item.variants[0]?.size
        ? `size ${item.variants[0].size}`
        : `under ₹${Math.ceil((item.price + 200) / 500) * 500}`;
      if (!seenPred.has(addPart)) {
        seenPred.add(addPart);
        predictions.push(addPart);
      }
      if (predictions.length >= 3) break;
    }
  }

  state.agent.ghostSuffix = ghost;
  if (ghostEl) {
    ghostEl.innerHTML = ghost
      ? `<span class="ghost-prefix">${escapeHTML(text)}</span><span class="ghost-suggestion">${escapeHTML(ghost)}</span>`
      : "";
    ghostEl.scrollTop = $("#request-input").scrollTop;
  }
  if (ghostHint) ghostHint.hidden = !ghost;

  if (predStrip && predChips) {
    if (predictions.length) {
      predStrip.hidden = false;
      predChips.innerHTML = predictions
        .map((p) => `<button type="button" class="prediction-chip" data-prediction="${escapeHTML(p)}">+ ${escapeHTML(p)}</button>`)
        .join("");
    } else {
      predStrip.hidden = true;
      predChips.innerHTML = "";
    }
  }
}

/* --------------------------------------------------------------------------
 * Narrowing Meter (rolling numbers + funnel shrink) & Segmented Slots
 * -------------------------------------------------------------------------- */

function computeLocalNarrowing(slots) {
  const total = state.styles.length || 416;
  const trail = [total];
  let pool = state.styles;
  for (const field of ["category", "brand", "colour", "size", "max_price"]) {
    const val = slots[field];
    if (val === undefined || val === null || val === "") continue;
    pool = pool.filter((s) => {
      if (field === "max_price") return s.price <= Number(val);
      if (field === "size") return s.variants.some((v) => comparable(v.size) === comparable(val));
      return comparable(s[field]) === comparable(val);
    });
    trail.push(pool.length);
  }
  return { trail, topStyle: pool[0] || null };
}

function renderNarrowingMeter(trail = [416]) {
  const trailEl = $("#narrowing-trail");
  const barEl = $("#narrowing-bar");
  if (!trailEl || !barEl) return;

  const cleanTrail = trail.length ? trail : [state.styles.length || 416];
  const finalCount = cleanTrail[cleanTrail.length - 1];
  const total = cleanTrail[0] || 416;

  if (cleanTrail.length === 1) {
    trailEl.textContent = `${total} styles`;
  } else {
    const head = `${cleanTrail[0]} styles → `;
    const rest = cleanTrail.slice(1, -1).map((n) => `${n} → `).join("");
    const startVal = state.agent.lastNarrowingCount ?? total;
    if (prefersReducedMotion() || startVal === finalCount) {
      trailEl.textContent = `${head}${rest}${finalCount}`;
    } else {
      const t0 = performance.now();
      const dur = 240;
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - p, 3);
        const cur = Math.round(startVal + (finalCount - startVal) * eased);
        trailEl.textContent = `${head}${rest}${cur}`;
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }
  state.agent.lastNarrowingCount = finalCount;
  const ratio = Math.max(0.04, Math.min(1, finalCount / Math.max(1, total)));
  barEl.style.transform = `scaleX(${ratio})`;
}

function displaySlotValue(field, value) {
  if (value === undefined || value === null || value === "") return "Not heard";
  if (field === "max_price") return `≤ ${money(value)}`;
  if (field === "category") return String(value).replace(/\b\w/g, (c) => c.toUpperCase());
  return String(value);
}

function setAgentStatus(mode) {
  const pill = $("#agent-status-pill");
  const label = $("#agent-status-label");
  const typingInd = $("#typing-indicator");
  if (!pill || !label) return;
  pill.classList.remove("is-ready", "is-listening");
  if (mode === "thinking") {
    pill.hidden = true;
    if (typingInd) typingInd.hidden = false;
  } else {
    pill.hidden = false;
    if (typingInd) typingInd.hidden = true;
    const isListening = mode === "listening";
    pill.classList.add(isListening ? "is-listening" : "is-ready");
    label.textContent = isListening ? "Listening" : "Ready";
  }
}

function renderSlotChips(filters = {}, { unknownBrand = null, listening = false, conflictingField = null } = {}) {
  let validCount = 0;
  let conflictValueCount = 0;
  FILTER_FIELDS.forEach(([field]) => {
    const chip = $(`#reading-list .slot-chip[data-field="${field}"]`);
    if (!chip) return;
    const valEl = $(".slot-value", chip);
    const iconEl = $(".slot-state-icon", chip);
    const removeBtn = $(".slot-remove", chip);

    const isUnknownBrand = field === "brand" && Boolean(unknownBrand);
    const isConflict = isUnknownBrand || conflictingField === field;
    const value = filters[field];
    const hasValue = value !== undefined && value !== null && value !== "";
    const filled = !isConflict && hasValue;
    if (filled) validCount += 1;
    else if (isConflict && hasValue) conflictValueCount += 1;

    const prevText = chip.dataset.lastVal || valEl.textContent;
    const prevFound = chip.classList.contains("is-found");
    const nextText = isUnknownBrand ? `${unknownBrand} (?)` : displaySlotValue(field, value);

    chip.classList.toggle("is-found", filled);
    chip.classList.toggle("is-conflicting", isConflict);
    chip.classList.toggle("is-listening", listening && !filled && !isConflict);
    chip.classList.toggle("is-empty", !listening && !filled && !isConflict);

    const isReplacement = filled && prevFound && prevText && prevText !== "Not heard" && prevText !== nextText;
    chip.classList.remove("is-newly-found", "is-conflict-shake", "is-corrected");

    if (isReplacement && !prefersReducedMotion()) {
      void chip.offsetWidth;
      chip.classList.add("is-corrected");
      valEl.innerHTML = `<del class="slot-prev-val">${escapeHTML(prevText)}</del><span class="slot-next-val">${escapeHTML(nextText)}</span>`;
      const settleText = nextText;
      window.setTimeout(() => {
        if (chip.dataset.lastVal === settleText) {
          valEl.textContent = settleText;
        }
      }, 900);
    } else if (filled && (!prevFound || prevText !== nextText)) {
      void chip.offsetWidth;
      chip.classList.add("is-newly-found");
      valEl.textContent = nextText;
    } else if (isConflict) {
      void chip.offsetWidth;
      chip.classList.add("is-conflict-shake");
      valEl.textContent = nextText;
    } else {
      valEl.textContent = nextText;
    }

    chip.dataset.lastVal = filled ? nextText : "";
    if (iconEl) {
      iconEl.textContent = isConflict ? "?" : filled ? "✓" : "";
    }
    chip.title = isUnknownBrand ? `Brand: ${unknownBrand}, not in catalogue` : "";
    if (removeBtn) removeBtn.hidden = (!filled && !isConflict) || state.agent.running;
  });

  // 1.3 Progress bar strictly matches populated chips (0/5 = empty)
  const count = validCount + conflictValueCount;
  $("#reading-count").textContent = `${count} of 5`;
  const mobileSlots = $("#mobile-focus-slots");
  if (mobileSlots) mobileSlots.textContent = `${count} of 5 details`;

  const segBar = $("#details-segments");
  if (segBar) {
    segBar.setAttribute("aria-valuenow", String(count));
    $$(".detail-seg", segBar).forEach((seg, idx) => {
      seg.classList.toggle("is-filled", idx < validCount);
      seg.classList.toggle("is-conflict", idx >= validCount && idx < count);
    });
  }
}

/* --------------------------------------------------------------------------
 * 5-Step Collapsible Agent Trace (4.3, 8.4)
 * -------------------------------------------------------------------------- */

function clearTraceTimers() {
  state.agent.traceTimerIds.forEach((id) => window.clearTimeout(id));
  state.agent.traceTimerIds = [];
}

function renderTrace(stepsData = [], summaryText = "Agent ready — awaiting your note") {
  const summaryEl = $("#trace-summary-text");
  const listEl = $("#trace-steps");
  if (!summaryEl || !listEl) return;
  summaryEl.textContent = summaryText;

  if (!stepsData.length) return;
  listEl.innerHTML = stepsData
    .map(
      (s, i) =>
        `<li class="trace-step is-${escapeHTML(s.status || "pending")} is-revealing" style="--t-i:${i}" data-trace="${i + 1}">
          <span class="trace-icon" aria-hidden="true"></span>
          <span class="trace-text">${escapeHTML(s.text)}</span>
        </li>`
    )
    .join("");
}

function animateCompletedTrace(data) {
  clearTraceTimers();

  const slotList = Object.entries(data.slots || {})
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => (k === "max_price" ? `≤₹${v}` : v))
    .join(", ");

  const finalVerb =
    data.action === "commit"
      ? `Chose ${data.chosen_id || "best match"}`
      : data.action === "clarify"
      ? "Asked 1 clarifying question"
      : "Abstained honestly (not in catalogue)";

  const finalStepStatus = data.action === "commit" && data.result_state === "confident_match" ? "done" : "warn";
  const steps = [
    { text: `Understood the request (${slotList || (data.unknown_brand ? `unknown: ${data.unknown_brand}` : "0 details")})`, status: "done" },
    { text: `Searched catalogue (${data.searches || 1} search · ${state.styles.length || 416} styles · ${data.latency_ms || 4} ms)`, status: "done" },
    { text: `Narrowed to ${data.candidates_count ?? (data.alternatives?.length || 0)} candidates`, status: "done" },
    { text: data.unmet_fields?.length ? `Checked constraints (unmet: ${data.unmet_fields.join(", ")})` : "Checked constraints (all satisfied)", status: data.unmet_fields?.length ? "warn" : "done" },
    { text: finalVerb, status: finalStepStatus },
  ];

  if (prefersReducedMotion()) {
    renderTrace(steps, finalVerb);
    return;
  }

  // Staggered spinner -> check reveal (100ms per step)
  const initial = steps.map((s, idx) => ({ text: s.text, status: idx === 0 ? "active" : "pending" }));
  renderTrace(initial, "Processing decision trace…");

  steps.forEach((step, idx) => {
    const tid = window.setTimeout(() => {
      const rows = $$("#trace-steps .trace-step");
      if (rows[idx]) {
        rows[idx].className = `trace-step is-${step.status}`;
      }
      if (rows[idx + 1]) {
        rows[idx + 1].className = "trace-step is-active";
      }
      if (idx === steps.length - 1) {
        $("#trace-summary-text").textContent = `${finalVerb} · ${data.latency_ms || 4} ms`;
      }
    }, idx * 100 + 80);
    state.agent.traceTimerIds.push(tid);
  });
}

/* --------------------------------------------------------------------------
 * 9-State Result Stage Renderer (1.1, 3.5, 5.1-5.8)
 * -------------------------------------------------------------------------- */

function buildWhyChecks(product, slots = {}, unmet = []) {
  const labels = [
    ["category", "Category", (v) => v],
    ["colour", "Colour", (v) => v],
    ["size", "Size", (v) => `Size ${v}`],
    ["brand", "Brand", (v) => v],
    ["max_price", "Budget", (v) => `≤ ${money(v)}`],
  ];
  return labels.map(([field, label, fmt]) => {
    const wanted = slots[field];
    if (wanted === undefined || wanted === null || wanted === "") {
      return { label, text: "not specified", status: "optional" };
    }
    if (unmet.includes(field)) {
      const actual = field === "max_price" ? `${money(product.price)} (₹${product.price - wanted} over)` : product[field] || "N/A";
      return { label, text: actual, status: "missed" };
    }
    return { label, text: fmt(wanted), status: "matched" };
  });
}

function renderAlternativesStrip(alternatives = [], heading = "Close alternatives") {
  if (!alternatives.length) return "";
  return `
    <div class="alt-strip-wrap">
      <p class="alt-strip-heading">${escapeHTML(heading)}</p>
      <div class="alt-strip">
        ${alternatives
          .map((alt) => {
            const sid = state.styles.find((s) => s.variants.some((v) => v.product_id === alt.product_id))?.id || alt.product_id;
            return `
              <article class="alt-mini-card">
                ${productPictureHTML(alt, { width: 44, height: 55 })}
                <div class="alt-mini-body">
                  <h4>${escapeHTML(alt.title)}</h4>
                  <div class="alt-mini-price">${money(alt.price)}</div>
                  <p class="alt-mini-why" title="${escapeHTML(alt.match_note || "")}">${escapeHTML(alt.match_note || alt.brand)}</p>
                  <div class="alt-mini-actions">
                    <button type="button" class="alt-btn" data-action="details" data-style-id="${escapeHTML(sid)}" data-product-id="${escapeHTML(alt.product_id)}">View</button>
                    <button type="button" class="alt-btn" data-action="agent-add" data-product-id="${escapeHTML(alt.product_id)}">Add</button>
                  </div>
                </div>
              </article>`;
          })
          .join("")}
      </div>
    </div>`;
}

function renderFollowupAndFeedbackHTML(data = {}) {
  const vote = state.agent.feedbackVote;
  const prod = data?.product || null;
  const slots = data?.slots || state.agent.filters || {};
  const price = Number(prod?.price || 0);
  const cheaperTarget = price > 600 ? Math.max(400, Math.floor((price - 250) / 100) * 100) : null;
  const altColour = comparable(prod?.colour) === "black" ? "navy" : "black";
  const pills = [
    cheaperTarget ? { label: `Under ₹${cheaperTarget.toLocaleString("en-IN")}`, cmd: `under ${cheaperTarget}` } : null,
    prod ? { label: `In ${altColour}`, cmd: `in ${altColour}` } : null,
    slots.brand ? { label: "Any brand", action: "drop-brand" } : null,
  ].filter(Boolean);

  return `
    ${pills.length ? `
      <div class="quick-refine-pills" role="group" aria-label="Quick refinements">
        <span class="quick-refine-label">Quick tweak:</span>
        ${pills
          .map((p) =>
            p.action === "drop-brand"
              ? `<button type="button" class="quick-refine-chip" data-slot-remove="brand">${escapeHTML(p.label)}</button>`
              : `<button type="button" class="quick-refine-chip" data-quick-refine="${escapeHTML(p.cmd)}">${escapeHTML(p.label)}</button>`
          )
          .join("")}
      </div>` : ""}
    <div class="result-followup-row">
      <form class="followup-form" id="followup-form">
        <label class="visually-hidden" for="followup-input">Follow-up refinement</label>
        <input id="followup-input" type="text" placeholder="Refine: e.g. make it cheaper, in black" autocomplete="off" />
        <button type="submit">Refine</button>
      </form>
      <div class="feedback-group" role="group" aria-label="Rate this match">
        <span class="feedback-label">Helpful?</span>
        <button type="button" class="thumb-btn" data-feedback="up" aria-label="Thumbs up" aria-pressed="${vote === "up"}">
          <svg viewBox="0 0 24 24" fill="none"><path d="M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
        <button type="button" class="thumb-btn" data-feedback="down" aria-label="Thumbs down" aria-pressed="${vote === "down"}">
          <svg viewBox="0 0 24 24" fill="none"><path d="M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </div>
    </div>
    <div class="feedback-reasons" id="feedback-reasons" ${vote === "down" ? "" : "hidden"}>
      <span class="feedback-label">What was off?</span>
      <button type="button" class="reason-chip" data-fb-reason="Wrong brand">Wrong brand</button>
      <button type="button" class="reason-chip" data-fb-reason="Too pricey">Too pricey</button>
      <button type="button" class="reason-chip" data-fb-reason="Wrong size">Wrong size</button>
    </div>`;
}

function renderResultStage(uiState, data = {}) {
  const stage = $("#agent-match");
  if (!stage) return;
  state.agent.uiState = uiState;

  stage.classList.remove("match-arrived");

  if (uiState === "idle") {
    stage.innerHTML = `
      <div class="result-idle-card">
        <span class="match-rule" aria-hidden="true"></span>
        <div>
          <p class="match-title">Start typing to watch the agent narrow down</p>
          <p>As you type, recognized tokens light up, the candidate pool shrinks, and OnlySell commits only when confident.</p>
        </div>
      </div>`;
    return;
  }

  if (uiState === "understanding" || uiState === "searching") {
    stage.innerHTML = `
      <div class="result-idle-card">
        <span class="match-rule" aria-hidden="true"></span>
        <div>
          <p class="match-title">${uiState === "understanding" ? "Understanding your request…" : "Searching 416 styles…"}</p>
          <p>Checking category, colour, size, brand, and ₹ budget constraints.</p>
        </div>
      </div>`;
    return;
  }

  if (uiState === "error") {
    stage.classList.add("match-arrived");
    stage.innerHTML = `
      <div class="result-error-card">
        <h3>Unable to reach the agent</h3>
        <p>${escapeHTML(data.errorMessage || "The service hit a temporary problem. Your request text is kept intact.")}</p>
        <button type="button" class="button button-primary" id="retry-agent-btn">Retry</button>
      </div>`;
    $("#retry-agent-btn")?.addEventListener("click", () => runFullSubmit());
    return;
  }

  if (uiState === "no_match") {
    stage.classList.add("match-arrived");
    const brandMsg = data.unknown_brand
      ? `We don’t carry ${data.unknown_brand}.`
      : "No item in our catalogue matches all of those constraints.";
    const subMsg = data.unknown_brand
      ? `Our catalogue stocks 18 house brands across 416 styles. We abstained instead of forcing a wrong match.`
      : `Try relaxing or removing a detail chip above.`;
    stage.innerHTML = `
      <div class="result-nomatch-card">
        <div class="agent-product-top">
          <span class="conf-badge is-amber">Abstained · 0 wrong picks</span>
          <span>${data.latency_ms ? `${data.latency_ms} ms` : ""}</span>
        </div>
        <h3>${escapeHTML(brandMsg)}</h3>
        <p>${escapeHTML(subMsg)}</p>
      </div>
      ${renderAlternativesStrip(data.alternatives || [], "Closest in the catalogue:")}`;
    return;
  }

  if (uiState === "needs_clarification") {
    stage.classList.add("match-arrived");
    const clar = data.clarification || {
      field: "category",
      question: "Which type of item would you like to see?",
      options: ["running shoes", "sneakers", "sandals"],
    };
    stage.innerHTML = `
      <div class="result-clarify-card">
        <div class="agent-product-top">
          <span class="conf-badge is-amber">Needs clarification</span>
          <span>1 question to lock match</span>
        </div>
        <h3>${escapeHTML(clar.question)}</h3>
        <p>Tap an option to keep your current details and narrow right to a match.</p>
        <div class="clarify-options">
          ${(clar.options || [])
            .map((opt) => `<button type="button" class="clarify-chip" data-clarify-field="${escapeHTML(clar.field)}" data-clarify-val="${escapeHTML(opt)}">${escapeHTML(opt)}</button>`)
            .join("")}
        </div>
      </div>
      ${renderAlternativesStrip(data.alternatives || [], "Top candidates matching so far:")}`;
    return;
  }

  // typing preview OR confident_match OR close_match
  const product = data.product;
  if (!product) {
    renderResultStage("idle");
    return;
  }

  const isPreview = uiState === "typing";
  const isClose = uiState === "close_match";
  const confPct = Math.round((Number(data.confidence) || (isClose ? 0.52 : 0.94)) * 100);
  const r = 5.5;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - confPct / 100);

  const badgeClass = isPreview ? "is-preview" : isClose ? "is-amber" : "";
  const badgeText = isPreview
    ? `Preview, not final · ${confPct}%`
    : isClose
    ? `Closest we found · ${confPct}%`
    : `High confidence · ${confPct}%`;

  const checks = buildWhyChecks(product, data.slots || state.agent.filters, data.unmet_fields || []);
  const unmetBudget = (data.unmet_fields || []).includes("max_price") && data.slots?.max_price;
  const tradeoffText = isClose
    ? unmetBudget
      ? `Under budget? No, ${money(product.price - data.slots.max_price)} over your ${money(data.slots.max_price)} limit`
      : `Closest available fit — differs on ${(data.unmet_fields || []).join(", ") || "one detail"}`
    : "";

  const matchedStyle = state.styles.find((s) => s.variants.some((v) => v.product_id === product.product_id));
  const pid = escapeHTML(product.product_id);

  stage.classList.add("match-arrived");
  stage.innerHTML = `
    <article class="agent-product ${isPreview ? "is-preview" : ""} ${isClose ? "is-close-match" : ""}">
      <div class="agent-product-media">
        ${productPictureHTML(product, { eager: true, width: 120, height: 150 })}
      </div>
      <div class="agent-product-body">
        <div class="agent-product-top">
          <span class="conf-badge ${badgeClass}">
            <svg class="conf-ring" viewBox="0 0 14 14" aria-hidden="true">
              <circle class="ring-bg" cx="7" cy="7" r="${r}" />
              <circle class="ring-fg" cx="7" cy="7" r="${r}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
            </svg>
            <span>${escapeHTML(badgeText)}</span>
          </span>
          <span>${escapeHTML(product.brand)} · SKU ${pid}</span>
        </div>

        <h3>${escapeHTML(product.title)}</h3>

        <div class="agent-product-price-row">
          <strong>${money(product.price)}</strong>
          <span class="chosen-size-pill">${product.size ? `Size ${escapeHTML(product.size)}` : "One size"}</span>
          <span class="chosen-size-pill">${escapeHTML(product.colour)}</span>
        </div>

        ${tradeoffText ? `<p class="tradeoff-note">${escapeHTML(tradeoffText)}</p>` : ""}

        <details class="why-details">
          <summary>Why this matched (${checks.filter((c) => c.status === "matched").length} matched)</summary>
          <ul class="why-matched-list">
            ${checks
              .map(
                (c, i) =>
                  `<li class="why-item ${c.status === "optional" ? "is-optional" : c.status === "missed" ? "is-missed" : ""}" style="--i:${i}">
                    <span aria-hidden="true">${c.status === "matched" ? "✓" : c.status === "missed" ? "!" : "·"}</span>
                    <span>${escapeHTML(c.label)}: ${escapeHTML(c.text)}</span>
                  </li>`
              )
              .join("")}
          </ul>
        </details>

        ${
          isPreview
            ? ""
            : `<div class="agent-product-actions">
                <button class="button button-dark" type="button" data-action="agent-add" data-product-id="${pid}">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M6 8h12l1 12H5L6 8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 11v6M9 14h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                  <span>Add to shortlist</span>
                </button>
                <button class="button button-outline" type="button" data-action="see-similar" data-category="${escapeHTML(product.category)}">
                  <span>See similar</span>
                </button>
                ${
                  matchedStyle
                    ? `<button class="button-ghost-link" type="button" data-action="details" data-style-id="${escapeHTML(matchedStyle.id)}" data-product-id="${pid}">Full details</button>`
                    : ""
                }
              </div>`
        }
      </div>
    </article>
    ${isPreview ? "" : renderAlternativesStrip(data.alternatives || [])}
    ${isPreview ? "" : renderFollowupAndFeedbackHTML(data)}`;
}

/* --------------------------------------------------------------------------
 * Telemetry Inspector (4.4) & Live Session Evaluation Strip (6.1)
 * -------------------------------------------------------------------------- */

function updateTelemetryPanel(payload) {
  state.agent.lastPayload = payload;
  const metaEl = $("#agent-details-meta");
  const jsonEl = $("#agent-details-json");
  if (!metaEl || !jsonEl) return;

  if (!payload) {
    metaEl.textContent = "No run yet";
    jsonEl.textContent = "{}";
    return;
  }

  metaEl.innerHTML = `
    <span>action: <strong>${escapeHTML(payload.action || "—")}</strong></span>
    <span>confidence: <strong>${payload.confidence ?? "—"}</strong></span>
    <span>searches: <strong>${payload.searches ?? 0}</strong></span>
    <span>latency: <strong>${payload.latency_ms ?? 0} ms</strong></span>
  `;

  const displayObj = {
    slots: payload.slots || payload.filters || {},
    confidence: payload.confidence,
    chosen_id: payload.chosen_id ?? null,
    action: payload.action || "abstain",
    query: payload.query || "",
    candidates: (payload.candidates || []).map((c) => ({
      id: c.product_id,
      title: c.title,
      price: c.price,
      note: c.match_note || "top pick",
    })),
    reasons: payload.reasons || [],
    latency_ms: payload.latency_ms || 0,
    searches: payload.searches || 0,
  };
  jsonEl.textContent = JSON.stringify(displayObj, null, 2);
}

function updateEvalStrip(payload) {
  if (payload) {
    state.sessionStats.searches += Number(payload.searches || 1);
    state.sessionStats.lastTimeMs = Number(payload.latency_ms || 1);
    if (payload.action === "abstain") state.sessionStats.abstained += 1;
  }
  const strip = $("#eval-strip-stats");
  if (!strip) return;
  const { searches, lastTimeMs, wrongPicks, abstained } = state.sessionStats;
  strip.innerHTML = `
    <span>Searches: <strong>${searches}</strong></span>
    <span aria-hidden="true">·</span>
    <span>Time: <strong>${lastTimeMs !== null ? `${lastTimeMs} ms` : "—"}</strong></span>
    <span aria-hidden="true">·</span>
    <span>Wrong picks: <strong>${wrongPicks}</strong></span>
    <span aria-hidden="true">·</span>
    <span>Abstained: <strong>${abstained}</strong></span>
  `;
}

/* --------------------------------------------------------------------------
 * As-You-Type Keystroke Flow, Final Submit, Follow-ups & State Switcher
 * -------------------------------------------------------------------------- */

function updateWordCounts(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const el = $("#input-word-count");
  if (el) el.textContent = `${words.length} ${words.length === 1 ? "word" : "words"}`;
  const clr = $("#clear-agent-input");
  if (clr) clr.hidden = !String(text || "").length;
}

async function postAnticipate(payload, signal) {
  const response = await fetch("/api/anticipate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Could not complete that request.");
  return data;
}

async function runLivePreview(text) {
  if (state.agent.running) return;
  const reqSeq = state.agent.requestSeq;
  const trimmed = text.trim();
  if (!trimmed) {
    setAgentStatus("ready");
    $("#token-legend")?.classList.toggle("is-visible", state.agent.inputFocused);
    renderTokenHighlights("", []);
    renderSlotChips({});
    renderNarrowingMeter([state.styles.length || 416]);
    computeGhostAndPredictions("", {}, null);
    renderResultStage("idle");
    renderTrace([{ text: "Understood the request", status: "pending" }, { text: "Searched catalogue (416 styles)", status: "pending" }, { text: "Narrowed candidates", status: "pending" }, { text: "Checked constraints", status: "pending" }, { text: "Decision pending", status: "pending" }], "Agent ready — awaiting your note");
    return;
  }

  // Immediate local parse for instant token tinting, chips, funnel & ghost text
  const local = analyzeTokensLocally(text);
  renderTokenHighlights(text, local.spans);
  computeGhostAndPredictions(text, local.slots, local.unknownBrand);
  const { trail, topStyle } = computeLocalNarrowing(local.slots);
  renderNarrowingMeter(trail);
  renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, listening: true });

  // Cancel any stale in-flight request
  if (state.agent.abortController) state.agent.abortController.abort();
  const controller = new AbortController();
  state.agent.abortController = controller;

  setAgentStatus("thinking");

  try {
    const res = await postAnticipate({ request: trimmed, mode: "preview" }, controller.signal);
    if (controller.signal.aborted || state.agent.running || reqSeq !== state.agent.requestSeq) return;
    const result = res.result || {};
    state.agent.filters = result.slots || result.filters || local.slots;
    state.agent.unknownBrand = result.unknown_brand || local.unknownBrand;

    renderSlotChips(state.agent.filters, { unknownBrand: state.agent.unknownBrand, listening: false });
    if (result.narrowing_counts?.length) renderNarrowingMeter(result.narrowing_counts);
    updateTelemetryPanel(result);

    if (result.unknown_brand) {
      renderResultStage("no_match", result);
      $("#trace-summary-text").textContent = `Unknown brand detected (${result.unknown_brand})`;
    } else if (result.product && Number(result.confidence) >= 0.45 && result.action !== "clarify") {
      renderResultStage("typing", result);
      $("#trace-summary-text").textContent = `Previewing ${result.product.product_id} — press Enter or Find my match to confirm`;
    } else if (topStyle && Object.values(local.slots).filter(Boolean).length >= 2) {
      renderResultStage("typing", { product: topStyle, slots: local.slots, confidence: 0.55 });
    } else {
      renderResultStage("idle");
      $("#trace-summary-text").textContent = "Listening — add another detail or press Find my match";
    }
  } catch (err) {
    if (err.name === "AbortError") return;
  } finally {
    if (!controller.signal.aborted) setAgentStatus(trimmed ? "listening" : "ready");
  }
}

async function runFullSubmit({ preserveAdjustments = false, baseFilters = null, overrideText = null } = {}) {
  const input = $("#request-input");
  const errorEl = $("#request-error");
  const wrap = $("#note-field-group");
  const request = (overrideText ?? input.value).trim();

  window.clearTimeout(state.agent.debounceTimer);
  window.clearInterval(state.agent.typingSimTimer);
  state.agent.requestSeq += 1;
  const devSel = $("#dev-state-switcher");
  if (devSel) devSel.value = "";

  if (!request) {
    wrap.classList.add("is-invalid");
    wrap.classList.remove("is-shaking");
    void wrap.offsetWidth;
    wrap.classList.add("is-shaking");
    errorEl.textContent = "Add a word or two — for example, a category, colour, size, or budget.";
    errorEl.hidden = false;
    input.focus();
    return;
  }

  wrap.classList.remove("is-invalid");
  errorEl.hidden = true;
  errorEl.textContent = "";

  if (state.agent.abortController) state.agent.abortController.abort();
  const controller = new AbortController();
  state.agent.abortController = controller;

  if (baseFilters) {
    state.agent.activeBaseFilters = { ...baseFilters };
  } else if (!preserveAdjustments) {
    state.agent.activeBaseFilters = null;
  }

  state.agent.running = true;
  state.agent.feedbackVote = null;
  const btn = $("#run-agent");
  btn.disabled = true;
  btn.classList.add("is-loading");
  $("#run-label").textContent = "Matching…";
  setAgentStatus("thinking");
  $("#ghost-overlay").innerHTML = "";
  $("#ghost-hint").hidden = true;
  $("#prediction-strip").hidden = true;

  renderResultStage("understanding");
  const tStart = performance.now();

  try {
    const payload = {
      request,
      mode: "final",
      overrides: preserveAdjustments && Object.keys(state.agent.overrides).length ? state.agent.overrides : undefined,
      removed_fields: preserveAdjustments && state.agent.removedFields.length ? state.agent.removedFields : undefined,
      base_filters: baseFilters || undefined,
    };
    const res = await postAnticipate(payload, controller.signal);
    const result = res.result || {};
    result.latency_ms = result.latency_ms || Math.round(performance.now() - tStart);

    state.agent.filters = result.slots || result.filters || {};
    if (baseFilters) state.agent.activeBaseFilters = { ...state.agent.filters };
    state.agent.unknownBrand = result.unknown_brand || null;
    state.agent.fuzzyCorrections = result.fuzzy_corrections || {};

    const local = analyzeTokensLocally(input.value);
    renderTokenHighlights(input.value, local.spans);
    renderSlotChips(state.agent.filters, {
      unknownBrand: state.agent.unknownBrand,
      listening: false,
      conflictingField: result.unmet_fields?.[0] || null,
    });
    if (result.narrowing_counts?.length) renderNarrowingMeter(result.narrowing_counts);

    animateCompletedTrace(result);
    renderResultStage(result.result_state || "no_match", result);
    updateTelemetryPanel(result);
    updateEvalStrip(result);

    btn.classList.remove("is-loading");
    btn.classList.add("is-success");
    $("#run-label").textContent = "Matched";
    window.setTimeout(() => {
      btn.classList.remove("is-success");
      $("#run-label").textContent = "Find my match";
    }, 900);
  } catch (err) {
    if (err.name === "AbortError") return;
    renderResultStage("error", { errorMessage: err.message });
    updateTelemetryPanel({ action: "error", error: err.message });
  } finally {
    state.agent.running = false;
    btn.disabled = false;
    btn.classList.remove("is-loading");
    setAgentStatus("ready");
  }
}

function typePromptAndRun(text) {
  window.clearTimeout(state.agent.debounceTimer);
  window.clearInterval(state.agent.typingSimTimer);
  const input = $("#request-input");
  state.agent.overrides = {};
  state.agent.removedFields = [];
  state.agent.activeBaseFilters = null;
  $("#dev-state-switcher").value = "";
  $("#token-legend")?.classList.add("is-visible");

  if (prefersReducedMotion()) {
    input.value = text;
    updateWordCounts(text);
    const local = analyzeTokensLocally(text);
    renderTokenHighlights(text, local.spans);
    const { trail } = computeLocalNarrowing(local.slots);
    renderNarrowingMeter(trail);
    runFullSubmit();
    return;
  }

  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  input.value = "";
  renderNarrowingMeter([state.styles.length || 416]);
  renderSlotChips({}, { listening: true });
  setAgentStatus("listening");

  let idx = 0;
  state.agent.typingSimTimer = window.setInterval(() => {
    idx += 1;
    const slice = words.slice(0, idx).join(" ");
    input.value = slice;
    updateWordCounts(slice);
    const local = analyzeTokensLocally(slice);
    renderTokenHighlights(slice, local.spans);
    renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, listening: true });
    const { trail } = computeLocalNarrowing(local.slots);
    renderNarrowingMeter(trail);
    if (idx >= words.length) {
      window.clearInterval(state.agent.typingSimTimer);
      runFullSubmit();
    }
  }, 75);
}

/* --------------------------------------------------------------------------
 * Slot Chip Editor & Removal
 * -------------------------------------------------------------------------- */

function closeSlotEditor() {
  const editor = $("#slot-editor");
  if (!editor) return;
  editor.hidden = true;
  state.agent.editingField = null;
  $$("[data-slot-edit]").forEach((b) => b.setAttribute("aria-expanded", "false"));
}

function removeHeardSlot(field) {
  if (state.agent.running) return;
  delete state.agent.overrides[field];
  if (!state.agent.removedFields.includes(field)) state.agent.removedFields.push(field);
  if (state.agent.activeBaseFilters && field in state.agent.activeBaseFilters) {
    delete state.agent.activeBaseFilters[field];
  }
  if (field === "brand") state.agent.unknownBrand = null;
  closeSlotEditor();
  runFullSubmit({ preserveAdjustments: true, baseFilters: state.agent.activeBaseFilters });
}

function openSlotEditor(field) {
  if (state.agent.running) return;
  const editor = $("#slot-editor");
  const controls = $("#slot-editor-controls");
  const label = $("#slot-editor-label");
  if (!editor || !controls || !label) return;

  state.agent.editingField = field;
  $$("[data-slot-edit]").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.slotEdit === field)));

  const current = state.agent.filters[field] ?? "";
  const titles = {
    category: "Edit category",
    colour: "Edit colour",
    size: "Edit size",
    brand: "Edit brand",
    max_price: "Edit maximum budget (₹)",
  };
  label.textContent = titles[field] || "Edit detail";

  if (field === "max_price") {
    controls.innerHTML = `
      <input id="slot-editor-control" type="number" min="${state.minPrice}" max="${state.maxPrice}" step="50" value="${escapeHTML(current || 2500)}" />
      <button class="button button-dark" type="button" id="slot-apply-btn">Apply</button>
      <button class="button button-outline" type="button" id="slot-clear-btn">Clear</button>
    `;
  } else {
    const vocabMap = {
      category: state.categories.map((c) => c.name || c),
      colour: state.colours,
      size: state.sizes,
      brand: state.brands,
    };
    const opts = (vocabMap[field] || [])
      .map((opt) => `<option value="${escapeHTML(opt)}" ${comparable(opt) === comparable(current) ? "selected" : ""}>${escapeHTML(opt)}</option>`)
      .join("");
    controls.innerHTML = `
      <select id="slot-editor-control">
        <option value="">Any ${escapeHTML(field)}</option>
        ${opts}
      </select>
      <button class="button button-dark" type="button" id="slot-apply-btn">Apply</button>
      <button class="button button-outline" type="button" id="slot-clear-btn">Clear</button>
    `;
  }

  editor.hidden = false;
  $("#slot-editor-control")?.focus();

  $("#slot-apply-btn").addEventListener("click", () => {
    const val = $("#slot-editor-control").value.trim();
    if (!val) removeHeardSlot(field);
    else {
      state.agent.removedFields = state.agent.removedFields.filter((f) => f !== field);
      state.agent.overrides[field] = field === "max_price" ? Number(val) : val;
      closeSlotEditor();
      runFullSubmit({ preserveAdjustments: true, baseFilters: state.agent.activeBaseFilters });
    }
  });

  $("#slot-clear-btn").addEventListener("click", () => removeHeardSlot(field));
}

/* --------------------------------------------------------------------------
 * Catalogue, Filters, Bag Drawer & Modals (Preserved)
 * -------------------------------------------------------------------------- */

function initDemoBanner() {
  const banner = $("#demo-banner");
  const btn = $("#dismiss-demo-banner");
  if (!banner || !btn) return;
  try {
    if (sessionStorage.getItem(STORAGE_BANNER_KEY) === "1") banner.hidden = true;
  } catch (_e) {}
  btn.addEventListener("click", () => {
    banner.hidden = true;
    try {
      sessionStorage.setItem(STORAGE_BANNER_KEY, "1");
    } catch (_e) {}
  });
}

function initScrollBehaviors() {
  const header = $("#top");
  const sentinel = $("#header-sentinel");
  if (header && sentinel && "IntersectionObserver" in window) {
    new IntersectionObserver((entries) => header.classList.toggle("is-scrolled", !entries[0].isIntersecting), { threshold: 0 }).observe(sentinel);
  }

  const navLinks = $$(".primary-nav a[data-nav]");
  const sections = navLinks.map((link) => ({ link, el: document.getElementById(link.dataset.nav) })).filter((i) => i.el);
  if (sections.length && "IntersectionObserver" in window) {
    const visibleMap = new Map();
    const spyObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => visibleMap.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0));
        let bestId = "ask";
        let bestR = 0;
        sections.forEach(({ el }) => {
          const r = visibleMap.get(el.id) || 0;
          if (r > bestR) {
            bestR = r;
            bestId = el.id;
          }
        });
        navLinks.forEach((link) => link.classList.toggle("is-active", link.dataset.nav === bestId));
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: [0, 0.2, 0.5] }
    );
    sections.forEach(({ el }) => spyObs.observe(el));
  }

  const backToTop = $("#back-to-top");
  const updateMobileFocusBar = () => {
    const bar = $("#mobile-focus-bar");
    if (!bar) return;
    const isMobile = window.innerWidth <= 820;
    const runBtn = $("#run-agent");
    const pastSubmit = runBtn ? runBtn.getBoundingClientRect().bottom < 72 : window.scrollY > 280;
    const show = isMobile && (state.agent.inputFocused || pastSubmit);
    bar.hidden = !show;
    bar.classList.toggle("is-visible", show);
  };
  state.agent.updateMobileFocusBar = updateMobileFocusBar;

  window.addEventListener(
    "scroll",
    () => {
      if (backToTop) backToTop.classList.toggle("is-visible", window.scrollY > window.innerHeight * 1.5);
      updateMobileFocusBar();
    },
    { passive: true }
  );
  window.addEventListener("resize", updateMobileFocusBar, { passive: true });
  updateMobileFocusBar();
  backToTop?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" }));
}

function populateSelect(select, values, label) {
  if (!select) return;
  const current = select.value;
  select.replaceChildren(new Option(`All ${label}`, ""));
  values.forEach((v) => select.add(new Option(v, v)));
  if (values.includes(current)) select.value = current;
}

function renderCategories() {
  const counts = new Map();
  state.styles.forEach((s) => counts.set(s.category, (counts.get(s.category) || 0) + 1));
  const categories = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const chipsEl = $("#category-chips");
  if (chipsEl) {
    chipsEl.innerHTML = categories
      .map(([name, count]) => `<button type="button" data-category="${escapeHTML(name)}" aria-pressed="false">${escapeHTML(name)} <span>${count}</span></button>`)
      .join("");
  }
  const catCount = $("#category-count");
  if (catCount) catCount.textContent = String(categories.length);
}

function renderColourDropdown() {
  const popover = $("#colour-popover");
  const mobileSwatches = $("#mobile-colour-swatches");
  if (!popover) return;
  const allBtn = `<button type="button" role="option" class="colour-option ${!state.filters.colour ? "is-selected" : ""}" data-colour-pick="" aria-selected="${!state.filters.colour}"><span>All colours</span></button>`;
  popover.innerHTML =
    allBtn +
    state.colours
      .map((c) => {
        const hex = COLOR_SWATCHES[c.toLowerCase()] || "#777";
        const sel = comparable(state.filters.colour) === comparable(c);
        return `<button type="button" role="option" class="colour-option ${sel ? "is-selected" : ""}" data-colour-pick="${escapeHTML(c)}" aria-selected="${sel}"><span class="colour-dot" style="--swatch:${hex}" aria-hidden="true"></span><span>${escapeHTML(c)}</span></button>`;
      })
      .join("");

  if (mobileSwatches) {
    mobileSwatches.innerHTML =
      `<button type="button" class="mobile-swatch-btn ${!state.filters.colour ? "is-active" : ""}" data-mobile-colour="">All</button>` +
      state.colours
        .map((c) => {
          const hex = COLOR_SWATCHES[c.toLowerCase()] || "#777";
          const sel = comparable(state.filters.colour) === comparable(c);
          return `<button type="button" class="mobile-swatch-btn ${sel ? "is-active" : ""}" data-mobile-colour="${escapeHTML(c)}"><span class="colour-dot" style="--swatch:${hex}" aria-hidden="true"></span><span>${escapeHTML(c)}</span></button>`;
        })
        .join("");
  }
}

function syncColourTrigger() {
  const valueEl = $("#colour-dropdown-value");
  const dotEl = $("#colour-trigger-dot");
  if (!valueEl || !dotEl) return;
  const c = state.filters.colour;
  if (!c) {
    valueEl.textContent = "All colours";
    dotEl.hidden = true;
  } else {
    valueEl.textContent = c;
    dotEl.style.setProperty("--swatch", COLOR_SWATCHES[c.toLowerCase()] || "#777");
    dotEl.hidden = false;
  }
}

function populateFacets() {
  populateSelect($("#brand-filter"), state.brands, "brands");
  populateSelect($("#colour-filter"), state.colours, "colours");
  populateSelect($("#size-filter"), state.sizes, "sizes");
  populateSelect($("#mobile-brand-filter"), state.brands, "brands");
  populateSelect($("#mobile-size-filter"), state.sizes, "sizes");
  renderColourDropdown();

  const minLabel = money(state.minPrice);
  const maxLabel = money(state.maxPrice);
  ["#budget-filter", "#mobile-budget-filter"].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.min = String(state.minPrice);
    el.max = String(state.maxPrice);
    el.value = String(state.maxPrice);
  });
  state.filters.maxPrice = state.maxPrice;
  $("#budget-value").textContent = maxLabel;
  $("#budget-min-label").textContent = minLabel;
  $("#budget-max-label").textContent = maxLabel;
  $("#mobile-budget-value").textContent = maxLabel;
  $("#mobile-budget-min").textContent = minLabel;
  $("#mobile-budget-max").textContent = maxLabel;
}

function renderActiveFilters() {
  const container = $("#active-filters");
  const mobileBadge = $("#mobile-filter-badge");
  const chips = [];
  const { category, brand, colour, size, query, maxPrice } = state.filters;

  if (query.trim()) chips.push({ key: "query", label: `Search: "${query.trim()}"` });
  if (category) chips.push({ key: "category", label: `Category: ${category}` });
  if (brand) chips.push({ key: "brand", label: `Brand: ${brand}` });
  if (colour) chips.push({ key: "colour", label: `Colour: ${colour}`, swatch: COLOR_SWATCHES[colour.toLowerCase()] });
  if (size) chips.push({ key: "size", label: `Size: ${size}` });
  if (maxPrice < state.maxPrice) chips.push({ key: "maxPrice", label: `Up to ${money(maxPrice)}` });

  const nonCat = [brand, colour, size, maxPrice < state.maxPrice ? 1 : 0].filter(Boolean).length;
  if (mobileBadge) {
    mobileBadge.textContent = String(nonCat);
    mobileBadge.hidden = nonCat === 0;
  }
  if (!chips.length) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }
  container.hidden = false;
  container.innerHTML =
    chips
      .map(
        (c) =>
          `<button type="button" class="active-filter-chip" data-clear-filter="${escapeHTML(c.key)}">
            ${c.swatch ? `<span class="colour-dot" style="--swatch:${c.swatch}" aria-hidden="true"></span>` : ""}
            <span>${escapeHTML(c.label)}</span>
            <span aria-hidden="true">×</span>
          </button>`
      )
      .join("") + `<button type="button" class="button-ghost-link" id="inline-clear-all">Clear all</button>`;
}

function getMatchingVariants(style) {
  return style.variants.filter((p) => {
    if (state.filters.size && p.size !== state.filters.size) return false;
    if (Number(p.price) > state.filters.maxPrice) return false;
    return true;
  });
}

function getVisibleStyles() {
  const q = comparable(state.filters.query);
  const styles = state.styles.filter((s) => {
    if (state.filters.category && comparable(s.category) !== comparable(state.filters.category)) return false;
    if (state.filters.brand && comparable(s.brand) !== comparable(state.filters.brand)) return false;
    if (state.filters.colour && comparable(s.colour) !== comparable(state.filters.colour)) return false;
    if (!getMatchingVariants(s).length) return false;
    if (!q) return true;
    return comparable([s.title, s.brand, s.category, s.colour, s.description].join(" ")).includes(q);
  });
  if (state.filters.sort === "price-low") styles.sort((a, b) => a.price - b.price || a.title.localeCompare(b.title));
  else if (state.filters.sort === "price-high") styles.sort((a, b) => b.price - a.price || a.title.localeCompare(b.title));
  else if (state.filters.sort === "name") styles.sort((a, b) => a.title.localeCompare(b.title) || a.brand.localeCompare(b.brand));
  return styles;
}

function productCard(style, index) {
  const variants = getMatchingVariants(style);
  const preId = state.selectedCardSize.get(style.id);
  const activeVar = variants.find((v) => v.product_id === preId) || variants[0] || style.variants[0];
  const multi = variants.length > 1;
  const openInline = state.inlineSizeOpenId === style.id;
  const swatch = COLOR_SWATCHES[String(style.colour).toLowerCase()] || "#777";

  const sizeChips =
    variants.length === 1 && !variants[0].size
      ? `<span class="size-chip size-chip-static">One size</span>`
      : variants
          .slice(0, 6)
          .map((v) => {
            const sel = preId === v.product_id;
            return `<button type="button" class="size-chip ${sel ? "is-selected" : ""}" data-action="card-size-pick" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(v.product_id)}" aria-pressed="${sel}">${escapeHTML(v.size || "Std")}</button>`;
          })
          .join("");

  const inlinePanel = multi
    ? `<div class="inline-size-panel" ${openInline ? "" : "hidden"}>
        <div class="inline-size-header"><span>Choose a size</span><button type="button" class="inline-size-close" data-action="close-inline-size">Cancel</button></div>
        <div class="size-chips-row">${variants.map((v) => `<button type="button" class="size-chip ${activeVar.product_id === v.product_id ? "is-selected" : ""}" data-action="card-size-pick" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(v.product_id)}">${escapeHTML(v.size || "Std")}</button>`).join("")}</div>
        <button type="button" class="inline-size-confirm" data-action="confirm-inline-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(activeVar.product_id)}">Add size ${escapeHTML(activeVar.size || "Std")} to bag</button>
      </div>`
    : "";

  return `<article class="product-card" style="--card-delay:${Math.min(index % PAGE_SIZE, 10) * 32}ms" data-style-id="${escapeHTML(style.id)}">
    <div class="product-media">
      <button type="button" class="product-media-btn" data-action="details" data-style-id="${escapeHTML(style.id)}" aria-label="Inspect ${escapeHTML(style.title)}">${productPictureHTML(style, { eager: index < 4 })}</button>
      <span class="card-colour-badge"><span class="colour-dot" style="--swatch:${swatch}" aria-hidden="true"></span><span>${escapeHTML(style.colour)}</span></span>
      <div class="quick-add-wrap"><button class="quick-add-btn" type="button" data-action="quick-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(activeVar.product_id)}">${multi && !preId ? "Quick add · Size" : "Add to bag"}</button></div>
    </div>
    <div class="product-card-info">
      <div class="product-meta"><span>${escapeHTML(style.brand)}</span><span>${escapeHTML(style.category)}</span></div>
      <h3><button type="button" data-action="details" data-style-id="${escapeHTML(style.id)}">${escapeHTML(style.title)}</button></h3>
      <div class="size-chips-row" role="group" aria-label="Available sizes">${sizeChips}</div>
      ${inlinePanel}
      <div class="product-card-footer"><strong>${money(style.price)}</strong><button type="button" class="inspect-link" data-action="details" data-style-id="${escapeHTML(style.id)}">Details</button></div>
    </div>
  </article>`;
}

function renderShop() {
  const visible = getVisibleStyles();
  const shown = visible.slice(0, state.visibleCount);
  const grid = $("#product-grid");
  const prevRects = new Map();
  if (!prefersReducedMotion()) {
    $$(".product-card[data-style-id]", grid).forEach((el) => {
      prevRects.set(el.dataset.styleId, el.getBoundingClientRect());
    });
  }

  grid.innerHTML = shown.map(productCard).join("");
  grid.setAttribute("aria-busy", "false");

  if (!prefersReducedMotion() && prevRects.size) {
    $$(".product-card[data-style-id]", grid).forEach((el) => {
      const oldRect = prevRects.get(el.dataset.styleId);
      if (!oldRect) return;
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: "translate(0, 0)" },
          ],
          { duration: 280, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
        );
      }
    });
  }
  $("#results-count").textContent = visible.length
    ? `Showing ${shown.length} of ${visible.length.toLocaleString("en-IN")} styles`
    : "Showing 0 styles";
  $("#empty-results").hidden = visible.length > 0;
  const remaining = Math.max(0, visible.length - shown.length);
  const lm = $("#load-more");
  lm.hidden = remaining === 0;
  lm.textContent = `Load more (${Math.min(PAGE_SIZE, remaining)} of ${remaining} remaining)`;

  $$("[data-category]").forEach((btn) => {
    const active = comparable(btn.dataset.category) === comparable(state.filters.category);
    if (btn.tagName === "BUTTON") {
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  });
  syncColourTrigger();
  renderActiveFilters();
}

function clearFilters() {
  state.filters = { category: "", brand: "", colour: "", size: "", query: "", maxPrice: state.maxPrice, sort: "catalogue" };
  state.visibleCount = PAGE_SIZE;
  state.inlineSizeOpenId = null;
  $("#shop-search").value = "";
  $("#search-clear").hidden = true;
  $("#brand-filter").value = "";
  $("#colour-filter").value = "";
  $("#size-filter").value = "";
  $("#sort-filter").value = "catalogue";
  $("#budget-filter").value = String(state.maxPrice);
  $("#budget-value").textContent = money(state.maxPrice);
  renderShop();
}

function openDialog(dialog, trigger = null) {
  if (!dialog || dialog.open) return;
  state.lastDialogTrigger = trigger || document.activeElement;
  dialog.showModal();
  $("[data-close-dialog]", dialog)?.focus();
}

function setupDialogFocusTrap(dialog) {
  dialog.addEventListener("close", () => {
    if (state.lastDialogTrigger?.focus) {
      state.lastDialogTrigger.focus();
      state.lastDialogTrigger = null;
    }
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
}

function openDetails(styleId, preferredProductId = "", triggerEl = null) {
  const style = state.stylesById.get(styleId);
  if (!style) return;
  const variant = style.variants.find((i) => i.product_id === preferredProductId) || getMatchingVariants(style)[0] || style.variants[0];
  const dialog = $("#detail-dialog");
  const opts = style.variants
    .map((v) => `<option value="${escapeHTML(v.product_id)}" ${v.product_id === variant.product_id ? "selected" : ""}>${v.size ? `Size ${escapeHTML(v.size)}` : "One size"}</option>`)
    .join("");
  dialog.innerHTML = `
    <div class="dialog-head">
      <div><p class="section-eyebrow">${escapeHTML(style.brand)} · ${escapeHTML(style.category)}</p><h2 id="detail-title">${escapeHTML(style.title)}</h2></div>
      <button class="icon-button" type="button" data-close-dialog aria-label="Close product details"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
    </div>
    <div class="detail-content">
      <div class="detail-media">${productPictureHTML(style, { eager: true })}</div>
      <div class="detail-info">
        <strong class="detail-price">${money(style.price)}</strong>
        <p class="detail-description">${escapeHTML(style.description)}</p>
        <dl class="detail-attributes"><dt>Colour</dt><dd>${escapeHTML(style.colour)}</dd><dt>Available sizes</dt><dd>${style.variants.length}</dd><dt>Catalogue ID</dt><dd id="detail-product-id">${escapeHTML(variant.product_id)}</dd></dl>
        <label class="detail-size-label" for="detail-size">Choose a size</label>
        <select class="detail-size-select" id="detail-size">${opts}</select>
        <button class="button button-dark button-primary detail-add" type="button" data-action="detail-add"><span>Add to bag</span></button>
        <p class="detail-note">Prices, sizes, and product IDs match our live catalogue.</p>
      </div>
    </div>`;
  $("#detail-size", dialog)?.addEventListener("change", (e) => {
    $("#detail-product-id", dialog).textContent = e.target.value;
  });
  openDialog(dialog, triggerEl);
}

function toast(msg) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => el.classList.remove("is-visible"), 2400);
}

function flyToBag(sourceEl, product) {
  if (prefersReducedMotion() || !sourceEl) return;
  const bagBtn = $("#open-bag");
  if (!bagBtn) return;
  const sRect = sourceEl.getBoundingClientRect();
  const dRect = bagBtn.getBoundingClientRect();
  if (!sRect.width || !dRect.width) return;

  const img = document.createElement("img");
  img.className = "fly-thumb";
  img.src = `${photoBaseForProduct(product.category, product.product_id)}.webp`;
  img.alt = "";
  img.style.left = `${sRect.left + sRect.width / 2 - 24}px`;
  img.style.top = `${sRect.top + sRect.height / 2 - 30}px`;
  document.body.appendChild(img);

  const dx = dRect.left + dRect.width / 2 - (sRect.left + sRect.width / 2);
  const dy = dRect.top + dRect.height / 2 - (sRect.top + sRect.height / 2);
  requestAnimationFrame(() => {
    img.style.transform = `translate(${dx}px, ${dy}px) scale(0.28)`;
    img.style.opacity = "0";
  });
  window.setTimeout(() => img.remove(), 480);
}

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_BAG_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.id === "string" && Number.isInteger(i.quantity) && i.quantity > 0) : [];
  } catch (_e) {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(STORAGE_BAG_KEY, JSON.stringify(state.cart));
  } catch (_e) {}
}

function addToBag(productId, triggerBtn = null) {
  const product = state.productById.get(productId);
  if (!product) return;
  const existing = state.cart.find((i) => i.id === productId);
  if (existing) existing.quantity += 1;
  else state.cart.push({ id: productId, quantity: 1 });
  saveCart();
  renderBag();

  const badge = $("#bag-count");
  badge.classList.remove("is-popped");
  void badge.offsetWidth;
  badge.classList.add("is-popped");

  if (triggerBtn) {
    const media = triggerBtn.closest(".product-card, .agent-product, .alt-mini-card")?.querySelector("img") || triggerBtn;
    flyToBag(media, product);
    if (!triggerBtn.classList.contains("detail-add")) {
      const orig = triggerBtn.innerHTML;
      triggerBtn.classList.add("is-added");
      triggerBtn.textContent = "Added ✓";
      window.setTimeout(() => {
        if (document.body.contains(triggerBtn)) {
          triggerBtn.classList.remove("is-added");
          triggerBtn.innerHTML = orig;
        }
      }, 1500);
    }
  }
  toast(`${product.title} added to your bag`);
}

function renderBag() {
  const totalCount = state.cart.reduce((s, i) => s + i.quantity, 0);
  const badge = $("#bag-count");
  badge.textContent = String(totalCount);
  badge.dataset.count = String(totalCount);
  badge.classList.toggle("has-items", totalCount > 0);
  $("#open-bag")?.setAttribute("aria-label", `Open bag, ${totalCount} ${totalCount === 1 ? "item" : "items"}`);

  const valid = state.cart.map((i) => ({ ...i, product: state.productById.get(i.id) })).filter((i) => i.product);
  const total = valid.reduce((s, i) => s + Number(i.product.price) * i.quantity, 0);
  $("#bag-items").innerHTML = valid
    .map(
      ({ product, quantity }) => `
      <article class="bag-item">
        ${productPictureHTML(product, { width: 72, height: 90 })}
        <div class="bag-item-info">
          <p>${escapeHTML(product.brand)} · ${escapeHTML(product.category)}</p>
          <h3>${escapeHTML(product.title)}</h3>
          <span>${product.size ? `Size ${escapeHTML(product.size)}` : "One size"} · ${escapeHTML(product.colour)}</span>
          <div class="bag-item-controls">
            <button class="quantity-button" type="button" data-action="quantity-down" data-product-id="${escapeHTML(product.product_id)}" aria-label="Decrease quantity">−</button>
            <span class="quantity-number">${quantity}</span>
            <button class="quantity-button" type="button" data-action="quantity-up" data-product-id="${escapeHTML(product.product_id)}" aria-label="Increase quantity">+</button>
            <button class="remove-item" type="button" data-action="remove" data-product-id="${escapeHTML(product.product_id)}">Remove</button>
          </div>
        </div>
        <strong class="bag-item-price">${money(Number(product.price) * quantity)}</strong>
      </article>`
    )
    .join("");
  $("#bag-empty").hidden = valid.length > 0;
  $("#bag-summary").hidden = valid.length === 0;
  $("#bag-total").textContent = money(total);
}

function handleCartAction(action, productId) {
  const item = state.cart.find((e) => e.id === productId);
  if (!item) return;
  if (action === "quantity-up") item.quantity += 1;
  if (action === "quantity-down") item.quantity = Math.max(1, item.quantity - 1);
  if (action === "remove") state.cart = state.cart.filter((e) => e.id !== productId);
  saveCart();
  renderBag();
}

/* --------------------------------------------------------------------------
 * Event Wiring
 * -------------------------------------------------------------------------- */

function bindEvents() {
  initDemoBanner();
  initScrollBehaviors();

  const input = $("#request-input");

  // Restore Agent details dev preference safely
  try {
    if (localStorage.getItem(STORAGE_DEV_DETAILS_KEY) === "1") {
      $("#agent-details-toggle")?.setAttribute("aria-pressed", "true");
      $("#agent-details-panel").hidden = false;
      $("#state-switcher-wrap").hidden = false;
    }
  } catch (_e) {}

  $("#agent-details-toggle")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    const next = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", String(next));
    $("#agent-details-panel").hidden = !next;
    $("#state-switcher-wrap").hidden = !next;
    try {
      localStorage.setItem(STORAGE_DEV_DETAILS_KEY, next ? "1" : "0");
    } catch (_e) {}
  });

  $("#copy-json-btn")?.addEventListener("click", async (e) => {
    const txt = $("#agent-details-json").textContent;
    try {
      await navigator.clipboard.writeText(txt);
      e.currentTarget.querySelector("span").textContent = "Copied";
      window.setTimeout(() => {
        e.currentTarget.querySelector("span").textContent = "Copy";
      }, 1400);
    } catch (_e) {}
  });

  // Dev/jury state switcher previewing all 8+ result states
  $("#dev-state-switcher")?.addEventListener("change", (e) => {
    const key = e.target.value;
    if (!key) {
      runLivePreview(input.value);
      return;
    }
    const mock = MOCK_STATES[key];
    if (!mock) return;
    input.value = mock.text || "";
    updateWordCounts(input.value);
    const local = analyzeTokensLocally(input.value);
    renderTokenHighlights(input.value, local.spans);
    renderSlotChips(mock.slots || {}, {
      unknownBrand: mock.unknown_brand || null,
      listening: key === "understanding" || key === "searching",
      conflictingField: mock.unmet_fields?.[0] || null,
    });
    renderNarrowingMeter(mock.narrowing_counts || [416]);
    renderResultStage(key, mock);
    if (["confident_match", "close_match", "needs_clarification", "no_match"].includes(key)) {
      animateCompletedTrace(mock);
      updateTelemetryPanel(mock);
    }
  });

  // Hard cases menu
  $("#hard-cases-btn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = $("#hard-cases-menu");
    const open = menu.hidden;
    menu.hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });

  // Keystroke predictive understanding (120ms debounce)
  input.addEventListener("input", () => {
    $("#dev-state-switcher").value = "";
    $("#note-field-group").classList.remove("is-invalid");
    $("#request-error").hidden = true;
    state.agent.overrides = {};
    state.agent.removedFields = [];
    state.agent.activeBaseFilters = null;
    updateWordCounts(input.value);
    const hasVal = Boolean(input.value.trim());
    $("#token-legend")?.classList.toggle("is-visible", state.agent.inputFocused || hasVal);
    setAgentStatus(hasVal ? "listening" : "ready");

    const local = analyzeTokensLocally(input.value);
    renderTokenHighlights(input.value, local.spans);
    computeGhostAndPredictions(input.value, local.slots, local.unknownBrand);

    window.clearTimeout(state.agent.debounceTimer);
    state.agent.debounceTimer = window.setTimeout(() => {
      runLivePreview(input.value);
    }, 120);
  });

  input.addEventListener("scroll", () => {
    $("#token-backdrop").scrollTop = input.scrollTop;
    $("#ghost-overlay").scrollTop = input.scrollTop;
  });

  input.addEventListener("focus", () => {
    state.agent.inputFocused = true;
    $("#token-legend")?.classList.add("is-visible");
    state.agent.updateMobileFocusBar?.();
  });

  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (document.activeElement?.id !== "mobile-focus-submit") {
        state.agent.inputFocused = false;
        $("#token-legend")?.classList.toggle("is-visible", Boolean(input.value.trim()));
        state.agent.updateMobileFocusBar?.();
      }
    }, 160);
  });

  $("#mobile-focus-submit")?.addEventListener("click", () => {
    state.agent.inputFocused = false;
    if (!input.value.trim()) {
      $("#ask")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
      input.focus();
      state.agent.updateMobileFocusBar?.();
      return;
    }
    state.agent.updateMobileFocusBar?.();
    $("#ask")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    runFullSubmit();
  });

  // Tab accepts ghost completion, Esc dismisses, Cmd/Ctrl+Enter submits
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && state.agent.ghostSuffix) {
      e.preventDefault();
      window.clearTimeout(state.agent.debounceTimer);
      input.value += state.agent.ghostSuffix;
      state.agent.ghostSuffix = "";
      $("#ghost-overlay").innerHTML = "";
      $("#ghost-hint").hidden = true;
      updateWordCounts(input.value);
      runLivePreview(input.value);
    } else if (e.key === "Escape" && state.agent.ghostSuffix) {
      e.preventDefault();
      state.agent.ghostSuffix = "";
      $("#ghost-overlay").innerHTML = "";
      $("#ghost-hint").hidden = true;
    } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runFullSubmit();
    }
  });

  $("#request-form").addEventListener("submit", (e) => {
    e.preventDefault();
    runFullSubmit();
  });

  $("#clear-agent-input")?.addEventListener("click", () => {
    window.clearTimeout(state.agent.debounceTimer);
    window.clearInterval(state.agent.typingSimTimer);
    if (state.agent.abortController) state.agent.abortController.abort();
    state.agent.requestSeq += 1;
    input.value = "";
    state.agent.overrides = {};
    state.agent.removedFields = [];
    state.agent.activeBaseFilters = null;
    $("#dev-state-switcher").value = "";
    updateWordCounts("");
    runLivePreview("");
    input.focus();
  });

  $("#load-sample").addEventListener("click", () => {
    state.exampleIndex = (state.exampleIndex + 1) % EXAMPLE_REQUESTS.length;
    typePromptAndRun(EXAMPLE_REQUESTS[state.exampleIndex]);
  });

  $("#slot-editor-close")?.addEventListener("click", closeSlotEditor);

  // Keyboard accessibility on slot chips (Backspace removes, Esc closes editor)
  $("#reading-list").addEventListener("keydown", (e) => {
    const trigger = e.target.closest("[data-slot-edit]");
    if (!trigger) return;
    const field = trigger.dataset.slotEdit;
    if ((e.key === "Backspace" || e.key === "Delete") && (state.agent.filters[field] || (field === "brand" && state.agent.unknownBrand))) {
      e.preventDefault();
      removeHeardSlot(field);
    } else if (e.key === "Escape") {
      closeSlotEditor();
    }
  });

  // Search + / shortcut
  const searchInput = $("#shop-search");
  const searchClear = $("#search-clear");
  const header = $("#top");
  const mobileSearchBtn = $("#mobile-search-toggle");

  const renderSearchPopover = (query) => {
    const pop = $("#header-search-popover");
    if (!pop) return;
    const q = comparable(query);
    if (q.length < 2) {
      pop.hidden = true;
      pop.innerHTML = "";
      return;
    }

    const matchedCats = state.categories
      .map((c) => c.name || c)
      .filter((name) => comparable(name).includes(q))
      .slice(0, 3);

    const matchedStyles = state.styles
      .filter((s) => comparable([s.title, s.brand, s.category, s.colour].join(" ")).includes(q))
      .slice(0, 4);

    if (!matchedCats.length && !matchedStyles.length) {
      pop.hidden = false;
      pop.innerHTML = `<div class="search-pop-empty">No quick matches for “${escapeHTML(query)}”</div>`;
      return;
    }

    pop.hidden = false;
    pop.innerHTML = `
      ${matchedCats.length ? `
        <div class="search-pop-cats">
          ${matchedCats
            .map((c) => `<button type="button" class="search-pop-cat" data-pop-category="${escapeHTML(c)}">${escapeHTML(c)}</button>`)
            .join("")}
        </div>` : ""}
      <div class="search-pop-items">
        ${matchedStyles
          .map(
            (s) => `
          <button type="button" class="search-pop-item" role="option" data-action="details" data-style-id="${escapeHTML(s.id)}">
            ${productPictureHTML(s, { width: 38, height: 48 })}
            <span class="search-pop-meta">
              <strong>${escapeHTML(s.title)}</strong>
              <span>${escapeHTML(s.brand)} · ${escapeHTML(s.colour)}</span>
            </span>
            <strong class="search-pop-price">${money(s.price)}</strong>
          </button>`
          )
          .join("")}
      </div>
      <button type="button" class="search-pop-all" id="search-pop-view-all">View all results in catalogue ↘</button>`;
  };

  searchInput.addEventListener("input", (e) => {
    state.filters.query = e.target.value;
    searchClear.hidden = !e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop();
    renderSearchPopover(e.target.value);
  });

  searchInput.addEventListener("focus", () => {
    if (searchInput.value.trim().length >= 2) renderSearchPopover(searchInput.value);
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && searchInput.value.trim()) {
      e.preventDefault();
      const pop = $("#header-search-popover");
      if (pop) pop.hidden = true;
      $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    } else if (e.key === "Escape") {
      const pop = $("#header-search-popover");
      if (pop) pop.hidden = true;
    }
  });

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.filters.query = "";
    searchClear.hidden = true;
    const pop = $("#header-search-popover");
    if (pop) {
      pop.hidden = true;
      pop.innerHTML = "";
    }
    state.visibleCount = PAGE_SIZE;
    renderShop();
    searchInput.focus();
  });

  mobileSearchBtn?.addEventListener("click", () => {
    const open = !header.classList.contains("search-open");
    header.classList.toggle("search-open", open);
    mobileSearchBtn.setAttribute("aria-expanded", String(open));
    if (open) searchInput.focus();
  });

  document.addEventListener("keydown", (e) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;
    if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (window.innerWidth <= 820) {
        header.classList.add("search-open");
        mobileSearchBtn?.setAttribute("aria-expanded", "true");
      }
      searchInput.focus();
    } else if (e.key === "Escape") {
      if (!$("#hard-cases-menu").hidden) {
        $("#hard-cases-menu").hidden = true;
        $("#hard-cases-btn").setAttribute("aria-expanded", "false");
      }
      if (!$("#slot-editor").hidden) closeSlotEditor();
      if (document.activeElement === searchInput) searchInput.blur();
    }
  });

  $("#colour-dropdown-trigger")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const pop = $("#colour-popover");
    const open = pop.hidden;
    pop.hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", String(open));
  });

  $("#brand-filter").addEventListener("change", (e) => {
    state.filters.brand = e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });
  $("#size-filter").addEventListener("change", (e) => {
    state.filters.size = e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });
  $("#sort-filter").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    renderShop();
  });
  let budgetDebounceTimer = null;
  $("#budget-filter").addEventListener("input", (e) => {
    state.filters.maxPrice = Number(e.target.value);
    $("#budget-value").textContent = money(state.filters.maxPrice);
    window.clearTimeout(budgetDebounceTimer);
    budgetDebounceTimer = window.setTimeout(() => {
      state.visibleCount = PAGE_SIZE;
      renderShop();
    }, 120);
  });

  $("#open-mobile-filters")?.addEventListener("click", (e) => {
    $("#mobile-brand-filter").value = state.filters.brand;
    $("#mobile-size-filter").value = state.filters.size;
    $("#mobile-budget-filter").value = String(state.filters.maxPrice);
    $("#mobile-budget-value").textContent = money(state.filters.maxPrice);
    $$("[data-mobile-colour]").forEach((b) => b.classList.toggle("is-active", comparable(b.dataset.mobileColour) === comparable(state.filters.colour)));
    openDialog($("#filter-sheet"), e.currentTarget);
  });
  $("#mobile-budget-filter")?.addEventListener("input", (e) => {
    $("#mobile-budget-value").textContent = money(Number(e.target.value));
  });
  $("#apply-mobile-filters")?.addEventListener("click", () => {
    state.filters.brand = $("#mobile-brand-filter").value;
    state.filters.size = $("#mobile-size-filter").value;
    state.filters.maxPrice = Number($("#mobile-budget-filter").value);
    state.filters.colour = $(".mobile-swatch-btn.is-active")?.dataset.mobileColour || "";
    $("#brand-filter").value = state.filters.brand;
    $("#size-filter").value = state.filters.size;
    $("#colour-filter").value = state.filters.colour;
    $("#budget-filter").value = String(state.filters.maxPrice);
    $("#budget-value").textContent = money(state.filters.maxPrice);
    state.visibleCount = PAGE_SIZE;
    renderShop();
    $("#filter-sheet").close();
  });
  $("#mobile-clear-filters")?.addEventListener("click", () => {
    clearFilters();
    $("#filter-sheet").close();
  });
  $("#empty-clear").addEventListener("click", clearFilters);
  $("#load-more").addEventListener("click", () => {
    state.visibleCount += PAGE_SIZE;
    renderShop();
  });

  $("#open-bag").addEventListener("click", (e) => openDialog($("#bag-drawer"), e.currentTarget));
  $("#checkout-demo").addEventListener("click", () => {
    $("#checkout-notice").hidden = false;
  });

  [$("#bag-drawer"), $("#detail-dialog"), $("#filter-sheet"), $("#info-dialog")].forEach(setupDialogFocusTrap);

  // Follow-up refinement submission
  document.addEventListener("submit", (e) => {
    if (e.target.id === "followup-form") {
      e.preventDefault();
      const val = $("#followup-input")?.value.trim();
      if (!val) return;
      runFullSubmit({ baseFilters: state.agent.filters, overrideText: val });
    }
  });

  const behindDemo = $("#behind-the-demo");
  behindDemo?.addEventListener("toggle", () => {
    if (!behindDemo.open || prefersReducedMotion() || behindDemo.dataset.counted === "1") return;
    behindDemo.dataset.counted = "1";
    const specs = [
      { idx: 0, end: 300, fmt: (v) => `${Math.round(v)} / 300` },
      { idx: 1, end: 42.2, fmt: (v) => `${v.toFixed(1)} / 100` },
      { idx: 3, end: 1.0, fmt: (v) => v.toFixed(2) },
    ];
    const dts = $$(".behind-demo-stats dt", behindDemo);
    const t0 = performance.now();
    const dur = 520;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      specs.forEach(({ idx, end, fmt }) => {
        if (dts[idx]) dts[idx].textContent = fmt(end * eased);
      });
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  document.addEventListener("click", handleDocumentClick);
}

function handleDocumentClick(event) {
  const hcWrap = $(".hard-cases-wrap");
  const hcMenu = $("#hard-cases-menu");
  if (hcMenu && !hcMenu.hidden && hcWrap && !hcWrap.contains(event.target)) {
    hcMenu.hidden = true;
    $("#hard-cases-btn").setAttribute("aria-expanded", "false");
  }

  const colourWrap = $("#colour-dropdown");
  const colourPop = $("#colour-popover");
  if (colourPop && !colourPop.hidden && colourWrap && !colourWrap.contains(event.target)) {
    colourPop.hidden = true;
    $("#colour-dropdown-trigger")?.setAttribute("aria-expanded", "false");
  }

  const searchCont = $("#header-search-container");
  const searchPop = $("#header-search-popover");
  if (searchPop && !searchPop.hidden && searchCont && !searchCont.contains(event.target)) {
    searchPop.hidden = true;
  }

  const popCat = event.target.closest("[data-pop-category]");
  if (popCat) {
    state.filters.category = popCat.dataset.popCategory || "";
    state.filters.query = "";
    $("#shop-search").value = "";
    $("#search-clear").hidden = true;
    if (searchPop) searchPop.hidden = true;
    state.visibleCount = PAGE_SIZE;
    renderShop();
    $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    return;
  }

  if (event.target.closest("#search-pop-view-all")) {
    if (searchPop) searchPop.hidden = true;
    $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    return;
  }

  const hcItem = event.target.closest("[data-hard-case]");
  if (hcItem) {
    $("#hard-cases-menu").hidden = true;
    $("#hard-cases-btn").setAttribute("aria-expanded", "false");
    typePromptAndRun(hcItem.dataset.hardCase);
    return;
  }

  const exampleBtn = event.target.closest("[data-example]");
  if (exampleBtn) {
    typePromptAndRun(exampleBtn.dataset.example || "");
    return;
  }

  const predBtn = event.target.closest("[data-prediction]");
  if (predBtn) {
    const input = $("#request-input");
    const add = predBtn.dataset.prediction;
    input.value = `${input.value.trim()} ${add}`.trim();
    updateWordCounts(input.value);
    runFullSubmit();
    return;
  }

  const clarifyBtn = event.target.closest("[data-clarify-val]");
  if (clarifyBtn) {
    const field = clarifyBtn.dataset.clarifyField;
    const val = clarifyBtn.dataset.clarifyVal;
    state.agent.overrides[field] = val;
    runFullSubmit({ preserveAdjustments: true, baseFilters: state.agent.filters });
    return;
  }

  const quickRefine = event.target.closest("[data-quick-refine]");
  if (quickRefine) {
    runFullSubmit({ baseFilters: state.agent.filters, overrideText: quickRefine.dataset.quickRefine });
    return;
  }

  const fbBtn = event.target.closest("[data-feedback]");
  if (fbBtn) {
    state.agent.feedbackVote = fbBtn.dataset.feedback;
    $$("[data-feedback]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.feedback === state.agent.feedbackVote)));
    const reasons = $("#feedback-reasons");
    if (reasons) reasons.hidden = state.agent.feedbackVote !== "down";
    if (state.agent.feedbackVote === "up") toast("Thanks — feedback recorded for this session");
    return;
  }

  const fbReason = event.target.closest("[data-fb-reason]");
  if (fbReason) {
    toast(`Feedback noted: ${fbReason.dataset.fbReason}`);
    $("#feedback-reasons").hidden = true;
    return;
  }

  const slotRemove = event.target.closest("[data-slot-remove]");
  if (slotRemove) {
    removeHeardSlot(slotRemove.dataset.slotRemove);
    return;
  }

  const slotEdit = event.target.closest("[data-slot-edit]");
  if (slotEdit) {
    const f = slotEdit.dataset.slotEdit;
    if (state.agent.editingField === f) closeSlotEditor();
    else openSlotEditor(f);
    return;
  }

  const clearChip = event.target.closest("[data-clear-filter]");
  if (clearChip) {
    const key = clearChip.dataset.clearFilter;
    clearChip.classList.add("is-removing");
    window.setTimeout(() => {
      if (key === "query") {
        state.filters.query = "";
        $("#shop-search").value = "";
        $("#search-clear").hidden = true;
      } else if (key === "category") state.filters.category = "";
      else if (key === "brand") {
        state.filters.brand = "";
        $("#brand-filter").value = "";
      } else if (key === "colour") {
        state.filters.colour = "";
        $("#colour-filter").value = "";
      } else if (key === "size") {
        state.filters.size = "";
        $("#size-filter").value = "";
      } else if (key === "maxPrice") {
        state.filters.maxPrice = state.maxPrice;
        $("#budget-filter").value = String(state.maxPrice);
        $("#budget-value").textContent = money(state.maxPrice);
      }
      state.visibleCount = PAGE_SIZE;
      renderShop();
    }, prefersReducedMotion() ? 0 : 150);
    return;
  }

  if (event.target.closest("#inline-clear-all")) {
    clearFilters();
    return;
  }

  const colourPick = event.target.closest("[data-colour-pick]");
  if (colourPick) {
    state.filters.colour = colourPick.dataset.colourPick || "";
    $("#colour-filter").value = state.filters.colour;
    $("#colour-popover").hidden = true;
    $("#colour-dropdown-trigger")?.setAttribute("aria-expanded", "false");
    state.visibleCount = PAGE_SIZE;
    renderShop();
    return;
  }

  const mobileColour = event.target.closest("[data-mobile-colour]");
  if (mobileColour) {
    $$("[data-mobile-colour]").forEach((b) => b.classList.remove("is-active"));
    mobileColour.classList.add("is-active");
    return;
  }

  const infoTrigger = event.target.closest("[data-info-modal]");
  if (infoTrigger) {
    const info = INFO_CONTENT[infoTrigger.dataset.infoModal];
    if (info) {
      $("#info-dialog-eyebrow").textContent = info.eyebrow;
      $("#info-dialog-title").textContent = info.title;
      $("#info-dialog-body").innerHTML = info.html;
      openDialog($("#info-dialog"), infoTrigger);
    }
    return;
  }

  const control = event.target.closest("[data-action], [data-close-dialog], [data-category]");
  if (!control) return;

  if (control.hasAttribute("data-close-dialog")) {
    control.closest("dialog")?.close();
    return;
  }
  if (control.hasAttribute("data-category")) {
    state.filters.category = control.dataset.category || "";
    state.visibleCount = PAGE_SIZE;
    renderShop();
    return;
  }

  const { action, styleId, productId } = control.dataset;
  if (action === "details") {
    const sp = $("#header-search-popover");
    if (sp) sp.hidden = true;
    openDetails(styleId, productId || "", control);
  }
  else if (action === "card-size-pick") {
    state.selectedCardSize.set(styleId, productId);
    renderShop();
  } else if (action === "close-inline-size") {
    state.inlineSizeOpenId = null;
    renderShop();
  } else if (action === "quick-add") {
    const style = state.stylesById.get(styleId);
    const avail = style ? getMatchingVariants(style) : [];
    const chosenId = state.selectedCardSize.get(styleId);
    if (avail.length <= 1 || chosenId) addToBag(chosenId || avail[0]?.product_id || productId, control);
    else {
      state.inlineSizeOpenId = styleId;
      renderShop();
    }
  } else if (action === "confirm-inline-add") {
    addToBag(productId, control);
    state.inlineSizeOpenId = null;
    renderShop();
  } else if (action === "detail-add") {
    const sel = $("#detail-size")?.value;
    if (sel) {
      addToBag(sel, control);
      $("#detail-dialog").close();
    }
  } else if (action === "agent-add") addToBag(productId, control);
  else if (action === "see-similar") {
    state.filters.category = control.dataset.category || "";
    state.filters.colour = "";
    state.visibleCount = PAGE_SIZE;
    renderShop();
    $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  } else if (["quantity-up", "quantity-down", "remove"].includes(action)) {
    handleCartAction(action, productId);
  }
}

function setupMotion() {
  if (prefersReducedMotion()) return;
  document.body.classList.add("motion-ready");
  if (!("IntersectionObserver" in window)) return;

  const targets = $$(".shop-heading, .how-header, .how-step");
  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("is-visible");
        obs.unobserve(e.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );
  targets.forEach((t, i) => {
    t.classList.add("will-reveal");
    t.style.transitionDelay = `${(i % 3) * 55}ms`;
    obs.observe(t);
  });
}

async function init() {
  setupMotion();
  bindEvents();
  renderResultStage("idle");
  state.cart = loadCart();

  try {
    const response = await fetch("/api/catalogue", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.products)) throw new Error("The catalogue could not be loaded.");

    state.products = data.products.map((p) => ({ ...p, price: Number(p.price) }));
    state.productById = new Map(state.products.map((p) => [p.product_id, p]));
    state.styles = groupStyles(state.products);
    state.stylesById = new Map(state.styles.map((s) => [s.id, s]));
    state.categories = data.categories || [];
    state.brands = data.brands || [];
    state.colours = data.colours || [];
    state.sizes = data.sizes || [];
    state.minPrice = Number(data.price_min) || 350;
    state.maxPrice = Number(data.price_max) || 8899;

    $("#style-count").textContent = state.styles.length.toLocaleString("en-IN");
    $("#listing-count").textContent = state.products.length.toLocaleString("en-IN");

    renderCategories();
    populateFacets();
    renderShop();
    renderBag();
    renderNarrowingMeter([state.styles.length]);
  } catch (error) {
    $("#product-grid").setAttribute("aria-busy", "false");
    $("#product-grid").innerHTML = "";
    $("#results-count").textContent = `${error.message} Reload the page to try again.`;
    $("#category-chips").innerHTML = "";
  }
}

init();
