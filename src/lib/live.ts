// Price-based numbers (sections 1, 3, 4, 8, 9): fetched from Nasdaq on page load and computed here.
// The fetcher is copied from market-monitor (src/lib/history.ts): every reply is checked before it counts,
// failures retry with backoff, only settled closes are kept, and good results are cached until the next close.
// scripts/build-data.ts runs computeDisplayed() on the saved files too, so the build checks the same code.
import { dailyReturns, riskStats, correlation, covariance, stdev, mean, TRADING_DAYS } from "./stats";

export const PURCHASE = "2026-09-04";
export const PICK = "JPM";
export const CANDIDATES = ["JPM", "BAC", "WFC", "C"]; // banks tested for Part 2 step 2
export const BENCHMARKS = ["SPY", "IGV"];

export type Book = Record<string, Record<string, number>>; // ticker -> date -> close

/** Every ticker the page needs: benchmarks, class holdings, the pick and the other candidate banks. */
export const allTickers = (holdings: string[]) => [...new Set([...BENCHMARKS, ...holdings, ...CANDIDATES])];

// ---------------------------------------------------------------- the math
export function computeDisplayed(book: Book, holdings: string[], rf: number, weights: Record<string, number> | null = null) {
  const tickers = allTickers(holdings);
  // Dates every ticker has a close for, from the purchase date on.
  const dates = Object.keys(book.SPY).sort().filter((d) => d >= PURCHASE && tickers.every((t) => book[t]?.[d] != null));
  const series = Object.fromEntries(tickers.map((t) => [t, dates.map((d) => book[t][d])]));
  const rets = Object.fromEntries(tickers.map((t) => [t, dailyReturns(series[t])]));
  const stats = Object.fromEntries(tickers.map((t) => [t, riskStats(series[t], series.SPY, dates, rf)]));
  const spyRet = stats.SPY.totalReturn;
  const attribution = {
    market: stats.PLTR.beta * spyRet,
    sector: stats.IGV.totalReturn - spyRet,
    company: stats.PLTR.totalReturn - stats.PLTR.beta * spyRet - (stats.IGV.totalReturn - spyRet),
  };
  const corrTickers = [...holdings, PICK, "SPY"];
  const corr = corrTickers.map((a) => corrTickers.map((b) => correlation(rets[a], rets[b])));

  const port = (w: Record<string, number>) => {
    // Daily-rebalanced portfolio return = sum of weight x stock return each day.
    const r = rets.SPY.map((_, k) => Object.entries(w).reduce((s, [t, wt]) => s + wt * rets[t][k], 0));
    return { weights: w, vol: stdev(r) * Math.sqrt(TRADING_DAYS), beta: covariance(r, rets.SPY) / covariance(rets.SPY, rets.SPY), annReturn: mean(r) * TRADING_DAYS };
  };
  const w0: Record<string, number> = weights ?? Object.fromEntries(holdings.map((t) => [t, 1 / holdings.length]));
  const sell: Record<string, number> = { ...w0, [PICK]: w0.PLTR };
  delete sell.PLTR;
  const keepN = holdings.length + 1;
  const equalWith = (t: string) => Object.fromEntries([...holdings, t].map((x) => [x, 1 / keepN]));
  const before = port(w0);
  const scenarios = {
    before: { label: "Before: class portfolio today", ...before },
    sell: { label: `After: sell PLTR, buy ${PICK} (same weight)`, ...port(sell) },
    keep: { label: `After: keep PLTR, add ${PICK} (all equal)`, ...port(equalWith(PICK)) },
  };
  const candidates = CANDIDATES.map((t) => {
    const p = port(equalWith(t));
    const others = holdings.map((h) => correlation(rets[t], rets[h]));
    return {
      ticker: t,
      avgCorrHoldings: others.reduce((a, b) => a + b, 0) / others.length,
      corrPltr: correlation(rets[t], rets.PLTR),
      corrSpy: correlation(rets[t], rets.SPY),
      vol: p.vol, beta: p.beta, volChange: p.vol - before.vol, betaChange: p.beta - before.beta,
    };
  });
  const asOf = dates.at(-1)!;
  return {
    asOf, dates, series, rets, stats, attribution,
    correlation: { tickers: corrTickers, matrix: corr },
    window: { start: PURCHASE, end: asOf, nReturns: stats.PLTR.nReturns },
    scenarios, candidates,
  };
}

// ---------------------------------------------------------------- the fetcher (from market-monitor)
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const MIN_ROWS = 15; // fewer rows than this since Sep 1 means the reply was not real data
const RETRIES = 3;
const CONCURRENCY = 4;
const CLOSE_SECONDS = 16 * 3600 + 30 * 60; // 4:30 PM ET, once the close has settled

/** Today's date and seconds past midnight, both in New York. */
function eastern(now: Date): { date: string; seconds: number } {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, seconds: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second) };
}

/** Until the next settled close; after a weekday close whose row hasn't posted yet, check every 30 minutes. */
function ttlSeconds(lastDate: string, now: Date): number {
  const { date, seconds } = eastern(now);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday >= 1 && weekday <= 5 && seconds >= CLOSE_SECONDS && lastDate !== date) return 30 * 60;
  const left = seconds < CLOSE_SECONDS ? CLOSE_SECONDS - seconds : 86400 - seconds + CLOSE_SECONDS;
  return Math.max(60, left);
}

type Attempt = { ok: true; closes: Record<string, number>; last: string } | { ok: false; reason: string };

async function attempt(symbol: string, now: Date): Promise<Attempt> {
  const assetclass = BENCHMARKS.includes(symbol) ? "etf" : "stocks";
  const url = `https://api.nasdaq.com/api/quote/${symbol}/historical?assetclass=${assetclass}&fromdate=2026-09-01&todate=${now.toISOString().slice(0, 10)}&limit=200`;
  let res: Response;
  try {
    res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, next: { revalidate: 60 }, signal: AbortSignal.timeout(10_000) });
  } catch (err) {
    return { ok: false, reason: (err as Error).name === "TimeoutError" ? "timeout" : "network error" };
  }
  if (res.status !== 200) return { ok: false, reason: `HTTP ${res.status}` };
  let json: { data?: { tradesTable?: { rows?: { date: string; close: string }[] | null } | null } | null };
  try {
    json = await res.json();
  } catch {
    return { ok: false, reason: "non-JSON body" };
  }
  const today = eastern(now);
  const closes: Record<string, number> = {};
  for (const r of json?.data?.tradesTable?.rows ?? []) {
    const m = r.date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const c = Number(String(r.close).replace(/[$,]/g, ""));
    if (!m || !Number.isFinite(c) || c <= 0) continue;
    const d = `${m[3]}-${m[1]}-${m[2]}`;
    if (d === today.date && today.seconds < CLOSE_SECONDS) continue; // still forming
    closes[d] = c;
  }
  const n = Object.keys(closes).length;
  if (n < MIN_ROWS) return { ok: false, reason: `only ${n} rows` };
  return { ok: true, closes, last: Object.keys(closes).sort().at(-1)! };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Survives between requests on a warm server; holds only checked results. */
const memory = new Map<string, { closes: Record<string, number>; expires: number }>();

async function history(symbol: string): Promise<Attempt> {
  const hit = memory.get(symbol);
  if (hit && hit.expires > Date.now()) return { ok: true, closes: hit.closes, last: "" };
  let last: Attempt = { ok: false, reason: "not tried" };
  for (let i = 0; i <= RETRIES; i++) {
    if (i > 0) await sleep(400 * 2 ** (i - 1) + Math.random() * 200);
    const now = new Date();
    last = await attempt(symbol, now);
    if (last.ok) {
      memory.set(symbol, { closes: last.closes, expires: Date.now() + ttlSeconds(last.last, now) * 1000 });
      return last;
    }
  }
  console.warn(`[live] ${symbol} failed after ${RETRIES + 1} attempts: ${last.reason}`);
  return last;
}

async function pooled<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Live closes for every ticker. A ticker that fails keeps its saved (build-time) closes, and the
 * analysis only uses dates every ticker has, so one bad reply can't skew the numbers.
 */
export async function liveBook(tickers: string[], saved: Book, budgetMs = 8000) {
  // The page never waits more than budgetMs on Nasdaq; anything still pending uses the saved closes.
  const late: Attempt = { ok: false, reason: `no reply within ${budgetMs / 1000}s` };
  const deadline = new Promise<"late">((r) => setTimeout(() => r("late"), budgetMs));
  const all = pooled(tickers, CONCURRENCY, history);
  const results = await Promise.race([all, deadline.then(() => tickers.map((t) => {
    const hit = memory.get(t); // finished in time even though the whole batch didn't
    return hit ? ({ ok: true, closes: hit.closes, last: "" } as Attempt) : late;
  }))]);
  const book: Book = {};
  const failed: string[] = [];
  tickers.forEach((t, i) => {
    const r = results[i];
    if (r.ok) book[t] = { ...saved[t], ...r.closes };
    else { book[t] = saved[t]; failed.push(t); }
  });
  return { book, failed, fetchedAt: new Date().toISOString() };
}
