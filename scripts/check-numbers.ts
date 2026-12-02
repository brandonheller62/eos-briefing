// Prints every checked figure next to its source value. Runs after `npm run build`, or alone with `npm run check`.
//   match     site value equals the spreadsheet / source value
//   MISMATCH  they differ: fix before submitting
//   manual    hand-entered from a press release or web page: verify by eye against the source
//   computed  calculated from prices / filings; no spreadsheet cell to compare against yet
//   missing   the source file is not in data/ yet
import fs from "node:fs";
import path from "node:path";

type Check = { section: string; figure: string; site: number | string; source: number | string | null; sourceRef: string; status: string };
const checks: Check[] = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "src", "data", "checks.json"), "utf8"));

const fmt = (v: number | string | null) =>
  v == null ? "-" : typeof v === "number" ? (Number.isInteger(v) ? String(v) : Math.abs(v) < 10 ? v.toFixed(6) : v.toFixed(4)) : v;

const rows = checks.map((c) => [c.section, c.figure, fmt(c.site), fmt(c.source), c.status, c.sourceRef]);
const head = ["Sec", "Figure", "Site", "Source", "Status", "Source reference"];
const w = head.map((h, k) => Math.min(k === 5 ? 70 : 48, Math.max(h.length, ...rows.map((r) => String(r[k]).length))));
const line = (r: string[]) => r.map((x, k) => String(x).slice(0, w[k]).padEnd(w[k])).join("  ");
console.log("\n" + line(head) + "\n" + w.map((n) => "-".repeat(n)).join("  "));
for (const r of rows) console.log(line(r as string[]));
const count = (s: string) => checks.filter((c) => c.status === s).length;
console.log(`\n${count("match")} match · ${count("MISMATCH")} MISMATCH · ${count("manual")} manual · ${count("computed")} computed · ${count("missing")} missing\n`);
if (count("MISMATCH")) process.exitCode = 1;
