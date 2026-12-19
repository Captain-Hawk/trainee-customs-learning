// Status of every watched source, read from sources/watch.json (the weekly "Update the law" run keeps it current).
const fs = require("fs");
const path = require("path");
module.exports = function () {
  const watch = JSON.parse(fs.readFileSync(path.join(__dirname, "../../sources/watch.json"), "utf8"));
  const rows = watch.map((e) => {
    let status = "Up to date";
    if (!e.url) status = "Could not check: no web address recorded";
    else if (e.latest_sha256 && e.latest_sha256 !== e.sha256) status = "Changed, under review";
    else if (!e.last_checked) status = "Not yet checked";
    return { name: e.name, url: e.url || "", copyDate: e.copy_date || "", lastChecked: e.last_checked || "", status, changed: status.startsWith("Changed") };
  });
  const dates = rows.map((r) => r.lastChecked).filter(Boolean).sort();
  return { rows, lastChecked: dates.length ? dates[dates.length - 1] : "not yet", changedCount: rows.filter((r) => r.changed).length, noUrlCount: rows.filter((r) => !r.url).length };
};
