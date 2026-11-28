"use strict";

const SAMPLE_REQUEST = "looking for Pacevo trackpants XXL up to 2,500, and in navy blue if you have it";
const FILTER_FIELDS = [
  ["category", "Category"],
  ["colour", "Colour"],
  ["size", "Size"],
  ["brand", "Brand"],
  ["max_price", "Budget"],
];

const colorSwatches = {
  beige: "#c9b89e", black: "#303236", blue: "#416f9f", brown: "#75513e",
  gold: "#c5a13d", green: "#477b5f", grey: "#87908f", maroon: "#743f52",
  navy: "#273c5e", olive: "#68734a", pink: "#d58ca0", red: "#bf493c",
  silver: "#a9afb5", tan: "#b48a61", white: "#f7f5ef", yellow: "#d7b83e",
};

const artPalettes = {
  beige: ["#ece3d5", "#907c61"], black: ["#dedde0", "#3a3b40"],
  blue: ["#dbe6ec", "#4c78a0"], brown: ["#e9e0d4", "#815d46"],
  gold: ["#f0e7cc", "#aa8736"], green: ["#dce9dd", "#4b7756"],
  grey: ["#e5e6e4", "#737d7f"], maroon: ["#eadfe3", "#754657"],
  navy: ["#dde3eb", "#293e62"], olive: ["#e5e7d8", "#687249"],
  pink: ["#f0e1e4", "#c9798d"], red: ["#f0dfda", "#b84538"],
  silver: ["#e4e7e8", "#919ba2"], tan: ["#eee3d5", "#a77c54"],
  white: ["#eeece6", "#c1c2bd"], yellow: ["#f1ebd2", "#b99d2b"],
};

const state = {
  sessionId: null,
  tokens: [],
  index: 0,
  filters: {},
  previousFilters: {},
  earlyProductId: null,
  earlyCommitWord: null,
  isStreaming: false,
  isStarting: false,
  paused: false,
  finished: false,
  generation: 0,
};

const requestInput = document.querySelector("#request-input");
const sampleButton = document.querySelector("#sample-button");
const runButton = document.querySelector("#run-button");
const runButtonLabel = document.querySelector("#run-button-label");
const resetButton = document.querySelector("#reset-button");
const speedSelect = document.querySelector("#speed-select");
const streamTape = document.querySelector("#stream-tape");
const streamLabel = document.querySelector("#stream-label");
const streamLive = document.querySelector(".stream-live");
const streamCounter = document.querySelector("#stream-counter");
const wordCounter = document.querySelector("#word-counter");
const streamProgress = document.querySelector("#stream-progress");
const liveMessage = document.querySelector("#live-message");
const confidenceValue = document.querySelector("#confidence-value");
const confidenceTrack = document.querySelector("#confidence-track");
const confidenceProgress = document.querySelector("#confidence-progress");
const filterSummary = document.querySelector("#filter-summary");
const productCard = document.querySelector("#product-card");
const productState = document.querySelector("#product-state");
const matchBadge = document.querySelector("#match-badge");
const productFootnote = document.querySelector("#product-footnote");

function tokenize(text) {
  return text.trim().split(/\s+/).filter(Boolean);
}

function setMessage(message, isError = false) {
  liveMessage.textContent = message;
  liveMessage.classList.toggle("is-error", isError);
}

async function postJSON(path, payload = {}) {
  let response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (_error) {
    throw new Error("The local server is not responding. Start it with `python app.py`, then reload this page.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The agent could not finish that step. Try the request again.");
  return result;
}

function updateCounters() {
  const total = state.tokens.length || tokenize(requestInput.value).length;
  wordCounter.textContent = `${state.index} of ${total} words heard`;
  streamCounter.textContent = `${String(state.index).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  streamProgress.style.transform = `scaleX(${total ? Math.min(1, state.index / total) : 0})`;
}

function renderTape() {
  streamTape.replaceChildren();
  if (!state.index) {
    const placeholder = document.createElement("span");
    placeholder.className = "stream-placeholder";
    placeholder.textContent = "Your request will appear here as the agent hears it.";
    streamTape.append(placeholder);
    updateCounters();
    return;
  }
  const fragment = document.createDocumentFragment();
  state.tokens.slice(0, state.index).forEach((word, index) => {
    if (index > 0) fragment.append(document.createTextNode(" "));
    const token = document.createElement("span");
    token.className = "word-token";
    if (index === state.index - 1 && !state.finished) token.classList.add("is-current");
    token.textContent = word;
    fragment.append(token);
  });
  streamTape.append(fragment);
  updateCounters();
}

function displayFilterValue(field, value) {
  if (value === null || value === undefined || value === "") return "Not heard yet";
  if (field === "max_price") return `Up to ${formatCurrency(value)}`;
  if (field === "category") return String(value).replace(/\b\w/g, (letter) => letter.toUpperCase());
  return String(value);
}

function renderFilters(filters = {}) {
  let count = 0;
  FILTER_FIELDS.forEach(([field]) => {
    const row = document.querySelector(`.filter-row[data-field="${field}"]`);
    const detail = row.querySelector("dd");
    const value = filters[field];
    const filled = value !== null && value !== undefined && value !== "";
    if (filled) count += 1;
    detail.replaceChildren();
    if (field === "colour" && filled && colorSwatches[String(value).toLowerCase()]) {
      const swatch = document.createElement("span");
      swatch.className = "colour-swatch";
      swatch.setAttribute("aria-hidden", "true");
      swatch.style.backgroundColor = colorSwatches[String(value).toLowerCase()];
      detail.append(swatch);
    }
    const text = document.createElement("span");
    text.textContent = displayFilterValue(field, value);
    if (!filled) text.className = "filter-empty";
    detail.append(text);
    row.classList.toggle("is-filled", filled);

    if (state.previousFilters[field] !== value && filled) {
      row.classList.add("is-updated");
      window.setTimeout(() => row.classList.remove("is-updated"), 700);
    }
  });
  state.previousFilters = { ...filters };
  const total = FILTER_FIELDS.length;
  confidenceValue.textContent = `${count} / ${total}`;
  confidenceTrack.setAttribute("aria-valuenow", String(count));
  confidenceTrack.setAttribute("aria-valuetext", `${count} of ${total} shopping details identified`);
  confidenceProgress.style.transform = `scaleX(${count / total})`;
  filterSummary.textContent = count === 5
    ? "All five details identified"
    : count > 0
      ? `${count} of 5 details identified`
      : "Waiting for the first detail";
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function categoryShape(category) {
  const value = String(category || "").toLowerCase();
  if (["running shoes", "sneakers", "sandals"].includes(value)) return "shoe";
  if (["backpacks"].includes(value)) return "bag";
  if (["track pants", "jeans"].includes(value)) return "pants";
  if (["watches"].includes(value)) return "watch";
  if (["headphones"].includes(value)) return "headphones";
  if (["wallets"].includes(value)) return "wallet";
  if (["caps"].includes(value)) return "cap";
  if (["jackets", "hoodies"].includes(value)) return "jacket";
  return "shirt";
}

function productIllustration(category, color) {
  const shape = categoryShape(category);
  const paths = {
    shoe: `<path d="M17 66c13 1 23-5 28-17l7-18c2-5 8-7 12-3l10 13c4 6 10 10 18 12l13 7c5 2 7 6 7 11v7H18c-7 0-10-3-10-7 0-3 3-5 9-5Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M47 46c9 5 18 7 29 7M59 39l8 7M53 46l8 7M20 66h83" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linecap="round"/>`,
    pants: `<path d="M37 13h54l7 76H70l-7-35-8 35H31l6-76Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M37 27h54M63 29v25m-20-15v9m40-9v9" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linecap="round"/>`,
    shirt: `<path d="m39 20 13-8h24l13 8 20 15-12 17-12-8v45H43V44l-12 8-12-17 20-15Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M52 14c1 9 5 14 12 14s11-5 12-14M43 44v45m40-45v45" stroke="#fff" stroke-opacity=".74" stroke-width="3" stroke-linecap="round"/>`,
    jacket: `<path d="m39 20 13-8h24l13 8 17 15-12 18-11-8v44H42V45l-11 8-12-18 20-15Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="m52 14 12 15 12-15M64 29v60m-20-28 9 5m31-5-9 5" stroke="#fff" stroke-opacity=".78" stroke-width="3" stroke-linecap="round"/>`,
    bag: `<path d="M31 31h66l7 56c1 5-3 9-8 9H32c-5 0-9-4-8-9l7-56Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M44 33v-8c0-13 8-21 20-21s20 8 20 21v8M40 54h48v23H40z" fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`,
    watch: `<rect x="48" y="5" width="32" height="26" rx="10" fill="{tone}" stroke="{edge}" stroke-width="3"/><rect x="48" y="73" width="32" height="25" rx="10" fill="{tone}" stroke="{edge}" stroke-width="3"/><circle cx="64" cy="52" r="27" fill="{tone}" stroke="{edge}" stroke-width="4"/><circle cx="64" cy="52" r="18" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2"/><path d="M64 39v14l9 6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    headphones: `<path d="M24 62V48c0-23 17-40 40-40s40 17 40 40v14" fill="none" stroke="{tone}" stroke-width="12" stroke-linecap="round"/><rect x="16" y="50" width="21" height="37" rx="9" fill="{tone}" stroke="{edge}" stroke-width="3"/><rect x="91" y="50" width="21" height="37" rx="9" fill="{tone}" stroke="{edge}" stroke-width="3"/><path d="M21 61v15m85-15v15" stroke="#fff" stroke-opacity=".8" stroke-width="3" stroke-linecap="round"/>`,
    wallet: `<rect x="20" y="27" width="88" height="60" rx="11" fill="{tone}" stroke="{edge}" stroke-width="3"/><path d="M24 38h84v16H82c-8 0-12 4-12 11s4 11 12 11h26M49 27v60" fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="3" stroke-linejoin="round"/><circle cx="84" cy="65" r="3" fill="#fff"/>`,
    cap: `<path d="M21 63c3-27 21-44 44-44 20 0 35 14 40 36l-31 8H21Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M21 63c24 1 49-2 84-8 7-1 12 2 12 7s-7 9-16 10l-51 5c-16 1-26-3-29-14Z" fill="{tone}" stroke="{edge}" stroke-width="3" stroke-linejoin="round"/><path d="M65 20v38" stroke="#fff" stroke-opacity=".7" stroke-width="3"/>`,
  };
  const tone = (artPalettes[String(color || "").toLowerCase()] || ["#e8e5dc", "#54616a"])[1];
  const edge = "#28343b";
  return `<svg viewBox="0 0 128 104" fill="none" aria-hidden="true">${paths[shape].replaceAll("{tone}", tone).replaceAll("{edge}", edge)}</svg>`;
}

function comparable(value) {
  return String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

function explanation(product, filters, finalMatch, revised) {
  const fields = [
    ["category", "category"],
    ["colour", "colour"],
    ["size", "size"],
    ["brand", "brand"],
    ["max_price", "budget"],
  ];
  const stated = fields.filter(([field]) => filters[field] !== null && filters[field] !== undefined && filters[field] !== "");
  if (!stated.length) return "A catalogue option while the request is still arriving.";

  const matched = [];
  const unmet = [];
  stated.forEach(([field, label]) => {
    let fits;
    if (field === "max_price") {
      fits = Number(product.price) <= Number(filters.max_price);
      label = `within ${formatCurrency(filters.max_price)}`;
    } else {
      fits = comparable(product[field]) === comparable(filters[field]);
      if (field === "size") label = `size ${filters[field]}`;
      else label = String(filters[field]);
    }
    (fits ? matched : unmet).push(label);
  });

  const summary = matched.length === stated.length
    ? `Matches all ${stated.length} stated details: ${matched.join(" · ")}.`
    : `Matches ${matched.length} of ${stated.length} stated details${matched.length ? `: ${matched.join(" · ")}` : ""}.${unmet.length ? ` Not met: ${unmet.join(" · ")}.` : ""}`;
  if (revised) return `The final pick changed after a later detail. ${summary}`;
  if (finalMatch) return summary;
  return `${summary} The request is still arriving.`;
}

function renderProduct(data, filters) {
  const product = data.product;
  if (!product) {
    productCard.innerHTML = `<div class="product-empty"><span class="empty-index" aria-hidden="true">—</span><p>A product appears when the details identify a clear catalogue match.</p></div>`;
    matchBadge.textContent = "No match yet";
    matchBadge.className = "match-badge";
    productState.textContent = "Waiting for enough detail";
    productFootnote.textContent = "The supplied catalogue has no photos; the illustration reflects the item category.";
    return;
  }

  const isEarly = Boolean(data.commit_id);
  const isFinal = Boolean(data.finished);
  const revised = isFinal && state.earlyProductId && state.earlyProductId !== data.product_id;
  const badgeText = revised ? "Updated at finish" : isFinal && isEarly ? "Confirmed match" : isFinal ? "Final match" : "Early match";
  const badgeClass = revised || (isFinal && !isEarly) ? "match-badge is-final" : "match-badge is-early";
  matchBadge.textContent = badgeText;
  matchBadge.className = badgeClass;
  productState.textContent = revised
    ? "A later preference changed the match"
    : isFinal
      ? "This is the final catalogue pick"
        : `Committed at word ${state.earlyCommitWord ?? data.word_count}`;

  const palette = artPalettes[String(product.colour || "").toLowerCase()] || ["#e8e5dc", "#54616a"];
  const safeTitle = escapeHTML(product.title);
  const safeBrand = escapeHTML(product.brand);
  const safeId = escapeHTML(product.product_id);
  const safeDescription = escapeHTML(product.description);
  const safeCategory = escapeHTML(product.category);
  const why = escapeHTML(explanation(product, filters || {}, isFinal, revised));
  const sizeText = product.size ? `Size ${escapeHTML(product.size)}` : safeCategory;
  const previousId = productCard.querySelector(".product-result")?.dataset.productId;
  productCard.innerHTML = `
    <article class="product-result" data-product-id="${safeId}" style="--art-background:${palette[0]}">
      <div class="product-art">${productIllustration(product.category, product.colour)}</div>
      <div class="product-info">
        <div class="product-brandline"><span>${safeBrand}</span><span class="product-id">${safeId}</span></div>
        <h4>${safeTitle}</h4>
        <p class="product-description">${safeDescription}</p>
        <div class="product-bottomline"><strong class="product-price">${formatCurrency(product.price)}</strong><span class="product-size">${sizeText}</span></div>
      </div>
    </article>
    <p class="fit-explanation"><strong>Why this fits</strong> · ${why}</p>`;
  const card = productCard.querySelector(".product-result");
  if (previousId === product.product_id) card.classList.add("is-visible");
  else requestAnimationFrame(() => card.classList.add("is-visible"));
  productFootnote.textContent = isFinal
    ? `Final product ID ${product.product_id} · ${data.search_count} counted catalogue search${data.search_count === 1 ? "" : "es"}.`
    : `Early product ID ${product.product_id} · request still in progress.`;
}

function renderSnapshot(data) {
  if (data.filters) {
    state.filters = data.filters;
    renderFilters(data.filters, data.confidence);
  }
  if (data.commit_id && !state.earlyProductId) {
    state.earlyProductId = data.commit_id;
    const commitEvent = (data.events || []).find((event) => event.product_id === data.commit_id);
    state.earlyCommitWord = commitEvent?.word ?? data.word_count;
  }
  if (data.finished) state.finished = true;
  renderProduct(data, state.filters);
}

function updateRunButton() {
  const icon = runButton.querySelector(".button-icon");
  if (state.isStarting) {
    runButtonLabel.textContent = "Starting";
    runButton.disabled = true;
    return;
  }
  runButton.disabled = false;
  if (state.isStreaming && !state.paused) {
    runButtonLabel.textContent = "Pause stream";
    icon.innerHTML = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="3.5" height="10" rx="1"/><rect x="9.5" y="3" width="3.5" height="10" rx="1"/></svg>`;
    runButton.classList.add("is-paused");
  } else if (state.paused) {
    runButtonLabel.textContent = "Continue stream";
    icon.innerHTML = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3.5 6 4.5-6 4.5v-9Z" fill="currentColor"/></svg>`;
    runButton.classList.add("is-paused");
  } else {
    runButtonLabel.textContent = state.finished
      ? "Run another request"
      : requestInput.value.trim() === SAMPLE_REQUEST ? "Run sample request" : "Start live request";
    icon.innerHTML = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m6 3.5 6 4.5-6 4.5v-9Z" fill="currentColor"/></svg>`;
    runButton.classList.remove("is-paused");
  }
}

function resetDemo(keepInput = true) {
  state.generation += 1;
  state.sessionId = null;
  state.tokens = [];
  state.index = 0;
  state.filters = {};
  state.previousFilters = {};
  state.earlyProductId = null;
  state.earlyCommitWord = null;
  state.isStreaming = false;
  state.isStarting = false;
  state.paused = false;
  state.finished = false;
  if (!keepInput) requestInput.value = SAMPLE_REQUEST;
  renderTape();
  renderFilters({}, 0);
  renderProduct({ product: null }, {});
  streamLabel.textContent = "Ready to listen";
  streamLive.classList.remove("is-active", "is-done");
  setMessage("Ready. Start the stream to watch the request arrive.");
  updateRunButton();
  requestInput.disabled = false;
  sampleButton.disabled = false;
  updateCounters();
}

function delay(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function startStream() {
  const words = tokenize(requestInput.value);
  if (!words.length) {
    setMessage("Add a shopping request above, or choose the example, then start again.", true);
    requestInput.focus();
    return;
  }
  state.isStarting = true;
  requestInput.disabled = true;
  sampleButton.disabled = true;
  updateRunButton();
  setMessage("Opening a local agent session…");
  try {
    const initial = await postJSON("/api/start");
    state.sessionId = initial.session_id;
    state.tokens = words;
    state.index = 0;
    state.finished = false;
    state.paused = false;
    state.earlyProductId = null;
    renderSnapshot(initial);
    state.isStarting = false;
    state.isStreaming = true;
    streamLabel.textContent = "Listening to the request";
    streamLive.classList.add("is-active");
    streamLive.classList.remove("is-done");
    setMessage("The agent is receiving one word at a time.");
    updateRunButton();
    await streamWords(state.generation);
  } catch (error) {
    state.isStarting = false;
    state.isStreaming = false;
    streamLive.classList.remove("is-active");
    requestInput.disabled = false;
    sampleButton.disabled = false;
    updateRunButton();
    setMessage(error.message, true);
  }
}

async function streamWords(generation) {
  while (state.index < state.tokens.length && generation === state.generation) {
    if (state.paused) {
      state.isStreaming = false;
      streamLabel.textContent = "Stream paused";
      streamLive.classList.remove("is-active");
      setMessage(`${state.index} words heard. Continue when you are ready.`);
      updateRunButton();
      return;
    }
    const word = state.tokens[state.index];
    try {
      const data = await postJSON("/api/observe", { session_id: state.sessionId, word });
      if (generation !== state.generation) return;
      state.index += 1;
      renderTape();
      renderSnapshot(data);
      if (data.commit_id && data.commit_id === data.product_id && data.events?.length) {
        const latestEvent = data.events[data.events.length - 1];
        if (latestEvent.word === state.index && state.earlyProductId === data.commit_id) {
          streamLabel.textContent = "A product is ready";
          setMessage(`Early commit at word ${latestEvent.word}. The request is still arriving.`);
        }
      }
      await delay(Number(speedSelect.value) || 210);
    } catch (error) {
      if (generation !== state.generation) return;
      state.isStreaming = false;
      streamLive.classList.remove("is-active");
      requestInput.disabled = false;
      sampleButton.disabled = false;
      updateRunButton();
      setMessage(error.message, true);
      return;
    }
  }

  if (generation !== state.generation) return;
  if (state.paused) {
    state.isStreaming = false;
    streamLabel.textContent = "Stream paused";
    streamLive.classList.remove("is-active");
    setMessage(`${state.index} words heard. Continue when you are ready.`);
    updateRunButton();
    return;
  }

  try {
    const result = await postJSON("/api/finish", { session_id: state.sessionId });
    if (generation !== state.generation) return;
    state.isStreaming = false;
    state.finished = true;
    streamLabel.textContent = "Request complete";
    streamLive.classList.remove("is-active");
    streamLive.classList.add("is-done");
    renderTape();
    renderSnapshot(result);
    requestInput.disabled = false;
    sampleButton.disabled = false;
    updateRunButton();
    const chosenId = result.product_id;
    setMessage(chosenId ? `Done. The final recommendation is ${chosenId}.` : "Done. No catalogue product matched this request.");
  } catch (error) {
    if (generation !== state.generation) return;
    state.isStreaming = false;
    streamLive.classList.remove("is-active");
    requestInput.disabled = false;
    sampleButton.disabled = false;
    updateRunButton();
    setMessage(error.message, true);
  }
}

runButton.addEventListener("click", () => {
  if (state.isStarting) return;
  if (state.isStreaming && !state.paused) {
    state.paused = true;
    runButtonLabel.textContent = "Pausing";
    return;
  }
  if (state.paused && state.sessionId) {
    state.paused = false;
    state.isStreaming = true;
    updateRunButton();
    streamLabel.textContent = "Listening to the request";
    streamLive.classList.add("is-active");
    streamWords(state.generation);
    return;
  }
  state.generation += 1;
  resetDemo(true);
  startStream();
});

resetButton.addEventListener("click", () => resetDemo(true));
sampleButton.addEventListener("click", () => {
  if (state.isStreaming || state.isStarting) return;
  requestInput.value = SAMPLE_REQUEST;
  resetDemo(true);
  setMessage("Example loaded. Start the stream to watch this request arrive.");
});

requestInput.addEventListener("input", () => {
  if (state.isStreaming || state.isStarting) return;
  if (state.tokens.length || state.finished) {
    resetDemo(true);
    return;
  }
  updateCounters();
  updateRunButton();
});

resetDemo(true);

