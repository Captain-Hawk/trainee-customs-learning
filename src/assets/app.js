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

    // Open/close all details on passenger guide
    document.querySelectorAll("[data-guide-toggle-all]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const items = Array.from(document.querySelectorAll("details.alc-guide-details"));
        const anyClosed = items.some((d) => !d.open);
        items.forEach((d) => {
          d.open = anyClosed;
        });
        btn.textContent = anyClosed ? "Close all" : "Open all";
      });
    });

    // Open/close all details on unit pages
    document.querySelectorAll("[data-unit-toggle-all]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scope = document.querySelector(".alc-unit-content") || document;
        const items = Array.from(
          scope.querySelectorAll("details.alc-law-details, details.alc-law-sub, details.alc-fold-details, details.alc-term-details")
        );
        const anyClosed = items.some((d) => !d.open);
        items.forEach((d) => {
          d.open = anyClosed;
        });
        btn.textContent = anyClosed ? "Close all" : "Open all";
      });
    });

    // Print: open all folded law, guide and content details, restore afterprint
    let closedBeforePrint = [];
    window.addEventListener("beforeprint", () => {
      closedBeforePrint = [];
      document.querySelectorAll("details.alc-law-details, details.alc-law-sub, details.alc-guide-details, details.alc-fold-details").forEach((d) => {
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
      let cur = target.closest("details.alc-law-sub, details.alc-law-details, details.alc-guide-details, details.alc-fold-details");
      while (cur) {
        if (!cur.open) {
          cur.open = true;
          openedAny = true;
        }
        cur = cur.parentElement
          ? cur.parentElement.closest("details.alc-law-sub, details.alc-law-details, details.alc-guide-details, details.alc-fold-details")
          : null;
      }

      if (target.matches("section.alc-block--law")) {
        const inner = target.querySelector("details.alc-law-details");
        if (inner && !inner.open) {
          inner.open = true;
          openedAny = true;
        }
      }

      if (target.matches("section.alc-passenger-topic")) {
        const inner = target.querySelector("details.alc-guide-details");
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

  function initSummaryPrint() {
    document.querySelectorAll("[data-print-summary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.documentElement.classList.add("alc-print-summary-only");
        const cleanup = () => {
          document.documentElement.classList.remove("alc-print-summary-only");
          window.removeEventListener("afterprint", cleanup);
        };
        window.addEventListener("afterprint", cleanup);
        window.print();
      });
    });
    document.querySelectorAll("[data-print-guide]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.documentElement.classList.add("alc-print-guide-only");
        const cleanup = () => {
          document.documentElement.classList.remove("alc-print-guide-only");
          window.removeEventListener("afterprint", cleanup);
        };
        window.addEventListener("afterprint", cleanup);
        window.print();
      });
    });
  }

  function initQuickReference() {
    const root = document.querySelector("[data-quickref-page]");
    if (!root) return;

    const input = document.getElementById("alc-qr-search-input");
    const statusRow = document.getElementById("alc-qr-status-row");
    const statusEl = document.getElementById("alc-qr-status");
    const clearBtn = document.getElementById("alc-qr-clear");
    const browseWrap = document.getElementById("alc-qr-browse");
    const s156Panel = root.querySelector("[data-qr-s156]");
    const printQueryEl = document.getElementById("alc-qr-print-query");
    const groups = Array.from(root.querySelectorAll("[data-qr-group]"));
    const browseBtns = Array.from(root.querySelectorAll("[data-qr-browse]"));
    const jumpLinks = Array.from(root.querySelectorAll("[data-qr-jump]"));

    const NUM_WORDS = {
      "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
      "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten",
      "11": "eleven", "12": "twelve", "13": "thirteen", "14": "fourteen", "15": "fifteen",
      "16": "sixteen", "17": "seventeen", "18": "eighteen", "19": "nineteen", "20": "twenty",
      "21": "twenty one", "22": "twenty two", "23": "twenty three", "24": "twenty four", "25": "twenty five",
      "26": "twenty six", "27": "twenty seven", "28": "twenty eight", "29": "twenty nine", "30": "thirty"
    };
    const WORD_TO_NUM = {};
    Object.keys(NUM_WORDS).forEach((k) => { WORD_TO_NUM[NUM_WORDS[k]] = k; });

    function escapeRe(s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function normText(raw) {
      let s = String(raw || "").toLowerCase();
      // Preserve section refs like s.156, reg.22, s.24a while replacing other dots/hyphens with spaces
      s = s.replace(/\b(s|reg)\.(\d+[a-z]*)/g, "$1__DOT__$2");
      s = s.replace(/[-.]/g, " ");
      s = s.replace(/__DOT__/g, ".");
      return s.replace(/\s+/g, " ").trim();
    }

    function tokenizeQuery(rawQ) {
      let q = normText(rawQ);
      if (!q) return [];
      // Merge two-word number words like "twenty four" into single token
      q = q.replace(/\btwenty (one|two|three|four|five|six|seven|eight|nine)\b/g, "twenty_$1");
      return q.split(/\s+/).filter(Boolean).map((tok) => tok.replace(/_/g, " "));
    }

    function tokenMatchesText(tok, text, refText) {
      // Section ref: s.156 or reg.22 -> match the row's ref s.156, s.156(1) etc., NOT s.156a
      if (/^(s|reg)\.\d+[a-z]*$/i.test(tok)) {
        const target = refText !== undefined ? refText : text;
        const re = new RegExp(`\\b${escapeRe(tok)}(?![a-z0-9])`, "i");
        return re.test(target);
      }
      // Number or number word
      if (/^\d+$/.test(tok)) {
        const numRe = new RegExp(`(?<!\\d)${escapeRe(tok)}(?!\\d)`);
        if (numRe.test(text)) return true;
        if (NUM_WORDS[tok]) {
          const wRe = new RegExp(`\\b${escapeRe(NUM_WORDS[tok])}\\b`, "i");
          if (wRe.test(text)) return true;
        }
        return false;
      }
      if (WORD_TO_NUM[tok]) {
        const wRe = new RegExp(`\\b${escapeRe(tok)}\\b`, "i");
        if (wRe.test(text)) return true;
        const d = WORD_TO_NUM[tok];
        const numRe = new RegExp(`(?<!\\d)${escapeRe(d)}(?!\\d)`);
        return numRe.test(text);
      }
      // Time units: day/days -> also matches working day(s); month/months; year/years; hour/hours
      if (/^(day|days|month|months|year|years|hour|hours)$/.test(tok)) {
        const stem = tok.replace(/s$/, "");
        return new RegExp(`\\b${stem}s?\\b`, "i").test(text);
      }
      return text.includes(tok);
    }

    function matchesAll(tokens, text, refText) {
      for (let i = 0; i < tokens.length; i++) {
        if (!tokenMatchesText(tokens[i], text, refText)) return false;
      }
      return true;
    }

    // Cache original HTML of markable cells and normalised text per row
    const groupData = groups.map((sec) => {
      const heading = sec.querySelector("[data-qr-group-heading]");
      const baseTitle = heading ? heading.getAttribute("data-qr-group-heading") : "";
      const rows = Array.from(sec.querySelectorAll("[data-qr-row]")).map((tr) => {
        const markEls = Array.from(tr.querySelectorAll("[data-qr-mark]")).map((el) => ({
          el,
          orig: el.textContent
        }));
        const rawText = markEls.map((m) => m.orig).join(" ");
        const refNorm = normText(tr.getAttribute("data-qr-ref") || "");
        return { tr, markEls, norm: normText(rawText), refNorm };
      });
      return { sec, id: sec.getAttribute("data-qr-group"), heading, baseTitle, rows };
    });

    const s156Norm = s156Panel ? normText(s156Panel.textContent) : "";

    function highlightCell(el, origText, tokens) {
      if (!tokens.length) {
        el.textContent = origText;
        return;
      }
      const patterns = [];
      tokens.forEach((tok) => {
        if (/^(s|reg)\.\d+[a-z]*$/i.test(tok)) {
          patterns.push(`\\b${escapeRe(tok)}(?![a-z0-9])`);
        } else if (/^\d+$/.test(tok)) {
          patterns.push(`(?<!\\d)${escapeRe(tok)}(?!\\d)`);
          if (NUM_WORDS[tok]) patterns.push(`\\b${escapeRe(NUM_WORDS[tok]).replace(/ /g, "[ -]")}\\b`);
        } else if (WORD_TO_NUM[tok]) {
          patterns.push(`\\b${escapeRe(tok).replace(/ /g, "[ -]")}\\b`);
          patterns.push(`(?<!\\d)${escapeRe(WORD_TO_NUM[tok])}(?!\\d)`);
        } else if (/^(day|days|month|months|year|years|hour|hours)$/.test(tok)) {
          const stem = tok.replace(/s$/, "");
          patterns.push(`\\b${stem}s?\\b`);
        } else {
          patterns.push(escapeRe(tok));
        }
      });
      const re = new RegExp(`(${patterns.join("|")})`, "gi");
      const esc = origText
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      el.innerHTML = esc.replace(re, "<mark>$1</mark>");
    }

    function applyQuery(rawQ, updateUrl) {
      const q = String(rawQ || "").trim();
      const tokens = tokenizeQuery(q);

      if (updateUrl) {
        const url = new URL(window.location.href);
        if (q) url.searchParams.set("q", q);
        else url.searchParams.delete("q");
        window.history.replaceState({}, "", url.toString());
      }

      if (!tokens.length) {
        root.classList.remove("alc-qr--searching");
        if (statusRow) statusRow.hidden = true;
        if (printQueryEl) { printQueryEl.hidden = true; printQueryEl.textContent = ""; }
        if (s156Panel) s156Panel.hidden = false;
        if (browseWrap) browseWrap.hidden = false;
        groupData.forEach((g) => {
          if (g.heading) g.heading.textContent = `${g.baseTitle} (${g.rows.length})`;
          g.rows.forEach((r) => {
            r.tr.hidden = false;
            r.markEls.forEach((m) => { m.el.textContent = m.orig; });
          });
          const btn = browseBtns.find((b) => b.getAttribute("data-qr-browse") === g.id);
          const expanded = btn && btn.getAttribute("aria-expanded") === "true";
          g.sec.hidden = !expanded;
        });
        return;
      }

      root.classList.add("alc-qr--searching");
      if (browseWrap) browseWrap.hidden = true;
      if (printQueryEl) {
        printQueryEl.textContent = `Search: ${q}`;
        printQueryEl.hidden = false;
      }

      if (s156Panel) {
        s156Panel.hidden = !matchesAll(tokens, s156Norm);
      }

      let totalMatches = 0;
      groupData.forEach((g) => {
        let count = 0;
        g.rows.forEach((r) => {
          const hit = matchesAll(tokens, r.norm, r.refNorm);
          r.tr.hidden = !hit;
          if (hit) {
            count++;
            r.markEls.forEach((m) => highlightCell(m.el, m.orig, tokens));
          } else {
            r.markEls.forEach((m) => { m.el.textContent = m.orig; });
          }
        });
        totalMatches += count;
        if (g.heading) g.heading.textContent = `${g.baseTitle} (${count})`;
        g.sec.hidden = count === 0;
      });

      if (statusRow && statusEl) {
        statusRow.hidden = false;
        if (totalMatches === 0) {
          statusEl.textContent = `Nothing found for ${q}. Try fewer words, or a number on its own, for example 28.`;
        } else {
          statusEl.textContent = `${totalMatches} ${totalMatches === 1 ? "rule" : "rules"} found for ${q}`;
        }
      }
    }

    browseBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-qr-browse");
        const sec = document.getElementById(targetId);
        if (!sec) return;
        const nextOpen = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(nextOpen));
        sec.hidden = !nextOpen;
        if (nextOpen) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    jumpLinks.forEach((lnk) => {
      lnk.addEventListener("click", () => {
        const targetId = lnk.getAttribute("data-qr-jump");
        const sec = document.getElementById(targetId);
        const btn = browseBtns.find((b) => b.getAttribute("data-qr-browse") === targetId);
        if (sec && sec.hidden && !input.value.trim()) {
          sec.hidden = false;
          if (btn) btn.setAttribute("aria-expanded", "true");
        }
      });
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", (e) => {
        e.preventDefault();
        input.value = "";
        applyQuery("", true);
        input.focus();
      });
    }

    let timer = null;
    if (input) {
      input.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => applyQuery(input.value, true), 150);
      });
    }

    // Print: when search is empty, show all 3 full tables and s.156 panel
    let hiddenBeforePrint = [];
    window.addEventListener("beforeprint", () => {
      if (input && input.value.trim()) return;
      hiddenBeforePrint = [];
      groupData.forEach((g) => {
        if (g.sec.hidden) {
          hiddenBeforePrint.push(g.sec);
          g.sec.hidden = false;
        }
      });
    });
    window.addEventListener("afterprint", () => {
      hiddenBeforePrint.forEach((sec) => { sec.hidden = true; });
      hiddenBeforePrint = [];
    });

    const params = new URLSearchParams(window.location.search);
    const initialQ = params.get("q") || "";
    if (input && initialQ) {
      input.value = initialQ;
      applyQuery(initialQ, false);
    }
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
    initSummaryPrint();
    initQuickReference();
  });
})();
