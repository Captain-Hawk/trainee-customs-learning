// Reads content/summaries.txt into { a: { topics: [ { heading, points: [ { text, ref } ] } ] }, ... }
const fs = require("fs");
const path = require("path");

function parseSummaries(file) {
  const src = fs.readFileSync(file || path.join(process.cwd(), "content/summaries.txt"), "utf8");
  const out = {};
  let chapter = null;
  let topic = null;
  src.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("//")) return;
    if (/^# [a-z]$/.test(line)) {
      chapter = { topics: [] };
      out[line.slice(2)] = chapter;
      topic = null;
    } else if (line.startsWith("## ")) {
      if (!chapter) throw new Error(`summaries.txt line ${i + 1}: topic before chapter`);
      topic = { heading: line.slice(3).trim(), points: [] };
      chapter.topics.push(topic);
    } else if (line.startsWith("- ")) {
      if (!topic) throw new Error(`summaries.txt line ${i + 1}: point before topic`);
      const cut = line.lastIndexOf(" | ");
      if (cut < 0) throw new Error(`summaries.txt line ${i + 1}: point has no " | " section reference`);
      topic.points.push({ text: line.slice(2, cut).trim(), ref: line.slice(cut + 3).trim(), line: i + 1 });
    } else {
      throw new Error(`summaries.txt line ${i + 1}: unrecognised line`);
    }
  });
  return out;
}

module.exports = function () {
  return parseSummaries();
};
module.exports.parseSummaries = parseSummaries;
