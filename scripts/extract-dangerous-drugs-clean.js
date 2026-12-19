// Cleans pdftotext output of the Dangerous Drugs Act PDF (the pdf.js extractor garbles spacing in this copy).
// Usage: pdftotext sources/pdf/DangerousDrugsAct2000.pdf tmp.txt && node scripts/extract-dangerous-drugs-clean.js tmp.txt
const fs = require("fs");
let t = fs.readFileSync(process.argv[2], "utf8").replace(/\f/g, "\n").replace(/\r/g, "");
t = t.replace(/^D2 [–\-‒—�] ?\d+\s*(\[Issue \d+\])?\s*$/gm, "")
     .replace(/^\[Issue \d+\]\s*D2 [–\-�] ?\d+\s*$/gm, "")
     .replace(/^\s*Dangerous Drugs Act\s*$/gm, "")
     .replace(/^\s*R\s?evised Laws of Mauritius\s*$/gm, "")
     .replace(/([a-z])-\n([a-z])/g, "$1$2")
     .replace(/\uFFFD/g,"\u2013").replace(/^\[Issue \d+\]\s*$/gm,"").replace(/^continued on page.*$/gmi,"").replace(/--/g, "\u2014").replace(/^"possessions"\u2014$/gm, "\"possessions\" \u2014").replace(/\n{3,}/g, "\n\n");
fs.writeFileSync("sources/text/dangerous-drugs-act.txt", t.trim() + "\n", "utf8");
console.log("written", t.length);
