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
const STORAGE_SPARK_KEY = "onlysell-success-spark-fired";

const CATEGORY_SIZE_SETS = {
  backpacks: [],
  caps: [],
  headphones: [],
  wallets: [],
  watches: [],
  "running shoes": ["6", "7", "8", "9", "10", "11"],
  sneakers: ["6", "7", "8", "9", "10", "11"],
  sandals: ["6", "7", "8", "9", "10"],
  jeans: ["28", "30", "32", "34", "36"],
  apparel: ["XS", "S", "M", "L", "XL", "XXL"],
};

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

const LOCAL_AMBIGUOUS_WORDS = new Set([
  "shoes", "shoe", "footwear", "gym", "workout", "office", "wedding", "travel", "tops", "pants",
  "size", "show", "me", "if", "you", "have", "it", "for", "with", "looking", "need", "want", "find",
  "something", "please", "colour", "color", "budget", "rupees", "make", "more", "under", "below",
]);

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
    playingExampleText: "",
    placeholderTimer: null,
    debounceTimer: null,
    abortController: null,
    filters: {},
    prevSlots: {},
    corrections: [],
    decodedTokens: new Set(),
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
    runnerUpOffset: 0,
  },
  evalAccordionCounted: false,
  priceSliderTimer: null,
  priceLabelRaf: 0,
  searchDdTimer: null,
  searchDdIndex: -1,
  lastToastUndo: null,
  titleBase: document.title,
  voiceController: null,
};

const M = () => window.OnlySellMotion || {};
const prefersReducedMotion = () =>
  M().isReducedMotion ? M().isReducedMotion() : window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

  // Multi-word / prefixed size phrases (e.g. "size 6", "uk 6", "size XXL")
  const sizeMap = new Map(state.sizes.map((s) => [s.toLowerCase(), s]));
  const sizePhraseRe = /\b(?:size|sz|uk)\s*[:#-]?\s*(xxs|xs|s|m|l|xl|xxl|xxxl|28|30|32|34|36|6|7|8|9|10|11)\b/gi;
  let sm;
  while ((sm = sizePhraseRe.exec(text)) !== null) {
    const canonSize = sizeMap.get(sm[1].toLowerCase()) || sm[1].toUpperCase();
    slots.size = canonSize;
    spans.push({ start: sm.index, end: sm.index + sm[0].length, type: "size", label: canonSize });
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

  // F1.4 Support "actually <new>, not <old>" & correction history tracking in live parser
  const negRe = /\b(?:not|instead of|rather than|no more)\s+(?:size\s+|in\s+|under\s+|₹\s*)?([a-z0-9,₹]+)/gi;
  const negatedRanges = [];
  let nm;
  while ((nm = negRe.exec(text)) !== null) {
    negatedRanges.push({ start: nm.index, end: nm.index + nm[0].length, tok: nm[1].replace(/[,\s₹]+/g, "").toLowerCase() });
  }
  const slotByFieldHistory = { category: [], colour: [], size: [], brand: [], max_price: [] };
  const spanToField = { category: "category", colour: "colour", size: "size", brand: "brand", budget: "max_price" };
  spans.sort((a, b) => a.start - b.start);
  spans.forEach((sp) => {
    const f = spanToField[sp.type];
    const isNegated = negatedRanges.some((nr) => sp.start >= nr.start && sp.end <= nr.end);
    sp.isNegated = isNegated;
    if (!f) return;
    if (!isNegated) slotByFieldHistory[f].push(sp.label);
  });
  Object.entries(slotByFieldHistory).forEach(([field, list]) => {
    if (list.length) slots[field] = list[list.length - 1];
  });

  const localCorrections = [];
  Object.entries(slotByFieldHistory).forEach(([field, list]) => {
    if (list.length >= 2 && comparable(list[0]) !== comparable(list[list.length - 1])) {
      const firstIdx = spans.findIndex((sp) => spanToField[sp.type] === field && comparable(sp.label) === comparable(list[0]));
      if (firstIdx >= 0) spans[firstIdx].isNegated = true;
      localCorrections.push({ field, from: list[0], to: list[list.length - 1] });
    } else if (negatedRanges.length) {
      for (const nr of negatedRanges) {
        const negMatch = spans.find((sp) => sp.start >= nr.start && sp.end <= nr.end && spanToField[sp.type] === field);
        if (negMatch && list.length && comparable(negMatch.label) !== comparable(list[list.length - 1])) {
          const dupIdx = spans.findIndex((sp) => spanToField[sp.type] === field && comparable(sp.label) === comparable(negMatch.label));
          if (dupIdx >= 0) spans[dupIdx].isNegated = true;
          localCorrections.push({ field, from: negMatch.label, to: list[list.length - 1] });
        }
      }
    }
  });

  return { slots, spans, unknownBrand, corrections: localCorrections };
}

function scrambleTextStep(spanEl, targetWord) {
  if (!spanEl || prefersReducedMotion() || targetWord.length > 12) return;
  const chars = "abcdefghijklmnopqrstuvwxyz";
  let step = 0;
  const maxSteps = 5;
  const tick = () => {
    step += 1;
    if (!document.body.contains(spanEl)) return;
    if (step >= maxSteps) {
      spanEl.textContent = targetWord;
      return;
    }
    const revealed = Math.floor((step / maxSteps) * targetWord.length);
    let out = targetWord.slice(0, revealed);
    for (let i = revealed; i < targetWord.length; i += 1) {
      out += chars[(targetWord.charCodeAt(i) + step * 7) % chars.length];
    }
    spanEl.textContent = out;
    window.setTimeout(tick, 44);
  };
  tick();
}

function renderTokenHighlights(text, spans) {
  const backdrop = $("#token-backdrop");
  const shapeWrap = $("#token-shape-wrap");
  const shapeList = $("#token-shape-list");
  const srEl = $("#token-sr-summary");
  if (!backdrop) return;
  if (!text) {
    backdrop.innerHTML = "";
    state.agent.decodedTokens.clear();
    if (shapeWrap) shapeWrap.hidden = true;
    if (shapeList) shapeList.innerHTML = "";
    if (srEl) srEl.textContent = "";
    return;
  }
  const typeNames = { category: "Category", brand: "Brand", colour: "Colour", size: "Size", budget: "Budget", unknown: "External brand" };
  let html = "";
  let shapeHtml = "";
  let cursor = 0;
  const newlyAddedKeys = [];
  const srParts = [];

  spans.forEach((sp) => {
    if (sp.start < cursor) return;
    if (sp.start > cursor) {
      const plainChunk = text.slice(cursor, sp.start).trim();
      html += escapeHTML(text.slice(cursor, sp.start));
      if (plainChunk) {
        shapeHtml += `<span class="shape-plain">${escapeHTML(plainChunk)}</span>`;
      }
    }
    const wordSlice = text.slice(sp.start, sp.end);
    const attrName = typeNames[sp.type] || sp.type;
    const cls = sp.type === "unknown" ? "tok-unknown" : `tok-${sp.type}`;
    const key = `${sp.type}:${sp.start}:${wordSlice}`;
    const isFresh = !state.agent.decodedTokens.has(key);
    if (isFresh) {
      state.agent.decodedTokens.add(key);
      newlyAddedKeys.push({ key, word: wordSlice });
    }
    srParts.push(`${sp.isNegated ? "Superseded " : ""}${attrName} ${sp.label}`);
    html += `<mark class="${cls}${sp.isNegated ? " is-superseded" : ""}" data-tok-key="${escapeHTML(key)}" data-slot-label="${escapeHTML(attrName)}" aria-label="${escapeHTML(wordSlice)} — ${escapeHTML(attrName)}">${escapeHTML(wordSlice)}</mark>`;
    if (sp.isNegated) {
      shapeHtml += `<del class="shape-tok-del" title="Replaced ${escapeHTML(attrName)}">${escapeHTML(wordSlice)}</del>`;
    } else {
      shapeHtml += `<button type="button" class="shape-tok ${cls}" data-attr="${escapeHTML(attrName)}" aria-label="${escapeHTML(wordSlice)} (${escapeHTML(attrName)})">${escapeHTML(wordSlice)}<span class="shape-tok-badge">${escapeHTML(attrName)}</span></button>`;
    }
    cursor = sp.end;
  });
  if (cursor < text.length) {
    const tail = text.slice(cursor);
    html += escapeHTML(tail);
    if (tail.trim()) shapeHtml += `<span class="shape-plain">${escapeHTML(tail.trim())}</span>`;
  }
  backdrop.innerHTML = html + "\n";
  backdrop.scrollTop = $("#request-input").scrollTop;

  const srSummary = srParts.length ? `Recognised ${srParts.join(", ")}` : "";
  if (shapeWrap && shapeList) {
    if (spans.length) {
      shapeList.innerHTML = shapeHtml;
      shapeList.setAttribute("aria-label", srSummary || "How your request is taking shape");
      shapeWrap.hidden = false;
    } else {
      shapeList.innerHTML = "";
      shapeList.setAttribute("aria-label", "How your request is taking shape");
      shapeWrap.hidden = true;
    }
  }

  if (srEl) srEl.textContent = srSummary;
  if (newlyAddedKeys.length && !prefersReducedMotion()) {
    newlyAddedKeys.forEach(({ key, word }) => {
      const mk = backdrop.querySelector(`mark[data-tok-key="${CSS.escape(key)}"]`);
      if (mk) scrambleTextStep(mk, word);
    });
  }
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

  const dotsWrap = $("#narrowing-dots");
  if (dotsWrap) {
    const aliveDots = finalCount === 0 ? 0 : Math.max(1, Math.min(5, Math.ceil((finalCount / Math.max(1, total)) * 5)));
    $$(".nf-dot", dotsWrap).forEach((dot, idx) => {
      dot.classList.toggle("is-alive", idx < aliveDots);
      dot.classList.toggle("is-dropped", idx >= aliveDots);
    });
  }
}

function displaySlotValue(field, value) {
  if (value === undefined || value === null || value === "") return "Not heard";
  if (field === "max_price") return `≤ ${money(value)}`;
  if (field === "category") return String(value).replace(/\b\w/g, (c) => c.toUpperCase());
  return String(value);
}

function renderSlotChips(
  filters = {},
  { unknownBrand = null, listening = false, conflictingField = null, corrections = [] } = {}
) {
  let validCount = 0;
  let conflictValueCount = 0;
  const correctionByField = new Map((corrections || []).map((c) => [c.field, c]));

  FILTER_FIELDS.forEach(([field]) => {
    const chip = $(`#reading-list .slot-chip[data-field="${field}"]`);
    if (!chip) return;
    const valRow = $(".slot-value-row", chip);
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

    const prevRaw = state.agent.prevSlots[field];
    const prevText = valEl.textContent;
    const prevFound = chip.classList.contains("is-found");
    const nextText = isUnknownBrand ? `${unknownBrand} (?)` : displaySlotValue(field, value);

    const corr = correctionByField.get(field);
    const oldValChanged =
      corr?.from ||
      (prevRaw !== undefined && prevRaw !== null && prevRaw !== "" && value && comparable(prevRaw) !== comparable(value)
        ? prevRaw
        : null);

    chip.classList.toggle("is-found", filled);
    chip.classList.toggle("is-conflicting", isConflict);
    chip.classList.toggle("is-listening", listening && !filled && !isConflict);
    chip.classList.toggle("is-empty", !listening && !filled && !isConflict);

    chip.classList.remove("is-newly-found", "is-conflict-shake");
    if (filled && (!prevFound || prevText !== nextText)) {
      void chip.offsetWidth;
      chip.classList.add("is-newly-found");
      M().springPop?.(chip, { fromScale: 0.92, duration: 280 });
    } else if (isConflict) {
      void chip.offsetWidth;
      chip.classList.add("is-conflict-shake");
    }

    if (iconEl) {
      iconEl.textContent = isConflict ? "?" : filled ? "✓" : "";
    }
    chip.dataset.tooltip = isUnknownBrand ? `Brand: ${unknownBrand} is not stocked` : "";
    valEl.textContent = nextText;

    // F1.4 Strikethrough old value morph + persistent "Updated from ..." caption when inline correction exists
    chip.querySelectorAll(".slot-old-val, .slot-updated-note").forEach((n) => n.remove());
    if (oldValChanged && (filled || isConflict)) {
      const oldLabel = displaySlotValue(field, oldValChanged);
      const del = document.createElement("del");
      del.className = "slot-old-val";
      del.textContent = oldLabel;
      valRow?.insertBefore(del, valEl);
      if (!corr?.from && !prefersReducedMotion()) {
        window.setTimeout(() => del.remove(), 420);
      }

      const note = document.createElement("span");
      note.className = "slot-updated-note";
      note.textContent = `Updated from ${oldLabel}`;
      chip.querySelector(".slot-trigger")?.appendChild(note);
      if (!corr?.from) {
        window.setTimeout(() => note.classList.add("is-fading"), 2200);
        window.setTimeout(() => note.remove(), 2550);
      }
    }

    state.agent.prevSlots[field] = value ?? null;
    if (removeBtn) removeBtn.hidden = (!filled && !isConflict) || state.agent.running;
  });

  // Progress bar strictly matches populated chips (0/5 = empty)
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

function updateConfidenceBar(uiState, confidence = 0) {
  const wrap = $("#live-confidence-bar");
  const fill = $("#conf-meter-fill");
  const outLabel = $("#conf-outcome-label");
  if (!wrap || !fill || !outLabel) return;

  const [listenStep, narrowStep] = $$(".conf-step", wrap);
  wrap.className = "live-confidence-bar";
  [listenStep, narrowStep, outLabel].forEach((s) => s?.classList.remove("is-passed", "is-current"));

  const pct = Math.max(0.08, Math.min(1, Number(confidence) || 0));
  if (uiState === "idle") {
    wrap.classList.add("is-idle");
    listenStep?.classList.add("is-current");
    outLabel.textContent = "Awaiting clues";
    fill.style.transform = "scaleX(0.1)";
  } else if (uiState === "typing" || uiState === "understanding" || uiState === "searching") {
    wrap.classList.add("is-typing");
    listenStep?.classList.add("is-passed");
    narrowStep?.classList.add("is-current");
    outLabel.textContent = uiState === "searching" ? "Checking match…" : "Building preview";
    fill.style.transform = `scaleX(${Math.max(0.28, pct * 0.85)})`;
  } else if (uiState === "confident_match" && pct >= 0.72) {
    wrap.classList.add("is-confident");
    listenStep?.classList.add("is-passed");
    narrowStep?.classList.add("is-passed");
    outLabel.classList.add("is-current");
    outLabel.textContent = `High confidence match · ${Math.round(pct * 100)}%`;
    fill.style.transform = `scaleX(${pct})`;
  } else if (uiState === "close_match" || (uiState === "confident_match" && pct < 0.72)) {
    wrap.classList.add("is-close");
    listenStep?.classList.add("is-passed");
    narrowStep?.classList.add("is-passed");
    outLabel.classList.add("is-current");
    outLabel.textContent = `Close match · ${Math.round(pct * 100)}%`;
    fill.style.transform = `scaleX(${Math.max(0.45, pct)})`;
  } else if (uiState === "needs_clarification") {
    wrap.classList.add("is-clarify");
    listenStep?.classList.add("is-passed");
    narrowStep?.classList.add("is-passed");
    outLabel.classList.add("is-current");
    outLabel.textContent = "Need one detail";
    fill.style.transform = "scaleX(0.42)";
  } else {
    wrap.classList.add("is-abstain");
    listenStep?.classList.add("is-passed");
    narrowStep?.classList.add("is-passed");
    outLabel.classList.add("is-current");
    outLabel.textContent = uiState === "error" ? "Service unavailable" : "Not in catalogue";
    fill.style.transform = "scaleX(0.12)";
  }
}

function setThinkingIndicators(mode) {
  const orb = $("#thinking-orb");
  const hb = $("#agent-heartbeat");
  if (orb) {
    orb.className = `thinking-orb is-${mode}`;
  }
  if (hb) {
    hb.classList.toggle("is-thinking", mode === "thinking");
  }
  if (mode === "thinking") {
    document.title = `Thinking… · ${state.titleBase}`;
  } else {
    document.title = state.titleBase;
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

  const orbState = data.action === "commit" ? "match" : data.action === "clarify" ? "clarify" : "abstain";
  const finalStepStatus = data.action === "commit" && data.result_state === "confident_match" ? "done" : "warn";
  const corrSteps = (data.corrections || []).map((c) => ({
    text: `Corrected ${c.field}: ${displaySlotValue(c.field, c.from)} → ${displaySlotValue(c.field, c.to)}`,
    status: "done",
  }));

  const steps = [
    ...corrSteps,
    { text: `Understood the request (${slotList || (data.unknown_brand ? `unknown: ${data.unknown_brand}` : "0 details")})`, status: "done" },
    { text: `Searched catalogue (${data.searches || 1} search · ${state.styles.length || 416} styles · ${data.latency_ms || 4} ms)`, status: "done" },
    { text: `Narrowed to ${data.candidates_count ?? (data.alternatives?.length || 0)} candidates`, status: "done" },
    { text: data.unmet_fields?.length ? `Checked constraints (unmet: ${data.unmet_fields.join(", ")})` : "Checked constraints (all satisfied)", status: data.unmet_fields?.length ? "warn" : "done" },
    { text: finalVerb, status: finalStepStatus },
  ];

  if (prefersReducedMotion()) {
    setThinkingIndicators(orbState);
    renderTrace(steps, finalVerb);
    return;
  }

  // Staggered spinner -> check reveal (100ms per step) + G3.1 orb morph
  setThinkingIndicators("thinking");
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
        setThinkingIndicators(orbState);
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

function fireSuccessMicroSpark(badgeEl) {
  if (!badgeEl || prefersReducedMotion()) return;
  let fired = false;
  try {
    fired = sessionStorage.getItem(STORAGE_SPARK_KEY) === "1";
  } catch (_e) {}
  if (fired) return;
  try {
    sessionStorage.setItem(STORAGE_SPARK_KEY, "1");
  } catch (_e) {}

  for (let i = 0; i < 8; i += 1) {
    const spark = document.createElement("span");
    spark.className = "match-spark";
    const angle = (Math.PI * 2 * i) / 8;
    const dist = 16 + (i % 2) * 8;
    spark.style.setProperty("--sx", `${(Math.cos(angle) * dist).toFixed(1)}px`);
    spark.style.setProperty("--sy", `${(Math.sin(angle) * dist).toFixed(1)}px`);
    badgeEl.appendChild(spark);
    window.setTimeout(() => spark.remove(), 480);
  }
}

function buildSpokenMatchSummary(product, uiState, data) {
  if (uiState === "no_match") {
    return data.unknown_brand
      ? `We don't carry ${data.unknown_brand}. Here are similar styles in our catalogue.`
      : "No item matched all of those constraints. Try relaxing one detail chip.";
  }
  if (uiState === "needs_clarification") {
    return data.clarification?.question || "Which category are you looking for?";
  }
  if (!product) return "";
  const pct = Math.round((Number(data.confidence) || 0.9) * 100);
  return `${uiState === "close_match" ? "Closest match" : "High confidence match"} at ${pct} percent: ${product.title} for ${product.price} rupees.`;
}

function renderFollowupAndFeedbackHTML(hasAlternatives = false) {
  const vote = state.agent.feedbackVote;
  return `
    <div class="one-tap-refinements" role="group" aria-label="One-tap refinements">
      <button type="button" class="refine-pill" data-refine-pill="cheaper">Cheaper</button>
      <button type="button" class="refine-pill" data-refine-pill="colour">Different colour</button>
      ${hasAlternatives ? `<button type="button" class="refine-pill" data-refine-pill="next">Next closest</button>` : ""}
    </div>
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
  updateConfidenceBar(uiState, data.confidence);

  const kStrip = $("#karaoke-strip");
  if (kStrip && uiState === "idle") kStrip.hidden = true;

  stage.classList.remove("match-arrived");

  if (uiState === "idle") {
    setThinkingIndicators("idle");
    stage.innerHTML = `
      <div class="result-idle-card">
        <span class="match-rule" aria-hidden="true"></span>
        <div>
          <p class="match-title">Start typing to watch the agent narrow down</p>
          <p>As you type, recognised clues light up, the candidate pool shrinks, and OnlySell commits only when confident.</p>
        </div>
      </div>`;
    return;
  }

  if (uiState === "understanding" || uiState === "searching") {
    setThinkingIndicators("thinking");
    stage.innerHTML = `
      <div class="result-idle-card" style="display:block;">
        <div>
          <p class="match-title">${uiState === "understanding" ? "Understanding your request…" : "Searching 416 styles…"}</p>
          <p>Checking category, colour, size, brand, and ₹ budget constraints.</p>
          <div class="candidate-scan-row" aria-hidden="true">
            <span class="scan-thumb"></span><span class="scan-thumb"></span><span class="scan-thumb"></span>
            <span class="scan-thumb"></span><span class="scan-thumb"></span><span class="scan-thumb"></span>
            <span class="scan-beam"></span>
          </div>
        </div>
      </div>`;
    return;
  }

  if (uiState === "error") {
    setThinkingIndicators("abstain");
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
    setThinkingIndicators("abstain");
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
          <button type="button" class="button-ghost-link" data-action="speak-match">Listen</button>
        </div>
        <h3>${escapeHTML(brandMsg)}</h3>
        <p>${escapeHTML(subMsg)}</p>
      </div>
      ${renderAlternativesStrip(data.alternatives || [], "Closest in the catalogue:")}`;
    return;
  }

  if (uiState === "needs_clarification") {
    setThinkingIndicators("clarify");
    stage.classList.add("match-arrived");
    const clar = data.clarification || {
      field: "category",
      question: "Which type of item would you like to see?",
      options: ["running shoes", "sneakers", "sandals"],
    };
    stage.innerHTML = `
      <div class="result-clarify-card">
        <div class="agent-product-top">
          <span class="conf-badge is-amber">Need one detail</span>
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
  const allAlts = data.alternatives || [];
  let product = data.product;
  let altsToShow = allAlts;
  if (state.agent.runnerUpOffset > 0 && allAlts.length) {
    const idx = (state.agent.runnerUpOffset - 1) % allAlts.length;
    product = allAlts[idx];
    altsToShow = [data.product, ...allAlts.filter((a) => a.product_id !== product.product_id)].filter(Boolean);
  }
  if (!product) {
    renderResultStage("idle");
    return;
  }

  const isPreview = uiState === "typing";
  const rawConf = Number(data.confidence) || (uiState === "close_match" ? 0.52 : 0.94);
  const isClose = uiState === "close_match" || (!isPreview && rawConf < 0.72);
  const confPct = Math.round(rawConf * 100);
  const r = 5.5;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - confPct / 100);

  const badgeClass = isPreview ? "is-preview" : isClose ? "is-amber" : "";
  const badgeText = isPreview
    ? `Preview, not final · ${confPct}%`
    : isClose
    ? `Close match · ${confPct}%`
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

  setThinkingIndicators(isPreview ? "thinking" : "match");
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
              <circle class="ring-fg" cx="7" cy="7" r="${r}" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${circ.toFixed(1)}" data-target-offset="${dashOffset.toFixed(1)}" />
            </svg>
            <span class="conf-badge-label">${escapeHTML(badgeText)}</span>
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
          <summary>Why it fits (${checks.filter((c) => c.status === "matched").length} matched)</summary>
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
                <button class="button button-dark button-primary" type="button" data-action="agent-add" data-product-id="${pid}">
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M6 8h12l1 12H5L6 8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 11v6M9 14h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                  <span>Add to shortlist</span>
                </button>
                <button class="button button-outline" type="button" data-action="see-similar" data-category="${escapeHTML(product.category)}">
                  <span>See similar</span>
                </button>
                <button class="button-ghost-link" type="button" data-action="speak-match">Listen</button>
                ${
                  matchedStyle
                    ? `<button class="button-ghost-link" type="button" data-action="details" data-style-id="${escapeHTML(matchedStyle.id)}" data-product-id="${pid}">Full details</button>`
                    : ""
                }
              </div>`
        }
      </div>
    </article>
    ${isPreview ? "" : renderAlternativesStrip(altsToShow)}
    ${isPreview ? "" : renderFollowupAndFeedbackHTML(allAlts.length > 0)}`;

  // G3.5 Draw confidence SVG ring & G3.7 single session spark flourish + G6.11 haptic
  const ringFg = stage.querySelector(".ring-fg");
  if (ringFg) {
    requestAnimationFrame(() => {
      ringFg.style.strokeDashoffset = ringFg.dataset.targetOffset || dashOffset.toFixed(1);
    });
  }
  if (!isPreview && !isClose) {
    fireSuccessMicroSpark(stage.querySelector(".conf-badge"));
    M().hapticTap?.(10);
  }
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
    corrections: payload.corrections || [],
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
    renderTokenHighlights("", []);
    renderSlotChips({});
    renderNarrowingMeter([state.styles.length || 416]);
    computeGhostAndPredictions("", {}, null);
    renderResultStage("idle");
    renderTrace([{ text: "Understood the request", status: "pending" }, { text: "Searched catalogue (416 styles)", status: "pending" }, { text: "Narrowed candidates", status: "pending" }, { text: "Checked constraints", status: "pending" }, { text: "Decision pending", status: "pending" }], "Agent ready — awaiting your note");
    return;
  }

    const local = analyzeTokensLocally(text);
    renderTokenHighlights(text, local.spans);
    computeGhostAndPredictions(text, local.slots, local.unknownBrand);
    const { trail, topStyle } = computeLocalNarrowing(local.slots);
    renderNarrowingMeter(trail);
    renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, listening: true, corrections: local.corrections });
    state.agent.corrections = local.corrections || [];

  // Cancel any stale in-flight request
  if (state.agent.abortController) state.agent.abortController.abort();
  const controller = new AbortController();
  state.agent.abortController = controller;

  const typingInd = $("#typing-indicator");
  if (typingInd) typingInd.hidden = false;

  try {
    const res = await postAnticipate({ request: trimmed, mode: "preview" }, controller.signal);
    if (controller.signal.aborted || state.agent.running || reqSeq !== state.agent.requestSeq) return;
    const result = res.result || {};
    state.agent.filters = result.slots || result.filters || local.slots;
    state.agent.unknownBrand = result.unknown_brand || local.unknownBrand;

    renderSlotChips(state.agent.filters, {
      unknownBrand: state.agent.unknownBrand,
      listening: false,
      corrections: result.corrections || local.corrections,
    });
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
    if (typingInd && !controller.signal.aborted) typingInd.hidden = true;
  }
}

async function runFullSubmit({ preserveAdjustments = false, baseFilters = null, overrideText = null } = {}) {
  const input = $("#request-input");
  const errorEl = $("#request-error");
  const wrap = $("#note-field-group");
  const request = (overrideText ?? input.value).trim();

  window.clearTimeout(state.agent.debounceTimer);
  window.clearTimeout(state.agent.typingSimTimer);
  state.agent.playingExampleText = "";
  state.agent.runnerUpOffset = 0;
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
  $("#typing-indicator").hidden = false;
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
    const mergedCorrections = result.corrections?.length ? result.corrections : local.corrections || [];
    state.agent.corrections = mergedCorrections;

    renderTokenHighlights(input.value, local.spans);
    renderSlotChips(state.agent.filters, {
      unknownBrand: state.agent.unknownBrand,
      listening: false,
      conflictingField: result.unmet_fields?.[0] || null,
      corrections: mergedCorrections,
    });
    if (result.narrowing_counts?.length) renderNarrowingMeter(result.narrowing_counts);

    result.corrections = mergedCorrections;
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
    $("#typing-indicator").hidden = true;
  }
}

function cancelExamplePlayback() {
  window.clearTimeout(state.agent.typingSimTimer);
  state.agent.playingExampleText = "";
}

/* F1.1 Animated example playback: streams word-by-word at 60-80ms (+/-10ms jitter), skips on repeat click */
function typePromptAndRun(text) {
  const cleanText = String(text || "").trim();
  const input = $("#request-input");

  // Clicking again during playback skips straight to the end & submits
  if (state.agent.playingExampleText && state.agent.playingExampleText === cleanText) {
    cancelExamplePlayback();
    input.value = cleanText;
    updateWordCounts(cleanText);
    const local = analyzeTokensLocally(cleanText);
    renderTokenHighlights(cleanText, local.spans);
    renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, corrections: local.corrections });
    runFullSubmit();
    return;
  }

  window.clearTimeout(state.agent.debounceTimer);
  cancelExamplePlayback();
  state.agent.overrides = {};
  state.agent.removedFields = [];
  state.agent.activeBaseFilters = null;
  state.agent.prevSlots = {};
  state.agent.decodedTokens.clear();
  $("#dev-state-switcher").value = "";

  if (prefersReducedMotion()) {
    input.value = cleanText;
    updateWordCounts(cleanText);
    const local = analyzeTokensLocally(cleanText);
    renderTokenHighlights(cleanText, local.spans);
    runFullSubmit();
    return;
  }

  input.value = "";
  input.focus();
  state.agent.playingExampleText = cleanText;
  const words = cleanText.split(/\s+/).filter(Boolean);
  let wIdx = 0;

  const streamNextWord = () => {
    if (state.agent.playingExampleText !== cleanText) return;
    wIdx += 1;
    const slice = words.slice(0, wIdx).join(" ");
    input.value = slice;
    input.setSelectionRange?.(slice.length, slice.length);
    updateWordCounts(slice);

    const local = analyzeTokensLocally(slice);
    renderTokenHighlights(slice, local.spans);
    computeGhostAndPredictions(slice, local.slots, local.unknownBrand);
    const { trail } = computeLocalNarrowing(local.slots);
    renderNarrowingMeter(trail);
    renderSlotChips(local.slots, {
      unknownBrand: local.unknownBrand,
      listening: wIdx < words.length,
      corrections: local.corrections,
    });
    updateConfidenceBar("typing", Math.min(0.85, 0.25 + Object.values(local.slots).filter(Boolean).length * 0.16));

    if (wIdx >= words.length) {
      state.agent.playingExampleText = "";
      runFullSubmit();
      return;
    }
    const jittered = 70 + (Math.random() * 20 - 10); // 60-80ms/word
    state.agent.typingSimTimer = window.setTimeout(streamNextWord, jittered);
  };

  streamNextWord();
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

/* F3.3 Unobtrusive demo banner: localStorage dismissal + auto-slim past hero */
function initDemoBanner() {
  const banner = $("#demo-banner");
  const btn = $("#dismiss-demo-banner");
  if (!banner || !btn) return;
  try {
    if (localStorage.getItem(STORAGE_BANNER_KEY) === "1") banner.hidden = true;
  } catch (_e) {}
  btn.addEventListener("click", () => {
    banner.hidden = true;
    try {
      localStorage.setItem(STORAGE_BANNER_KEY, "1");
    } catch (_e) {}
  });
}

function initScrollBehaviors() {
  const header = $("#top");
  const sentinel = $("#header-sentinel");
  const banner = $("#demo-banner");
  const heroSec = $("#ask");
  const floatingBtn = $("#floating-match-btn");
  const howSvgProgress = $("#how-svg-progress");

  if (header && sentinel && "IntersectionObserver" in window) {
    new IntersectionObserver((entries) => header.classList.toggle("is-scrolled", !entries[0].isIntersecting), { threshold: 0 }).observe(sentinel);
  }

  const navLinks = $$(".primary-nav a[data-nav]");
  const navContainer = $(".primary-nav");
  const sections = navLinks.map((link) => ({ link, el: document.getElementById(link.dataset.nav) })).filter((i) => i.el);

  const syncNavIndicator = () => {
    const activeNav = navLinks.find((l) => l.classList.contains("is-active")) || navLinks[0];
    if (navContainer && activeNav) M().updateSlidingIndicator?.(navContainer, activeNav);
  };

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
        syncNavIndicator();
      },
      { rootMargin: "-20% 0px -60% 0px", threshold: [0, 0.2, 0.5] }
    );
    sections.forEach(({ el }) => spyObs.observe(el));
    requestAnimationFrame(syncNavIndicator);
  }

  const backToTop = $("#back-to-top");
  let lastY = window.scrollY || 0;
  let scrollDirection = "up";

  const updateContextualBars = () => {
    const curY = window.scrollY || 0;
    if (curY > lastY + 8) scrollDirection = "down";
    else if (curY < lastY - 8) scrollDirection = "up";
    lastY = curY;

    // G5.1 Fallback scroll progress variable
    const docMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    document.documentElement.style.setProperty("--scroll-progress", Math.min(1, curY / docMax).toFixed(4));

    // G5.2 Header auto-hide on scroll-down (except while search/input focused), plus scrolled compact after 24px
    const headerInputFocused = header?.contains(document.activeElement);
    if (header) {
      header.classList.toggle("is-scrolled", curY > 24);
      const hideHeader = curY > 140 && scrollDirection === "down" && !headerInputFocused && !header.classList.contains("search-open");
      header.classList.toggle("is-hidden", hideHeader);
    }

    // F3.3 Auto-slim top demo banner after hero
    const heroBottom = heroSec ? heroSec.getBoundingClientRect().bottom : 600;
    const pastHero = heroBottom < 120;
    if (banner && !banner.hidden) banner.classList.toggle("is-slim", pastHero);

    // F3.4 Desktop floating "Find my match ↑" & back-to-top
    if (backToTop) backToTop.classList.toggle("is-visible", curY > window.innerHeight * 1.4);
    if (floatingBtn) floatingBtn.classList.toggle("is-visible", pastHero && window.innerWidth > 820);

    // G5.3 "How it works" SVG line draw progress
    if (howSvgProgress) {
      const howEl = $("#how-it-works");
      if (howEl) {
        const r = howEl.getBoundingClientRect();
        const prog = Math.max(0, Math.min(1, (window.innerHeight * 0.85 - r.top) / Math.max(200, r.height * 0.75)));
        howEl.style.setProperty("--how-draw", String(Math.round((1 - prog) * 100)));
      }
    }

    // F0 & F3.4 ONE Contextual Mobile Bottom Bar (Focus Mode vs Catalogue 3-Action Bar)
    const bar = $("#mobile-context-bar");
    const catMode = $("#mobile-bar-catalogue");
    const focusMode = $("#mobile-bar-focus");
    if (bar && catMode && focusMode) {
      const isMobile = window.innerWidth <= 820;
      const inFocusMode = state.agent.inputFocused;
      const browsingCatalogue = pastHero;
      const showCatalogueBar = isMobile && !inFocusMode && browsingCatalogue && (scrollDirection === "up" || curY < 260);
      const show = isMobile && (inFocusMode || showCatalogueBar);
      bar.hidden = !show;
      bar.classList.toggle("is-visible", show);
      focusMode.hidden = !inFocusMode;
      catMode.hidden = inFocusMode;
    }
  };
  state.agent.updateMobileFocusBar = updateContextualBars;

  let scrollRaf = 0;
  window.addEventListener(
    "scroll",
    () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        updateContextualBars();
      });
    },
    { passive: true }
  );
  window.addEventListener("resize", () => {
    updateContextualBars();
    syncNavIndicator();
  }, { passive: true });
  updateContextualBars();

  backToTop?.addEventListener("click", () => M().smoothScrollToElement?.(document.body, 0));
  floatingBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    M().smoothScrollToElement?.($("#ask"), 72);
    window.setTimeout(() => $("#request-input")?.focus({ preventScroll: true }), 490);
  });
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

function productCard(style, index, prevShownCount = 0) {
  const variants = getMatchingVariants(style);
  const preId = state.selectedCardSize.get(style.id);
  const activeVar = variants.find((v) => v.product_id === preId) || variants[0] || style.variants[0];
  const multi = variants.length > 1;
  const openInline = state.inlineSizeOpenId === style.id;
  const swatch = COLOR_SWATCHES[String(style.colour).toLowerCase()] || "#777";
  const catLower = comparable(style.category);
  const photos = CATEGORY_PHOTOS[catLower] || [];
  const altBase = photos.length > 1 ? photos[(photos.indexOf(photoBaseForProduct(style.category, style.id)) + 1) % photos.length] : "";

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

  // F2.2 & G8.2 Quick-add size overlay inside media frame (unavailable sizes disabled & struck-through)
  const canonicalSizes =
    CATEGORY_SIZE_SETS[catLower] ??
    (catLower.includes("jeans")
      ? CATEGORY_SIZE_SETS.jeans
      : catLower.includes("running") || catLower.includes("sneaker") || catLower.includes("sandal")
      ? CATEGORY_SIZE_SETS.sneakers
      : CATEGORY_SIZE_SETS.apparel);

  const variantBySize = new Map(style.variants.map((v) => [comparable(v.size), v]));
  const overlayButtons = canonicalSizes.length
    ? canonicalSizes
        .map((sz) => {
          const hit = variantBySize.get(comparable(sz));
          const inBudget = hit && Number(hit.price) <= state.filters.maxPrice;
          return hit && inBudget
            ? `<button type="button" class="quick-size-btn" data-action="confirm-inline-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(hit.product_id)}" aria-label="Quick add size ${escapeHTML(sz)} to bag">${escapeHTML(sz)}</button>`
            : `<button type="button" class="quick-size-btn" disabled aria-label="Size ${escapeHTML(sz)} unavailable">${escapeHTML(sz)}</button>`;
        })
        .join("")
    : `<button type="button" class="quick-size-btn" data-action="agent-add" data-product-id="${escapeHTML(activeVar.product_id)}">Add to bag</button>`;

  const sizeOverlayHTML = `
    <div class="quick-size-overlay" role="group" aria-label="Quick add size">
      <span class="quick-size-title">${canonicalSizes.length ? "Quick add size" : "Quick add"}</span>
      <div class="quick-size-grid">${overlayButtons}</div>
    </div>`;

  const altImgHTML = altBase
    ? `<img class="card-alt-photo" src="${altBase}.webp" alt="" width="480" height="600" loading="lazy" decoding="async" aria-hidden="true" />`
    : "";

  const delayIdx = prevShownCount > 0 && index >= prevShownCount ? Math.min(index - prevShownCount, 11) : Math.min(index % PAGE_SIZE, 10);

  return `<article class="product-card ${openInline ? "is-picker-open" : ""}" style="--card-delay:${delayIdx * 40}ms" data-style-id="${escapeHTML(style.id)}">
    <div class="product-media">
      <button type="button" class="product-media-btn" data-action="details" data-style-id="${escapeHTML(style.id)}" aria-label="Inspect ${escapeHTML(style.title)}">
        ${productPictureHTML(style, { eager: index < 4, className: "card-main-photo" })}
        ${altImgHTML}
      </button>
      <span class="card-colour-badge"><span class="colour-dot" style="--swatch:${swatch}" aria-hidden="true"></span><span>${escapeHTML(style.colour)}</span></span>
      <button type="button" class="card-ask-agent-btn" data-action="ask-card-agent" data-style-id="${escapeHTML(style.id)}">Ask the agent →</button>
      ${sizeOverlayHTML}
    </div>
    <div class="product-card-info">
      <div class="product-meta"><span>${escapeHTML(style.brand)}</span><span>${escapeHTML(style.category)}</span></div>
      <h3><button type="button" data-action="details" data-style-id="${escapeHTML(style.id)}">${escapeHTML(style.title)}</button></h3>
      <div class="size-chips-row" role="group" aria-label="Available sizes">${sizeChips}</div>
      <div class="product-card-footer">
        <strong>${money(style.price)}</strong>
        <button type="button" class="inspect-link" data-action="quick-add-toggle" data-style-id="${escapeHTML(style.id)}">${multi ? "Sizes +" : "Quick add"}</button>
      </div>
    </div>
  </article>`;
}

function renderShop({ useFlip = false, prevShownCount = 0 } = {}) {
  const visible = getVisibleStyles();
  const shown = visible.slice(0, state.visibleCount);
  const grid = $("#product-grid");

  const doRender = () => {
    grid.innerHTML = shown.map((s, idx) => productCard(s, idx, prevShownCount)).join("");
    grid.setAttribute("aria-busy", "false");
  };

  if (useFlip && M().flipGridUpdate) {
    M().flipGridUpdate(grid, doRender, { cap: 24 });
  } else {
    doRender();
  }

  // G6.5 Fade-in on image decode
  $$(".product-media img", grid).forEach((img) => {
    if (!img.complete) {
      img.classList.add("is-fade-pending");
      const done = () => img.classList.remove("is-fade-pending");
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    }
  });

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
  const catList = $("#category-chips");
  const activeCatBtn = catList?.querySelector(".is-active");
  if (catList && activeCatBtn) M().updateSlidingIndicator?.(catList, activeCatBtn);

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
  document.body.style.overflow = "hidden";
  dialog.showModal();
  $("[data-close-dialog]", dialog)?.focus();
}

function setupDialogFocusTrap(dialog) {
  dialog.addEventListener("close", () => {
    document.body.style.overflow = "";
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
  const populate = () => {
    dialog.innerHTML = `
      <div class="dialog-head">
        <div><p class="section-eyebrow">${escapeHTML(style.brand)} · ${escapeHTML(style.category)}</p><h2 id="detail-title">${escapeHTML(style.title)}</h2></div>
        <button class="icon-button" type="button" data-close-dialog aria-label="Close product details"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
      </div>
      <div class="detail-content">
        <div class="detail-media" style="view-transition-name: hero-product;">${productPictureHTML(style, { eager: true })}</div>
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
  };
  const cardImg = triggerEl?.closest?.(".product-card, .agent-product")?.querySelector("img");
  if (cardImg && document.startViewTransition && !prefersReducedMotion()) {
    cardImg.style.viewTransitionName = "hero-product";
    M().withViewTransition(() => {
      cardImg.style.viewTransitionName = "";
      populate();
    });
  } else {
    populate();
  }
}

/* G6.8 Interactive toast with Undo + shrinking progress sliver */
function toast(msg, undoFn = null) {
  const el = $("#toast");
  const msgEl = $("#toast-msg");
  const undoBtn = $("#toast-undo-btn");
  if (!el || !msgEl) return;
  state.lastToastUndo = undoFn;
  msgEl.textContent = msg;
  if (undoBtn) undoBtn.hidden = typeof undoFn !== "function";
  el.classList.remove("is-visible");
  void el.offsetWidth;
  el.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    if (!el.matches(":hover")) el.classList.remove("is-visible");
  }, 2600);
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

function spawnPlusOneFloat(anchorEl) {
  if (!anchorEl || prefersReducedMotion()) return;
  const r = anchorEl.getBoundingClientRect();
  if (!r.width) return;
  const el = document.createElement("span");
  el.className = "float-plus-one";
  el.textContent = "+1";
  el.style.left = `${r.left + r.width / 2 - 8}px`;
  el.style.top = `${r.top - 6}px`;
  document.body.appendChild(el);
  window.setTimeout(() => el.remove(), 540);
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
  M().hapticTap?.(10);

  if (triggerBtn) {
    spawnPlusOneFloat(triggerBtn);
    const media = triggerBtn.closest(".product-card, .agent-product, .alt-mini-card")?.querySelector("img") || triggerBtn;
    flyToBag(media, product);
    if (!triggerBtn.classList.contains("detail-add") && !triggerBtn.classList.contains("quick-size-btn")) {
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
  toast(`${product.title} added to your bag`, () => {
    const item = state.cart.find((i) => i.id === productId);
    if (!item) return;
    item.quantity -= 1;
    if (item.quantity <= 0) state.cart = state.cart.filter((i) => i.id !== productId);
    saveCart();
    renderBag();
  });
}

function renderBag() {
  const totalCount = state.cart.reduce((s, i) => s + i.quantity, 0);
  const badge = $("#bag-count");
  badge.textContent = String(totalCount);
  badge.dataset.count = String(totalCount);
  badge.classList.toggle("has-items", totalCount > 0);
  const mBag = $("#mobile-bar-bag-count");
  if (mBag) mBag.textContent = String(totalCount);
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

  // Keystroke predictive understanding (120ms debounce) — cancels example playback
  input.addEventListener("input", () => {
    cancelExamplePlayback();
    $("#dev-state-switcher").value = "";
    $("#note-field-group").classList.remove("is-invalid");
    $("#request-error").hidden = true;
    state.agent.overrides = {};
    state.agent.removedFields = [];
    state.agent.activeBaseFilters = null;
    updateWordCounts(input.value);

    const local = analyzeTokensLocally(input.value);
    renderTokenHighlights(input.value, local.spans);
    computeGhostAndPredictions(input.value, local.slots, local.unknownBrand);
    renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, listening: true, corrections: local.corrections });
    state.agent.corrections = local.corrections || [];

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
    state.agent.updateMobileFocusBar?.();
  });

  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (document.activeElement?.id !== "mobile-focus-submit") {
        state.agent.inputFocused = false;
        state.agent.updateMobileFocusBar?.();
      }
    }, 160);
  });

  $("#mobile-focus-submit")?.addEventListener("click", () => {
    state.agent.inputFocused = false;
    state.agent.updateMobileFocusBar?.();
    if (!input.value.trim()) {
      M().smoothScrollToElement?.($("#ask"), 72);
      input.focus();
      return;
    }
    M().smoothScrollToElement?.($("#ask"), 72);
    runFullSubmit();
  });

  $("#mbar-matcher")?.addEventListener("click", () => {
    M().smoothScrollToElement?.($("#ask"), 72);
    window.setTimeout(() => input.focus(), 460);
  });
  $("#mbar-filters")?.addEventListener("click", () => $("#open-mobile-filters")?.click());
  $("#mbar-bag")?.addEventListener("click", () => $("#open-bag")?.click());
  $("#toast-undo-btn")?.addEventListener("click", () => {
    state.lastToastUndo?.();
    state.lastToastUndo = null;
    $("#toast")?.classList.remove("is-visible");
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

  // Search + / shortcut + F3.2 combobox/listbox suggestions (80ms debounce)
  const searchWrap = $("#header-search-wrap");
  const searchBox = $(".header-search", searchWrap);
  const searchInput = $("#shop-search");
  const searchClear = $("#search-clear");
  const searchDd = $("#search-dropdown");
  const searchLive = $("#search-live-count");
  const header = $("#top");
  const mobileSearchBtn = $("#mobile-search-toggle");
  let escGuardUntil = 0;

  const highlightSub = (txt, q) => {
    if (!q) return escapeHTML(txt);
    const idx = txt.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return escapeHTML(txt);
    return `${escapeHTML(txt.slice(0, idx))}<mark>${escapeHTML(txt.slice(idx, idx + q.length))}</mark>${escapeHTML(txt.slice(idx + q.length))}`;
  };

  const closeSearchDropdown = () => {
    window.clearTimeout(state.searchDdTimer);
    if (!searchDd) return;
    searchDd.hidden = true;
    searchDd.setAttribute("hidden", "");
    searchDd.classList.remove("is-open");
    searchWrap?.setAttribute("aria-expanded", "false");
    state.searchDdIndex = -1;
  };

  const renderSearchDropdown = (rawQuery) => {
    if (!searchDd) return;
    const q = rawQuery.trim();
    const cmp = comparable(q);
    const matchingCats = state.categories
      .map((c) => c.name || c)
      .filter((c) => !cmp || comparable(c).includes(cmp))
      .slice(0, 3);
    const matchingStyles = state.styles
      .filter((s) => !cmp || comparable(`${s.title} ${s.brand} ${s.category} ${s.colour}`).includes(cmp))
      .slice(0, 4);

    const rows = [];
    if (matchingStyles.length) {
      rows.push(`<div class="search-dd-section">Products</div>`);
      matchingStyles.forEach((s) => {
        const base = photoBaseForProduct(s.category, s.id);
        rows.push(
          `<button type="button" class="search-dd-item" role="option" data-dd-type="product" data-style-id="${escapeHTML(s.id)}">
            <img src="${base}.webp" alt="" width="34" height="42" />
            <span class="search-dd-meta">
              <span class="search-dd-title">${highlightSub(s.title, q)}</span>
              <span class="search-dd-sub">${escapeHTML(s.brand)} · ${money(s.price)}</span>
            </span>
          </button>`
        );
      });
    }
    if (matchingCats.length) {
      rows.push(`<div class="search-dd-section">Categories</div>`);
      matchingCats.forEach((cat) => {
        rows.push(
          `<button type="button" class="search-dd-item" role="option" data-dd-type="category" data-cat-name="${escapeHTML(cat)}">
            <span class="search-dd-meta"><span class="search-dd-title">${highlightSub(cat, q)}</span></span>
          </button>`
        );
      });
    }
    rows.push(
      `<button type="button" class="search-dd-item search-dd-agent" role="option" data-dd-type="agent" data-query="${escapeHTML(q || "Pacevo navy track pants")}">
        <span>Ask the agent${q ? ` for “${escapeHTML(q)}”` : " instead"}</span>
        <span aria-hidden="true">→</span>
      </button>`
    );

    searchDd.innerHTML = rows.join("");
    searchDd.hidden = false;
    searchDd.removeAttribute("hidden");
    searchDd.classList.add("is-open");
    searchWrap?.setAttribute("aria-expanded", "true");
    state.searchDdIndex = -1;
    if (searchLive) {
      searchLive.textContent = `${matchingStyles.length} ${matchingStyles.length === 1 ? "product" : "products"}, ${matchingCats.length} ${matchingCats.length === 1 ? "category" : "categories"}`;
    }
  };

  searchInput.addEventListener("input", (e) => {
    const val = e.target.value;
    state.filters.query = val;
    searchClear.hidden = !val;
    state.visibleCount = PAGE_SIZE;
    window.clearTimeout(state.searchDdTimer);
    state.searchDdTimer = window.setTimeout(() => {
      renderSearchDropdown(val);
      renderShop({ useFlip: true });
    }, 80);
  });

  searchInput.addEventListener("focus", () => {
    if (performance.now() < escGuardUntil) return;
    if (state.styles.length) renderSearchDropdown(searchInput.value);
  });

  window.addEventListener(
    "keydown",
    (e) => {
      if ((e.key === "Escape" || e.code === "Escape" || e.keyCode === 27) && searchDd && !searchDd.hidden) {
        escGuardUntil = performance.now() + 220;
        e.preventDefault();
        closeSearchDropdown();
        if (document.activeElement === searchInput) searchInput.blur();
      }
    },
    true
  );

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || e.code === "Escape" || e.keyCode === 27) {
      escGuardUntil = performance.now() + 220;
      e.preventDefault();
      e.stopPropagation();
      closeSearchDropdown();
      searchInput.blur();
      return;
    }
    if (!searchDd || searchDd.hidden) return;
    const items = $$(".search-dd-item", searchDd);
    if (!items.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.searchDdIndex = (state.searchDdIndex + 1) % items.length;
      items.forEach((it, i) => it.classList.toggle("is-selected", i === state.searchDdIndex));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.searchDdIndex = state.searchDdIndex <= 0 ? items.length - 1 : state.searchDdIndex - 1;
      items.forEach((it, i) => it.classList.toggle("is-selected", i === state.searchDdIndex));
    } else if (e.key === "Enter" && state.searchDdIndex >= 0) {
      e.preventDefault();
      items[state.searchDdIndex]?.click();
    }
  });

  searchDd?.addEventListener("click", (e) => {
    const item = e.target.closest(".search-dd-item");
    if (!item) return;
    e.stopPropagation();
    const type = item.dataset.ddType;
    closeSearchDropdown();
    if (type === "product") {
      openDetails(item.dataset.styleId, "", item);
    } else if (type === "category") {
      state.filters.category = item.dataset.catName || "";
      state.visibleCount = PAGE_SIZE;
      renderShop({ useFlip: true });
      M().smoothScrollToElement?.($("#shop"), 72);
    } else if (type === "agent") {
      const cleaned = (item.dataset.query || searchInput.value || "").replace(/^\/+/, "").trim() || "Pacevo navy track pants";
      M().smoothScrollToElement?.($("#ask"), 72);
      window.setTimeout(() => typePromptAndRun(cleaned), 180);
    }
  });

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.filters.query = "";
    searchClear.hidden = true;
    state.visibleCount = PAGE_SIZE;
    closeSearchDropdown();
    renderShop({ useFlip: true });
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
      searchBox?.classList.add("is-shortcut-glow");
      window.setTimeout(() => searchBox?.classList.remove("is-shortcut-glow"), 900);
      searchInput.focus();
      if (state.styles.length) renderSearchDropdown(searchInput.value);
    } else if (e.key === "Escape") {
      if (!$("#hard-cases-menu").hidden) {
        $("#hard-cases-menu").hidden = true;
        $("#hard-cases-btn").setAttribute("aria-expanded", "false");
      }
      if (searchDd && !searchDd.hidden) closeSearchDropdown();
      if ($(".product-card.is-picker-open")) {
        state.inlineSizeOpenId = null;
        $$(".product-card.is-picker-open").forEach((c) => c.classList.remove("is-picker-open"));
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
    renderShop({ useFlip: true });
  });
  $("#size-filter").addEventListener("change", (e) => {
    state.filters.size = e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop({ useFlip: true });
  });
  $("#sort-filter").addEventListener("change", (e) => {
    state.filters.sort = e.target.value;
    renderShop({ useFlip: true });
  });
  // F2.4 Price slider: instant rAF label update + aria-valuetext, 150ms debounced re-filter
  $("#budget-filter").addEventListener("input", (e) => {
    const val = Number(e.target.value);
    state.filters.maxPrice = val;
    e.target.setAttribute("aria-valuetext", `Up to ${money(val)}`);
    cancelAnimationFrame(state.priceLabelRaf);
    state.priceLabelRaf = requestAnimationFrame(() => {
      $("#budget-value").textContent = money(val);
    });
    window.clearTimeout(state.priceSliderTimer);
    state.priceSliderTimer = window.setTimeout(() => {
      state.visibleCount = PAGE_SIZE;
      renderShop({ useFlip: true });
    }, 150);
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
    const prevShown = Math.min(state.visibleCount, getVisibleStyles().length);
    state.visibleCount += PAGE_SIZE;
    renderShop({ prevShownCount: prevShown });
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

  const searchWrapEl = $("#header-search-wrap");
  const searchDdEl = $("#search-dropdown");
  if (searchDdEl && !searchDdEl.hidden && searchWrapEl && !searchWrapEl.contains(event.target)) {
    searchDdEl.hidden = true;
    searchWrapEl.setAttribute("aria-expanded", "false");
  }

  if (state.inlineSizeOpenId && !event.target.closest(".product-card.is-picker-open")) {
    state.inlineSizeOpenId = null;
    $$(".product-card.is-picker-open").forEach((c) => c.classList.remove("is-picker-open"));
  }

  const heroCat = event.target.closest("[data-hero-category]");
  if (heroCat) {
    state.filters.category = heroCat.dataset.heroCategory || "";
    state.visibleCount = PAGE_SIZE;
    M().withViewTransition?.(() => renderShop({ useFlip: true })) ?? renderShop({ useFlip: true });
    M().smoothScrollToElement?.($("#shop"), 72);
    return;
  }

  const refinePill = event.target.closest("[data-refine-pill]");
  if (refinePill) {
    const mode = refinePill.dataset.refinePill;
    if (mode === "cheaper") {
      runFullSubmit({ baseFilters: state.agent.filters, overrideText: "make it cheaper" });
    } else if (mode === "colour") {
      const altColours = (state.agent.lastPayload?.alternatives || []).map((a) => a.colour).filter((c) => c && c !== state.agent.filters.colour);
      const nextCol = altColours[0] || (state.agent.filters.colour === "black" ? "navy" : "black");
      state.agent.overrides.colour = nextCol;
      runFullSubmit({ preserveAdjustments: true, baseFilters: state.agent.filters });
    } else if (mode === "next") {
      state.agent.runnerUpOffset += 1;
      renderResultStage(state.agent.uiState, state.agent.lastPayload || {});
    }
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
    M().withViewTransition?.(() => renderShop({ useFlip: true })) ?? renderShop({ useFlip: true });
    return;
  }

  const { action, styleId, productId } = control.dataset;
  if (action === "details") openDetails(styleId, productId || "", control);
  else if (action === "speak-match") {
    const p = state.agent.lastPayload;
    const sum = buildSpokenMatchSummary(p?.product, state.agent.uiState, p || {});
    if (sum) state.voiceController?.speakSummary(sum, $("#agent-live-card"));
  } else if (action === "ask-card-agent") {
    const style = state.stylesById.get(styleId);
    if (style) {
      const sz = state.selectedCardSize.get(styleId) ? state.productById.get(state.selectedCardSize.get(styleId))?.size : style.variants[0]?.size;
      const prompt = `${style.colour} ${style.brand} ${style.category}${sz ? ` size ${sz}` : ""} under ₹${Math.ceil((style.price + 200) / 100) * 100}`;
      M().smoothScrollToElement?.($("#ask"), 72);
      window.setTimeout(() => typePromptAndRun(prompt), 260);
    }
  } else if (action === "quick-add-toggle") {
    const card = control.closest(".product-card");
    if (card) {
      const willOpen = !card.classList.contains("is-picker-open");
      $$(".product-card.is-picker-open").forEach((c) => c.classList.remove("is-picker-open"));
      if (willOpen) {
        state.inlineSizeOpenId = styleId;
        card.classList.add("is-picker-open");
      } else {
        state.inlineSizeOpenId = null;
      }
    }
  } else if (action === "card-size-pick") {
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
    renderShop({ useFlip: true });
    M().smoothScrollToElement?.($("#shop"), 72);
  } else if (["quantity-up", "quantity-down", "remove"].includes(action)) {
    handleCartAction(action, productId);
  }
}

/* F3.5 Smooth Evaluation Accordion + first-open count-ups */
function initBehindDemoAccordion() {
  const btn = $("#behind-demo-trigger");
  const panel = $("#behind-demo-panel");
  if (!btn || !panel) return;

  btn.addEventListener("click", () => {
    const willOpen = btn.getAttribute("aria-expanded") !== "true";
    btn.setAttribute("aria-expanded", String(willOpen));
    panel.classList.toggle("is-open", willOpen);
    panel.setAttribute("aria-hidden", String(!willOpen));
    panel.inert = !willOpen;
    $$("a, button", panel).forEach((el) => {
      if (willOpen) el.removeAttribute("tabindex");
      else el.setAttribute("tabindex", "-1");
    });

    if (willOpen && !state.evalAccordionCounted) {
      state.evalAccordionCounted = true;
      $$("[data-countup-target]", panel).forEach((el) => {
        const target = Number(el.dataset.countupTarget);
        const decimals = Number(el.dataset.countupDecimals || 0);
        const suffix = el.dataset.countupSuffix || "";
        M().countUp?.(el, {
          start: 0,
          end: target,
          duration: 900,
          format: (v) => `${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffix}`,
        });
      });
    }
  });
}

/* G6.9 Conditional prev/next arrows & edge fades for horizontal scrollers */
function initHorizontalScrollers() {
  $$("[data-hscroll]").forEach((wrap) => {
    const track = $(".hscroll-track", wrap);
    const prev = $(".hscroll-arrow.is-prev", wrap);
    const next = $(".hscroll-arrow.is-next", wrap);
    if (!track || !prev || !next) return;

    const sync = () => {
      const canScroll = track.scrollWidth - track.clientWidth > 6;
      prev.hidden = !canScroll || track.scrollLeft <= 6;
      next.hidden = !canScroll || track.scrollLeft + track.clientWidth >= track.scrollWidth - 6;
    };
    prev.addEventListener("click", () => track.scrollBy({ left: -200, behavior: prefersReducedMotion() ? "auto" : "smooth" }));
    next.addEventListener("click", () => track.scrollBy({ left: 200, behavior: prefersReducedMotion() ? "auto" : "smooth" }));
    track.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync, { passive: true });
    wrap._syncHScroll = sync;
    sync();
  });
}

/* G2.4 Rotating placeholder typewriter (stops on focus/text/reduced) */
function startRotatingPlaceholder() {
  const input = $("#request-input");
  if (!input) return;
  const samples = [
    "Try: navy pacevo trackpants XXL under ₹2,500",
    "Try: black shoes size 9",
    "Try: something navy for the gym",
    "Try: Sonquil headphones under ₹500",
  ];
  let idx = 0;
  let charIdx = samples[0].length;
  let erasing = false;

  const tick = () => {
    if (prefersReducedMotion() || document.hidden || state.agent.inputFocused || input.value.trim().length > 0) {
      input.placeholder = samples[0];
      state.agent.placeholderTimer = window.setTimeout(tick, 1200);
      return;
    }
    const target = samples[idx];
    if (!erasing) {
      charIdx += 1;
      input.placeholder = target.slice(0, charIdx);
      if (charIdx >= target.length) {
        erasing = true;
        state.agent.placeholderTimer = window.setTimeout(tick, 1800);
        return;
      }
      state.agent.placeholderTimer = window.setTimeout(tick, 45);
    } else {
      charIdx -= 1;
      input.placeholder = target.slice(0, Math.max(5, charIdx));
      if (charIdx <= 5) {
        erasing = false;
        idx = (idx + 1) % samples.length;
      }
      state.agent.placeholderTimer = window.setTimeout(tick, 28);
    }
  };
  state.agent.placeholderTimer = window.setTimeout(tick, 1800);
}

function setupMotion() {
  const m = M();
  m.initReduceMotionToggle?.();
  m.initThemeToggle?.($("#theme-toggle"));
  m.playFirstLoadIntro?.();
  m.setupAmbientCoordinator?.();
  m.attachPressRipples?.();
  m.initPositionTooltip?.();
  m.attachTiltContainer?.($("#product-grid"), ".product-card");
  m.attachMagnetic?.($("#run-agent"), { radius: 60, maxShift: 6 });

  // G1.2 & G5.5 Headline and section masked word reveals
  const heroTitle = $("#page-title");
  if (heroTitle) {
    m.splitHeadingWords?.(heroTitle);
    heroTitle.classList.add("words-revealed");
  }
  $$("#shop-title, #how-title").forEach((h) => {
    m.splitHeadingWords?.(h);
    m.observeOnce?.(h, (el) => el.classList.add("words-revealed"), { threshold: 0.15 });
  });

  if (!prefersReducedMotion()) {
    document.body.classList.add("motion-ready");
  }

  $$(".shop-heading, .how-header, .how-step").forEach((t, i) => {
    t.classList.add("will-reveal");
    t.style.transitionDelay = `${(i % 3) * 55}ms`;
    m.observeOnce?.(t, (el) => el.classList.add("is-visible"), { rootMargin: "0px 0px -8% 0px", threshold: 0.15 });
  });
}

async function init() {
  setupMotion();
  bindEvents();
  initBehindDemoAccordion();
  initHorizontalScrollers();
  startRotatingPlaceholder();
  state.voiceController = window.OnlySellVoice?.init({
    onInterim: (txt) => {
      const inp = $("#request-input");
      if (!inp) return;
      inp.value = txt;
      updateWordCounts(txt);
      const local = analyzeTokensLocally(txt);
      renderTokenHighlights(txt, local.spans);
      renderSlotChips(local.slots, { unknownBrand: local.unknownBrand, listening: true, corrections: local.corrections });
    },
    onTranscript: (txt) => {
      const inp = $("#request-input");
      if (!inp) return;
      inp.value = txt;
      updateWordCounts(txt);
      runFullSubmit();
    },
    onCommand: (cmd) => {
      if (cmd === "add_to_bag" && state.agent.lastPayload?.chosen_id) {
        addToBag(state.agent.lastPayload.chosen_id, $("#run-agent"));
      } else if (cmd === "clear") {
        $("#clear-agent-input")?.click();
      } else if (cmd === "cheaper") {
        runFullSubmit({ baseFilters: state.agent.filters, overrideText: "make it cheaper" });
      } else if (cmd === "submit") {
        runFullSubmit();
      }
    },
  });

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

    // G5.6 Hero stat one-time count-ups
    M().observeOnce?.($("#store-facts"), () => {
      M().countUp?.($("#style-count"), { start: 0, end: state.styles.length, duration: 700 });
      M().countUp?.($("#listing-count"), { start: 0, end: state.products.length, duration: 700 });
    });

    renderCategories();
    populateFacets();
    renderShop();
    renderBag();
    renderNarrowingMeter([state.styles.length]);
    $$("[data-hscroll]").forEach((w) => w._syncHScroll?.());
  } catch (error) {
    $("#product-grid").setAttribute("aria-busy", "false");
    $("#product-grid").innerHTML = "";
    $("#results-count").textContent = `${error.message} Reload the page to try again.`;
    $("#category-chips").innerHTML = "";
  }
}

init();
