/* Shared search settings. Used by the browser (window.ALCSearchCore) and by scripts/verify-search.js (require). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ALCSearchCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var NUMBER_WORDS = {
    one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
    eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17",
    eighteen: "18", nineteen: "19", twenty: "20", thirty: "30"
  };
  ["twenty-one", "twenty-two", "twenty-three", "twenty-four", "twenty-five", "twenty-six", "twenty-seven", "twenty-eight", "twenty-nine"].forEach(function (w, i) {
    NUMBER_WORDS[w.replace("-", "")] = String(21 + i);
  });
  var STOP = {};
  "a an the of and or to in on at is are be for with by as it its this that what which who how can may do does any if from".split(" ").forEach(function (w) { STOP[w] = 1; });

  // Words that mean the same in this site's text. Each group works both ways.
  var SYNONYMS = [
    ["airport", "passenger", "traveller", "arrival hall"],
    ["seaport", "harbour", "port"],
    ["ship", "vessel"],
    ["aircraft", "plane"],
    ["car", "vehicle", "motor vehicle"],
    ["booze", "alcohol", "spirits"],
    ["cigarettes", "tobacco"],
    ["fine", "penalty"],
    ["seize", "seizure", "forfeit"],
    ["tax", "duty"],
    ["declare", "declaration"],
    ["red channel"],
    ["green channel"]
  ];

  // Turn text into search terms. "s.156", "section 156", "reg. 25A" give "s156" + "156" (or "reg25a" + "25a").
  function tokenize(text) {
    var s = String(text == null ? "" : text).toLowerCase().replace(/[“”‘’"']/g, "");
    s = s.replace(/\b(?:s\.|sec\.|section|sections|s)\s*(\d+[a-z]{0,2})\b/g, " s$1 $1 ");
    s = s.replace(/\b(?:reg\.|regulation|regulations|reg)\s*(\d+[a-z]{0,2})\b/g, " reg$1 $1 ");
    return s.split(/[^a-z0-9]+/).filter(Boolean);
  }
  function processTerm(term) {
    var t = String(term).toLowerCase();
    if (STOP[t]) return null;
    if (NUMBER_WORDS[t]) return NUMBER_WORDS[t];
    return t;
  }
  function hasDigit(t) { return /\d/.test(t); }

  var FIELDS = ["title", "heading", "refs", "text", "law"];
  var BOOST = { title: 6, heading: 3, refs: 5, text: 1.5, law: 0.4 };
  function miniOptions() {
    return {
      fields: FIELDS,
      storeFields: ["refs", "kind", "group", "title", "heading", "chapter", "url", "text", "law", "label"],
      tokenize: tokenize,
      processTerm: processTerm,
      searchOptions: { boost: BOOST }
    };
  }
  function searchOpts(extra) {
    var o = {
      boost: BOOST,
      prefix: function (t) { return !hasDigit(t); },
      fuzzy: function (t) { return t.length >= 5 && !hasDigit(t) ? 0.2 : false; }
    };
    for (var k in extra) o[k] = extra[k];
    return o;
  }

  var KIND_WEIGHT = { Unit: 1.4, "In short": 1.2, "Meaning": 1.0, Example: 0.9, Why: 0.9, Limits: 0.9, Recall: 0.8, Law: 0.6,
    Allowance: 1.6, "Quick reference": 1.2, Definition: 1.3, Convention: 1.3, Summary: 0.9 };

  function singular(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }
  // Which synonym groups are usable: pass the set of index terms. A typed word may be any member of a group;
  // it is only expanded into members the site's text actually uses.
  function usableSynonyms(vocab) {
    var out = [];
    SYNONYMS.forEach(function (g) {
      var present = g.filter(function (p) {
        return tokenize(p).every(function (w) { return vocab.has(w); });
      });
      if (g.length > 1 && present.length) out.push({ triggers: g, targets: present });
    });
    return out;
  }
  function wordVariants(word, synonyms) {
    var vs = [word];
    var sg = singular(word);
    if (sg !== word) vs.push(sg);
    (synonyms || []).forEach(function (g) {
      if (g.triggers.indexOf(word) !== -1 || g.triggers.indexOf(sg) !== -1) g.targets.forEach(function (p) { if (vs.indexOf(p) === -1) vs.push(p); });
    });
    return vs;
  }
  // Build a MiniSearch query: every typed word (with its variants) must match (AND) or any may match (OR).
  function buildQuery(text, mode, synonyms) {
    var words = tokenize(text).map(processTerm).filter(Boolean);
    if (!words.length) return null;
    var groups = words.map(function (w) {
      var vs = wordVariants(w, synonyms).map(function (v) {
        var parts = tokenize(v).map(processTerm).filter(Boolean);
        return parts.length > 1 ? { combineWith: "AND", queries: parts } : parts[0] || v;
      });
      return vs.length === 1 ? vs[0] : { combineWith: "OR", queries: vs };
    });
    return { combineWith: mode === "OR" ? "OR" : "AND", queries: groups };
  }
  function runSearch(ms, text, synonyms) {
    var q = buildQuery(text, "AND", synonyms);
    if (!q) return { results: [], fallback: false };
    var opts = searchOpts({});
    var res = ms.search(q, opts);
    var fallback = false;
    if (!res.length) {
      res = ms.search(buildQuery(text, "OR", synonyms), opts);
      fallback = res.length > 0;
    }
    var phrase = tokenize(text).join(" ");
    res.forEach(function (r) {
      var w = KIND_WEIGHT[r.kind] || 1;
      var hay = tokenize((r.title || "") + " " + (r.heading || "") + " " + (r.text || "")).join(" ");
      if (phrase && hay.indexOf(phrase) !== -1) w *= 1.5;
      r.score = r.score * w;
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return { results: res, fallback: fallback };
  }
  return { tokenize: tokenize, processTerm: processTerm, miniOptions: miniOptions, searchOpts: searchOpts,
    usableSynonyms: usableSynonyms, buildQuery: buildQuery, runSearch: runSearch, SYNONYMS: SYNONYMS, STOP: STOP };
});
