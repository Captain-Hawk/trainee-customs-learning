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

    input.addEventListener("input", async () => {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = "";
        statusEl.textContent = "";
        return;
      }

      const items = await getIndex();
      const matches = items.filter((item) => {
        const inTitle = (item.title || "").toLowerCase().includes(q);
        const inId = (item.id || "").toLowerCase().includes(q);
        const inGroup = (item.groupTitle || "").toLowerCase().includes(q);
        const inSections = (item.sections || []).some((s) =>
          String(s).toLowerCase().includes(q)
        );
        return inTitle || inId || inGroup || inSections;
      });

      statusEl.textContent =
        matches.length === 1
          ? "1 matching unit found."
          : `${matches.length} matching units found.`;

      if (!matches.length) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = "";
        return;
      }

      resultsEl.innerHTML = matches
        .map((m) => {
          const secs = (m.sections || []).join(", ");
          return `<li class="alc-search__item">
            <a class="govuk-link govuk-!-font-weight-bold" href="${escapeHtml(m.url)}">${escapeHtml(m.title)}</a>
            <div class="govuk-body-s govuk-!-margin-top-1 govuk-!-margin-bottom-0">
              ${escapeHtml(m.groupTitle)}${secs ? ` &middot; ${escapeHtml(secs)}` : ""}
            </div>
          </li>`;
        })
        .join("");
      resultsEl.hidden = false;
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

  document.addEventListener("DOMContentLoaded", () => {
    initProgressTracking();
    initRevealButtons();
    initSearch();
    initMermaid();
    initServiceWorker();
    initTocHighlight();
  });
})();
