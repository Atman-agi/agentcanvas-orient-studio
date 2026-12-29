/* AgentCanvas · OrientSlideDeck v1.0
 * Keynote / Museum-Exhibition Grade 12-Slide Interactive Presentation Player
 * - Renders detailed slides across 11 art-directed editorial layouts (cover, characters, citations,
 *   script arc, 16:9 storyboard/MP4 gallery, multilingual allusions, compliance table, ROI/ESG, Harness, Q&A)
 * - Keyboard navigation (Left/Right/Space/Home/End/Esc), Auto-Play Screening, Fullscreen Mode,
 *   Speaker Notes Drawer, and Live Qwen-Audio 3.1 Slide Voice Narration (zh / yue_hk / en)!
 */

window.OrientSlideDeck = (function () {
  let currentDeck = null;
  let currentIndex = 0;
  let autoTimer = null;
  let isAutoPlaying = false;
  let showNotes = false;
  let currentAudio = null;
  let activeProjectId = null;
  let activeEpisodeId = null;

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function stopNarration() {
    if (currentAudio) {
      try { currentAudio.pause(); currentAudio.src = ""; } catch {}
      currentAudio = null;
    }
    const btn = document.getElementById("btn-slide-narrate");
    if (btn) btn.textContent = "🎙️ 语音讲解本页";
  }

  function stopAutoPlay() {
    isAutoPlaying = false;
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    const btn = document.getElementById("btn-slide-autoplay");
    if (btn) btn.textContent = "▶ 自动放映";
  }

  function renderBullets(bullets, compact = false) {
    if (!Array.isArray(bullets) || !bullets.length) return "";
    return `<div class="sl-bullets ${compact ? "is-compact" : ""}">
      ${bullets
        .map(
          (b) => `
        <div class="sl-bullet">
          <div class="sl-bullet-head">
            <strong>${esc(b.heading)}</strong>
            ${b.metric ? `<span class="sl-metric-pill">${esc(b.metric)}</span>` : ""}
          </div>
          <p>${esc(b.detail)}</p>
        </div>`
        )
        .join("")}
    </div>`;
  }

  function renderCards(cards, layout) {
    if (!Array.isArray(cards) || !cards.length) return "";
    const cls =
      layout === "characters"
        ? "sl-cards-chars"
        : layout === "storyboard_gallery"
          ? "sl-cards-gallery"
          : layout === "harness_arch"
            ? "sl-cards-3"
            : cards.length === 2
              ? "sl-cards-2"
              : "sl-cards-3";
    return `<div class="sl-cards ${cls}">
      ${cards
        .map(
          (c) => `
        <div class="sl-card">
          ${
            c.video_url
              ? `<div class="sl-card-media"><video src="${esc(c.video_url)}" poster="${esc(c.image_url || "")}" controls muted loop playsinline></video></div>`
              : c.image_url
                ? `<div class="sl-card-media"><img src="${esc(c.image_url)}" alt="${esc(c.title)}" /></div>`
                : ""
          }
          <div class="sl-card-body">
            ${c.badge ? `<span class="sl-card-badge">${esc(c.badge)}</span>` : ""}
            <h4>${esc(c.title)}</h4>
            ${c.subtitle ? `<div class="sl-card-sub">${esc(c.subtitle)}</div>` : ""}
            <p>${esc(c.body)}</p>
            ${c.meta ? `<div class="sl-card-meta">${esc(c.meta)}</div>` : ""}
          </div>
        </div>`
        )
        .join("")}
    </div>`;
  }

  function renderTable(table) {
    if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) return "";
    return `<div class="sl-table-wrap">
      <table class="sl-table">
        <thead><tr>${table.headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>
          ${table.rows.map((r) => `<tr>${r.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}
        </tbody>
      </table>
    </div>`;
  }

  function renderQuotes(quotes) {
    if (!Array.isArray(quotes) || !quotes.length) return "";
    return `<div class="sl-quotes">
      ${quotes
        .map(
          (q) => `
        <div class="sl-quote-item">
          <span class="sl-q-spk">🎙️ ${esc(q.speaker)}</span>
          <div class="sl-q-zh">「${esc(q.zh)}」</div>
          ${q.alt ? `<div class="sl-q-alt">🇭🇰 粤语演绎：「${esc(q.alt)}」</div>` : ""}
        </div>`
        )
        .join("")}
    </div>`;
  }

  function renderSlideContent(slide) {
    const isDark = slide.theme === "dark";
    const themeCls = isDark ? "slide-theme-dark" : "slide-theme-paper";

    if (slide.layout === "cover") {
      return `
        <div class="slide-canvas ${themeCls} layout-cover">
          ${slide.hero_image ? `<div class="sl-cover-bg" style="background-image:url('${esc(slide.hero_image)}')"></div>` : ""}
          <div class="sl-cover-scrim"></div>
          <div class="sl-cover-inner">
            <div class="sl-seal-row">
              <div class="sl-seal">东方</div>
              <span class="sl-kicker">${esc(slide.kicker)}</span>
            </div>
            <h1 class="sl-cover-title">${esc(slide.title)}</h1>
            <p class="sl-cover-sub">${esc(slide.subtitle)}</p>
            <div class="sl-cover-kpis">
              ${(slide.bullets || [])
                .map(
                  (b) => `
                <div class="sl-cover-kpi">
                  <span class="k-label">${esc(b.heading)}</span>
                  <strong>${esc(b.metric || "")}</strong>
                  <small>${esc(b.detail)}</small>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </div>`;
    }

    const paletteHtml = Array.isArray(slide.palette) && slide.palette.length
      ? `<div class="sl-palette">${slide.palette.map((c) => `<span class="sl-swatch"><i style="background:${esc(c)}"></i>${esc(c)}</span>`).join("")}</div>`
      : "";

    let bodyHtml = "";
    if (slide.layout === "two_col") {
      bodyHtml = `<div class="sl-split">
        <div class="sl-col">${paletteHtml}${renderBullets(slide.bullets)}</div>
        <div class="sl-col">
          ${slide.cards?.length ? renderCards(slide.cards, "two_col_stack") : ""}
          ${!slide.cards?.length && slide.hero_image ? `<div class="sl-side-art"><img src="${esc(slide.hero_image)}" alt="${esc(slide.title)}" /></div>` : ""}
        </div>
      </div>`;
    } else if (slide.layout === "script_arc") {
      bodyHtml = `<div class="sl-split">
        <div class="sl-col">${renderCards(slide.cards, "script_arc")}</div>
        <div class="sl-col">${renderQuotes(slide.quotes)}</div>
      </div>`;
    } else if (slide.layout === "multilingual" || slide.layout === "compliance") {
      bodyHtml = `${slide.bullets?.length ? renderBullets(slide.bullets, true) : ""}${slide.cards?.length ? renderCards(slide.cards, slide.layout) : ""}${renderTable(slide.table)}`;
    } else if (slide.layout === "commercial") {
      bodyHtml = `${renderBullets(slide.bullets, true)}${renderCards(slide.cards, "commercial")}`;
    } else if (slide.layout === "interactive_qa") {
      bodyHtml = `<div class="sl-split">
        <div class="sl-col">${renderBullets(slide.bullets)}</div>
        <div class="sl-col">
          ${slide.hero_image ? `<div class="sl-side-art" style="margin-bottom:12px;max-height:210px;"><img src="${esc(slide.hero_image)}" alt="${esc(slide.title)}" /></div>` : ""}
          ${renderCards(slide.cards, "qa_stack")}
        </div>
      </div>`;
    } else {
      bodyHtml = `${renderCards(slide.cards, slide.layout)}${renderBullets(slide.bullets, true)}`;
    }

    return `
      <div class="slide-canvas ${themeCls} layout-${esc(slide.layout)}">
        <div class="sl-header">
          <div>
            <div class="sl-kicker">${esc(slide.kicker)}</div>
            <h2 class="sl-title">${esc(slide.title)}</h2>
            <p class="sl-sub">${esc(slide.subtitle)}</p>
          </div>
          <div class="sl-page-num">${String(slide.slide_number).padStart(2, "0")} / ${String(currentDeck.slides.length).padStart(2, "0")}</div>
        </div>
        <div class="sl-body">${bodyHtml}</div>
      </div>`;
  }

  function render() {
    if (!currentDeck || !Array.isArray(currentDeck.slides) || !currentDeck.slides.length) return;
    const total = currentDeck.slides.length;
    currentIndex = Math.max(0, Math.min(total - 1, currentIndex));
    const slide = currentDeck.slides[currentIndex];

    const stage = document.getElementById("slides-stage");
    if (stage) stage.innerHTML = renderSlideContent(slide);

    const counter = document.getElementById("slides-counter");
    if (counter) counter.textContent = `第 ${currentIndex + 1} / ${total} 页 · ${slide.title}`;

    const fill = document.getElementById("slides-progress-fill");
    if (fill) fill.style.width = `${(((currentIndex + 1) / total) * 100).toFixed(1)}%`;

    const notesBox = document.getElementById("slides-notes-panel");
    const notesText = document.getElementById("slides-notes-text");
    if (notesBox && notesText) {
      notesBox.style.display = showNotes ? "block" : "none";
      notesText.textContent = slide.speaker_notes || "";
    }

    const strip = document.getElementById("slides-filmstrip");
    if (strip) {
      strip.innerHTML = currentDeck.slides
        .map(
          (s, idx) => `
        <button type="button" class="sl-thumb ${idx === currentIndex ? "active" : ""}" data-slide-idx="${idx}">
          <span>${String(idx + 1).padStart(2, "0")}</span>
          <small>${esc(s.title.slice(0, 10))}</small>
        </button>`
        )
        .join("");
      strip.querySelectorAll(".sl-thumb").forEach((b) =>
        b.addEventListener("click", () => {
          stopNarration();
          currentIndex = Number(b.dataset.slideIdx);
          render();
        })
      );
      strip.querySelector(".sl-thumb.active")?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  function next() {
    if (!currentDeck) return;
    stopNarration();
    if (currentIndex < currentDeck.slides.length - 1) {
      currentIndex++;
      render();
    } else {
      stopAutoPlay();
    }
  }

  function prev() {
    if (!currentDeck) return;
    stopNarration();
    if (currentIndex > 0) {
      currentIndex--;
      render();
    }
  }

  function toggleAutoPlay() {
    if (!currentDeck) return;
    if (isAutoPlaying) {
      stopAutoPlay();
      return;
    }
    isAutoPlaying = true;
    const btn = document.getElementById("btn-slide-autoplay");
    if (btn) btn.textContent = "⏸ 暂停自动放映";
    autoTimer = setInterval(() => {
      if (!currentDeck) return stopAutoPlay();
      if (currentIndex < currentDeck.slides.length - 1) {
        currentIndex++;
        render();
      } else {
        stopAutoPlay();
      }
    }, 8000);
  }

  async function narrateCurrentSlide(onStatus) {
    if (!currentDeck || !activeProjectId) return;
    if (currentAudio) {
      stopNarration();
      return;
    }
    const slide = currentDeck.slides[currentIndex];
    const lang = document.getElementById("slide-voice-lang")?.value || "zh";
    const text = slide.speaker_notes || `${slide.title}。${slide.subtitle}`;
    const btn = document.getElementById("btn-slide-narrate");
    if (btn) btn.textContent = "⏳ 合成讲解中...";
    try {
      const resp = await fetch(`/api/projects/${encodeURIComponent(activeProjectId)}/audio`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episode_id: activeEpisodeId || undefined,
          lang,
          character_name: "旁白",
          text,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.audio_url) throw new Error(data.error || "语音讲解合成失败");
      currentAudio = new Audio(data.audio_url);
      if (btn) btn.textContent = "⏹ 停止讲解";
      currentAudio.onended = () => {
        stopNarration();
        if (isAutoPlaying && currentIndex < currentDeck.slides.length - 1) {
          currentIndex++;
          render();
          narrateCurrentSlide(onStatus);
        }
      };
      currentAudio.onerror = () => stopNarration();
      await currentAudio.play();
      onStatus?.(`🎙️ 正在使用 ${data.voice_label || data.voice} 讲解第 ${currentIndex + 1} 页`);
    } catch (err) {
      stopNarration();
      onStatus?.(`讲解合成失败：${err.message}`, true);
    }
  }

  function open(deck, projectId, episodeId) {
    stopAutoPlay();
    stopNarration();
    currentDeck = deck;
    activeProjectId = projectId;
    activeEpisodeId = episodeId;
    currentIndex = 0;
    const modal = document.getElementById("slides-modal");
    if (modal) modal.classList.add("open");
    render();
  }

  function close() {
    stopAutoPlay();
    stopNarration();
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    const modal = document.getElementById("slides-modal");
    if (modal) modal.classList.remove("open");
  }

  function toggleNotes() {
    showNotes = !showNotes;
    render();
  }

  function toggleFullscreen() {
    const shell = document.getElementById("slides-shell");
    if (!shell) return;
    if (!document.fullscreenElement) {
      shell.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  // Keyboard shortcuts when Slides Theater is open
  document.addEventListener("keydown", (e) => {
    const modal = document.getElementById("slides-modal");
    if (!modal || !modal.classList.contains("open")) return;
    if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
      e.preventDefault();
      prev();
    } else if (e.key === "Home") {
      currentIndex = 0;
      render();
    } else if (e.key === "End" && currentDeck) {
      currentIndex = currentDeck.slides.length - 1;
      render();
    } else if (e.key === "Escape") {
      close();
    }
  });

  return { open, close, next, prev, toggleAutoPlay, toggleNotes, toggleFullscreen, narrateCurrentSlide };
})();
