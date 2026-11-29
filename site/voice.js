"use strict";

/**
 * OnlySell Dependency-Free Voice Interaction & Animation Layer (G4)
 * - G4.1 Listening waveform (5-7 bars scaling via transform: scaleY, AnalyserNode or CSS fallback)
 * - G4.2 Mic-to-stop SVG morph (200ms cross-fade) + pulsing ring
 * - G4.3 Spoken summary karaoke highlight gliding cleanly via transform
 * - G4.4 Voice command recognition toast ("Heard: add to bag") with 2s progress sliver
 */

(function attachVoiceModule(global) {
  function initVoiceLayer(opts = {}) {
    const micBtn = document.getElementById("voice-mic-btn");
    const waveWrap = document.getElementById("voice-waveform");
    const statusText = document.getElementById("voice-status-text");
    const commandToast = document.getElementById("voice-cmd-toast");

    const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
    let recognition = null;
    let listening = false;
    let simulatedActive = false;
    let simulatedTimer = 0;
    let audioCtx = null;
    let analyser = null;
    let mediaStream = null;
    let waveRaf = 0;
    let cmdTimer = 0;
    let karaokeTimer = 0;
    let speakUtter = null;

    const bars = waveWrap ? [...waveWrap.querySelectorAll(".voice-bar")] : [];

    const showVoiceToast = (cmdText) => {
      if (!commandToast) return;
      const msgEl = commandToast.querySelector(".voice-cmd-msg");
      if (msgEl) msgEl.textContent = `Heard: ${cmdText}`;
      commandToast.hidden = false;
      commandToast.classList.remove("is-visible");
      void commandToast.offsetWidth;
      commandToast.classList.add("is-visible");
      window.clearTimeout(cmdTimer);
      cmdTimer = window.setTimeout(() => {
        commandToast.classList.remove("is-visible");
        window.setTimeout(() => {
          commandToast.hidden = true;
        }, 220);
      }, 2000);
    };

    const stopWaveform = () => {
      cancelAnimationFrame(waveRaf);
      waveRaf = 0;
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => t.stop());
        mediaStream = null;
      }
      if (audioCtx && audioCtx.state !== "closed") {
        audioCtx.close().catch(() => {});
      }
      audioCtx = null;
      analyser = null;
      bars.forEach((b) => {
        b.style.transform = "";
      });
      if (waveWrap) {
        waveWrap.classList.remove("is-live", "is-fallback");
        waveWrap.style.display = "";
        waveWrap.hidden = true;
      }
    };

    const startWaveform = async () => {
      if (!waveWrap) return;
      waveWrap.hidden = false;
      waveWrap.removeAttribute("hidden");
      waveWrap.style.display = "inline-flex";
      waveWrap.classList.add("is-live", "is-fallback");

      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx || !navigator.mediaDevices?.getUserMedia || global.OnlySellMotion?.isReducedMotion?.()) {
        return;
      }
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        waveWrap.classList.remove("is-fallback");
        audioCtx = new AudioCtx();
        const src = audioCtx.createMediaStreamSource(mediaStream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 32;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const draw = () => {
          if (!listening || !analyser) return;
          analyser.getByteFrequencyData(data);
          bars.forEach((bar, i) => {
            const val = data[i % data.length] || 0;
            const sy = Math.max(0.24, Math.min(1.65, 0.24 + (val / 255) * 1.45));
            bar.style.transform = `scaleY(${sy.toFixed(2)})`;
          });
          waveRaf = requestAnimationFrame(draw);
        };
        draw();
      } catch (_err) {
        // Fallback smoothly to GPU CSS keyframe bars when mic audio permission is unavailable
        waveWrap.classList.add("is-fallback");
      }
    };

    const setListeningUI = (active, note = "") => {
      listening = active;
      if (micBtn) {
        micBtn.setAttribute("aria-pressed", String(active));
        micBtn.setAttribute("aria-label", active ? "Stop voice input" : "Speak your request");
        micBtn.classList.toggle("is-listening", active);
      }
      if (statusText) {
        statusText.textContent = note || (active ? "Listening… speak naturally" : "");
        statusText.hidden = !active && !note;
      }
      if (active) startWaveform();
      else stopWaveform();
    };

    const processTranscript = (rawText) => {
      const clean = String(rawText || "").trim();
      if (!clean) return;
      const lower = clean.toLowerCase();

      if (/\b(?:add to bag|add this|shortlist|buy this)\b/.test(lower)) {
        showVoiceToast("add to bag");
        opts.onCommand?.("add_to_bag", clean);
        return;
      }
      if (/\b(?:clear|reset|start over)\b/.test(lower)) {
        showVoiceToast("clear request");
        opts.onCommand?.("clear", clean);
        return;
      }
      if (/\b(?:cheaper|make it cheaper|lower price)\b/.test(lower)) {
        showVoiceToast("cheaper");
        opts.onCommand?.("cheaper", clean);
        return;
      }
      if (/\b(?:find my match|search now|submit)\b/.test(lower)) {
        showVoiceToast("find my match");
        opts.onCommand?.("submit", clean);
        return;
      }
      opts.onTranscript?.(clean);
    };

    const stopDictation = () => {
      simulatedActive = false;
      window.clearTimeout(simulatedTimer);
      setListeningUI(false, "");
      if (recognition) {
        try {
          recognition.stop();
        } catch (_e) {}
      }
    };

    const runSimulatedFallback = () => {
      simulatedActive = true;
      window.clearTimeout(simulatedTimer);
      setListeningUI(true, "Microphone preview — listening for sample query…");
      opts.onInterim?.("navy Pacevo");
      simulatedTimer = window.setTimeout(() => {
        if (!listening || !simulatedActive) return;
        opts.onInterim?.("navy Pacevo track pants");
        simulatedTimer = window.setTimeout(() => {
          if (!listening || !simulatedActive) return;
          simulatedActive = false;
          setListeningUI(false, "");
          processTranscript("navy Pacevo track pants XXL");
          showVoiceToast("navy Pacevo track pants XXL");
        }, 550);
      }, 500);
    };

    const startDictation = () => {
      if (listening) {
        stopDictation();
        return;
      }
      if (!SpeechRec) {
        runSimulatedFallback();
        return;
      }

      recognition = new SpeechRec();
      recognition.lang = "en-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let finalTranscript = "";
      let gotAnyResult = false;
      simulatedActive = false;

      recognition.onstart = () => {
        if (!simulatedActive) setListeningUI(true, "Listening…");
      };
      recognition.onresult = (event) => {
        gotAnyResult = true;
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += `${t} `;
          else interim += t;
        }
        const live = (finalTranscript || interim).trim();
        if (live) opts.onInterim?.(live);
      };
      recognition.onerror = () => {
        if (!gotAnyResult && !simulatedActive) {
          simulatedActive = true;
          try {
            recognition.abort?.();
          } catch (_e) {}
          runSimulatedFallback();
          return;
        }
        setListeningUI(false, "Microphone unavailable — try typing or voice demo");
        window.setTimeout(() => {
          if (statusText && !listening) statusText.hidden = true;
        }, 2200);
      };
      recognition.onend = () => {
        if (simulatedActive) return;
        const spoken = finalTranscript.trim();
        setListeningUI(false, "");
        if (spoken) processTranscript(spoken);
      };

      try {
        setListeningUI(true, "Starting microphone…");
        recognition.start();
      } catch (_err) {
        runSimulatedFallback();
      }
    };

    if (micBtn) {
      micBtn.addEventListener("click", startDictation);
    }

    // G4.3 Spoken summary with gliding highlight pill (transform-only)
    const speakSummary = (summaryText, containerEl) => {
      const strip = containerEl?.querySelector(".karaoke-strip");
      const lineEl = containerEl?.querySelector(".karaoke-line");
      const pillEl = containerEl?.querySelector(".karaoke-pill");
      if (!strip || !lineEl || !pillEl || !summaryText) return;

      window.clearTimeout(karaokeTimer);
      try {
        global.speechSynthesis?.cancel();
      } catch (_e) {}

      const words = summaryText.trim().split(/\s+/).filter(Boolean);
      strip.hidden = false;
      strip.removeAttribute("hidden");
      lineEl.innerHTML = words
        .map((w, i) => `<span class="k-word" data-k-idx="${i}">${w.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))}</span>`)
        .join(" ");

      const reduced = Boolean(global.OnlySellMotion?.isReducedMotion?.());
      const wordEls = [...lineEl.querySelectorAll(".k-word")];

      const movePill = (idx) => {
        wordEls.forEach((el, i) => el.classList.toggle("is-active", i === idx));
        if (reduced || idx < 0 || idx >= wordEls.length) {
          pillEl.style.opacity = "0";
          return;
        }
        const wRect = wordEls[idx].getBoundingClientRect();
        const lRect = lineEl.getBoundingClientRect();
        const x = wRect.width ? wRect.left - lRect.left : 0;
        const y = wRect.width ? wRect.top - lRect.top : 0;
        const sx = wRect.width ? Math.max(0.15, wRect.width / 100) : 0.6;
        const sy = wRect.height ? Math.max(0.25, wRect.height / 24) : 0.85;
        pillEl.style.opacity = "1";
        pillEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      };

      const finishSpeak = () => {
        window.clearTimeout(karaokeTimer);
        wordEls.forEach((el) => el.classList.remove("is-active"));
        pillEl.style.opacity = "0";
      };

      const startedAt = performance.now();
      let boundaryFired = false;
      if ("speechSynthesis" in global) {
        try {
          speakUtter = new SpeechSynthesisUtterance(summaryText);
          speakUtter.rate = 1.04;
          speakUtter.onboundary = (e) => {
            boundaryFired = true;
            const upto = summaryText.slice(0, e.charIndex + 1).trim();
            const idx = Math.min(wordEls.length - 1, Math.max(0, upto.split(/\s+/).length - 1));
            movePill(idx);
          };
          speakUtter.onend = () => {
            if (boundaryFired && performance.now() - startedAt > 500) finishSpeak();
          };
          global.speechSynthesis.speak(speakUtter);
        } catch (_e) {}
      }

      void lineEl.offsetWidth;
      movePill(0);
      requestAnimationFrame(() => movePill(0));

      let fallbackIdx = 1;
      const stepFallback = () => {
        if (boundaryFired || !document.body.contains(lineEl)) return;
        if (fallbackIdx < wordEls.length) {
          movePill(fallbackIdx);
          fallbackIdx += 1;
          karaokeTimer = window.setTimeout(stepFallback, 240);
        } else {
          karaokeTimer = window.setTimeout(finishSpeak, 420);
        }
      };
      karaokeTimer = window.setTimeout(stepFallback, 240);
    };

    return { startDictation, stopDictation, speakSummary, showVoiceToast };
  }

  global.OnlySellVoice = { init: initVoiceLayer };
})(window);
