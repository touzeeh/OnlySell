"use strict";

const SAMPLE_REQUEST = "looking for Pacevo trackpants XXL up to 2,500, and in navy blue if you have it";
const PAGE_SIZE = 20;
const COLOR_SWATCHES = {
  beige: "#c9b89e", black: "#303236", blue: "#416f9f", brown: "#75513e",
  gold: "#c5a13d", green: "#477b5f", grey: "#87908f", maroon: "#743f52",
  navy: "#273c5e", olive: "#68734a", pink: "#d58ca0", red: "#bf493c",
  silver: "#a9afb5", tan: "#b48a61", white: "#f7f5ef", yellow: "#d7b83e",
};
const ART_BACKGROUNDS = {
  beige: "#ece3d5", black: "#dedde0", blue: "#dbe6ec", brown: "#e9e0d4",
  gold: "#f0e7cc", green: "#dce9dd", grey: "#e5e6e4", maroon: "#eadfe3",
  navy: "#dde3eb", olive: "#e5e7d8", pink: "#f0e1e4", red: "#f0dfda",
  silver: "#e4e7e8", tan: "#eee3d5", white: "#eeece6", yellow: "#f1ebd2",
};
const FILTER_LABELS = [
  ["category", "Category"], ["colour", "Colour"], ["size", "Size"],
  ["brand", "Brand"], ["max_price", "Budget"],
];
const state = {
  products: [], styles: [], stylesById: new Map(), productById: new Map(),
  categories: [], brands: [], colours: [], sizes: [], minPrice: 0, maxPrice: 0,
  filters: { category: "", brand: "", colour: "", size: "", query: "", maxPrice: 0, sort: "catalogue" },
  visibleCount: PAGE_SIZE, activeStyleId: null, cart: [], toastTimer: null,
  agent: { running: false, sessionId: null, tokens: [], index: 0, filters: {}, earlyId: null, earlyWord: null, finished: false },
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const money = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(Number(value) || 0);
const comparable = (value) => String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
const escapeHTML = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const artBackground = (colour) => ART_BACKGROUNDS[String(colour || "").toLowerCase()] || "#e7e8e1";
const artTone = (colour) => COLOR_SWATCHES[String(colour || "").toLowerCase()] || "#64746b";

function productShape(category) {
  const value = String(category || "").toLowerCase();
  if (value.includes("shoe") || value === "sneakers" || value === "sandals") return "shoe";
  if (value.includes("pants") || value === "jeans") return "pants";
  if (value === "dresses" || value === "kurtas") return "dress";
  if (value === "backpacks") return "bag";
  if (value === "watches") return "watch";
  if (value === "headphones") return "headphones";
  if (value === "wallets") return "wallet";
  if (value === "caps") return "cap";
  if (value === "jackets" || value === "hoodies") return "jacket";
  return "shirt";
}

function productIllustration(category, colour) {
  const shape = productShape(category);
  const paths = {
    shoe: `<path d="M17 66c13 1 23-5 28-17l7-18c2-5 8-7 12-3l10 13c4 6 10 10 18 12l13 7c5 2 7 6 7 11v7H18c-7 0-10-3-10-7 0-3 3-5 9-5Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M47 46c9 5 18 7 29 7M59 39l8 7M53 46l8 7M20 66h83" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linecap="round"/>`,
    pants: `<path d="M37 13h54l7 76H70l-7-35-8 35H31l6-76Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M37 27h54M63 29v25m-20-15v9m40-9v9" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linecap="round"/>`,
    shirt: `<path d="m39 20 13-8h24l13 8 20 15-12 17-12-8v45H43V44l-12 8-12-17 20-15Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M52 14c1 9 5 14 12 14s11-5 12-14M43 44v45m40-45v45" stroke="#fff" stroke-opacity=".74" stroke-width="3" stroke-linecap="round"/>`,
    jacket: `<path d="m39 20 13-8h24l13 8 17 15-12 18-11-8v44H42V45l-11 8-12-18 20-15Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="m52 14 12 15 12-15M64 29v60m-20-28 9 5m31-5-9 5" stroke="#fff" stroke-opacity=".78" stroke-width="3" stroke-linecap="round"/>`,
    dress: `<path d="m49 13 15 13 15-13 15 8-8 24 15 43H31l15-43-12-24 15-8Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M49 14c1 8 6 13 15 13s14-5 15-13M64 28v23M45 48h38" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linecap="round"/>`,
    bag: `<path d="M31 31h66l7 56c1 5-3 9-8 9H32c-5 0-9-4-8-9l7-56Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M44 33v-8c0-13 8-21 20-21s20 8 20 21v8M40 54h48v23H40z" fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
    watch: `<rect x="48" y="5" width="32" height="26" rx="10" fill="{tone}" stroke="{edge}" stroke-width="3"/><rect x="48" y="73" width="32" height="25" rx="10" fill="{tone}" stroke="{edge}" stroke-width="3"/><circle cx="64" cy="52" r="27" fill="{tone}" stroke="{edge}" stroke-width="4"/><circle cx="64" cy="52" r="18" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2"/><path d="M64 39v14l9 6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    headphones: `<path d="M24 62V48c0-23 17-40 40-40s40 17 40 40v14" fill="none" stroke="{tone}" stroke-width="12" stroke-linecap="round"/><rect x="16" y="50" width="21" height="37" rx="9" fill="{tone}" stroke="{edge}" stroke-width="3"/><rect x="91" y="50" width="21" height="37" rx="9" fill="{tone}" stroke="{edge}" stroke-width="3"/><path d="M21 61v15m85-15v15" stroke="#fff" stroke-opacity=".8" stroke-width="3" stroke-linecap="round"/>`,
    wallet: `<rect x="20" y="27" width="88" height="60" rx="11" fill="{tone}" stroke="{edge}" stroke-width="3"/><path d="M24 38h84v16H82c-8 0-12 4-12 11s4 11 12 11h26M49 27v60" fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linejoin="round"/><circle cx="84" cy="65" r="3" fill="#fff"/>`,
    cap: `<path d="M21 63c3-27 21-44 44-44 20 0 35 14 40 36l-31 8H21Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M21 63c24 1 49-2 84-8 7-1 12 2 12 7s-7 9-16 10l-51 5c-16 1-26-3-29-14Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M65 20v38" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>`,
  };
  const drawing = paths[shape] || paths.shirt;
  return `<svg viewBox="0 0 128 104" fill="none" aria-hidden="true" focusable="false">${drawing.replaceAll("{tone}", artTone(colour)).replaceAll("{edge}", "#283b35")}</svg>`;
}

function groupStyles(products) {
  const groups = new Map();
  products.forEach((product) => {
    const key = JSON.stringify([product.title, product.brand, product.category, product.colour, product.price, product.description]);
    let group = groups.get(key);
    if (!group) {
      group = { id: product.product_id, title: product.title, brand: product.brand, category: product.category,
        colour: product.colour, price: Number(product.price), description: product.description, variants: [] };
      groups.set(key, group);
    }
    group.variants.push(product);
  });
  const categoryQueues = new Map();
  [...groups.values()].forEach((style) => {
    if (!categoryQueues.has(style.category)) categoryQueues.set(style.category, []);
    categoryQueues.get(style.category).push(style);
  });
  const queues = [...categoryQueues.values()];
  const styles = [];
  while (queues.some((queue) => queue.length)) {
    queues.forEach((queue) => { if (queue.length) styles.push(queue.shift()); });
  }
  styles.forEach((style) => style.variants.sort((a, b) => compareSizes(a.size, b.size) || a.product_id.localeCompare(b.product_id)));
  return styles;
}

function compareSizes(a, b) {
  const ranks = { "": 0, "xxs": 1, "xs": 2, "s": 3, "m": 4, "l": 5, "xl": 6, "xxl": 7, "xxxl": 8 };
  const x = String(a ?? "").toLowerCase();
  const y = String(b ?? "").toLowerCase();
  if (ranks[x] !== undefined || ranks[y] !== undefined) return (ranks[x] ?? 20) - (ranks[y] ?? 20) || x.localeCompare(y, undefined, { numeric: true });
  return x.localeCompare(y, undefined, { numeric: true });
}

function populateSelect(select, values, label) {
  const current = select.value;
  select.replaceChildren(new Option(`All ${label}`, ""));
  values.forEach((value) => select.add(new Option(value, value)));
  if (values.includes(current)) select.value = current;
}

function renderCategories() {
  const categoryCounts = new Map();
  state.styles.forEach((style) => categoryCounts.set(style.category, (categoryCounts.get(style.category) || 0) + 1));
  const categories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const links = categories.map(([name]) => `<a href="#shop" data-category="${escapeHTML(name)}">${escapeHTML(name)}</a>`).join("");
  const chips = categories.map(([name, count]) => `<button type="button" data-category="${escapeHTML(name)}" aria-pressed="false">${escapeHTML(name)} <span>${count}</span></button>`).join("");
  $("#category-list").innerHTML = links;
  $("#category-chips").innerHTML = chips;
  $("#category-count").textContent = String(categories.length);
}

function populateFacets() {
  populateSelect($("#brand-filter"), state.brands, "brands");
  populateSelect($("#colour-filter"), state.colours, "colours");
  populateSelect($("#size-filter"), state.sizes, "sizes");
  const budget = $("#budget-filter");
  budget.min = String(state.minPrice);
  budget.max = String(state.maxPrice);
  budget.value = String(state.maxPrice);
  state.filters.maxPrice = state.maxPrice;
  $("#budget-value").value = money(state.maxPrice);
  $("#budget-value").textContent = money(state.maxPrice);
}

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
  if (state.filters.sort === "price-low") styles.sort((a, b) => a.price - b.price || a.title.localeCompare(b.title));
  if (state.filters.sort === "price-high") styles.sort((a, b) => b.price - a.price || a.title.localeCompare(b.title));
  if (state.filters.sort === "name") styles.sort((a, b) => a.title.localeCompare(b.title) || a.brand.localeCompare(b.brand));
  return styles;
}

function productCard(style, index) {
  const variants = getMatchingVariants(style);
  const product = variants[0] || style.variants[0];
  const title = escapeHTML(style.title);
  const brand = escapeHTML(style.brand);
  const category = escapeHTML(style.category);
  const description = escapeHTML(style.description);
  const productId = escapeHTML(product.product_id);
  const sizeText = variants.length === 1
    ? (variants[0].size ? `Size ${escapeHTML(variants[0].size)}` : "Size not listed")
    : `${variants.length} sizes`;
  return `<article class="product-card" style="--card-delay:${Math.min(index % PAGE_SIZE, 14) * 22}ms" data-style-id="${escapeHTML(style.id)}">
    <div class="product-art" style="--art-bg:${artBackground(style.colour)}" data-product-id="${productId}">${productIllustration(style.category, style.colour)}</div>
    <div class="product-card-info">
      <div class="product-meta"><span>${brand}</span><span>${category}</span></div>
      <h3><button type="button" data-action="details" data-style-id="${escapeHTML(style.id)}">${title}</button></h3>
      <p class="product-card-description">${description}</p>
      <div class="product-options"><span class="colour-dot" style="--swatch:${COLOR_SWATCHES[String(style.colour).toLowerCase()] || "#777"}" aria-hidden="true"></span><span>${escapeHTML(style.colour)}</span><span aria-hidden="true">·</span><span>${sizeText}</span></div>
      <div class="product-card-footer"><strong>${money(style.price)}</strong><button class="add-button" type="button" data-action="quick-add" data-style-id="${escapeHTML(style.id)}" data-product-id="${productId}">${variants.length > 1 ? "Choose size" : "Add to bag"}</button></div>
    </div>
  </article>`;
}

function renderShop() {
  const visible = getVisibleStyles();
  const shown = visible.slice(0, state.visibleCount);
  const listingCount = visible.reduce((sum, style) => sum + getMatchingVariants(style).length, 0);
  const grid = $("#product-grid");
  grid.innerHTML = shown.map(productCard).join("");
  grid.setAttribute("aria-busy", "false");
  $("#results-count").textContent = `${shown.length} of ${visible.length} styles · ${listingCount.toLocaleString("en-IN")} matching listings`;
  $("#empty-results").hidden = visible.length > 0;
  $("#load-more").hidden = shown.length >= visible.length || visible.length === 0;
  $("#load-more").textContent = `Show ${Math.min(PAGE_SIZE, visible.length - shown.length)} more styles`;
  const allStyleCount = state.styles.length;
  const listingTotal = state.products.length;
  $("#style-count").textContent = allStyleCount.toLocaleString("en-IN");
  $("#listing-count").textContent = listingTotal.toLocaleString("en-IN");
  $$("[data-category]").forEach((button) => {
    const active = comparable(button.dataset.category) === comparable(state.filters.category);
    if (button.tagName === "BUTTON") {
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  });
}

function clearFilters() {
  state.filters = { ...state.filters, category: "", brand: "", colour: "", size: "", query: "", maxPrice: state.maxPrice, sort: "catalogue" };
  state.visibleCount = PAGE_SIZE;
  $("#shop-search").value = "";
  $("#brand-filter").value = "";
  $("#colour-filter").value = "";
  $("#size-filter").value = "";
  $("#sort-filter").value = "catalogue";
  $("#budget-filter").value = String(state.maxPrice);
  $("#budget-value").value = money(state.maxPrice);
  $("#budget-value").textContent = money(state.maxPrice);
  renderShop();
}

function sizeOptions(style, selectedId) {
  return style.variants.map((variant) => {
    const size = variant.size ? `Size ${escapeHTML(variant.size)}` : "Size not listed";
    const label = style.variants.filter((other) => other.size === variant.size).length > 1
      ? `${size} · ${escapeHTML(variant.product_id)}`
      : size;
    return `<option value="${escapeHTML(variant.product_id)}" ${variant.product_id === selectedId ? "selected" : ""}>${label}</option>`;
  }).join("");
}

function openDetails(styleId, preferredProductId = "") {
  const style = state.stylesById.get(styleId);
  if (!style) return;
  state.activeStyleId = styleId;
  const variant = style.variants.find((item) => item.product_id === preferredProductId)
    || getMatchingVariants(style)[0] || style.variants[0];
  const dialog = $("#detail-dialog");
  dialog.innerHTML = `<div class="dialog-head"><div><p class="section-eyebrow">${escapeHTML(style.brand)} · ${escapeHTML(style.category)}</p><h2 id="detail-title">${escapeHTML(style.title)}</h2></div><button class="icon-button" type="button" data-close-dialog aria-label="Close product details"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>
  <div class="detail-content"><div class="detail-art" style="--art-bg:${artBackground(style.colour)}">${productIllustration(style.category, style.colour)}</div><div class="detail-info"><p class="detail-brand">${escapeHTML(style.brand)} · ${escapeHTML(style.category)}</p><strong class="detail-price">${money(style.price)}</strong><p class="detail-description">${escapeHTML(style.description)}</p><dl class="detail-attributes"><dt>Colour</dt><dd>${escapeHTML(style.colour)}</dd><dt>Available listings</dt><dd>${style.variants.length}</dd><dt>Product ID</dt><dd id="detail-product-id">${escapeHTML(variant.product_id)}</dd></dl><label class="detail-size-label" for="detail-size">Choose a size</label><select class="detail-size-select" id="detail-size">${sizeOptions(style, variant.product_id)}</select><button class="button button-dark detail-add" type="button" data-action="detail-add">Add selected size to bag</button><p class="detail-note">Size choices and product ID come from the supplied catalogue.</p></div></div>`;
  dialog.showModal();
}

function toast(message) {
  const item = $("#toast");
  item.textContent = message;
  item.classList.add("is-visible");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => item.classList.remove("is-visible"), 2300);
}

function loadCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem("onlysell-demo-bag") || localStorage.getItem("ahead-market-demo-bag") || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.id === "string" && Number.isInteger(item.quantity) && item.quantity > 0) : [];
  } catch (_error) {
    return [];
  }
}

function saveCart() {
  try { localStorage.setItem("onlysell-demo-bag", JSON.stringify(state.cart)); } catch (_error) { /* The bag still works for this page session. */ }
}

function addToBag(productId) {
  const product = state.productById.get(productId);
  if (!product) return;
  const existing = state.cart.find((item) => item.id === productId);
  if (existing) existing.quantity += 1;
  else state.cart.push({ id: productId, quantity: 1 });
  saveCart();
  renderBag();
  toast(`${product.title} added to your demo bag`);
}

function renderBag() {
  const count = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  $("#bag-count").textContent = String(count);
  const validItems = state.cart.map((item) => ({ ...item, product: state.productById.get(item.id) })).filter((item) => item.product);
  if (validItems.length !== state.cart.length) {
    state.cart = validItems.map(({ id, quantity }) => ({ id, quantity }));
    saveCart();
  }
  const total = validItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
  $("#bag-items").innerHTML = validItems.map(({ product, quantity }) => `<article class="bag-item" data-cart-id="${escapeHTML(product.product_id)}"><div class="bag-item-art" style="--art-bg:${artBackground(product.colour)}">${productIllustration(product.category, product.colour)}</div><div class="bag-item-info"><p>${escapeHTML(product.brand)} · ${escapeHTML(product.category)}</p><h3>${escapeHTML(product.title)}</h3><span>${product.size ? `Size ${escapeHTML(product.size)}` : "Size not listed"} · ${escapeHTML(product.product_id)}</span><div class="bag-item-controls"><button class="quantity-button" type="button" data-action="quantity-down" data-product-id="${escapeHTML(product.product_id)}" aria-label="Decrease quantity of ${escapeHTML(product.title)}">−</button><span class="quantity-number">${quantity}</span><button class="quantity-button" type="button" data-action="quantity-up" data-product-id="${escapeHTML(product.product_id)}" aria-label="Increase quantity of ${escapeHTML(product.title)}">+</button><button class="remove-item" type="button" data-action="remove" data-product-id="${escapeHTML(product.product_id)}">Remove</button></div></div><strong class="bag-item-price">${money(Number(product.price) * quantity)}</strong></article>`).join("");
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

async function postJSON(path, payload = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
  } catch (_error) {
    throw new Error("The demo service is not responding. Reload the page and try again.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The agent could not complete that request. Try again.");
  return result;
}

function renderStream() {
  const tape = $("#stream-tape");
  if (!state.agent.index) {
    tape.innerHTML = `<span class="stream-placeholder">The request will appear here as it arrives.</span>`;
  } else {
    tape.innerHTML = state.agent.tokens.slice(0, state.agent.index).map((word, index) => `<span class="word-token ${index === state.agent.index - 1 && !state.agent.finished ? "is-current" : ""}">${escapeHTML(word)}</span>${index === state.agent.index - 1 ? "" : " "}`).join("").trim();
  }
  $("#stream-count").textContent = `${state.agent.index} ${state.agent.index === 1 ? "word" : "words"}`;
  const progress = state.agent.tokens.length ? state.agent.index / state.agent.tokens.length : 0;
  $("#agent-progress-bar").style.transform = `scaleX(${progress})`;
}

function displayFilter(field, value) {
  if (value === undefined || value === null || value === "") return "Not heard yet";
  if (field === "max_price") return `Up to ${money(value)}`;
  if (field === "category") return String(value).replace(/\b\w/g, (letter) => letter.toUpperCase());
  return String(value);
}

function renderAgentFilters(filters = {}) {
  let count = 0;
  FILTER_LABELS.forEach(([field]) => {
    const row = $(`#reading-list [data-field="${field}"]`);
    const detail = $("dd", row);
    const value = filters[field];
    const filled = value !== undefined && value !== null && value !== "";
    if (filled) count += 1;
    const nextValue = displayFilter(field, value);
    detail.classList.toggle("is-new", filled && detail.textContent !== nextValue);
    detail.textContent = nextValue;
    detail.classList.toggle("is-empty", !filled);
  });
  $("#reading-count").textContent = `${count} of 5`;
}

function explainMatch(product, filters) {
  const matched = [];
  const notMatched = [];
  const details = [
    ["category", "category"], ["colour", "colour"], ["size", "size"], ["brand", "brand"], ["max_price", "budget"],
  ].filter(([field]) => filters[field] !== undefined && filters[field] !== null && filters[field] !== "");
  details.forEach(([field, label]) => {
    const fits = field === "max_price"
      ? Number(product.price) <= Number(filters.max_price)
      : comparable(product[field]) === comparable(filters[field]);
    const shown = field === "max_price" ? `within ${money(filters.max_price)}` : field === "size" ? `size ${filters[field]}` : String(filters[field]);
    (fits ? matched : notMatched).push(shown);
  });
  if (!details.length) return "The agent selected this catalogue item after reading the request.";
  if (notMatched.length) return `Fits ${matched.length} of ${details.length} stated details: ${matched.join(", ") || "none yet"}. Still to check: ${notMatched.join(", ")}.`;
  return `Fits all ${details.length} details heard so far: ${matched.join(", ")}.`;
}

function renderAgentMatch(data) {
  const product = data.product;
  const container = $("#agent-match");
  $("#ask").classList.toggle("has-recommendation", Boolean(product));
  if (!product) {
    container.dataset.recommendedId = "";
    container.classList.remove("match-arrived");
    container.innerHTML = `<div class="match-empty"><span class="match-rule" aria-hidden="true"></span><div><p class="match-title">${data.finished ? "No catalogue match" : "Your match will appear here"}</p><p>${data.finished ? "No product matched all the details in this request." : "We’ll show what fits and why."}</p></div></div>`;
    return;
  }
  const status = data.finished ? "Final catalogue pick" : `Early pick · word ${data.events?.find((event) => event.product_id === data.commit_id)?.word ?? data.word_count}`;
  const productId = escapeHTML(product.product_id);
  const productData = state.productById.get(product.product_id) || product;
  const isNewMatch = container.dataset.recommendedId !== product.product_id;
  container.classList.toggle("match-arrived", isNewMatch);
  container.innerHTML = `<article class="agent-product" style="--art-bg:${artBackground(product.colour)}"><div class="agent-product-art">${productIllustration(product.category, product.colour)}</div><div class="agent-product-body"><div class="agent-product-top"><span>${escapeHTML(status)}</span><span>${productId}</span></div><h3>${escapeHTML(product.title)}</h3><p class="agent-product-copy">${escapeHTML(explainMatch(product, data.filters || {}))}</p><div class="agent-product-bottom"><strong>${money(product.price)}</strong><span>${product.size ? `Size ${escapeHTML(product.size)}` : escapeHTML(product.category)}</span></div><button class="agent-add" type="button" data-action="agent-add" data-product-id="${productId}">Add this match to my bag</button></div></article>`;
  container.dataset.recommendedId = productData.product_id;
}

function renderAgentSnapshot(data) {
  if (data.filters) {
    state.agent.filters = data.filters;
    renderAgentFilters(data.filters);
  }
  if (data.commit_id && !state.agent.earlyId) {
    state.agent.earlyId = data.commit_id;
    state.agent.earlyWord = data.events?.find((event) => event.product_id === data.commit_id)?.word ?? data.word_count;
  }
  renderAgentMatch(data);
}

function resetAgent(keepInput = true) {
  state.agent = { running: false, sessionId: null, tokens: [], index: 0, filters: {}, earlyId: null, earlyWord: null, finished: false };
  const formButton = $("#run-agent");
  formButton.disabled = false;
  $("#run-label").textContent = "Find my match";
  $("#request-input").disabled = false;
  $("#load-sample").disabled = false;
  $("#stream-status").textContent = keepInput ? "Ready when you are" : "Example request loaded";
  $("#agent-feedback").textContent = "No API key or hosted model is needed to try the supplied agent.";
  $("#agent-feedback").classList.remove("is-error");
  renderStream();
  renderAgentFilters({});
  renderAgentMatch({ product: null, finished: false });
}

function delay(milliseconds) { return new Promise((resolve) => window.setTimeout(resolve, milliseconds)); }

async function runAgent(event) {
  event.preventDefault();
  if (state.agent.running) return;
  const request = $("#request-input").value.trim();
  const words = request.split(/\s+/).filter(Boolean);
  const feedback = $("#agent-feedback");
  if (!words.length) {
    feedback.textContent = "Add a few words about the item you want, then find a match.";
    feedback.classList.add("is-error");
    $("#request-input").focus();
    return;
  }
  resetAgent(true);
  state.agent.running = true;
  state.agent.tokens = words;
  $("#run-agent").disabled = true;
  $("#run-label").textContent = "Listening…";
  $("#request-input").disabled = true;
  $("#load-sample").disabled = true;
  $("#stream-status").textContent = "Listening to the request";
  feedback.textContent = "The AgentX service is processing your request word by word.";
  try {
    const response = await postJSON("/api/anticipate", { request });
    if (!Array.isArray(response.steps) || response.steps.length < 2) {
      throw new Error("The agent returned an incomplete response. Try again.");
    }
    const initial = response.steps[0];
    state.agent.sessionId = initial.session_id;
    renderAgentSnapshot(initial);
    for (let index = 1; index < response.steps.length - 1; index += 1) {
      const result = response.steps[index];
      state.agent.index = Math.min(index, words.length);
      renderStream();
      renderAgentSnapshot(result);
      await delay(65);
    }
    const result = response.result || response.steps[response.steps.length - 1];
    state.agent.running = false;
    state.agent.finished = true;
    state.agent.index = words.length;
    renderStream();
    renderAgentSnapshot(result);
    $("#run-agent").disabled = false;
    $("#run-label").textContent = "Run this request again";
    $("#request-input").disabled = false;
    $("#load-sample").disabled = false;
    $("#stream-status").textContent = "Request complete";
    feedback.textContent = result.product_id ? `The final recommendation is catalogue product ${result.product_id}.` : "The request ended without a matching catalogue product.";
  } catch (error) {
    state.agent.running = false;
    $("#run-agent").disabled = false;
    $("#run-label").textContent = "Try the request again";
    $("#request-input").disabled = false;
    $("#load-sample").disabled = false;
    $("#stream-status").textContent = "Could not finish this request";
    feedback.textContent = error.message;
    feedback.classList.add("is-error");
  }
}

function setCategory(category) {
  state.filters.category = category;
  state.visibleCount = PAGE_SIZE;
  renderShop();
}

function openDialog(dialog) { if (!dialog.open) dialog.showModal(); }

function handleDocumentClick(event) {
  const control = event.target.closest("[data-action], [data-close-dialog], [data-category]");
  if (!control) return;
  if (control.hasAttribute("data-close-dialog")) {
    control.closest("dialog")?.close();
    return;
  }
  if (control.hasAttribute("data-category")) {
    setCategory(control.dataset.category || "");
    return;
  }
  const { action, styleId, productId } = control.dataset;
  if (action === "details") openDetails(styleId);
  if (action === "quick-add") {
    const style = state.stylesById.get(styleId);
    const available = style ? getMatchingVariants(style) : [];
    if (available.length === 1) addToBag(available[0].product_id);
    else openDetails(styleId, available[0]?.product_id || productId || "");
  }
  if (action === "detail-add") {
    const selected = $("#detail-size")?.value;
    if (selected) {
      addToBag(selected);
      $("#detail-dialog").close();
    }
  }
  if (action === "agent-add") addToBag(productId);
  if (["quantity-up", "quantity-down", "remove"].includes(action)) handleCartAction(action, productId);
}

function bindEvents() {
  $("#request-form").addEventListener("submit", runAgent);
  $("#load-sample").addEventListener("click", () => {
    $("#request-input").value = SAMPLE_REQUEST;
    resetAgent(false);
    $("#request-input").focus();
  });
  $("#request-input").addEventListener("input", () => {
    if (state.agent.finished) resetAgent(true);
  });
  $("#shop-search").addEventListener("input", (event) => {
    state.filters.query = event.target.value;
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });
  $("#brand-filter").addEventListener("change", (event) => { state.filters.brand = event.target.value; state.visibleCount = PAGE_SIZE; renderShop(); });
  $("#colour-filter").addEventListener("change", (event) => { state.filters.colour = event.target.value; state.visibleCount = PAGE_SIZE; renderShop(); });
  $("#size-filter").addEventListener("change", (event) => { state.filters.size = event.target.value; state.visibleCount = PAGE_SIZE; renderShop(); });
  $("#sort-filter").addEventListener("change", (event) => { state.filters.sort = event.target.value; renderShop(); });
  $("#budget-filter").addEventListener("input", (event) => {
    state.filters.maxPrice = Number(event.target.value);
    $("#budget-value").value = money(state.filters.maxPrice);
    $("#budget-value").textContent = money(state.filters.maxPrice);
    state.visibleCount = PAGE_SIZE;
    renderShop();
  });
  $("#clear-filters").addEventListener("click", clearFilters);
  $("#empty-clear").addEventListener("click", clearFilters);
  $("#load-more").addEventListener("click", () => { state.visibleCount += PAGE_SIZE; renderShop(); });
  $("#open-bag").addEventListener("click", () => openDialog($("#bag-dialog")));
  $("#checkout-demo").addEventListener("click", () => { $("#checkout-notice").hidden = false; });
  document.addEventListener("click", handleDocumentClick);
  [$("#bag-dialog"), $("#detail-dialog")].forEach((dialog) => {
    dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  });
}

async function init() {
  setupMotion();
  bindEvents();
  state.cart = loadCart();
  try {
    const response = await fetch("/api/catalogue", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.products)) throw new Error("The catalogue could not be loaded.");
    state.products = data.products.map((product) => ({ ...product, price: Number(product.price) }));
    state.productById = new Map(state.products.map((product) => [product.product_id, product]));
    state.styles = groupStyles(state.products);
    state.stylesById = new Map(state.styles.map((style) => [style.id, style]));
    state.categories = data.categories || [];
    state.brands = data.brands || [];
    state.colours = data.colours || [];
    state.sizes = data.sizes || [];
    state.minPrice = Number(data.price_min) || 0;
    state.maxPrice = Number(data.price_max) || 0;
    renderCategories();
    populateFacets();
    renderShop();
    renderBag();
  } catch (error) {
    $("#product-grid").setAttribute("aria-busy", "false");
    $("#results-count").textContent = `${error.message} Reload the page to try again.`;
    $("#category-list").innerHTML = "";
    $("#category-chips").innerHTML = "";
  }
}

function setupMotion() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.body.classList.add("motion-ready");
  if (!("IntersectionObserver" in window)) return;
  const targets = $$(".shop-heading, .category-shelf, .shop-controls, .results-line, .how-layout, .benchmark-copy, .benchmark-stats");
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  targets.forEach((target, index) => {
    target.classList.add("will-reveal");
    target.style.transitionDelay = `${(index % 3) * 55}ms`;
    observer.observe(target);
  });
}

init();
