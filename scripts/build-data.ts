// Build-time data step. Reads every source file in data/ and writes src/data/*.json.
// No number shown on the site is typed into a component: they all come through here.
// Run: npm run data   (also runs automatically before `npm run build` and `npm run dev`)

import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { reverseDcf, solveImpliedGrowth, type ReverseDcfInputs } from "../src/lib/dcf";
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

// ---------------------------------------------------------------- prices
const PURCHASE = "2026-09-04";
const END = "2026-11-27";
const PICK = "JPM";

const csvText = fs.readFileSync(path.join(DATA, "PLTR_EOS_Prices.csv"), "utf8");
const csvRows = csvText.trim().split(/\r?\n/).map((l) => l.split(","));
const hdrIdx = csvRows.findIndex((r) => r[0] === "Date");
const header = csvRows[hdrIdx].slice(1).filter(Boolean);
const sheet: Record<string, Record<string, number>> = {};
for (const r of csvRows.slice(hdrIdx + 1)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0])) continue; // skips the undated partial last row
  sheet[r[0]] = {};
  header.forEach((t, k) => {
    if (r[k + 1]) sheet[r[0]][t] = Number(r[k + 1]);
  });
}

function yahoo(t: string): Record<string, number> {
  const j = JSON.parse(fs.readFileSync(path.join(DATA, "raw", `yahoo_${t}.json`), "utf8")).chart.result[0];
  const out: Record<string, number> = {};
  j.timestamp.forEach((ts: number, k: number) => {
    const c = j.indicators.quote[0].close[k];
    if (c != null) out[new Date(ts * 1000).toISOString().slice(0, 10)] = Math.round(c * 100) / 100;
  });
  return out;
}

const tickers = [...header, PICK];
const yh: Record<string, Record<string, number>> = Object.fromEntries(tickers.map((t) => [t, yahoo(t)]));
const sheetDates = Object.keys(sheet).sort();
const dates = [...sheetDates.filter((d) => d >= PURCHASE && d <= END)];
if (!dates.includes(END)) dates.push(END);

const sourceOf = (t: string, d: string) =>
  sheet[d]?.[t] != null && t !== PICK ? "sheet" : "yahoo";
const px = (t: string, d: string): number => {
  const v = sourceOf(t, d) === "sheet" ? sheet[d][t] : yh[t][d];
  if (v == null) throw new Error(`No price for ${t} on ${d}`);
  return v;
};
const series: Record<string, number[]> = Object.fromEntries(tickers.map((t) => [t, dates.map((d) => px(t, d))]));
const patched = tickers.flatMap((t) => dates.filter((d) => sourceOf(t, d) === "yahoo" && t !== PICK).map((d) => `${t} ${d}`));

// Cross-check: every sheet close vs Yahoo close for the same day.
let disagreements = 0;
let overlap = 0;
let maxDiff = 0;
for (const d of sheetDates) for (const t of header) {
  if (sheet[d][t] == null || yh[t][d] == null) continue;
  overlap++;
  const diff = Math.abs(sheet[d][t] - yh[t][d]);
  if (diff > 0.005) { disagreements++; maxDiff = Math.max(maxDiff, diff); }
}

const SRC_PRICES = "Google Finance daily closes (class price sheet) Sep 3 - Nov 25; Yahoo Finance daily closes for Nov 27 and for JPM";
write("prices.json", {
  purchaseDate: PURCHASE,
  asOf: END,
  pick: PICK,
  source: SRC_PRICES,
  dates,
  series,
  patchedFromYahoo: patched,
  sheetVsYahooDisagreements: disagreements,
  sheetVsYahooOverlap: overlap,
  sheetVsYahooMaxDiff: Math.round(maxDiff * 100) / 100,
});

// ---------------------------------------------------------------- risk
const part1 = readJson("manual/part1_reported.json");
const rf: number = part1.riskFree.value;
const stats = Object.fromEntries(
  tickers.map((t) => [t, riskStats(series[t], series.SPY, dates, rf)]),
);

const holdingsFile = readJson("manual/portfolio_weights.json");
const holdings: string[] = holdingsFile.holdings;
const corrTickers = [...holdings, PICK, "SPY"];
const rets = Object.fromEntries(tickers.map((t) => [t, dailyReturns(series[t])]));
const corr = corrTickers.map((a) => corrTickers.map((b) => correlation(rets[a], rets[b])));

const spyRet = stats.SPY.totalReturn;
const attribution = {
  market: stats.PLTR.beta * spyRet,
  sector: stats.IGV.totalReturn - spyRet,
  company: stats.PLTR.totalReturn - stats.PLTR.beta * spyRet - (stats.IGV.totalReturn - spyRet),
};

write("risk.json", {
  window: { start: PURCHASE, end: END, nReturns: stats.PLTR.nReturns },
  riskFree: part1.riskFree,
  yahooBeta: part1.yahooBeta,
  stats,
  correlation: { tickers: corrTickers, matrix: corr },
  attribution,
  source: SRC_PRICES,
});

const P = stats.PLTR;
const ref = "Part 1 write-up";
check({ section: "1/3", figure: "PLTR purchase price (Sep 4)", site: series.PLTR[0], source: part1.pltr.purchase, sourceRef: `${ref}; price sheet row 2026-09-04` });
check({ section: "1/3", figure: "PLTR current price (Nov 27)", site: series.PLTR.at(-1)!, source: part1.pltr.current, sourceRef: `${ref}; Yahoo Nov 27 close` });
check({ section: "4", figure: "PLTR return", site: +(P.totalReturn * 100).toFixed(1), source: part1.pltr.return * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "PLTR volatility (ann.)", site: +(P.vol * 100).toFixed(1), source: part1.pltr.vol * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "PLTR beta (own, daily)", site: +P.beta.toFixed(2), source: part1.pltr.beta, sourceRef: ref, tolerance: 0.005 });
check({ section: "4", figure: "PLTR Sharpe", site: +P.sharpe.toFixed(2), source: part1.pltr.sharpe, sourceRef: ref, tolerance: 0.005 });
check({ section: "4", figure: "PLTR max drawdown", site: +(P.mdd * 100).toFixed(1), source: part1.pltr.mdd * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "PLTR drawdown peak (Oct 9)", site: P.peak.price, source: part1.pltr.mddPeak, sourceRef: `${ref}; sheet ${P.peak.date}` });
check({ section: "4", figure: "PLTR drawdown trough (Nov 20)", site: P.trough.price, source: part1.pltr.mddTrough, sourceRef: `${ref}; sheet ${P.trough.date}` });
check({ section: "4", figure: "SPY return", site: +(stats.SPY.totalReturn * 100).toFixed(1), source: part1.spy.return * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "SPY Sharpe", site: +stats.SPY.sharpe.toFixed(2), source: part1.spy.sharpe, sourceRef: ref, tolerance: 0.005 });
check({ section: "4", figure: "Attribution: market", site: +(attribution.market * 100).toFixed(1), source: part1.attribution.market * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "Attribution: sector (IGV-SPY)", site: +(attribution.sector * 100).toFixed(1), source: part1.attribution.sector * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "Attribution: company-specific", site: +(attribution.company * 100).toFixed(1), source: part1.attribution.company * 100, sourceRef: ref, tolerance: 0.05 });
check({ section: "4", figure: "Risk-free rate", site: rf, source: rf, sourceRef: "FRED DGS3MO 2026-11-24", status: "manual" });
check({ section: "9", figure: "PLTR Yahoo beta (5Y monthly)", site: part1.yahooBeta.PLTR, source: part1.yahooBeta.PLTR, sourceRef: "Yahoo Finance statistics page", status: "manual" });
check({ section: "3", figure: "JPM purchase-date close (Sep 4)", site: series.JPM[0], source: yh.JPM[PURCHASE], sourceRef: "data/raw/yahoo_JPM.json" });
check({ section: "3", figure: "JPM Nov 27 close", site: series.JPM.at(-1)!, source: yh.JPM[END], sourceRef: "data/raw/yahoo_JPM.json" });

for (const t of ["JPM", "SPY"] as const) {
  const x = stats[t];
  for (const [k, v] of [["return", x.totalReturn], ["volatility", x.vol], ["beta", x.beta], ["Sharpe", x.sharpe], ["max drawdown", x.mdd]] as const)
    check({ section: "4", figure: `${t} ${k}`, site: v, source: "-", sourceRef: "computed from prices; no spreadsheet value to compare", status: "computed" });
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
  check({ section: "6", figure: "Price in DCF (C4)", site: inputs.price, source: series.PLTR.at(-1)!, sourceRef: `${f} C4 vs Yahoo Nov 27` });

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
  write("jpm.json", {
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
  for (const [k, v] of Object.entries(sc)) {
    check({ section: "8", figure: `Portfolio ${k}: volatility`, site: v.vol, source: "-", sourceRef: "computed; weights are an ASSUMPTION", status: "computed" });
    check({ section: "8", figure: `Portfolio ${k}: beta`, site: v.beta, source: "-", sourceRef: "computed; weights are an ASSUMPTION", status: "computed" });
  }
  write("portfolio.json", {
    assumption: holdingsFile.weights ? "Class weights from data/manual/portfolio_weights.json" : holdingsFile.ASSUMPTION,
    window: { start: PURCHASE, end: END },
    scenarios: {
      before: { label: "Before: class portfolio today", ...port(w0) },
      sell: { label: `After: sell PLTR, buy ${PICK} (same weight)`, ...port(sell) },
      keep: { label: `After: keep PLTR, add ${PICK} (all equal)`, ...port(keep) },
    },
  });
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
  const stats = fs.readdirSync(DATA).find((f) => /^PLTR_EOS_Stats.*\.xlsx$/i.test(f));
  const jpmDcf = fs.readdirSync(DATA).find((f) => /JPM.*DCF.*\.xlsx$/i.test(f));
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
    statsWorkbook: stats ? { file: stats, sheets: await dump(stats) } : null,
    jpmDcfWorkbook: jpmDcf ? { file: jpmDcf, sheets: await dump(jpmDcf) } : null,
  });
  if (!stats) check({ section: "4", figure: "PLTR_EOS_Stats.xlsx cross-check", site: "-", source: null, sourceRef: "data/PLTR_EOS_Stats.xlsx not found" });
  if (!jpmDcf) check({ section: "6b/7", figure: "JPM Bear/Base/Bull DCF", site: "-", source: null, sourceRef: "data/JPM_DCF.xlsx not found (add later)" });
}

(async () => {
  await buildDcf();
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
