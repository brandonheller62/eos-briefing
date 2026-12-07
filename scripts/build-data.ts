// Build-time data step. Reads every source file in data/ and writes src/data/*.json.
// No number shown on the site is typed into a component: they all come through here.
// Run: npm run data   (also runs automatically before `npm run build` and `npm run dev`)

import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { reverseDcf, solveImpliedGrowth, type ReverseDcfInputs } from "../src/lib/dcf";
import { jpmDcf, type JpmInputs, type JpmModel, type JpmScenario } from "../src/lib/jpmDcf";
import { riskStats, dailyReturns, correlation, stdev, covariance, mean, TRADING_DAYS } from "../src/lib/stats";

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data");
const OUT = path.join(ROOT, "src", "data");
fs.mkdirSync(OUT, { recursive: true });

const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(DATA, p), "utf8"));
const write = (name: string, obj: unknown) =>
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj, null, 2) + "\n");

type Check = {
  section: string;
  figure: string;
  site: number | string;
  source: number | string | null;
  sourceRef: string;
  tolerance?: number;
  status: "match" | "MISMATCH" | "manual" | "missing" | "computed";
};
const checks: Check[] = [];
function check(c: Omit<Check, "status"> & { status?: Check["status"] }) {
  let status = c.status;
  if (!status) {
    if (c.source === null) status = "missing";
    else if (typeof c.site === "number" && typeof c.source === "number")
      status = Math.abs(c.site - c.source) <= (c.tolerance ?? 1e-9) ? "match" : "MISMATCH";
    else status = String(c.site) === String(c.source) ? "match" : "MISMATCH";
  }
  checks.push({ ...c, status });
}

// ---------------------------------------------------------------- prices + risk
// Displayed numbers: Nasdaq daily closes (same free API as market-monitor), Sep 4 -> latest settled close.
// Verification: the same math run on PLTR_EOS_Stats.xlsx (Prices tab, ends Nov 27) must reproduce every
// Stats and Correlation cell, which proves the site's formulas equal the spreadsheet's.
const PURCHASE = "2026-09-04";
const WORKBOOK_END = "2026-11-27";
const PICK = "JPM";
const CANDIDATES = ["JPM", "BAC", "WFC", "C"]; // banks tested for Part 2 step 2
const STATS_FILE = "PLTR_EOS_Stats.xlsx";
let END = WORKBOOK_END; // replaced by the latest Nasdaq close

const part1 = readJson("manual/part1_reported.json");
const holdingsFile = readJson("manual/portfolio_weights.json");
const holdings: string[] = holdingsFile.holdings;

// Filled by buildPricesAndRisk(), used by the later steps (portfolio).
let series: Record<string, number[]> = {};
let rets: Record<string, number[]> = {};
let workbookPltrClose = 0;
const statsClassEW: { vol: number; beta: number } | null = null; // checked inside buildPricesAndRisk instead

function yahoo(t: string): Record<string, number> {
  const j = JSON.parse(fs.readFileSync(path.join(DATA, "raw", `yahoo_${t}.json`), "utf8")).chart.result[0];
  const out: Record<string, number> = {};
  j.timestamp.forEach((ts: number, k: number) => {
    const c = j.indicators.quote[0].close[k];
    if (c != null) out[new Date(ts * 1000).toISOString().slice(0, 10)] = Math.round(c * 100) / 100;
  });
  return out;
}

/** data/raw/nasdaq_{T}.json, from https://api.nasdaq.com/api/quote/{T}/historical (see scripts/pull-nasdaq.sh). */
function nasdaq(t: string): Record<string, number> {
  const rows = JSON.parse(fs.readFileSync(path.join(DATA, "raw", `nasdaq_${t}.json`), "utf8")).data.tradesTable.rows as { date: string; close: string }[];
  const out: Record<string, number> = {};
  for (const r of rows) {
    const [m, d, y] = r.date.split("/");
    out[`${y}-${m}-${d}`] = Number(r.close.replace(/[$,]/g, ""));
  }
  return out;
}

/** Cached value of a cell: a plain number, or the saved result of a formula. */
function val(v: unknown): unknown {
  return v && typeof v === "object" && "result" in (v as object) ? (v as { result: unknown }).result : v;
}

type Book = Record<string, Record<string, number>>; // ticker -> date -> close

function analyze(book: Book, tickers: string[], end: string, rf: number) {
  const all = Object.keys(book.SPY).sort();
  const dates = all.filter((d) => d >= PURCHASE && d <= end);
  const s: Record<string, number[]> = Object.fromEntries(tickers.map((t) => [t, dates.map((d) => {
    const v = book[t][d];
    if (v == null) throw new Error(`No price for ${t} on ${d}`);
    return v;
  })]));
  const r = Object.fromEntries(tickers.map((t) => [t, dailyReturns(s[t])]));
  const stats = Object.fromEntries(tickers.map((t) => [t, riskStats(s[t], s.SPY, dates, rf)]));
  const spyRet = stats.SPY.totalReturn;
  const attribution = {
    market: stats.PLTR.beta * spyRet,
    sector: stats.IGV.totalReturn - spyRet,
    company: stats.PLTR.totalReturn - stats.PLTR.beta * spyRet - (stats.IGV.totalReturn - spyRet),
  };
  return { dates, series: s, rets: r, stats, attribution };
}

async function buildPricesAndRisk() {
  const wb = await readWorkbook(STATS_FILE);
  const pws = wb.getWorksheet("Prices");
  const sws = wb.getWorksheet("Stats");
  const cws = wb.getWorksheet("Correlation");
  if (!pws || !sws || !cws) throw new Error(`${STATS_FILE}: expected tabs Prices, Stats, Correlation`);

  // ---- workbook prices (for verification)
  const header: string[] = [];
  for (let c = 2; c <= pws.columnCount; c++) {
    const h = val(pws.getCell(1, c).value);
    if (typeof h === "string" && h) header.push(h);
  }
  const wbBook: Book = Object.fromEntries(header.map((t) => [t, {}]));
  pws.eachRow((row, r) => {
    if (r === 1) return;
    const a = val(row.getCell(1).value);
    if (!(a instanceof Date)) return;
    const d = a.toISOString().slice(0, 10);
    header.forEach((t, k) => {
      const v = val(row.getCell(k + 2).value);
      if (typeof v === "number") wbBook[t][d] = v;
    });
  });
  wbBook[PICK] = yahoo(PICK);

  // ---- Nasdaq prices (displayed)
  const tickers = [...header, PICK];
  const nq: Book = Object.fromEntries(tickers.map((t) => [t, nasdaq(t)]));
  END = Object.keys(nq.SPY).sort().at(-1)!;

  // Cross-check every overlapping close.
  let disagreements = 0, overlap = 0, maxDiff = 0;
  const diffs: string[] = [];
  for (const t of header) for (const [d, v] of Object.entries(wbBook[t])) {
    if (nq[t][d] == null) continue;
    overlap++;
    const diff = Math.abs(v - nq[t][d]);
    if (diff > 0.005) { disagreements++; maxDiff = Math.max(maxDiff, diff); diffs.push(`${t} ${d}`); }
  }

  const rf = cellNum(sws, "B4");
  const yahooBeta = cellNum(sws, "B36");
  check({ section: "4", figure: "Risk-free rate (Stats B4)", site: rf, source: part1.riskFree.value, sourceRef: `${STATS_FILE} Stats!B4 vs Part 1` });
  check({ section: "9", figure: "Yahoo beta (Stats B36)", site: yahooBeta, source: part1.yahooBeta.PLTR, sourceRef: `${STATS_FILE} Stats!B36 vs Part 1` });

  // ================= Verification run: workbook prices, Sep 4 - Nov 27 =================
  const V = analyze(wbBook, tickers, WORKBOOK_END, rf);
  workbookPltrClose = V.series.PLTR.at(-1)!;
  const cols: [string, string, (t: string) => number][] = [
    ["B", "return", (t) => V.stats[t].totalReturn],
    ["C", "volatility", (t) => V.stats[t].vol],
    ["D", "beta", (t) => V.stats[t].beta],
    ["E", "corr with PLTR", (t) => correlation(V.rets[t], V.rets.PLTR)],
    ["F", "corr with SPY", (t) => correlation(V.rets[t], V.rets.SPY)],
    ["G", "Sharpe", (t) => V.stats[t].sharpe],
    ["H", "max drawdown", (t) => V.stats[t].mdd],
  ];
  const tag = "(Nov 27 check run)";
  for (let r = 8; r <= 25; r++) {
    const t = val(sws.getCell(`A${r}`).value);
    if (typeof t !== "string" || !V.series[t]) continue;
    for (const [col, label, f] of cols)
      check({ section: "4", figure: `${t} ${label} ${tag}`, site: f(t), source: cellNum(sws, `${col}${r}`), sourceRef: `${STATS_FILE} Stats!${col}${r}`, tolerance: 1e-9 });
    check({ section: "4", figure: `${t} trading days ${tag}`, site: V.stats[t].nReturns, source: cellNum(sws, `I${r}`), sourceRef: `${STATS_FILE} Stats!I${r}` });
  }
  const ew = (R: Record<string, number[]>) => {
    const n = R.SPY.length;
    const p = Array.from({ length: n }, (_, k) => holdings.reduce((s, t) => s + R[t][k] / holdings.length, 0));
    return { vol: stdev(p) * Math.sqrt(TRADING_DAYS), beta: covariance(p, R.SPY) / covariance(R.SPY, R.SPY) };
  };
  const vEw = ew(V.rets);
  check({ section: "8", figure: `Class EW portfolio volatility ${tag}`, site: vEw.vol, source: cellNum(sws, "C26"), sourceRef: `${STATS_FILE} Stats!C26`, tolerance: 1e-9 });
  check({ section: "8", figure: `Class EW portfolio beta ${tag}`, site: vEw.beta, source: cellNum(sws, "D26"), sourceRef: `${STATS_FILE} Stats!D26`, tolerance: 1e-9 });
  check({ section: "4", figure: `Attribution: market ${tag}`, site: V.attribution.market, source: cellNum(sws, "B30"), sourceRef: `${STATS_FILE} Stats!B30`, tolerance: 1e-9 });
  check({ section: "4", figure: `Attribution: sector ${tag}`, site: V.attribution.sector, source: cellNum(sws, "B31"), sourceRef: `${STATS_FILE} Stats!B31`, tolerance: 1e-9 });
  check({ section: "4", figure: `Attribution: company ${tag}`, site: V.attribution.company, source: cellNum(sws, "B32"), sourceRef: `${STATS_FILE} Stats!B32`, tolerance: 1e-9 });
  const cHead: string[] = [];
  for (let c = 2; c <= cws.columnCount; c++) {
    const h = val(cws.getCell(2, c).value);
    if (typeof h === "string") cHead.push(h);
  }
  let worst = 0, cells = 0;
  cHead.forEach((a, i) => cHead.forEach((b, j) => {
    worst = Math.max(worst, Math.abs(cellNum(cws, `${String.fromCharCode(66 + j)}${3 + i}`) - correlation(V.rets[a], V.rets[b])));
    cells++;
  }));
  check({ section: "4", figure: `Correlation (${cells} cells), largest gap ${tag}`, site: worst, source: 0, sourceRef: `${STATS_FILE} Correlation!B3:Q18`, tolerance: 1e-9 });
  check({ section: "1/3", figure: "PLTR purchase price (Sep 4)", site: V.series.PLTR[0], source: part1.pltr.purchase, sourceRef: "Part 1 write-up; workbook Prices tab" });
  check({ section: "4", figure: "PLTR Nov 27 close (Part 1 'current')", site: workbookPltrClose, source: part1.pltr.current, sourceRef: "Part 1 write-up; workbook Prices tab" });

  // ================= Displayed run: Nasdaq prices, Sep 4 - latest close =================
  const D = analyze(nq, tickers, END, rf);
  series = D.series;
  rets = D.rets;
  // Part 2 step 2: other banks considered before picking JPM (same dates as the displayed run).
  for (const t of CANDIDATES.filter((c) => c !== PICK)) {
    const book = nasdaq(t);
    rets[t] = dailyReturns(D.dates.map((d) => { const v = book[d]; if (v == null) throw new Error(`No price for ${t} on ${d}`); return v; }));
  }
  check({ section: "1/3", figure: "PLTR purchase price, Nasdaq vs workbook", site: D.series.PLTR[0], source: V.series.PLTR[0], sourceRef: "data/raw/nasdaq_PLTR.json vs workbook" });
  check({ section: "3", figure: `PLTR latest close (${END})`, site: D.series.PLTR.at(-1)!, source: D.series.PLTR.at(-1)!, sourceRef: "Nasdaq historical API", status: "manual" });
  for (const t of ["PLTR", PICK, "SPY"]) {
    const x = D.stats[t];
    for (const [k, v] of [["return", x.totalReturn], ["volatility", x.vol], ["beta", x.beta], ["Sharpe", x.sharpe], ["max drawdown", x.mdd]] as const)
      check({ section: "4", figure: `${t} ${k} (to ${END})`, site: v, source: "-", sourceRef: "computed from Nasdaq closes with the formulas verified above", status: "computed" });
  }

  const corrTickers = [...holdings, PICK, "SPY"];
  const corr = corrTickers.map((a) => corrTickers.map((b) => correlation(D.rets[a], D.rets[b])));
  const SRC_PRICES = `Nasdaq daily closes (api.nasdaq.com historical quotes), not dividend-adjusted.`;
  write("prices.json", {
    purchaseDate: PURCHASE, asOf: END, pick: PICK, source: SRC_PRICES, file: STATS_FILE, workbookEnd: WORKBOOK_END,
    dates: D.dates, series: D.series,
    workbookVsNasdaq: { overlap, disagreements, maxDiff: Math.round(maxDiff * 100) / 100, diffs },
    workbookPltrClose,
  });
  write("risk.json", {
    window: { start: PURCHASE, end: END, nReturns: D.stats.PLTR.nReturns },
    riskFree: { ...part1.riskFree, value: rf, cell: `${STATS_FILE} Stats!B4` },
    yahooBeta: { ...part1.yahooBeta, PLTR: yahooBeta, cell: `${STATS_FILE} Stats!B36` },
    stats: D.stats,
    correlation: { tickers: corrTickers, matrix: corr },
    attribution: D.attribution,
    source: SRC_PRICES,
    verified: { end: WORKBOOK_END, file: STATS_FILE, pltrReturn: V.stats.PLTR.totalReturn, spyReturn: V.stats.SPY.totalReturn, pltrBeta: V.stats.PLTR.beta },
  });
}

// ---------------------------------------------------------------- reverse DCF (Excel)
async function readWorkbook(file: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path.join(DATA, file));
  return wb;
}
function cellNum(ws: ExcelJS.Worksheet, addr: string): number {
  const v = ws.getCell(addr).value as unknown;
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "result" in (v as object)) return Number((v as { result: unknown }).result);
  throw new Error(`Cell ${addr} is not a number: ${JSON.stringify(v)}`);
}
function cellText(ws: ExcelJS.Worksheet, addr: string): string {
  const v = ws.getCell(addr).value;
  return v == null ? "" : String(v);
}

async function buildDcf() {
  const wb = await readWorkbook("PLTR_Reverse_DCF.xlsx");
  const ws = wb.getWorksheet("Reverse DCF");
  if (!ws) throw new Error("Sheet 'Reverse DCF' not found");
  const map: Record<keyof Omit<ReverseDcfInputs, "discountRate">, string> = {
    price: "C4", baseRevenue: "C5", opMargin: "C6", taxRate: "C7", reinvestment: "C8",
    riskFree: "C9", beta: "C10", erp: "C11", terminalGrowth: "C12", cash: "C13",
    debt: "C14", shares: "C15", growth: "C17",
  };
  const inputs = Object.fromEntries(Object.entries(map).map(([k, a]) => [k, cellNum(ws, a)])) as ReverseDcfInputs;
  const notes = Object.fromEntries(Object.entries(map).map(([k, a]) => [k, { cell: a, label: cellText(ws, a.replace("C", "A")), note: cellText(ws, a.replace("C", "D")) }]));
  const excel = {
    discountRate: cellNum(ws, "C18"), sumPv: cellNum(ws, "C27"), terminalValue: cellNum(ws, "C28"),
    pvTerminal: cellNum(ws, "C29"), ev: cellNum(ws, "C30"), equity: cellNum(ws, "C32"),
    perShare: cellNum(ws, "C33"), tvShare: cellNum(ws, "C35"), gap: cellNum(ws, "C36"), year10Revenue: cellNum(ws, "C37"),
  };
  // C5's note in the workbook still says "CONFIRM". Confirmed Dec 7, 2026 against the 8-K exhibit 99.1.
  if (notes.baseRevenue.note.includes("CONFIRM")) {
    notes.baseRevenue.note = "FY2026 revenue guidance of $8.530–8.534B (low end used), Outlook section, Palantir Q3 2026 press release (SEC 8-K exhibit 99.1, Nov 2, 2026)";
    check({ section: "6", figure: "PLTR base revenue = FY2026 guidance low end ($M)", site: inputs.baseRevenue, source: 8530, sourceRef: "Palantir 8-K Nov 2, 2026, ex. 99.1 Outlook: $8.530-8.534B" });
  }
  const site = reverseDcf(inputs);
  const plus1 = reverseDcf({ ...inputs, discountRate: site.discountRate + 0.01 });
  const implied = solveImpliedGrowth(inputs);

  const f = "PLTR_Reverse_DCF.xlsx";
  check({ section: "6/9", figure: "Reverse DCF value per share", site: site.perShare, source: excel.perShare, sourceRef: `${f} C33`, tolerance: 1e-6 });
  check({ section: "6", figure: "Discount rate", site: site.discountRate, source: excel.discountRate, sourceRef: `${f} C18`, tolerance: 1e-12 });
  check({ section: "6", figure: "Enterprise value ($M)", site: site.ev, source: excel.ev, sourceRef: `${f} C30`, tolerance: 1e-6 });
  check({ section: "6", figure: "PV of terminal value ($M)", site: site.pvTerminal, source: excel.pvTerminal, sourceRef: `${f} C29`, tolerance: 1e-6 });
  check({ section: "6", figure: "Terminal value share of EV", site: site.tvShare, source: excel.tvShare, sourceRef: `${f} C35`, tolerance: 1e-12 });
  check({ section: "6", figure: "Implied growth (C17, as saved)", site: inputs.growth, source: part1.reverseDcfImpliedGrowth, sourceRef: `${f} C17 vs Part 1 '~58%'`, tolerance: 0.005 });
  check({ section: "6", figure: "Price in DCF (C4)", site: inputs.price, source: workbookPltrClose, sourceRef: `${f} C4 vs Stats Prices tab Nov 27` });

  check({ section: "7", figure: "PLTR value/share at discount rate +1pt", site: plus1.perShare, source: "-", sourceRef: `${f} formulas with C18 + 0.01 (recalc in Excel to confirm)`, status: "computed" });
  write("dcf.json", {
    file: f,
    sheet: "Reverse DCF",
    inputs,
    notes,
    excel,
    site: { perShare: site.perShare, discountRate: site.discountRate, ev: site.ev, years: site.years },
    exactGoalSeekGrowth: implied,
    ratesUp1: { discountRate: plus1.discountRate, perShare: plus1.perShare, change: plus1.perShare / site.perShare - 1 },
  });
}

// ---------------------------------------------------------------- JPM (SEC EDGAR XBRL)
function buildJpm() {
  const facts = JSON.parse(fs.readFileSync(path.join(DATA, "raw", "sec_JPM_companyfacts.json"), "utf8")).facts["us-gaap"];
  type Fact = { start?: string; end: string; val: number; form: string; fp: string; accn: string; filed: string };
  const annual = (tag: string) => {
    const by: Record<string, Fact> = {};
    for (const x of facts[tag].units.USD as Fact[]) {
      if (x.form === "10-K" && x.fp === "FY" && x.start?.endsWith("-01-01") && x.end.endsWith("-12-31")) {
        if (!by[x.end] || x.filed > by[x.end].filed) by[x.end] = x; // latest filing wins (restatements)
      }
    }
    return by;
  };
  const ytd = (tag: string) =>
    (facts[tag].units.USD as Fact[]).find((x) => x.form === "10-Q" && x.start === "2026-01-01" && x.end === "2026-09-30") ?? null;
  const tags = {
    revenue: "RevenuesNetOfInterestExpense",
    netIncome: "NetIncomeLoss",
    pretax: "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
    operatingCashFlow: "NetCashProvidedByUsedInOperatingActivities",
    interestExpenseTotal: "InterestExpenseOperating",
    interestExpenseLongTermDebt: "InterestExpenseLongTermDebt",
  };
  const years = ["2023", "2024", "2025"];
  const rows = years.map((y) => {
    const o: Record<string, number | string> = { year: y };
    for (const [k, tag] of Object.entries(tags)) {
      const f = annual(tag)[`${y}-12-31`];
      o[k] = f.val / 1e6; // $ millions
      if (k === "revenue") { o.accn = f.accn; o.filed = f.filed; }
    }
    o.netMargin = (o.netIncome as number) / (o.revenue as number);
    o.coverageLtd = ((o.pretax as number) + (o.interestExpenseLongTermDebt as number)) / (o.interestExpenseLongTermDebt as number);
    o.coverageTotal = ((o.pretax as number) + (o.interestExpenseTotal as number)) / (o.interestExpenseTotal as number);
    return o;
  });
  for (const r of rows) {
    check({ section: "7", figure: `JPM FY${r.year} interest coverage (LTD)`, site: r.coverageLtd as number, source: "-", sourceRef: "computed from SEC XBRL pretax + InterestExpenseLongTermDebt", status: "computed" });
  }
  const q = {
    revenue: ytd(tags.revenue)!.val / 1e6,
    netIncome: ytd(tags.netIncome)!.val / 1e6,
    operatingCashFlow: ytd(tags.operatingCashFlow)!.val / 1e6,
    filed: ytd(tags.revenue)!.filed,
    accn: ytd(tags.revenue)!.accn,
  };
  for (const r of rows) {
    check({ section: "5", figure: `JPM FY${r.year} revenue, net of interest exp ($M)`, site: r.revenue as number, source: r.revenue as number, sourceRef: `SEC 10-K XBRL ${tags.revenue}, accn ${r.accn}`, status: "manual" });
    check({ section: "5", figure: `JPM FY${r.year} net income ($M)`, site: r.netIncome as number, source: r.netIncome as number, sourceRef: `SEC 10-K XBRL ${tags.netIncome}`, status: "manual" });
  }
  // Part 2 step 3: where revenue comes from, costs, returns, funding.
  const flow = (tag: string, start: string, end: string, form: string) => {
    const xs = (facts[tag].units.USD as Fact[]).filter((x) => x.form === form && x.start === start && x.end === end);
    if (!xs.length) throw new Error(`SEC ${tag} ${start}..${end} missing`);
    return xs.sort((a, b) => (a.filed < b.filed ? 1 : -1))[0].val / 1e6;
  };
  const inst = (tag: string, end: string) => {
    const xs = (facts[tag].units.USD as Fact[]).filter((x) => !x.start && x.end === end && (x.form === "10-Q" || x.form === "10-K"));
    if (!xs.length) throw new Error(`SEC ${tag} @${end} missing`);
    return xs.sort((a, b) => (a.filed < b.filed ? 1 : -1))[0].val / 1e6;
  };
  const FT = {
    nii: "InterestIncomeExpenseNet", fees: "NoninterestIncome", expense: "NoninterestExpense",
    comp: "LaborAndRelatedExpense", provision: "ProvisionForLoanLeaseAndOtherLosses",
    buybacks: "PaymentsForRepurchaseOfCommonStock", dividends: "PaymentsOfDividends",
  };
  const period = (start: string, end: string, form: string) => Object.fromEntries(Object.entries(FT).map(([k, t]) => [k, flow(t, start, end, form)])) as Record<keyof typeof FT, number>;
  const fy25 = { ...period("2025-01-01", "2025-12-31", "10-K"), revenue: rows[2].revenue as number, pretax: rows[2].pretax as number, netIncome: rows[2].netIncome as number };
  const ytd25 = { ...period("2025-01-01", "2025-09-30", "10-Q"), revenue: flow(tags.revenue, "2025-01-01", "2025-09-30", "10-Q"), netIncome: flow(tags.netIncome, "2025-01-01", "2025-09-30", "10-Q") };
  const ytd26 = { ...period("2026-01-01", "2026-09-30", "10-Q"), revenue: q.revenue, netIncome: q.netIncome };
  const bs = (end: string) => ({
    assets: inst("Assets", end), deposits: inst("Deposits", end), shortDebt: inst("ShortTermBorrowings", end),
    longDebt: inst("LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities", end), equity: inst("StockholdersEquity", end),
  });
  const bs25 = bs("2025-12-31"), bs26 = bs("2026-09-30"), bs24 = bs("2024-12-31");
  // Operating leverage on FY2025: revenue +10% with costs fixed, and with costs +5%.
  const lev = (costGrowth: number) => {
    const p = fy25.revenue * 1.1 - fy25.expense * (1 + costGrowth) - fy25.provision;
    return p / fy25.pretax - 1;
  };
  const fundamentals = {
    tags: FT, fy2025: fy25, ytd2025: ytd25, ytd2026: ytd26, balance: { "2024-12-31": bs24, "2025-12-31": bs25, "2026-09-30": bs26 },
    leverage: { costsFlat: lev(0), costsUp5: lev(0.05) },
    roe2025: fy25.netIncome / ((bs24.equity + bs25.equity) / 2),
    roe2026Annualized: (ytd26.netIncome / 0.75) / ((bs25.equity + bs26.equity) / 2),
    payout2025: (fy25.buybacks + fy25.dividends) / fy25.netIncome,
  };
  check({ section: "5", figure: "JPM FY2025 NII + noninterest income = revenue", site: fy25.nii + fy25.fees, source: fy25.revenue, sourceRef: "SEC XBRL InterestIncomeExpenseNet + NoninterestIncome vs RevenuesNetOfInterestExpense", tolerance: 1 });
  check({ section: "5", figure: "JPM FY2025 revenue - expense - provision = pretax", site: fy25.revenue - fy25.expense - fy25.provision, source: fy25.pretax, sourceRef: "SEC XBRL", tolerance: 1 });
  check({ section: "5", figure: "JPM ROE FY2025", site: fundamentals.roe2025, source: "-", sourceRef: "NetIncomeLoss / avg StockholdersEquity", status: "computed" });
  write("jpm.json", {
    fundamentals,
    source: "SEC EDGAR XBRL company facts (JPMorgan Chase & Co., CIK 0000019617): 10-K FY2023-FY2025 and 10-Q for 9 months to Sep 30, 2026",
    retrieved: "2026-12-02",
    tags,
    annual: rows,
    ytd2026: q,
  });
}

// ---------------------------------------------------------------- portfolio
function buildPortfolio() {
  const w0: Record<string, number> = holdingsFile.weights ?? Object.fromEntries(holdings.map((t) => [t, 1 / holdings.length]));
  const sell: Record<string, number> = { ...w0, [PICK]: w0.PLTR };
  delete sell.PLTR;
  const keepN = holdings.length + 1;
  const keep: Record<string, number> = Object.fromEntries([...holdings, PICK].map((t) => [t, 1 / keepN]));
  const port = (w: Record<string, number>) => {
    // Daily-rebalanced portfolio return = sum of weight x stock return each day.
    const n = rets.SPY.length;
    const r = Array.from({ length: n }, (_, k) => Object.entries(w).reduce((s, [t, wt]) => s + wt * rets[t][k], 0));
    return {
      weights: w,
      vol: stdev(r) * Math.sqrt(TRADING_DAYS),
      beta: covariance(r, rets.SPY) / covariance(rets.SPY, rets.SPY),
      annReturn: mean(r) * TRADING_DAYS,
    };
  };
  const sc = { before: port(w0), sell: port(sell), keep: port(keep) };
  if (statsClassEW) {
    check({ section: "8", figure: "Class EW portfolio volatility", site: sc.before.vol, source: statsClassEW.vol, sourceRef: `${STATS_FILE} Stats!C26`, tolerance: 1e-9 });
    check({ section: "8", figure: "Class EW portfolio beta", site: sc.before.beta, source: statsClassEW.beta, sourceRef: `${STATS_FILE} Stats!D26`, tolerance: 1e-9 });
  }
  for (const [k, v] of Object.entries(sc)) {
    if (k === "before") continue;
    check({ section: "8", figure: `Portfolio ${k}: volatility`, site: v.vol, source: "-", sourceRef: "computed; equal weights", status: "computed" });
    check({ section: "8", figure: `Portfolio ${k}: beta`, site: v.beta, source: "-", sourceRef: "computed; equal weights", status: "computed" });
  }
  const before = port(w0);
  const candidates = CANDIDATES.map((t) => {
    const wAdd: Record<string, number> = Object.fromEntries([...holdings, t].map((x) => [x, 1 / keepN]));
    const p = port(wAdd);
    const others = holdings.map((h) => correlation(rets[t], rets[h]));
    return {
      ticker: t,
      avgCorrHoldings: others.reduce((a, b) => a + b, 0) / others.length,
      corrPltr: correlation(rets[t], rets.PLTR),
      corrSpy: correlation(rets[t], rets.SPY),
      vol: p.vol, beta: p.beta,
      volChange: p.vol - before.vol, betaChange: p.beta - before.beta,
    };
  });
  for (const c of candidates) check({ section: "8", figure: `Candidate ${c.ticker}: portfolio vol after adding`, site: c.vol, source: "-", sourceRef: "computed; equal weights", status: "computed" });
  write("portfolio.json", {
    candidates,
    assumption: holdingsFile.weights ? "Class weights from data/manual/portfolio_weights.json" : holdingsFile.ASSUMPTION,
    window: { start: PURCHASE, end: END },
    scenarios: {
      before: { label: "Before: class portfolio today", ...port(w0) },
      sell: { label: `After: sell PLTR, buy ${PICK} (same weight)`, ...port(sell) },
      keep: { label: `After: keep PLTR, add ${PICK} (all equal)`, ...port(keep) },
    },
  });
}

// ---------------------------------------------------------------- JPM Part 2 DCF (two workbooks)
function tryNum(ws: ExcelJS.Worksheet, addr: string): number | null {
  const v = val(ws.getCell(addr).value);
  return typeof v === "number" ? v : null;
}

async function buildJpmDcf() {
  const engine = JSON.parse(fs.readFileSync(path.join(DATA, "raw", "jpm_engine_values.json"), "utf8"));
  const models: Record<string, unknown> = {};
  let comps: unknown = null;
  for (const model of ["Standard", "Bank"] as JpmModel[]) {
    const file = `JPM_DCF_${model}.xlsx`;
    const wb = await readWorkbook(file);
    const inp = wb.getWorksheet("Inputs")!;
    const dcfWs = wb.getWorksheet("DCF")!;
    const n = (ws: ExcelJS.Worksheet, a: string) => {
      const x = tryNum(ws, a);
      if (x == null) throw new Error(`${file} ${ws.name}!${a} is not a number`);
      return x;
    };
    // Same formulas as the workbook: Inputs!G21 = D21-E21+F21, Inputs!B10 = G23/G22, Inputs!B16 = B13+B14*B15
    const ttm = (row: number) => n(inp, `D${row}`) - n(inp, `E${row}`) + n(inp, `F${row}`);
    const inputs: JpmInputs = {
      price: n(inp, "B5"), shares: n(inp, "B6"), cash: n(inp, "B7"), debt: n(inp, "B8"), equity: n(inp, "B9"),
      taxRate: ttm(23) / ttm(22), baseRevenue: ttm(21), discountRate: n(inp, "B13") + n(inp, "B14") * n(inp, "B15"),
    };
    const excelSaved = tryNum(inp, "B10") != null;
    const ref = (excelCell: [ExcelJS.Worksheet, string], engineVal: number) => {
      const x = tryNum(excelCell[0], excelCell[1]);
      return x != null ? { v: x, by: `Excel result ${file} ${excelCell[0].name}!${excelCell[1]}` } : { v: engineVal, by: `${file} ${excelCell[0].name}!${excelCell[1]}, recalculated by formulas engine (open + save in Excel to check against Excel itself)` };
    };
    const e = engine[model];
    for (const [k, cell, ev] of [["taxRate", "B10", e.taxRate], ["baseRevenue", "G21", e.baseRevenue], ["discountRate", "B16", e.discountRate]] as const) {
      const rr = ref([inp, cell], ev);
      check({ section: "6b", figure: `JPM ${model}: ${k}`, site: inputs[k], source: rr.v, sourceRef: rr.by, tolerance: 1e-9 });
    }
    const label = (r: number) => String(val(dcfWs.getCell(`A${r}`).value) ?? "");
    const scenarios = Object.fromEntries(["Bear", "Base", "Bull"].map((s, j) => {
      const c = "BCD"[j];
      const sc: JpmScenario = { growth: n(dcfWs, `${c}6`), margin: n(dcfWs, `${c}7`), reinvestment: n(dcfWs, `${c}8`), terminalGrowth: n(dcfWs, `${c}9`) };
      const out = jpmDcf(model, inputs, sc);
      const rr = ref([dcfWs, `${c}${e.perShareRow}`], e.perShare[s]);
      check({ section: "6b/9", figure: `JPM ${model} ${s}: value per share`, site: out.perShare, source: rr.v, sourceRef: rr.by, tolerance: 1e-6 });
      return [s, { inputs: sc, perShare: out.perShare, upside: out.upside, tvShare: out.tvShare, reference: rr.v, referenceBy: rr.by }];
    }));
    const base = scenarios.Base.inputs as JpmScenario;
    const up = jpmDcf(model, { ...inputs, discountRate: inputs.discountRate + 0.01 }, base);
    check({ section: "7", figure: `JPM ${model} Base at discount rate +1pt`, site: up.perShare, source: "-", sourceRef: `${file} formulas with discount rate + 0.01`, status: "computed" });
    const rates = [-0.02, -0.01, 0, 0.01, 0.02].map((d) => inputs.discountRate + d);
    const gs = [0.02, 0.025, 0.03, 0.035, 0.04];
    const sensitivity = { rates, terminalGrowth: gs, perShare: rates.map((r) => gs.map((g) => jpmDcf(model, { ...inputs, discountRate: r }, { ...base, terminalGrowth: g }).perShare)) };
    check({ section: "6b", figure: `JPM ${model} sensitivity centre = Base`, site: jpmDcf(model, inputs, { ...base, terminalGrowth: base.terminalGrowth }).perShare, source: scenarios.Base.perShare as number, sourceRef: "grid at base rate and base g", tolerance: 1e-9 });
    models[model] = {
      file, excelSaved, inputs, scenarios, sensitivity,
      labels: { growth: label(6), margin: label(7), reinvestment: label(8), terminalGrowth: label(9) },
      reasons: Object.fromEntries((["growth", "margin", "reinvestment", "terminalGrowth"] as const).map((k, j) => [k, String(val(dcfWs.getCell(`E${6 + j}`).value))])),
      about: String(val(dcfWs.getCell("A2").value)),
      ratesUp1: { discountRate: inputs.discountRate + 0.01, perShare: up.perShare, change: up.perShare / (scenarios.Base.perShare as number) - 1 },
    };
    if (!comps) {
      const cw = wb.getWorksheet("Comps")!;
      const rows = [4, 5, 6, 7].map((r) => {
        const g = (col: string) => { const x = val(cw.getCell(`${col}${r}`).value); return typeof x === "number" ? x : null; };
        return { ticker: String(val(cw.getCell(`A${r}`).value)), name: String(val(cw.getCell(`B${r}`).value)), pe: g("C"), fwdPe: g("D"), evEbitda: g("E"), pb: g("F"), beta: g("G") };
      });
      for (const row of rows) for (const k of ["pe", "fwdPe", "pb"] as const)
        if (row[k] != null) check({ section: "6b", figure: `${row.ticker} ${k}`, site: row[k]!, source: row[k]!, sourceRef: `${file} Comps; Yahoo quoteSummary Dec 2, 2026 (data/raw/yahoo_stats_${row.ticker}.json)`, status: "manual" });
      comps = { rows, source: String(val(cw.getCell("A10").value)), note: String(val(cw.getCell("A11").value)) };
    }
  }
  write("jpmdcf.json", { models, comps });
}

// ---------------------------------------------------------------- manual + optional files
function buildManual() {
  const q3 = readJson("manual/pltr_q3_2026.json");
  const comps = readJson("manual/valuation_comps.json");
  const credit = readJson("manual/credit.json");
  const other = q3.revenue - q3.usCommercial - q3.usGovernment;
  write("manual.json", { q3: { ...q3, otherDerived: other }, comps, credit });
  for (const k of ["revenue", "usCommercial", "usGovernment", "gaapOperatingIncome", "stockBasedComp", "tcv", "usCommercialRDV"]) {
    check({ section: "5", figure: `PLTR Q3 ${k} ($M)`, site: q3[k], source: q3[k], sourceRef: "Q3 2026 press release (hand-entered)", status: "manual" });
  }
  for (const r of comps.rows) for (const k of ["pe", "fwdPe", "peg", "evEbitda"]) {
    if (typeof r[k] === "number") check({ section: "4", figure: `${r.ticker} ${k}`, site: r[k], source: r[k], sourceRef: "Yahoo statistics, Nov 27 (hand-entered)", status: "manual" });
  }
}

async function buildOptional() {
  // Stats workbook (Part 1). Not required to build; when present, its raw values are dumped for checking.
  const dump = async (file: string) => {
    const wb = await readWorkbook(file);
    const out: Record<string, Record<string, unknown>> = {};
    wb.eachSheet((ws) => {
      out[ws.name] = {};
      ws.eachRow((row) => row.eachCell((c) => {
        const v = c.value as unknown;
        out[ws.name][c.address] = v && typeof v === "object" && "result" in (v as object) ? (v as { result: unknown }).result : v;
      }));
    });
    return out;
  };
  write("optional.json", {
    statsWorkbook: { file: STATS_FILE },
  });
}

(async () => {
  await buildPricesAndRisk();
  await buildDcf();
  await buildJpmDcf();
  buildJpm();
  buildPortfolio();
  buildManual();
  await buildOptional();
  write("checks.json", checks);
  const bad = checks.filter((c) => c.status === "MISMATCH");
  console.log(`build-data: wrote src/data/*.json (${checks.length} checks, ${bad.length} mismatches)`);
  if (bad.length) {
    for (const b of bad) console.log("  MISMATCH", b.figure, b.site, "vs", b.source, b.sourceRef);
    process.exitCode = 1;
  }
})();
