// Cleans pdftotext output of the consolidated Dangerous Drugs Act (Laws of Mauritius, Attorney General's Office).
// Usage: pdftotext sources/pdf/DangerousDrugsAct2000-consolidated-2025.pdf tmp.txt && node scripts/extract-dangerous-drugs-clean.js tmp.txt
// Removes the portal stamp on every page (Signed by / Location / Contact Info / page number / print date).
const fs = require("fs");
let t = fs.readFileSync(process.argv[2], "utf8").replace(/\f/g, "\n").replace(/\r/g, "");
t = t.replace(/^Signed by: Attorney-General's Office\s*$/gm, "")
     .replace(/^Location: Port-Louis, Mauritius\s*$/gm, "")
     .replace(/^Contact Info: .*$/gm, "")
     .replace(/ ?Signed by: Attorney-General.s Office\s*Location: Port-Louis, Mauritius\s*Contact Info: \(230\) 203-4740\s*Date:\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d ?/g, "\n")
     .replace(/^Date:\d\d\/\d\d\/\d{4} \d\d:\d\d:\d\d\s*$/gm, "")
     .replace(/^\d{1,3}\s*$/gm, "")
     .replace(/\uFFFD/g, "\u2013").replace(/--/g, "\u2014")
     .replace(/\n{3,}/g, "\n\n");
fs.writeFileSync("sources/text/dangerous-drugs-act.txt", t.trim() + "\n", "utf8");
console.log("written", t.length);
