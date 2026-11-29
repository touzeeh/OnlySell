"use strict";

/**
 * OnlySell Dependency-Free Motion & Delight Utilities (Part F & Part G)
 * GPU-composited animations (transform, opacity, grid-template-rows),
 * capability/low-power detection, reduced-motion governance, FLIP,
 * View Transitions wrappers, magnetic/tilt micro-interactions, and ambient budgets.
 */

(function attachMotionModule(global) {
  const EASING_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
  const EASING_IN_OUT = "cubic-bezier(0.45, 0, 0.55, 1)";
  const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
  const REDUCE_KEY = "onlysell-reduce-motion";
  const THEME_KEY = "onlysell-theme";
  const INTRO_KEY = "onlysell-intro-played";

  function resolveEl(target) {
    if (!target) return null;
    return typeof target === "string" ? document.querySelector(target) : target;
  }

  function isReducedMotion() {
    if (document.documentElement.dataset.motion === "reduced") return true;
    return global.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  }

  function isLowPowerDevice() {
    const cores = navigator.hardwareConcurrency;
    const mem = navigator.deviceMemory;
    const saveData = navigator.connection?.saveData === true;
    return Boolean((cores && cores <= 4) || (mem && mem <= 4) || saveData);
  }

  function hasFinePointer() {
    return global.matchMedia?.("(pointer: fine) and (hover: hover)")?.matches ?? false;
  }

  function allowDelightEffects() {
    return !isReducedMotion() && !isLowPowerDevice() && hasFinePointer();
  }

  function applyReducedMotionState(enabled, persist = false) {
    if (enabled) document.documentElement.dataset.motion = "reduced";
    else delete document.documentElement.dataset.motion;

    document.documentElement.dataset.lowPower = isLowPowerDevice() ? "true" : "false";
    if (persist) {
      try {
        localStorage.setItem(REDUCE_KEY, enabled ? "1" : "0");
      } catch (_e) {}
    }
    const toggle = document.getElementById("reduce-motion-toggle");
    if (toggle) {
      toggle.setAttribute("aria-checked", String(enabled));
      toggle.classList.toggle("is-checked", enabled);
    }
    document.dispatchEvent(new CustomEvent("onlysell:motionchange", { detail: { reduced: enabled } }));
  }

  function initReduceMotionToggle() {
    let saved = false;
    try {
      saved = localStorage.getItem(REDUCE_KEY) === "1";
    } catch (_e) {}
    applyReducedMotionState(saved, false);

    const toggle = document.getElementById("reduce-motion-toggle");
    if (toggle) {
      toggle.addEventListener("click", () => {
        const next = document.documentElement.dataset.motion !== "reduced";
        applyReducedMotionState(next, true);
      });
    }
    global.matchMedia?.("(prefers-reduced-motion: reduce)")?.addEventListener?.("change", () => {
      applyReducedMotionState(isReducedMotion(), false);
    });
  }

  function initThemeToggle(btnTarget) {
    const btnEl = resolveEl(btnTarget);
    if (!btnEl) return;
    let stored = null;
    try {
      stored = localStorage.getItem(THEME_KEY);
    } catch (_e) {}
    if (stored === "dark" || stored === "light") {
      document.documentElement.dataset.theme = stored;
    }

    const syncLabel = () => {
      const systemDark = global.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
      const isDark =
        document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && systemDark);
      btnEl.setAttribute("aria-pressed", String(isDark));
      btnEl.setAttribute("aria-label", isDark ? "Switch to warm cream theme" : "Switch to dark theme");
    };
    syncLabel();

    btnEl.addEventListener("click", (e) => {
      const systemDark = global.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
      const currentDark =
        document.documentElement.dataset.theme === "dark" ||
        (!document.documentElement.dataset.theme && systemDark);
      const next = currentDark ? "light" : "dark";

      const applyTheme = () => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch (_e) {}
        syncLabel();
      };

      if (!document.startViewTransition || isReducedMotion() || isLowPowerDevice()) {
        applyTheme();
        return;
      }

      const rect = btnEl.getBoundingClientRect();
      const x = e.clientX || rect.left + rect.width / 2;
      const y = e.clientY || rect.top + rect.height / 2;
      const maxR = Math.hypot(Math.max(x, global.innerWidth - x), Math.max(y, global.innerHeight - y));

      const vt = document.startViewTransition(applyTheme);
      vt.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxR}px at ${x}px ${y}px)`],
            },
            {
              duration: 300,
              easing: EASING_OUT,
              fill: "both",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
    });
  }

  function observeOnce(elTarget, onEnter, options = { threshold: 0.15 }) {
    const el = resolveEl(elTarget);
    if (!el) return;
    if (isReducedMotion() || !("IntersectionObserver" in global)) {
      onEnter(el);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        onEnter(entry.target);
      });
    }, options);
    io.observe(el);
  }

  function countUp(elTarget, { start = 0, end, duration = 900, format, onComplete } = {}) {
    const el = resolveEl(elTarget);
    if (!el || end === undefined || end === null) return;
    const fmt = format || ((v) => Math.round(v).toLocaleString("en-IN"));
    if (isReducedMotion() || duration <= 0) {
      el.textContent = fmt(end);
      onComplete?.();
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(start + (end - start) * eased);
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        el.textContent = fmt(end);
        onComplete?.();
      }
    };
    requestAnimationFrame(tick);
  }

  function springPop(elTarget, { fromScale = 0.92, duration = 280 } = {}) {
    const el = resolveEl(elTarget);
    if (!el || isReducedMotion() || typeof el.animate !== "function") return;
    el.style.willChange = "transform, opacity";
    const anim = el.animate(
      [
        { transform: `scale(${fromScale})`, opacity: 0.68 },
        { transform: "scale(1)", opacity: 1 },
      ],
      { duration, easing: SPRING, fill: "none" }
    );
    anim.onfinish = () => {
      el.style.willChange = "";
    };
  }

  function animateExpandFade(elTarget, { y = 12, delay = 0, duration = 340 } = {}) {
    const el = resolveEl(elTarget);
    if (!el || isReducedMotion() || typeof el.animate !== "function") return;
    el.style.willChange = "transform, opacity";
    const anim = el.animate(
      [
        { opacity: 0, transform: `translate3d(0, ${y}px, 0)` },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      { duration, delay, easing: EASING_OUT, fill: "backwards" }
    );
    anim.onfinish = () => {
      el.style.willChange = "";
    };
  }

  function attachMagnetic(elTarget, { radius = 60, maxShift = 6 } = {}) {
    const el = resolveEl(elTarget);
    if (!el || el.dataset.magneticBound) return;
    el.dataset.magneticBound = "1";
    let rafId = 0;

    const reset = () => {
      cancelAnimationFrame(rafId);
      el.style.transform = "";
    };

    el.addEventListener("pointermove", (e) => {
      if (!hasFinePointer() || isReducedMotion() || el.matches(":focus-visible") || el.disabled) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > Math.max(rect.width, rect.height) / 2 + radius) {
        reset();
        return;
      }
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const pull = Math.min(1, 1 - dist / (Math.max(rect.width, rect.height) / 2 + radius + 1));
        const tx = Math.max(-maxShift, Math.min(maxShift, dx * 0.18 * (0.5 + pull)));
        const ty = Math.max(-maxShift, Math.min(maxShift, dy * 0.18 * (0.5 + pull)));
        el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
      });
    });
    el.addEventListener("pointerleave", reset);
    el.addEventListener("blur", reset);
  }

  function attachTiltContainer(containerTarget, cardSelector = ".product-card") {
    const container = resolveEl(containerTarget);
    if (!container || typeof container.addEventListener !== "function") return;
    let activeCard = null;
    let rafId = 0;

    const clearCard = (card) => {
      if (!card) return;
      card.style.removeProperty("--tilt-rx");
      card.style.removeProperty("--tilt-ry");
      card.style.removeProperty("--glare-x");
      card.style.removeProperty("--glare-y");
      card.classList.remove("is-tilting");
    };

    container.addEventListener("pointermove", (e) => {
      if (!allowDelightEffects()) {
        if (activeCard) clearCard(activeCard);
        activeCard = null;
        return;
      }
      const card = e.target.closest(cardSelector);
      if (!card || !container.contains(card)) {
        clearCard(activeCard);
        activeCard = null;
        return;
      }
      if (activeCard && activeCard !== card) clearCard(activeCard);
      activeCard = card;
      const rect = card.getBoundingClientRect();
      const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
      const rx = ((0.5 - py) * 7.2).toFixed(2);
      const ry = ((px - 0.5) * 7.2).toFixed(2);

      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!activeCard) return;
        activeCard.classList.add("is-tilting");
        activeCard.style.setProperty("--tilt-rx", `${rx}deg`);
        activeCard.style.setProperty("--tilt-ry", `${ry}deg`);
        activeCard.style.setProperty("--glare-x", `${(px * 100).toFixed(1)}%`);
        activeCard.style.setProperty("--glare-y", `${(py * 100).toFixed(1)}%`);
      });
    });

    container.addEventListener("pointerleave", () => {
      cancelAnimationFrame(rafId);
      clearCard(activeCard);
      activeCard = null;
    });
  }

  function attachPressRipples() {
    document.addEventListener("pointerdown", (e) => {
      if (isReducedMotion()) return;
      const btn = e.target.closest(".button-primary, .example-chip, .clarify-chip, .category-chip, .category-chip-list button, .refine-pill");
      if (!btn || btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      if (!rect.width) return;
      const ripple = document.createElement("span");
      ripple.className = "press-ripple";
      const size = Math.max(rect.width, rect.height) * 1.3;
      const x = (e.clientX || rect.left + rect.width / 2) - rect.left - size / 2;
      const y = (e.clientY || rect.top + rect.height / 2) - rect.top - size / 2;
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(0)`;
      btn.appendChild(ripple);
      requestAnimationFrame(() => {
        ripple.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(1)`;
        ripple.style.opacity = "0";
      });
      window.setTimeout(() => ripple.remove(), 480);
    });
  }

  function splitHeadingWords(el) {
    if (!el || el.dataset.wordsSplit) return;
    const raw = el.textContent.trim();
    if (!raw) return;
    el.dataset.wordsSplit = "1";
    el.setAttribute("aria-label", raw);
    const words = raw.split(/\s+/);
    el.innerHTML = words
      .map(
        (word, idx) =>
          `<span class="word-mask" aria-hidden="true"><span class="word-reveal" style="--w-i:${idx}">${word.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))}</span></span>`
      )
      .join(" ");
  }

  function playFirstLoadIntro() {
    const header = document.getElementById("top");
    let alreadyPlayed = false;
    try {
      alreadyPlayed = sessionStorage.getItem(INTRO_KEY) === "1";
    } catch (_e) {}

    if (alreadyPlayed || isReducedMotion()) {
      document.body.classList.add("intro-complete");
      return;
    }

    document.body.classList.add("intro-playing");
    const finishIntro = () => {
      document.body.classList.remove("intro-playing");
      document.body.classList.add("intro-complete");
      try {
        sessionStorage.setItem(INTRO_KEY, "1");
      } catch (_e) {}
    };

    const timer = window.setTimeout(finishIntro, 1080);
    const skip = () => {
      window.clearTimeout(timer);
      finishIntro();
      document.removeEventListener("pointerdown", skip);
      document.removeEventListener("keydown", skip);
    };
    if (header) {
      document.addEventListener("pointerdown", skip, { once: true });
      document.addEventListener("keydown", skip, { once: true });
    }
  }

  function setupAmbientCoordinator() {
    const heroSec = document.getElementById("ask");
    const spotlightEl = heroSec;
    const parallaxNodes = [...document.querySelectorAll("[data-parallax-speed]")];

    const syncVisibility = () => {
      document.documentElement.dataset.tabHidden = document.hidden ? "true" : "false";
    };
    document.addEventListener("visibilitychange", syncVisibility);
    syncVisibility();

    // Pause any CSS looping SVG/ambient animations when off-screen
    if ("IntersectionObserver" in global) {
      const pauseObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            entry.target.classList.toggle("is-offscreen", !entry.isIntersecting);
          });
        },
        { threshold: 0.01 }
      );
      if (heroSec) pauseObs.observe(heroSec);
      const emptyEl = document.getElementById("empty-results");
      if (emptyEl) pauseObs.observe(emptyEl);
    }

    // Event-driven rAF cursor spotlight & gentle parallax on capable fine-pointer desktops
    if (spotlightEl) {
      let curX = 50;
      let curY = 35;
      let targetX = 50;
      let targetY = 35;
      let spotRaf = 0;

      const lerpSpot = () => {
        curX += (targetX - curX) * 0.16;
        curY += (targetY - curY) * 0.16;
        spotlightEl.style.setProperty("--spot-x", `${curX.toFixed(1)}%`);
        spotlightEl.style.setProperty("--spot-y", `${curY.toFixed(1)}%`);
        if (Math.abs(targetX - curX) > 0.15 || Math.abs(targetY - curY) > 0.15) {
          spotRaf = requestAnimationFrame(lerpSpot);
        } else {
          spotRaf = 0;
        }
      };

      spotlightEl.addEventListener("pointermove", (e) => {
        if (!allowDelightEffects()) return;
        const rect = spotlightEl.getBoundingClientRect();
        targetX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
        targetY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
        if (!spotRaf) spotRaf = requestAnimationFrame(lerpSpot);
      });
    }

    if (parallaxNodes.length) {
      let pRaf = 0;
      const updateParallax = () => {
        pRaf = 0;
        if (!allowDelightEffects()) {
          parallaxNodes.forEach((n) => (n.style.transform = ""));
          return;
        }
        const sy = Math.min(300, Math.max(0, global.scrollY || 0));
        parallaxNodes.forEach((n) => {
          const speed = Number(n.dataset.parallaxSpeed || 0.06);
          const dy = Math.min(24, sy * speed);
          n.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
        });
      };
      global.addEventListener(
        "scroll",
        () => {
          if (!pRaf && allowDelightEffects()) pRaf = requestAnimationFrame(updateParallax);
        },
        { passive: true }
      );
    }
  }

  function flipGridUpdate(gridEl, renderFn, { cap = 24 } = {}) {
    if (!gridEl || isReducedMotion()) {
      renderFn();
      return;
    }
    const prevBoxes = new Map();
    const vh = global.innerHeight || 900;
    const oldCards = [...gridEl.querySelectorAll("[data-style-id]")];
    let tracked = 0;
    for (const card of oldCards) {
      if (tracked >= cap) break;
      const r = card.getBoundingClientRect();
      if (r.bottom >= -40 && r.top <= vh + 40 && r.width > 0) {
        prevBoxes.set(card.dataset.styleId, r);
        tracked += 1;
      }
    }

    renderFn();

    const newCards = [...gridEl.querySelectorAll("[data-style-id]")];
    const moving = [];
    newCards.forEach((card, idx) => {
      const oldBox = prevBoxes.get(card.dataset.styleId);
      const newBox = card.getBoundingClientRect();
      if (!newBox.width || newBox.bottom < -40 || newBox.top > vh + 80) return;

      if (oldBox) {
        const dx = oldBox.left - newBox.left;
        const dy = oldBox.top - newBox.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          card.style.willChange = "transform";
          card.style.transition = "none";
          card.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
          moving.push(card);
        }
      } else if (idx < 12) {
        card.style.willChange = "transform, opacity";
        card.animate(
          [
            { opacity: 0, transform: "scale(0.96) translate3d(0, 10px, 0)" },
            { opacity: 1, transform: "scale(1) translate3d(0, 0, 0)" },
          ],
          { duration: 280, delay: Math.min(idx, 11) * 28, easing: EASING_OUT, fill: "backwards" }
        ).onfinish = () => {
          card.style.willChange = "";
        };
      }
    });

    if (moving.length) {
      gridEl.getBoundingClientRect(); // force style flush
      requestAnimationFrame(() => {
        moving.forEach((card) => {
          card.style.transition = `transform 340ms ${EASING_OUT}`;
          card.style.transform = "translate3d(0, 0, 0)";
          window.setTimeout(() => {
            card.style.transition = "";
            card.style.willChange = "";
          }, 360);
        });
      });
    }
  }

  function withViewTransition(fn) {
    if (document.startViewTransition && !isReducedMotion()) {
      return document.startViewTransition(fn);
    }
    fn();
    return null;
  }

  function updateSlidingIndicator(containerEl, activeEl) {
    if (!containerEl || !activeEl) return;
    let ind = containerEl.querySelector(":scope > .sliding-indicator");
    if (!ind) {
      ind = document.createElement("span");
      ind.className = "sliding-indicator";
      ind.setAttribute("aria-hidden", "true");
      containerEl.prepend(ind);
    }
    const cRect = containerEl.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    if (!aRect.width || !cRect.width) {
      ind.style.opacity = "0";
      return;
    }
    const scrollLeft = containerEl.scrollLeft || 0;
    const x = aRect.left - cRect.left + scrollLeft;
    const scaleX = aRect.width / 100;
    ind.style.opacity = "1";
    ind.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) scaleX(${scaleX.toFixed(4)})`;
  }

  function smoothScrollToElement(target, extraOffset = 72) {
    if (!target) return;
    const pulseHeading = () => {
      const h = target.querySelector("h1, h2") || target;
      h.classList.remove("anchor-arrived");
      void h.offsetWidth;
      h.classList.add("anchor-arrived");
      window.setTimeout(() => h.classList.remove("anchor-arrived"), 750);
    };

    if (isReducedMotion()) {
      target.scrollIntoView({ behavior: "auto" });
      pulseHeading();
      return;
    }
    const startY = global.scrollY || 0;
    const targetY = Math.max(0, startY + target.getBoundingClientRect().top - extraOffset);
    const delta = targetY - startY;
    if (Math.abs(delta) < 6) {
      pulseHeading();
      return;
    }
    const t0 = performance.now();
    const dur = 480;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      global.scrollTo(0, startY + delta * eased);
      if (p < 1) requestAnimationFrame(step);
      else pulseHeading();
    };
    requestAnimationFrame(step);
  }

  function initPositionTooltip() {
    let tipEl = document.getElementById("ui-tooltip");
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.id = "ui-tooltip";
      tipEl.className = "ui-tooltip";
      tipEl.setAttribute("role", "tooltip");
      tipEl.hidden = true;
      document.body.appendChild(tipEl);
    }

    let currentTrigger = null;
    const show = (trigger) => {
      const text = trigger.dataset.tooltip;
      if (!text) return;
      currentTrigger = trigger;
      tipEl.textContent = text;
      tipEl.hidden = false;
      tipEl.classList.remove("is-visible", "is-below");

      const tr = trigger.getBoundingClientRect();
      const tipW = Math.min(260, global.innerWidth - 24);
      tipEl.style.maxWidth = `${tipW}px`;
      const mr = tipEl.getBoundingClientRect();
      let left = tr.left + tr.width / 2 - mr.width / 2;
      left = Math.max(12, Math.min(global.innerWidth - mr.width - 12, left));
      let top = tr.top - mr.height - 8;
      let below = false;
      if (top < 12) {
        top = tr.bottom + 8;
        below = true;
      }
      tipEl.classList.toggle("is-below", below);
      tipEl.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
      requestAnimationFrame(() => tipEl.classList.add("is-visible"));
    };

    const hide = () => {
      currentTrigger = null;
      tipEl.classList.remove("is-visible");
      window.setTimeout(() => {
        if (!currentTrigger) tipEl.hidden = true;
      }, 150);
    };

    document.addEventListener("pointerenter", (e) => {
      const t = e.target.closest?.("[data-tooltip]");
      if (t) show(t);
    }, true);
    document.addEventListener("pointerleave", (e) => {
      const t = e.target.closest?.("[data-tooltip]");
      if (t && t === currentTrigger) hide();
    }, true);
    document.addEventListener("focusin", (e) => {
      const t = e.target.closest?.("[data-tooltip]");
      if (t) show(t);
    });
    document.addEventListener("focusout", (e) => {
      if (currentTrigger && !currentTrigger.contains(e.relatedTarget)) hide();
    });
  }

  function hapticTap(ms = 10) {
    if (isReducedMotion()) return;
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(ms);
    } catch (_e) {}
  }

  global.OnlySellMotion = {
    EASING_OUT,
    EASING_IN_OUT,
    SPRING,
    isReducedMotion,
    isLowPowerDevice,
    hasFinePointer,
    allowDelightEffects,
    initReduceMotionToggle,
    initThemeToggle,
    observeOnce,
    countUp,
    springPop,
    animateExpandFade,
    attachMagnetic,
    attachTiltContainer,
    attachPressRipples,
    splitHeadingWords,
    playFirstLoadIntro,
    setupAmbientCoordinator,
    flipGridUpdate,
    withViewTransition,
    updateSlidingIndicator,
    smoothScrollToElement,
    initPositionTooltip,
    hapticTap,
  };
})(window);
