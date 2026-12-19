(function () {
  "use strict";

  const STORAGE_KEY = "alc_progress_v1";
  const PREFIX = (window.ALC_PATH_PREFIX || "/").replace(/\/?$/, "/");

  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { opened: {}, recall: {} };
      const parsed = JSON.parse(raw);
      return {
        opened: parsed && parsed.opened ? parsed.opened : {},
        recall: parsed && parsed.recall ? parsed.recall : {}
      };
    } catch {
      return { opened: {}, recall: {} };
    }
  }

  function saveProgress(progress) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function initProgressTracking() {
    const progress = loadProgress();

    // Mark current unit as opened
    const unitEl = document.querySelector("[data-unit-page]");
    if (unitEl) {
      const unitId = unitEl.getAttribute("data-unit-page");
      if (unitId) {
        progress.opened[unitId] = true;
        saveProgress(progress);
      }
    }

    // Update unit list badges on group pages
    document.querySelectorAll("[data-unit-progress-badge]").forEach((el) => {
      const unitId = el.getAttribute("data-unit-progress-badge");
      if (!unitId) return;
      const recallMap = progress.recall[unitId] || {};
      const recallCount = Object.keys(recallMap).length;
      if (recallCount >= 3) {
        el.innerHTML = '<strong class="govuk-tag govuk-tag--blue">Completed (3/3 recall)</strong>';
      } else if (progress.opened[unitId]) {
        el.innerHTML = `<strong class="govuk-tag govuk-tag--light-blue">Opened${recallCount ? ` (${recallCount}/3 recall)` : ""}</strong>`;
      }
    });
  }

  function initRevealButtons() {
    document.querySelectorAll("[data-reveal-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("aria-controls");
        const panel = targetId ? document.getElementById(targetId) : null;
        if (!panel) return;

        const isExpanded = btn.getAttribute("aria-expanded") === "true";
        const nextExpanded = !isExpanded;
        btn.setAttribute("aria-expanded", String(nextExpanded));
        btn.textContent = nextExpanded ? "Hide answer" : "Show answer";
        panel.hidden = !nextExpanded;

        if (nextExpanded) {
          const recallUnit = btn.getAttribute("data-recall-unit");
          const recallIndex = btn.getAttribute("data-recall-index");
          if (recallUnit && recallIndex) {
            const progress = loadProgress();
            if (!progress.recall[recallUnit]) progress.recall[recallUnit] = {};
            progress.recall[recallUnit][recallIndex] = true;
            saveProgress(progress);
          }
        }
      });
    });
  }

  function initSearch() {
    const input = document.getElementById("alc-search-input");
    const resultsEl = document.getElementById("alc-search-results");
    const statusEl = document.getElementById("alc-search-status");
    if (!input || !resultsEl || !statusEl) return;

    let indexPromise = null;
    function getIndex() {
      if (!indexPromise) {
        indexPromise = fetch(PREFIX + "search-index.json")
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => []);
      }
      return indexPromise;
    }

    function escapeHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function normQuery(str) {
      return String(str || "")
        .toLowerCase()
        .replace(/[“”"'‘’]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function singularise(word) {
      if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
      if (word.endsWith("es") && word.length > 4) return word.slice(0, -2);
      if (word.endsWith("s") && word.length > 3) return word.slice(0, -1);
      return word;
    }

    input.addEventListener("input", async () => {
      const q = normQuery(input.value);
      if (!q) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = "";
        statusEl.textContent = "";
        return;
      }

      const qSing = singularise(q);
      const items = await getIndex();

      const defMatches = [];
      const unitMatches = [];

      for (const item of items) {
        if (item.type === "Definition") {
          const termNorm = normQuery(item.term);
          const formsNorm = (item.forms || []).map(normQuery);
          const exactOrForm =
            termNorm === q ||
            termNorm === qSing ||
            formsNorm.includes(q) ||
            formsNorm.includes(qSing) ||
            termNorm.includes(q) ||
            formsNorm.some((f) => f.includes(q));
          if (exactOrForm) {
            const rank = termNorm === q || formsNorm.includes(q) || termNorm === qSing ? 0 : 1;
            defMatches.push({ item, rank });
          }
        } else {
          const inTitle = normQuery(item.title).includes(q);
          const inId = normQuery(item.id).includes(q);
          const inGroup = normQuery(item.groupTitle).includes(q);
          const inSections = (item.sections || []).some((s) => normQuery(s).includes(q));
          if (inTitle || inId || inGroup || inSections) {
            unitMatches.push(item);
          }
        }
      }

      defMatches.sort((a, b) => a.rank - b.rank || a.item.term.localeCompare(b.item.term));
      const total = defMatches.length + unitMatches.length;

      statusEl.textContent =
        total === 1 ? "1 matching result found." : `${total} matching results found.`;

      if (!total) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = "";
        return;
      }

      const defHtml = defMatches
        .map(({ item: d }) => {
          return `<li class="alc-search-def-card" data-result-type="Definition">
            <p class="govuk-!-margin-bottom-1">
              <strong class="govuk-tag govuk-tag--blue">Definition</strong>
              <strong class="govuk-!-margin-left-2">${escapeHtml(d.term)}</strong>
            </p>
            <p class="govuk-body govuk-!-margin-bottom-2">${escapeHtml(d.definition)}</p>
            <p class="govuk-body-s govuk-!-margin-bottom-0">
              ${escapeHtml(d.instrument)}, ${escapeHtml(d.section)}
              &middot; <a class="govuk-link" href="${escapeHtml(d.glossaryUrl)}">View in glossary</a>
              &middot; <a class="govuk-link" href="${escapeHtml(d.unitUrl)}">Open unit</a>
            </p>
          </li>`;
        })
        .join("");

      const unitHtml = unitMatches
        .map((m) => {
          const secs = (m.sections || []).join(", ");
          return `<li class="alc-search__item" data-result-type="Unit">
            <a class="govuk-link govuk-!-font-weight-bold" href="${escapeHtml(m.url)}">${escapeHtml(m.title)}</a>
            <div class="govuk-body-s govuk-!-margin-top-1 govuk-!-margin-bottom-0">
              ${escapeHtml(m.groupTitle)}${secs ? ` &middot; ${escapeHtml(secs)}` : ""}
            </div>
          </li>`;
        })
        .join("");

      resultsEl.innerHTML = defHtml + unitHtml;
      resultsEl.hidden = false;
    });
  }

  function initGlossaryFilter() {
    const input = document.getElementById("alc-glossary-filter");
    const statusEl = document.getElementById("alc-glossary-status");
    const listEl = document.getElementById("alc-glossary-list");
    if (!input || !listEl) return;

    const rows = Array.from(listEl.querySelectorAll("[data-glossary-item]"));
    const headings = Array.from(listEl.querySelectorAll("[data-glossary-letter]"));

    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase().replace(/[“”"'‘’]/g, "");
      let shown = 0;
      const activeLetters = new Set();

      rows.forEach((row) => {
        const hay =
          (row.getAttribute("data-term") || "") +
          " " +
          (row.getAttribute("data-forms") || "") +
          " " +
          (row.getAttribute("data-def") || "");
        const match = !q || hay.includes(q);
        row.hidden = !match;
        if (match) {
          shown++;
          const letter = (row.getAttribute("data-term") || "#")[0].toUpperCase();
          activeLetters.add(letter);
        }
      });

      headings.forEach((h) => {
        const l = h.getAttribute("data-glossary-letter");
        h.hidden = q ? !activeLetters.has(l) : false;
      });

      if (statusEl) {
        statusEl.textContent = q
          ? shown === 1
            ? "1 matching definition."
            : `${shown} matching definitions.`
          : "";
      }
    });
  }

  function initMermaid() {
    if (window.mermaid && document.querySelector(".mermaid")) {
      window.mermaid.initialize({
        startOnLoad: true,
        theme: "neutral",
        securityLevel: "strict"
      });
      window.mermaid.run({ querySelector: ".mermaid" });
    }
  }

  function initServiceWorker() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register(PREFIX + "sw.js").catch(() => {});
      });
    }
  }

  function initTocHighlight() {
    const tocLinks = Array.from(document.querySelectorAll("[data-alc-toc] a[href^='#']"));
    if (!tocLinks.length || !("IntersectionObserver" in window)) return;

    const map = new Map();
    tocLinks.forEach((link) => {
      const id = link.getAttribute("href").slice(1);
      const target = document.getElementById(id);
      if (target) map.set(target, link);
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            tocLinks.forEach((l) => l.classList.remove("alc-toc-link--active"));
            const active = map.get(entry.target);
            if (active) active.classList.add("alc-toc-link--active");
          }
        }
      },
      { rootMargin: "-15% 0px -70% 0px", threshold: 0 }
    );

    map.forEach((_, target) => observer.observe(target));
  }

  function initLawToggles() {
    // Open/close all subsections toggle buttons
    document.querySelectorAll("[data-law-sub-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const box = btn.closest(".alc-law-body") || btn.closest(".alc-law-box");
        if (!box) return;
        const subs = Array.from(box.querySelectorAll("details.alc-law-sub"));
        const anyClosed = subs.some((d) => !d.open);
        subs.forEach((d) => {
          d.open = anyClosed;
        });
        btn.textContent = anyClosed ? "Close all subsections" : "Open all subsections";
      });
    });

    // Print: open all folded law details and subsections, restore afterprint
    let closedBeforePrint = [];
    window.addEventListener("beforeprint", () => {
      closedBeforePrint = [];
      document.querySelectorAll("details.alc-law-details, details.alc-law-sub").forEach((d) => {
        if (!d.open) {
          closedBeforePrint.push(d);
          d.open = true;
        }
      });
    });
    window.addEventListener("afterprint", () => {
      closedBeforePrint.forEach((d) => {
        d.open = false;
      });
      closedBeforePrint = [];
    });

    // Hash navigation: open enclosing or owned closed details and scroll into view
    function openForHash() {
      const rawHash = window.location.hash;
      if (!rawHash || rawHash.length < 2) return;
      const id = decodeURIComponent(rawHash.slice(1));
      const target = document.getElementById(id);
      if (!target) return;

      let openedAny = false;
      let cur = target.closest("details.alc-law-sub, details.alc-law-details");
      while (cur) {
        if (!cur.open) {
          cur.open = true;
          openedAny = true;
        }
        cur = cur.parentElement ? cur.parentElement.closest("details.alc-law-sub, details.alc-law-details") : null;
      }

      if (target.matches("section.alc-block--law")) {
        const inner = target.querySelector("details.alc-law-details");
        if (inner && !inner.open) {
          inner.open = true;
          openedAny = true;
        }
      }

      if (openedAny) {
        target.scrollIntoView();
      }
    }

    openForHash();
    window.addEventListener("hashchange", openForHash);
  }

  document.addEventListener("DOMContentLoaded", () => {
    initProgressTracking();
    initRevealButtons();
    initSearch();
    initMermaid();
    initServiceWorker();
    initTocHighlight();
    initGlossaryFilter();
    initLawToggles();
  });
})();
