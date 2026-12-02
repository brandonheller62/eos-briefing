// Risk/return math used by scripts/build-data.ts. Formulas match the ones shown on the page (KaTeX).

export const TRADING_DAYS = 252;

export function dailyReturns(prices: number[]): number[] {
  const out: number[] = [];
  for (let k = 1; k < prices.length; k++) out.push(prices[k] / prices[k - 1] - 1);
  return out;
}

export function mean(x: number[]): number {
  return x.reduce((s, v) => s + v, 0) / x.length;
}

/** Sample covariance (n - 1), same as Excel COVARIANCE.S. */
export function covariance(a: number[], b: number[]): number {
  const ma = mean(a);
  const mb = mean(b);
  let s = 0;
  for (let k = 0; k < a.length; k++) s += (a[k] - ma) * (b[k] - mb);
  return s / (a.length - 1);
}

/** Sample standard deviation, same as Excel STDEV.S. */
export function stdev(x: number[]): number {
  return Math.sqrt(covariance(x, x));
}

export function correlation(a: number[], b: number[]): number {
  return covariance(a, b) / (stdev(a) * stdev(b));
}

export function maxDrawdown(prices: number[], dates: string[]) {
  let peakIdx = 0;
  let best = { mdd: 0, peakIdx: 0, troughIdx: 0 };
  for (let k = 0; k < prices.length; k++) {
    if (prices[k] > prices[peakIdx]) peakIdx = k;
    const dd = prices[k] / prices[peakIdx] - 1;
    if (dd < best.mdd) best = { mdd: dd, peakIdx, troughIdx: k };
  }
  return {
    mdd: best.mdd,
    peak: { date: dates[best.peakIdx], price: prices[best.peakIdx] },
    trough: { date: dates[best.troughIdx], price: prices[best.troughIdx] },
  };
}

export function riskStats(prices: number[], market: number[], dates: string[], rf: number) {
  const r = dailyReturns(prices);
  const m = dailyReturns(market);
  const vol = stdev(r) * Math.sqrt(TRADING_DAYS);
  const annReturn = mean(r) * TRADING_DAYS;
  return {
    totalReturn: prices[prices.length - 1] / prices[0] - 1,
    annReturn,
    vol,
    beta: covariance(r, m) / covariance(m, m),
    sharpe: (annReturn - rf) / vol,
    ...maxDrawdown(prices, dates),
    nReturns: r.length,
  };
}
