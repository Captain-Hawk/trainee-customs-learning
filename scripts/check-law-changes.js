const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const matter = require("gray-matter");

const ROOT = process.cwd();
const WATCH_PATH = path.join(ROOT, "sources/watch.json");
const UNITS_DIR = path.join(ROOT, "content/units");
const REPORT_PATH = path.join(ROOT, "law-watch-report.json");

function walkMarkdown(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkMarkdown(full));
    else if (entry.isFile() && entry.name.endsWith(".md")) results.push(full);
  }
  return results;
}

function setStatusUnderReview(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  // Update ONLY the status field inside YAML front matter; never touch law text or teaching text
  const updated = raw.replace(
    /^(---[\r\n][\s\S]*?^status:\s*)(?:draft|verified|under-review)([\t ]*[\r\n][\s\S]*?^---)/m,
    "$1under-review$2"
  );
  if (updated !== raw) {
    fs.writeFileSync(filePath, updated, "utf8");
    return true;
  }
  return false;
}

async function main() {
  if (!fs.existsSync(WATCH_PATH)) {
    console.log("No sources/watch.json found; nothing to check.");
    fs.writeFileSync(REPORT_PATH, JSON.stringify({ changes: [] }, null, 2));
    return;
  }

  const watchList = JSON.parse(fs.readFileSync(WATCH_PATH, "utf8"));
  if (!Array.isArray(watchList) || watchList.length === 0) {
    console.log("sources/watch.json is empty; nothing to check.");
    fs.writeFileSync(REPORT_PATH, JSON.stringify({ changes: [] }, null, 2));
    return;
  }

  const unitFiles = walkMarkdown(UNITS_DIR).map((file) => {
    const parsed = matter(fs.readFileSync(file, "utf8"));
    return { file, data: parsed.data || {} };
  });

  const changes = [];
  let watchModified = false;

  for (const entry of watchList) {
    if (!entry || !entry.url) continue;
    const res = await fetch(entry.url);
    if (!res.ok) {
      console.warn(`Warning: failed to fetch ${entry.url} (HTTP ${res.status})`);
      continue;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const newHash = crypto.createHash("sha256").update(buf).digest("hex");

    if (entry.sha256 && entry.sha256 !== newHash) {
      const explicitUnits = new Set(Array.isArray(entry.units) ? entry.units : []);
      const affectedUnits = [];

      for (const u of unitFiles) {
        const unitId = u.data.id;
        const citesUrl =
          Array.isArray(u.data.sources) &&
          u.data.sources.some((s) => s && s.url === entry.url);

        if (explicitUnits.has(unitId) || citesUrl) {
          affectedUnits.push(unitId);
          setStatusUnderReview(u.file);
        }
      }

      changes.push({
        name: entry.name || entry.url,
        url: entry.url,
        oldHash: entry.sha256,
        newHash,
        units: affectedUnits
      });

      entry.sha256 = newHash;
      watchModified = true;
    } else if (!entry.sha256) {
      // Initial baseline hash
      entry.sha256 = newHash;
      watchModified = true;
    }
  }

  if (watchModified) {
    fs.writeFileSync(WATCH_PATH, JSON.stringify(watchList, null, 2) + "\n", "utf8");
  }

  fs.writeFileSync(REPORT_PATH, JSON.stringify({ changes }, null, 2));
  console.log(`Law-change watch complete. Detected ${changes.length} change(s).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
