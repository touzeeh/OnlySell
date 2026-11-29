"use strict";

/**
 * OnlySell Storefront & Matchmaker Client
 * Handles catalogue browsing, inline variant selection, local bag persistence,
 * word-by-word anticipatory agent streaming, detail chip editing, and motion/a11y.
 */

const PAGE_SIZE = 20;
const STORAGE_BAG_KEY = "onlysell-demo-bag";
const STORAGE_BANNER_KEY = "onlysell-banner-dismissed";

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

// Map each catalogue category to curated 4:5 studio product photography (AVIF + WebP)
const CATEGORY_PHOTOS = {
  "backpacks": ["/images/products/backpacks"],
  "caps": ["/images/products/caps"],
  "dresses": ["/images/products/dresses"],
  "headphones": ["/images/products/headphones"],
  "hoodies": ["/images/products/hoodies"],
  "jackets": ["/images/products/jackets"],
  "jeans": ["/images/products/jeans"],
  "kurtas": ["/images/products/kurtas"],
  "running shoes": ["/images/products/running-shoes", "/images/products/running-shoes-2"],
  "sandals": ["/images/products/sandals", "/images/products/sandals-2"],
  "shirts": ["/images/products/shirts"],
  "sneakers": ["/images/products/sneakers"],
  "t-shirts": ["/images/products/t-shirts"],
  "track pants": ["/images/products/track-pants"],
  "wallets": ["/images/products/wallets"],
  "watches": ["/images/products/watches"],
};

const FILTER_FIELDS = [
  ["category", "Category"],
  ["colour", "Colour"],
  ["size", "Size"],
  ["brand", "Brand"],
  ["max_price", "Budget"],
];

const INFO_CONTENT = {
  contact: {
    eyebrow: "Get in touch",
    title: "Contact OnlySell",
    html: `
      <p>OnlySell is an open-source anticipatory shopping demonstration built by <strong>touzeeh</strong>.</p>
      <p>For questions, bug reports, or evaluation inquiries, please open an issue on <a href="https://github.com/touzeeh/OnlySell/issues" target="_blank" rel="noopener noreferrer">GitHub (touzeeh/OnlySell)</a> or email <a href="mailto:touzeeh@engineer.com">touzeeh@engineer.com</a>.</p>
    `,
  },
  privacy: {
    eyebrow: "Data handling",
    title: "Privacy notice",
    html: `
      <p>Your shopping bag and dismissed banner preference are stored exclusively in your own browser using <code>localStorage</code> and <code>sessionStorage</code>.</p>
      <p>Catalogue search and filter controls run locally in your browser. When you submit a note in <em>Find my match</em>, the text is sent to <code>/api/anticipate</code> solely to return matching catalogue products without creating user accounts, tracking cookies, or retaining personal logs.</p>
    `,
  },
  terms: {
    eyebrow: "Demo terms",
    title: "Terms of demo use",
    html: `
      <p>OnlySell is a non-commercial portfolio and research storefront displaying a synthetic 416-style product catalogue.</p>
      <p>No items are sold, shipped, or charged, and checkout displays a preview confirmation only without collecting payment details.</p>
    `,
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
  selectedCardSize: new Map(), // styleId -> productId
  inlineSizeOpenId: null,
  cart: [],
  toastTimer: null,
  exampleIndex: 0,
  lastDialogTrigger: null,
  agent: {
    running: false,
    sessionId: null,
    tokens: [],
    index: 0,
    filters: {},
    prevFilters: {},
    overrides: {},
    removedFields: [],
    editingField: null,
    earlyId: null,
    earlyWord: null,
    finished: false,
    alternatives: [],
    alternativesExpanded: false,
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
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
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
    const key = JSON.stringify([
      product.title,
      product.brand,
      product.category,
      product.colour,
      product.price,
      product.description,
    ]);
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

  // Interleave categories so featured catalogue order displays broad visual variety
  const queuesMap = new Map();
  [...groups.values()].forEach((style) => {
    if (!queuesMap.has(style.category)) queuesMap.set(style.category, []);
    queuesMap.get(style.category).push(style);
  });
  const queues = [...queuesMap.values()];
  const styles = [];
  while (queues.some((q) => q.length)) {
    queues.forEach((q) => {
      if (q.length) styles.push(q.shift());
    });
  }
  styles.forEach((style) =>
    style.variants.sort((a, b) => compareSizes(a.size, b.size) || a.product_id.localeCompare(b.product_id))
  );
  return styles;
}

/* --------------------------------------------------------------------------
 * Header, Demo Banner, Scroll-Spy & Stats Count-Up
 * -------------------------------------------------------------------------- */

function initDemoBanner() {
  const banner = $("#demo-banner");
  const btn = $("#dismiss-demo-banner");
  if (!banner || !btn) return;
  try {
    if (sessionStorage.getItem(STORAGE_BANNER_KEY) === "1") {
      banner.hidden = true;
    }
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
    const headerObs = new IntersectionObserver(
      (entries) => {
        header.classList.toggle("is-scrolled", !entries[0].isIntersecting);
      },
      { threshold: 0 }
    );
    headerObs.observe(sentinel);
  }

  // Scroll-spy for primary nav links
  const navLinks = $$(".primary-nav a[data-nav]");
  const sections = navLinks
    .map((link) => ({ link, el: document.getElementById(link.dataset.nav) }))
    .filter((item) => item.el);

  if (sections.length && "IntersectionObserver" in window) {
    const visibleMap = new Map();
    const spyObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibleMap.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        });
        let bestId = "";
        let bestRatio = 0;
        sections.forEach(({ el }) => {
          const r = visibleMap.get(el.id) || 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = el.id;
          }
        });
        navLinks.forEach((link) => {
          const active = link.dataset.nav === bestId;
          link.classList.toggle("is-active", active);
          if (active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0, 0.2, 0.5] }
    );
    sections.forEach(({ el }) => spyObs.observe(el));
  }

  // Floating mobile CTA (past hero, hidden when #ask or #footer visible) + Back to top (1.5 screens)
  const floatingBtn = $("#floating-match-btn");
  const backToTop = $("#back-to-top");
  const hero = $("#hero");
  const askSection = $("#ask");
  const footer = $("#footer");

  let heroPast = false;
  let askVisible = false;
  let footerVisible = false;

  const updateFloating = () => {
    if (floatingBtn) {
      floatingBtn.classList.toggle("is-visible", heroPast && !askVisible && !footerVisible);
    }
    if (backToTop) {
      backToTop.classList.toggle("is-visible", window.scrollY > window.innerHeight * 1.5);
    }
  };

  if ("IntersectionObserver" in window && hero && askSection) {
    const heroObs = new IntersectionObserver(
      (entries) => {
        heroPast = !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0;
        updateFloating();
      },
      { threshold: 0 }
    );
    const askObs = new IntersectionObserver(
      (entries) => {
        askVisible = entries[0].isIntersecting;
        updateFloating();
      },
      { threshold: 0.1 }
    );
    heroObs.observe(hero);
    askObs.observe(askSection);
    if (footer) {
      const footerObs = new IntersectionObserver(
        (entries) => {
          footerVisible = entries[0].isIntersecting;
          updateFloating();
        },
        { threshold: 0.05 }
      );
      footerObs.observe(footer);
    }
  }

  window.addEventListener("scroll", updateFloating, { passive: true });
  backToTop?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  });
}

function runStatsCountUp() {
  const facts = $("#store-facts");
  if (!facts) return;
  const items = $$("dt[data-target]", facts);
  const renderStatic = () => {
    items.forEach((dt) => {
      dt.textContent = Number(dt.dataset.target || 0).toLocaleString("en-IN");
    });
  };
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    renderStatic();
    return;
  }
  let started = false;
  const obs = new IntersectionObserver(
    (entries) => {
      if (!entries[0].isIntersecting || started) return;
      started = true;
      obs.disconnect();
      const duration = 680;
      const startTime = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        items.forEach((dt) => {
          const target = Number(dt.dataset.target || 0);
          dt.textContent = Math.round(target * eased).toLocaleString("en-IN");
        });
        if (progress < 1) requestAnimationFrame(step);
        else renderStatic();
      };
      requestAnimationFrame(step);
    },
    { threshold: 0.3 }
  );
  obs.observe(facts);
}

/* --------------------------------------------------------------------------
 * Facets, Colour Dropdown, Mobile Filter Sheet & Active Chips
 * -------------------------------------------------------------------------- */

function populateSelect(select, values, label) {
  if (!select) return;
  const current = select.value;
  select.replaceChildren(new Option(`All ${label}`, ""));
  values.forEach((value) => select.add(new Option(value, value)));
  if (values.includes(current)) select.value = current;
}

function renderCategories() {
  const categoryCounts = new Map();
  state.styles.forEach((s) => categoryCounts.set(s.category, (categoryCounts.get(s.category) || 0) + 1));
  const categories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  $("#category-list").innerHTML = categories
    .map(([name]) => `<a href="#shop" data-category="${escapeHTML(name)}">${escapeHTML(name)}</a>`)
    .join("");

  $("#category-chips").innerHTML = categories
    .map(
      ([name, count]) =>
        `<button type="button" data-category="${escapeHTML(name)}" aria-pressed="false">${escapeHTML(name)} <span>${count}</span></button>`
    )
    .join("");

  const catDt = $("#category-count");
  if (catDt) {
    catDt.dataset.target = String(categories.length);
    catDt.textContent = String(categories.length);
  }
}

function renderColourDropdown() {
  const popover = $("#colour-popover");
  const mobileSwatches = $("#mobile-colour-swatches");
  if (!popover) return;
  const allBtn = `<button type="button" role="option" class="colour-option ${!state.filters.colour ? "is-selected" : ""}" data-colour-pick="" aria-selected="${!state.filters.colour}"><span>All colours</span></button>`;
  const colourOpts = state.colours
    .map((colour) => {
      const hex = COLOR_SWATCHES[colour.toLowerCase()] || "#777";
      const selected = comparable(state.filters.colour) === comparable(colour);
      return `<button type="button" role="option" class="colour-option ${selected ? "is-selected" : ""}" data-colour-pick="${escapeHTML(colour)}" aria-selected="${selected}"><span class="colour-dot" style="--swatch:${hex}" aria-hidden="true"></span><span>${escapeHTML(colour)}</span></button>`;
    })
    .join("");
  popover.innerHTML = allBtn + colourOpts;

  if (mobileSwatches) {
    const mobileAll = `<button type="button" class="mobile-swatch-btn ${!state.filters.colour ? "is-active" : ""}" data-mobile-colour="">All</button>`;
    const mobileOpts = state.colours
      .map((colour) => {
        const hex = COLOR_SWATCHES[colour.toLowerCase()] || "#777";
        const selected = comparable(state.filters.colour) === comparable(colour);
        return `<button type="button" class="mobile-swatch-btn ${selected ? "is-active" : ""}" data-mobile-colour="${escapeHTML(colour)}"><span class="colour-dot" style="--swatch:${hex}" aria-hidden="true"></span><span>${escapeHTML(colour)}</span></button>`;
      })
      .join("");
    mobileSwatches.innerHTML = mobileAll + mobileOpts;
  }
}

function syncColourTrigger() {
  const valueEl = $("#colour-dropdown-value");
  const dotEl = $("#colour-trigger-dot");
  if (!valueEl || !dotEl) return;
  const colour = state.filters.colour;
  if (!colour) {
    valueEl.textContent = "All colours";
    dotEl.hidden = true;
  } else {
    valueEl.textContent = colour;
    dotEl.style.setProperty("--swatch", COLOR_SWATCHES[colour.toLowerCase()] || "#777");
    dotEl.hidden = false;
  }
  $$("[data-colour-pick]").forEach((btn) => {
    const selected = comparable(btn.dataset.colourPick) === comparable(colour);
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-selected", String(selected));
  });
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

  const nonCatCount = [brand, colour, size, maxPrice < state.maxPrice ? 1 : 0].filter(Boolean).length;
  if (mobileBadge) {
    mobileBadge.textContent = String(nonCatCount);
    mobileBadge.hidden = nonCatCount === 0;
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
          `<button type="button" class="active-filter-chip" data-clear-filter="${escapeHTML(c.key)}" aria-label="Remove ${escapeHTML(c.label)}">
            ${c.swatch ? `<span class="colour-dot" style="--swatch:${c.swatch}" aria-hidden="true"></span>` : ""}
            <span>${escapeHTML(c.label)}</span>
            <span aria-hidden="true">×</span>
          </button>`
      )
      .join("") +
    `<button type="button" class="button-ghost-link" id="inline-clear-all">Clear all</button>`;
}

/* --------------------------------------------------------------------------
 * Catalogue Filtering, Cards & Inline Size Picker
 * -------------------------------------------------------------------------- */

function getMatchingVariants(style) {
  return style.variants.filter((product) => {
    if (state.filters.size && product.size !== state.filters.size) return false;
    if (Number(product.price) > state.filters.maxPrice) return false;
    return true;
  });
}

function getVisibleStyles() {
  const query = comparable(state.filters.query);
  const styles = state.styles.filter((style) => {
    if (state.filters.category && comparable(style.category) !== comparable(state.filters.category)) return false;
    if (state.filters.brand && comparable(style.brand) !== comparable(state.filters.brand)) return false;
    if (state.filters.colour && comparable(style.colour) !== comparable(state.filters.colour)) return false;
    if (!getMatchingVariants(style).length) return false;
    if (!query) return true;
    const searchable = comparable([style.title, style.brand, style.category, style.colour, style.description].join(" "));
    return searchable.includes(query);
  });

  if (state.filters.sort === "price-low") {
    styles.sort((a, b) => a.price - b.price || a.title.localeCompare(b.title));
  } else if (state.filters.sort === "price-high") {
    styles.sort((a, b) => b.price - a.price || a.title.localeCompare(b.title));
  } else if (state.filters.sort === "name") {
    styles.sort((a, b) => a.title.localeCompare(b.title) || a.brand.localeCompare(b.brand));
  }
  return styles;
}

function productCard(style, index) {
  const variants = getMatchingVariants(style);
  const preselectedId = state.selectedCardSize.get(style.id);
  const activeVariant =
    variants.find((v) => v.product_id === preselectedId) || variants[0] || style.variants[0];
  const hasMultipleSizes = variants.length > 1;
  const isInlineOpen = state.inlineSizeOpenId === style.id;
  const swatch = COLOR_SWATCHES[String(style.colour).toLowerCase()] || "#777";

  const sizeChipsHTML =
    variants.length === 1 && !variants[0].size
      ? `<span class="size-chip size-chip-static">One size</span>`
      : variants
          .slice(0, 6)
          .map((v) => {
            const selected = preselectedId === v.product_id;
            return `<button type="button" class="size-chip ${selected ? "is-selected" : ""}" data-action="card-size-pick" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(v.product_id)}" aria-pressed="${selected}">${escapeHTML(v.size || "Std")}</button>`;
          })
          .join("");

  const inlinePanelHTML = hasMultipleSizes
    ? `<div class="inline-size-panel" ${isInlineOpen ? "" : "hidden"}>
        <div class="inline-size-header">
          <span>Choose a size</span>
          <button type="button" class="inline-size-close" data-action="close-inline-size" aria-label="Cancel size selection">Cancel</button>
        </div>
        <div class="size-chips-row">
          ${variants
            .map((v) => {
              const selected = activeVariant.product_id === v.product_id;
              return `<button type="button" class="size-chip ${selected ? "is-selected" : ""}" data-action="card-size-pick" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(v.product_id)}" aria-pressed="${selected}">${escapeHTML(v.size || "Std")}</button>`;
            })
            .join("")}
        </div>
        <button type="button" class="inline-size-confirm" data-action="confirm-inline-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(activeVariant.product_id)}">
          Add size ${escapeHTML(activeVariant.size || "Std")} to bag
        </button>
      </div>`
    : "";

  const quickLabel = hasMultipleSizes && !preselectedId ? "Quick add · Size" : "Add to bag";

  return `<article class="product-card" style="--card-delay:${Math.min(index % PAGE_SIZE, 10) * 32}ms" data-style-id="${escapeHTML(style.id)}">
    <div class="product-media">
      <button type="button" class="product-media-btn" data-action="details" data-style-id="${escapeHTML(style.id)}" aria-label="Inspect ${escapeHTML(style.title)}">
        ${productPictureHTML(style, { eager: index < 4 })}
      </button>
      <span class="card-colour-badge">
        <span class="colour-dot" style="--swatch:${swatch}" aria-hidden="true"></span>
        <span>${escapeHTML(style.colour)}</span>
      </span>
      <div class="quick-add-wrap">
        <button class="quick-add-btn" type="button" data-action="quick-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${escapeHTML(activeVariant.product_id)}">${quickLabel}</button>
      </div>
    </div>
    <div class="product-card-info">
      <div class="product-meta">
        <span>${escapeHTML(style.brand)}</span>
        <span>${escapeHTML(style.category)}</span>
      </div>
      <h3><button type="button" data-action="details" data-style-id="${escapeHTML(style.id)}">${escapeHTML(style.title)}</button></h3>
      <div class="size-chips-row" role="group" aria-label="Available sizes">${sizeChipsHTML}</div>
      ${inlinePanelHTML}
      <div class="product-card-footer">
        <strong>${money(style.price)}</strong>
        <button type="button" class="inspect-link" data-action="details" data-style-id="${escapeHTML(style.id)}">Details</button>
      </div>
    </div>
  </article>`;
}

function renderShop() {
  const visible = getVisibleStyles();
  const shown = visible.slice(0, state.visibleCount);
  const grid = $("#product-grid");
  grid.innerHTML = shown.map(productCard).join("");
  grid.setAttribute("aria-busy", "false");

  const resultsText = visible.length
    ? `Showing ${shown.length} of ${visible.length.toLocaleString("en-IN")} styles`
    : "Showing 0 styles";
  $("#results-count").textContent = resultsText;

  $("#empty-results").hidden = visible.length > 0;
  const loadMoreBtn = $("#load-more");
  const remaining = Math.max(0, visible.length - shown.length);
  loadMoreBtn.hidden = remaining === 0;
  loadMoreBtn.textContent = `Load more (${Math.min(PAGE_SIZE, remaining)} of ${remaining} remaining)`;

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
  state.filters = {
    category: "",
    brand: "",
    colour: "",
    size: "",
    query: "",
    maxPrice: state.maxPrice,
    sort: "catalogue",
  };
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

/* --------------------------------------------------------------------------
 * Detail Dialog & Bag Drawer (Focus Trap, Fly-to-Bag, LocalStorage)
 * -------------------------------------------------------------------------- */

function sizeOptions(style, selectedId) {
  return style.variants
    .map((v) => {
      const label = v.size ? `Size ${escapeHTML(v.size)}` : "One size";
      const dupes = style.variants.filter((o) => o.size === v.size).length > 1;
      const text = dupes ? `${label} · ${escapeHTML(v.product_id)}` : label;
      return `<option value="${escapeHTML(v.product_id)}" ${v.product_id === selectedId ? "selected" : ""}>${text}</option>`;
    })
    .join("");
}

function openDialog(dialog, trigger = null) {
  if (!dialog || dialog.open) return;
  state.lastDialogTrigger = trigger || document.activeElement;
  dialog.showModal();
  const closeBtn = $("[data-close-dialog]", dialog);
  if (closeBtn) closeBtn.focus();
}

function setupDialogFocusTrap(dialog) {
  dialog.addEventListener("close", () => {
    if (state.lastDialogTrigger && typeof state.lastDialogTrigger.focus === "function") {
      state.lastDialogTrigger.focus();
      state.lastDialogTrigger = null;
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !dialog.open) return;
    const focusables = $$(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      dialog
    ).filter((el) => el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function openDetails(styleId, preferredProductId = "", triggerEl = null) {
  const style = state.stylesById.get(styleId);
  if (!style) return;
  const variant =
    style.variants.find((item) => item.product_id === preferredProductId) ||
    getMatchingVariants(style)[0] ||
    style.variants[0];

  const dialog = $("#detail-dialog");
  dialog.innerHTML = `
    <div class="dialog-head">
      <div>
        <p class="section-eyebrow">${escapeHTML(style.brand)} · ${escapeHTML(style.category)}</p>
        <h2 id="detail-title">${escapeHTML(style.title)}</h2>
      </div>
      <button class="icon-button" type="button" data-close-dialog aria-label="Close product details">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
          <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
        </svg>
      </button>
    </div>
    <div class="detail-content">
      <div class="detail-media">${productPictureHTML(style, { eager: true })}</div>
      <div class="detail-info">
        <strong class="detail-price">${money(style.price)}</strong>
        <p class="detail-description">${escapeHTML(style.description)}</p>
        <dl class="detail-attributes">
          <dt>Colour</dt><dd>${escapeHTML(style.colour)}</dd>
          <dt>Available sizes</dt><dd>${style.variants.length}</dd>
          <dt>Catalogue ID</dt><dd id="detail-product-id">${escapeHTML(variant.product_id)}</dd>
        </dl>
        <label class="detail-size-label" for="detail-size">Choose a size</label>
        <select class="detail-size-select" id="detail-size">${sizeOptions(style, variant.product_id)}</select>
        <button class="button button-dark button-primary detail-add" type="button" data-action="detail-add">
          <span>Add to bag</span>
          <span class="btn-arrow" aria-hidden="true">↗</span>
        </button>
        <p class="detail-note">Prices, sizes, and product IDs match our live catalogue.</p>
      </div>
    </div>
  `;
  const sizeSelect = $("#detail-size", dialog);
  sizeSelect?.addEventListener("change", () => {
    $("#detail-product-id", dialog).textContent = sizeSelect.value;
  });
  openDialog(dialog, triggerEl);
}

function toast(message) {
  const item = $("#toast");
  if (!item) return;
  item.textContent = message;
  item.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => item.classList.remove("is-visible"), 2400);
}

function flyToBag(sourceEl, product) {
  if (prefersReducedMotion() || !sourceEl) return;
  const bagBtn = $("#open-bag");
  if (!bagBtn) return;
  const srcRect = sourceEl.getBoundingClientRect();
  const dstRect = bagBtn.getBoundingClientRect();
  if (!srcRect.width || !dstRect.width) return;

  const img = document.createElement("img");
  img.className = "fly-thumb";
  img.src = `${photoBaseForProduct(product.category, product.product_id)}.webp`;
  img.alt = "";
  img.style.left = `${srcRect.left + srcRect.width / 2 - 24}px`;
  img.style.top = `${srcRect.top + srcRect.height / 2 - 30}px`;
  document.body.appendChild(img);

  const dx = dstRect.left + dstRect.width / 2 - (srcRect.left + srcRect.width / 2);
  const dy = dstRect.top + dstRect.height / 2 - (srcRect.top + srcRect.height / 2);

  requestAnimationFrame(() => {
    img.style.transform = `translate(${dx}px, ${dy}px) scale(0.28)`;
    img.style.opacity = "0";
  });
  window.setTimeout(() => img.remove(), 480);
}

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_BAG_KEY) || "[]";
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.id === "string" && Number.isInteger(item.quantity) && item.quantity > 0)
      : [];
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
  const existing = state.cart.find((item) => item.id === productId);
  if (existing) existing.quantity += 1;
  else state.cart.push({ id: productId, quantity: 1 });

  saveCart();
  renderBag();

  const countBadge = $("#bag-count");
  countBadge.classList.remove("is-popped");
  void countBadge.offsetWidth;
  countBadge.classList.add("is-popped");

  if (triggerBtn) {
    const cardMedia = triggerBtn.closest(".product-card, .agent-product, .alt-card")?.querySelector("img") || triggerBtn;
    flyToBag(cardMedia, product);
    if (!triggerBtn.classList.contains("detail-add")) {
      const origHTML = triggerBtn.innerHTML;
      triggerBtn.classList.add("is-added");
      triggerBtn.textContent = "Added ✓";
      window.setTimeout(() => {
        if (document.body.contains(triggerBtn)) {
          triggerBtn.classList.remove("is-added");
          triggerBtn.innerHTML = origHTML;
        }
      }, 1500);
    }
  }

  toast(`${product.title} added to your bag`);
}

function renderBag() {
  const totalCount = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  const badge = $("#bag-count");
  badge.textContent = String(totalCount);
  badge.dataset.count = String(totalCount);
  badge.classList.toggle("has-items", totalCount > 0);
  $("#open-bag")?.setAttribute("aria-label", `Open bag, ${totalCount} ${totalCount === 1 ? "item" : "items"}`);

  const validItems = state.cart
    .map((item) => ({ ...item, product: state.productById.get(item.id) }))
    .filter((item) => item.product);

  if (validItems.length !== state.cart.length) {
    state.cart = validItems.map(({ id, quantity }) => ({ id, quantity }));
    saveCart();
  }

  const total = validItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
  $("#bag-items").innerHTML = validItems
    .map(
      ({ product, quantity }) => `
      <article class="bag-item" data-cart-id="${escapeHTML(product.product_id)}">
        ${productPictureHTML(product, { width: 72, height: 90 })}
        <div class="bag-item-info">
          <p>${escapeHTML(product.brand)} · ${escapeHTML(product.category)}</p>
          <h3>${escapeHTML(product.title)}</h3>
          <span>${product.size ? `Size ${escapeHTML(product.size)}` : "One size"} · ${escapeHTML(product.colour)}</span>
          <div class="bag-item-controls">
            <button class="quantity-button" type="button" data-action="quantity-down" data-product-id="${escapeHTML(product.product_id)}" aria-label="Decrease quantity of ${escapeHTML(product.title)}">−</button>
            <span class="quantity-number" aria-live="polite">${quantity}</span>
            <button class="quantity-button" type="button" data-action="quantity-up" data-product-id="${escapeHTML(product.product_id)}" aria-label="Increase quantity of ${escapeHTML(product.title)}">+</button>
            <button class="remove-item" type="button" data-action="remove" data-product-id="${escapeHTML(product.product_id)}">Remove</button>
          </div>
        </div>
        <strong class="bag-item-price">${money(Number(product.price) * quantity)}</strong>
      </article>`
    )
    .join("");

  $("#bag-empty").hidden = validItems.length > 0;
  $("#bag-summary").hidden = validItems.length === 0;
  $("#bag-total").textContent = money(total);
  if (!validItems.length) $("#checkout-notice").hidden = true;
}

function handleCartAction(action, productId) {
  const item = state.cart.find((entry) => entry.id === productId);
  if (!item) return;
  if (action === "quantity-up") item.quantity += 1;
  if (action === "quantity-down") item.quantity = Math.max(1, item.quantity - 1);
  if (action === "remove") state.cart = state.cart.filter((entry) => entry.id !== productId);
  saveCart();
  renderBag();
}

/* --------------------------------------------------------------------------
 * Matchmaker Agent Streaming, Slot Editing & Runner-up Alternatives
 * -------------------------------------------------------------------------- */

function updateWordCounts(text) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean);
  const label = `${words.length} ${words.length === 1 ? "word" : "words"}`;
  const inputCount = $("#input-word-count");
  if (inputCount) inputCount.textContent = label;
  if (!state.agent.running && !state.agent.finished) {
    const streamCount = $("#stream-count");
    if (streamCount) streamCount.textContent = label;
  }
}

function displaySlotValue(field, value) {
  if (value === undefined || value === null || value === "") return "Not heard yet";
  if (field === "max_price") return `Up to ${money(value)}`;
  if (field === "category") return String(value).replace(/\b\w/g, (c) => c.toUpperCase());
  return String(value);
}

function renderStream() {
  const tape = $("#stream-tape");
  if (!state.agent.index) {
    tape.innerHTML = `<span class="stream-placeholder">Your note will show here as it arrives.</span>`;
  } else {
    tape.innerHTML = state.agent.tokens
      .slice(0, state.agent.index)
      .map(
        (word, idx) =>
          `<span class="word-token ${idx === state.agent.index - 1 && !state.agent.finished ? "is-current" : ""}">${escapeHTML(word)}</span>${idx === state.agent.index - 1 ? "" : " "}`
      )
      .join("")
      .trim();
  }
  const shownWords = state.agent.index;
  $("#stream-count").textContent = `${shownWords} ${shownWords === 1 ? "word" : "words"}`;
  const progress = state.agent.tokens.length ? state.agent.index / state.agent.tokens.length : 0;
  $("#agent-progress-bar").style.transform = `scaleX(${progress})`;
}

function renderAgentFilters(filters = {}) {
  let count = 0;
  FILTER_FIELDS.forEach(([field]) => {
    const chip = $(`#reading-list .slot-chip[data-field="${field}"]`);
    if (!chip) return;
    const valEl = $(".slot-value", chip);
    const removeBtn = $(".slot-remove", chip);
    const value = filters[field];
    const filled = value !== undefined && value !== null && value !== "";
    if (filled) count += 1;

    const prevFilled = chip.classList.contains("is-found");
    const nextText = displaySlotValue(field, value);
    const changed = filled && (!prevFilled || valEl.textContent !== nextText);

    chip.classList.toggle("is-found", filled);
    chip.classList.toggle("is-listening", state.agent.running && !filled);
    chip.classList.toggle("is-empty", !state.agent.running && !filled);
    chip.classList.remove("is-newly-found");
    if (changed) {
      void chip.offsetWidth;
      chip.classList.add("is-newly-found");
    }
    valEl.textContent = nextText;
    if (removeBtn) removeBtn.hidden = !filled || state.agent.running;
  });

  $("#reading-count").textContent = `${count} of 5`;
  $("#details-progress-fill").style.transform = `scaleX(${count / 5})`;
  $("#details-progress").setAttribute("aria-valuenow", String(count));
}

function buildWhyMatched(product, filters) {
  const checks = [];
  const labelMap = [
    ["category", "Category", (v) => String(v)],
    ["colour", "Colour", (v) => String(v)],
    ["size", "Size", (v) => `Size ${v}`],
    ["brand", "Brand", (v) => String(v)],
    ["max_price", "Budget", (v) => `≤ ${money(v)}`],
  ];
  labelMap.forEach(([field, label, fmt]) => {
    const wanted = filters[field];
    if (wanted === undefined || wanted === null || wanted === "") return;
    const fits =
      field === "max_price"
        ? Number(product.price) <= Number(wanted)
        : comparable(product[field]) === comparable(wanted);
    checks.push({
      label,
      detail: fmt(wanted),
      fits,
    });
  });
  return checks;
}

function renderAlternatives(alternatives = [], filters = {}) {
  const box = $("#agent-alternatives");
  if (!box) return;
  if (!alternatives.length) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  const hasClose = alternatives.some((a) => a.match_type === "close");
  const expanded = state.agent.alternativesExpanded || hasClose;
  state.agent.alternativesExpanded = expanded;

  box.hidden = false;
  box.innerHTML = `
    <button type="button" class="alternatives-toggle" id="toggle-alternatives" aria-expanded="${expanded}">
      <span>Close alternatives (${alternatives.length})</span>
      <span>${expanded ? "Hide" : "Show options"}</span>
    </button>
    <div class="alternatives-list" id="alternatives-list" ${expanded ? "" : "hidden"}>
      ${alternatives
        .map(
          (alt) => `
          <article class="alt-card">
            ${productPictureHTML(alt, { width: 52, height: 65 })}
            <div class="alt-card-info">
              <h4>${escapeHTML(alt.title)}</h4>
              <div class="alt-card-meta">
                <strong>${money(alt.price)}</strong>
                <span>·</span>
                <span>${alt.size ? `Size ${escapeHTML(alt.size)}` : "One size"}</span>
                <span>·</span>
                <span>${escapeHTML(alt.match_note || alt.brand)}</span>
              </div>
            </div>
            <div class="alt-card-actions">
              <button type="button" class="alt-btn" data-action="details" data-style-id="${escapeHTML(state.styles.find((s) => s.variants.some((v) => v.product_id === alt.product_id))?.id || alt.product_id)}" data-product-id="${escapeHTML(alt.product_id)}">View</button>
              <button type="button" class="alt-btn" data-action="agent-add" data-product-id="${escapeHTML(alt.product_id)}">Add</button>
            </div>
          </article>`
        )
        .join("")}
    </div>
  `;
}

function renderAgentMatch(data) {
  const product = data.product;
  const container = $("#agent-match");
  const liveCard = $("#agent-live-card");
  liveCard?.classList.toggle("has-recommendation", Boolean(product));

  if (!product) {
    container.dataset.recommendedId = "";
    container.classList.remove("match-arrived");
    container.innerHTML = `
      <div class="match-empty">
        <span class="match-rule" aria-hidden="true"></span>
        <div>
          <p class="match-title">${data.finished ? "No exact catalogue match" : "Your match will appear here"}</p>
          <p>${data.finished ? "Try removing or relaxing one of the heard details above." : "We’ll show the photo, price, chosen size, and why it fits."}</p>
        </div>
      </div>`;
    renderAlternatives([]);
    return;
  }

  const productId = escapeHTML(product.product_id);
  const status = data.finished
    ? "Best match"
    : `Early match · word ${data.events?.find((e) => e.product_id === data.commit_id)?.word ?? data.word_count}`;
  const isNewMatch = container.dataset.recommendedId !== product.product_id;
  container.classList.toggle("match-arrived", isNewMatch);

  const checks = buildWhyMatched(product, data.filters || {});
  const whyHTML = checks.length
    ? `<p class="why-matched-title">Why this matched</p>
       <ul class="why-matched-list">
         ${checks
           .map(
             (c, i) =>
               `<li class="why-item ${c.fits ? "" : "is-missed"}" style="--i:${i}">
                  <span aria-hidden="true">${c.fits ? "✓" : "○"}</span>
                  <span>${escapeHTML(c.label)}: ${escapeHTML(c.detail)}</span>
                </li>`
           )
           .join("")}
       </ul>`
    : "";

  const matchedStyle = state.styles.find((s) => s.variants.some((v) => v.product_id === product.product_id));

  container.innerHTML = `
    <article class="agent-product">
      <div class="agent-product-media">
        ${productPictureHTML(product, { eager: true, width: 160, height: 200 })}
      </div>
      <div class="agent-product-body">
        <div class="agent-product-top">
          <span class="match-badge">${escapeHTML(status)}</span>
          <span>${escapeHTML(product.brand)} · ${productId}</span>
        </div>
        <h3>${escapeHTML(product.title)}</h3>
        <div class="agent-product-price-row">
          <strong>${money(product.price)}</strong>
          <span class="chosen-size-pill">${product.size ? `Size ${escapeHTML(product.size)}` : "One size"}</span>
          <span class="chosen-size-pill">${escapeHTML(product.colour)}</span>
        </div>
        ${whyHTML}
        <div class="agent-product-actions">
          <button class="button button-dark button-primary" type="button" data-action="agent-add" data-product-id="${productId}">
            <span>Add to bag</span>
            <span class="btn-arrow" aria-hidden="true">↗</span>
          </button>
          <button class="button button-outline button-sweep" type="button" data-action="see-similar" data-category="${escapeHTML(product.category)}" data-colour="${escapeHTML(product.colour)}">
            <span>See similar</span>
          </button>
          ${matchedStyle ? `<button class="button-ghost-link" type="button" data-action="details" data-style-id="${escapeHTML(matchedStyle.id)}" data-product-id="${productId}">Full details</button>` : ""}
        </div>
      </div>
    </article>`;

  container.dataset.recommendedId = product.product_id;
  if (data.finished) {
    renderAlternatives(data.alternatives || [], data.filters || {});
  }
}

function renderAgentSnapshot(data) {
  if (data.filters) {
    state.agent.filters = data.filters;
    renderAgentFilters(data.filters);
  }
  if (data.commit_id && !state.agent.earlyId) {
    state.agent.earlyId = data.commit_id;
    state.agent.earlyWord = data.events?.find((e) => e.product_id === data.commit_id)?.word ?? data.word_count;
  }
  renderAgentMatch(data);
}

function closeSlotEditor() {
  const editor = $("#slot-editor");
  if (!editor) return;
  editor.hidden = true;
  state.agent.editingField = null;
  $$("[data-slot-edit]").forEach((btn) => btn.setAttribute("aria-expanded", "false"));
}

function openSlotEditor(field) {
  if (state.agent.running) return;
  const editor = $("#slot-editor");
  const controls = $("#slot-editor-controls");
  const label = $("#slot-editor-label");
  if (!editor || !controls || !label) return;

  state.agent.editingField = field;
  $$("[data-slot-edit]").forEach((btn) =>
    btn.setAttribute("aria-expanded", String(btn.dataset.slotEdit === field))
  );

  const current = state.agent.filters[field] ?? "";
  const fieldTitles = {
    category: "Edit category",
    colour: "Edit colour",
    size: "Edit size",
    brand: "Edit brand",
    max_price: "Edit maximum budget (₹)",
  };
  label.textContent = fieldTitles[field] || "Edit detail";

  if (field === "max_price") {
    controls.innerHTML = `
      <input id="slot-editor-control" type="number" min="${state.minPrice}" max="${state.maxPrice}" step="50" value="${escapeHTML(current || 2500)}" />
      <button class="button button-dark" type="button" id="slot-apply-btn">Apply &amp; re-run</button>
      <button class="button button-outline" type="button" id="slot-clear-btn">Clear</button>
    `;
  } else {
    const vocabMap = {
      category: state.categories.map((c) => c.name || c),
      colour: state.colours,
      size: state.sizes,
      brand: state.brands,
    };
    const options = (vocabMap[field] || [])
      .map((opt) => {
        const selected = comparable(opt) === comparable(current) ? "selected" : "";
        return `<option value="${escapeHTML(opt)}" ${selected}>${escapeHTML(opt)}</option>`;
      })
      .join("");
    controls.innerHTML = `
      <select id="slot-editor-control">
        <option value="">Any ${escapeHTML(field)}</option>
        ${options}
      </select>
      <button class="button button-dark" type="button" id="slot-apply-btn">Apply &amp; re-run</button>
      <button class="button button-outline" type="button" id="slot-clear-btn">Clear</button>
    `;
  }

  editor.hidden = false;
  $("#slot-editor-control")?.focus();

  $("#slot-apply-btn").addEventListener("click", () => {
    const val = $("#slot-editor-control").value.trim();
    if (!val) {
      removeHeardSlot(field);
    } else {
      state.agent.removedFields = state.agent.removedFields.filter((f) => f !== field);
      state.agent.overrides[field] = field === "max_price" ? Number(val) : val;
      closeSlotEditor();
      triggerAgentRun({ preserveAdjustments: true });
    }
  });

  $("#slot-clear-btn").addEventListener("click", () => {
    closeSlotEditor();
    removeHeardSlot(field);
  });
}

function removeHeardSlot(field) {
  if (state.agent.running) return;
  delete state.agent.overrides[field];
  if (!state.agent.removedFields.includes(field)) {
    state.agent.removedFields.push(field);
  }
  closeSlotEditor();
  triggerAgentRun({ preserveAdjustments: true });
}

function resetAgent({ keepInput = true, clearOverrides = true } = {}) {
  if (clearOverrides) {
    state.agent.overrides = {};
    state.agent.removedFields = [];
  }
  state.agent.running = false;
  state.agent.sessionId = null;
  state.agent.tokens = [];
  state.agent.index = 0;
  state.agent.filters = {};
  state.agent.earlyId = null;
  state.agent.earlyWord = null;
  state.agent.finished = false;
  state.agent.alternatives = [];
  state.agent.alternativesExpanded = false;
  closeSlotEditor();

  const btn = $("#run-agent");
  btn.disabled = false;
  btn.classList.remove("is-loading", "is-success");
  $("#run-label").textContent = "Find my match";
  $("#request-input").disabled = false;
  $("#load-sample").disabled = false;
  $("#stream-status").textContent = keepInput ? "Ready when you are" : "Example loaded";
  $("#agent-feedback").textContent = "No account or API key needed.";
  $("#agent-feedback").classList.remove("is-error");
  renderStream();
  renderAgentFilters({});
  renderAgentMatch({ product: null, finished: false });
  updateWordCounts($("#request-input").value);
}

async function postJSON(path, payload = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (_e) {
    throw new Error("The service is not responding. Reload the page and try again.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Could not complete that request. Try again.");
  return result;
}

const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function triggerAgentRun({ preserveAdjustments = false } = {}) {
  if (state.agent.running) return;
  const inputEl = $("#request-input");
  const errorEl = $("#request-error");
  const fieldGroup = $("#note-field-group");
  const request = inputEl.value.trim();
  const words = request.split(/\s+/).filter(Boolean);

  if (!words.length) {
    inputEl.setAttribute("aria-invalid", "true");
    errorEl.textContent = "Please write a few words about what you want — for example, a category, colour, or budget.";
    errorEl.hidden = false;
    fieldGroup.classList.remove("is-shaking");
    void fieldGroup.offsetWidth;
    fieldGroup.classList.add("is-shaking");
    inputEl.focus();
    return;
  }

  inputEl.removeAttribute("aria-invalid");
  errorEl.hidden = true;
  errorEl.textContent = "";

  const savedOverrides = preserveAdjustments ? { ...state.agent.overrides } : {};
  const savedRemoved = preserveAdjustments ? [...state.agent.removedFields] : [];

  resetAgent({ keepInput: true, clearOverrides: !preserveAdjustments });
  state.agent.overrides = savedOverrides;
  state.agent.removedFields = savedRemoved;
  state.agent.running = true;
  state.agent.tokens = words;

  const btn = $("#run-agent");
  btn.disabled = true;
  btn.classList.add("is-loading");
  $("#run-label").textContent = "Matching…";
  inputEl.disabled = true;
  $("#load-sample").disabled = true;
  $("#stream-status").textContent = "Reading your request";
  const feedback = $("#agent-feedback");
  feedback.textContent = "Matching word by word against our full catalogue.";

  try {
    const response = await postJSON("/api/anticipate", {
      request,
      overrides: Object.keys(savedOverrides).length ? savedOverrides : undefined,
      removed_fields: savedRemoved.length ? savedRemoved : undefined,
    });
    if (!Array.isArray(response.steps) || response.steps.length < 2) {
      throw new Error("Incomplete response returned. Please try again.");
    }

    const initial = response.steps[0];
    state.agent.sessionId = initial.session_id;
    renderAgentSnapshot(initial);

    const stepDelay = prefersReducedMotion() ? 0 : 55;
    for (let i = 1; i < response.steps.length - 1; i += 1) {
      state.agent.index = Math.min(i, words.length);
      renderStream();
      renderAgentSnapshot(response.steps[i]);
      if (stepDelay) await delay(stepDelay);
    }

    const final = response.result || response.steps[response.steps.length - 1];
    state.agent.running = false;
    state.agent.finished = true;
    state.agent.index = words.length;
    renderStream();
    renderAgentSnapshot(final);

    btn.disabled = false;
    btn.classList.remove("is-loading");
    btn.classList.add("is-success");
    $("#run-label").textContent = "Matched";
    window.setTimeout(() => {
      if (!state.agent.running) {
        btn.classList.remove("is-success");
        $("#run-label").textContent = "Find my match";
      }
    }, 1000);

    inputEl.disabled = false;
    $("#load-sample").disabled = false;
    $("#stream-status").textContent = "Match ready";
    feedback.textContent = final.product_id
      ? `Matched catalogue item ${final.product_id}. Click any detail chip above to adjust and re-run.`
      : "No exact item matched all constraints. Try removing a detail chip above.";
  } catch (error) {
    state.agent.running = false;
    btn.disabled = false;
    btn.classList.remove("is-loading", "is-success");
    $("#run-label").textContent = "Find my match";
    inputEl.disabled = false;
    $("#load-sample").disabled = false;
    $("#stream-status").textContent = "Could not finish request";
    feedback.textContent = error.message;
    feedback.classList.add("is-error");
  }
}

/* --------------------------------------------------------------------------
 * Event Wiring & Initialisation
 * -------------------------------------------------------------------------- */

function setCategory(category) {
  state.filters.category = category;
  state.visibleCount = PAGE_SIZE;
  renderShop();
}

function handleDocumentClick(event) {
  // Close colour popover when clicking outside
  const colourWrap = $("#colour-dropdown");
  const colourPopover = $("#colour-popover");
  if (colourPopover && !colourPopover.hidden && colourWrap && !colourWrap.contains(event.target)) {
    colourPopover.hidden = true;
    $("#colour-dropdown-trigger")?.setAttribute("aria-expanded", "false");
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

  const exampleBtn = event.target.closest("[data-example]");
  if (exampleBtn) {
    const input = $("#request-input");
    input.value = exampleBtn.dataset.example || "";
    input.removeAttribute("aria-invalid");
    $("#request-error").hidden = true;
    updateWordCounts(input.value);
    triggerAgentRun({ preserveAdjustments: false });
    return;
  }

  const slotRemove = event.target.closest("[data-slot-remove]");
  if (slotRemove) {
    removeHeardSlot(slotRemove.dataset.slotRemove);
    return;
  }

  const slotEdit = event.target.closest("[data-slot-edit]");
  if (slotEdit) {
    const field = slotEdit.dataset.slotEdit;
    if (state.agent.editingField === field) closeSlotEditor();
    else openSlotEditor(field);
    return;
  }

  if (event.target.closest("#toggle-alternatives")) {
    state.agent.alternativesExpanded = !state.agent.alternativesExpanded;
    const list = $("#alternatives-list");
    const btn = $("#toggle-alternatives");
    if (list && btn) {
      list.hidden = !state.agent.alternativesExpanded;
      btn.setAttribute("aria-expanded", String(state.agent.alternativesExpanded));
      btn.lastElementChild.textContent = state.agent.alternativesExpanded ? "Hide" : "Show options";
    }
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
    setCategory(control.dataset.category || "");
    if (control.tagName === "A") {
      $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
    return;
  }

  const { action, styleId, productId } = control.dataset;
  if (action === "details") {
    openDetails(styleId, productId || "", control);
  } else if (action === "card-size-pick") {
    state.selectedCardSize.set(styleId, productId);
    renderShop();
  } else if (action === "close-inline-size") {
    state.inlineSizeOpenId = null;
    renderShop();
  } else if (action === "quick-add") {
    const style = state.stylesById.get(styleId);
    const available = style ? getMatchingVariants(style) : [];
    const chosenId = state.selectedCardSize.get(styleId);
    if (available.length <= 1 || chosenId) {
      addToBag(chosenId || available[0]?.product_id || productId, control);
    } else {
      state.inlineSizeOpenId = styleId;
      renderShop();
    }
  } else if (action === "confirm-inline-add") {
    addToBag(productId, control);
    state.inlineSizeOpenId = null;
    renderShop();
  } else if (action === "detail-add") {
    const selected = $("#detail-size")?.value;
    if (selected) {
      addToBag(selected, control);
      $("#detail-dialog").close();
    }
  } else if (action === "agent-add") {
    addToBag(productId, control);
  } else if (action === "see-similar") {
    state.filters.category = control.dataset.category || "";
    state.filters.colour = "";
    state.visibleCount = PAGE_SIZE;
    renderShop();
    $("#shop")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  } else if (["quantity-up", "quantity-down", "remove"].includes(action)) {
    handleCartAction(action, productId);
  }
}

function bindEvents() {
  initDemoBanner();
  initScrollBehaviors();

  $("#request-form").addEventListener("submit", (e) => {
    e.preventDefault();
    triggerAgentRun({ preserveAdjustments: false });
  });

  $("#load-sample").addEventListener("click", () => {
    const input = $("#request-input");
    state.exampleIndex = (state.exampleIndex + 1) % EXAMPLE_REQUESTS.length;
    input.value = EXAMPLE_REQUESTS[state.exampleIndex];
    input.removeAttribute("aria-invalid");
    $("#request-error").hidden = true;
    resetAgent({ keepInput: false, clearOverrides: true });
    input.focus();
  });

  $("#request-input").addEventListener("input", (e) => {
    if (e.target.value.trim()) {
      e.target.removeAttribute("aria-invalid");
      $("#request-error").hidden = true;
    }
    if (state.agent.finished) resetAgent({ keepInput: true, clearOverrides: true });
    else updateWordCounts(e.target.value);
  });

  $("#slot-editor-close")?.addEventListener("click", closeSlotEditor);

  // Search + / shortcut + mobile search expand
  const searchInput = $("#shop-search");
  const searchClear = $("#search-clear");
  const header = $("#top");
  const mobileSearchBtn = $("#mobile-search-toggle");

  searchInput.addEventListener("input", (e) => {
    state.filters.query = e.target.value;
    searchClear.hidden = !e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.filters.query = "";
    searchClear.hidden = true;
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

  document.addEventListener("keydown", (event) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable;
    if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      if (window.innerWidth <= 820) {
        header.classList.add("search-open");
        mobileSearchBtn?.setAttribute("aria-expanded", "true");
      }
      searchInput.focus();
    } else if (event.key === "Escape" && document.activeElement === searchInput) {
      searchInput.blur();
      if (window.innerWidth <= 820) {
        header.classList.remove("search-open");
        mobileSearchBtn?.setAttribute("aria-expanded", "false");
      }
    }
  });

  // Colour dropdown trigger
  $("#colour-dropdown-trigger")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const popover = $("#colour-popover");
    const open = popover.hidden;
    popover.hidden = !open;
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

  $("#budget-filter").addEventListener("input", (e) => {
    state.filters.maxPrice = Number(e.target.value);
    $("#budget-value").textContent = money(state.filters.maxPrice);
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });

  // Mobile Filter Bottom Sheet
  $("#open-mobile-filters")?.addEventListener("click", (e) => {
    $("#mobile-brand-filter").value = state.filters.brand;
    $("#mobile-size-filter").value = state.filters.size;
    $("#mobile-budget-filter").value = String(state.filters.maxPrice);
    $("#mobile-budget-value").textContent = money(state.filters.maxPrice);
    $$("[data-mobile-colour]").forEach((btn) => {
      btn.classList.toggle("is-active", comparable(btn.dataset.mobileColour) === comparable(state.filters.colour));
    });
    openDialog($("#filter-sheet"), e.currentTarget);
  });

  $("#mobile-budget-filter")?.addEventListener("input", (e) => {
    $("#mobile-budget-value").textContent = money(Number(e.target.value));
  });

  $("#apply-mobile-filters")?.addEventListener("click", () => {
    state.filters.brand = $("#mobile-brand-filter").value;
    state.filters.size = $("#mobile-size-filter").value;
    state.filters.maxPrice = Number($("#mobile-budget-filter").value);
    const activeColour = $(".mobile-swatch-btn.is-active")?.dataset.mobileColour || "";
    state.filters.colour = activeColour;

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
  document.addEventListener("click", handleDocumentClick);
}

function setupMotion() {
  if (prefersReducedMotion()) return;
  document.body.classList.add("motion-ready");
  if (!("IntersectionObserver" in window)) return;

  const targets = $$(".agent-section-head, .agent-workbench, .shop-heading, .how-header, .how-step");
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );

  targets.forEach((target, idx) => {
    target.classList.add("will-reveal");
    target.style.transitionDelay = `${(idx % 3) * 55}ms`;
    observer.observe(target);
  });
}

async function init() {
  setupMotion();
  bindEvents();
  state.cart = loadCart();

  try {
    const response = await fetch("/api/catalogue", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.products)) {
      throw new Error("The catalogue could not be loaded.");
    }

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

    const styleDt = $("#style-count");
    const listDt = $("#listing-count");
    if (styleDt) styleDt.dataset.target = String(state.styles.length);
    if (listDt) listDt.dataset.target = String(state.products.length);

    renderCategories();
    populateFacets();
    renderShop();
    renderBag();
    runStatsCountUp();
  } catch (error) {
    $("#product-grid").setAttribute("aria-busy", "false");
    $("#product-grid").innerHTML = "";
    $("#results-count").textContent = `${error.message} Reload the page to try again.`;
    $("#category-list").innerHTML = "";
    $("#category-chips").innerHTML = "";
  }
}

init();
