// Reverse DCF: a line-for-line copy of data/PLTR_Reverse_DCF.xlsx, sheet "Reverse DCF".
// Cell references in comments point at the workbook so each line can be checked by eye.
// Used by both scripts/build-data.ts (to verify against Excel) and the interactive page.

export type ReverseDcfInputs = {
  price: number; // C4
  baseRevenue: number; // C5  ($M)
  opMargin: number; // C6
  taxRate: number; // C7
  reinvestment: number; // C8  (% of revenue)
  riskFree: number; // C9
  beta: number; // C10
  erp: number; // C11
  terminalGrowth: number; // C12
  cash: number; // C13 ($M)
  debt: number; // C14 ($M)
  shares: number; // C15 (millions)
  growth: number; // C17 revenue growth, years 1-5
  /** Optional override of C18. When undefined, C18 = C9 + C10 * C11 exactly as in Excel. */
  discountRate?: number;
};

export type ReverseDcfResult = {
  discountRate: number; // C18
  years: { year: number; growth: number; revenue: number; fcf: number; df: number; pv: number }[];
  sumPv: number; // C27
  terminalValue: number; // C28
  pvTerminal: number; // C29
  ev: number; // C30
  netCash: number; // C31
  equity: number; // C32
  perShare: number; // C33
  gap: number; // C36
  tvShare: number; // C35
  year10Revenue: number; // C37
};

export function reverseDcf(i: ReverseDcfInputs): ReverseDcfResult {
  const r = i.discountRate ?? i.riskFree + i.beta * i.erp; // C18 = C9 + C10*C11
  const margin = i.opMargin * (1 - i.taxRate) - i.reinvestment; // ($C$6*(1-$C$7)-$C$8)
  const years: ReverseDcfResult["years"] = [];
  let revenue = i.baseRevenue; // B22 = C5
  for (let y = 1; y <= 10; y++) {
    // Row 21: years 1-5 = C17; years 6-10 = C17 + (C12 - C17) * k/5
    const growth = y <= 5 ? i.growth : i.growth + ((i.terminalGrowth - i.growth) * (y - 5)) / 5;
    revenue = revenue * (1 + growth); // Row 22
    const fcf = revenue * margin; // Row 23
    const df = 1 / Math.pow(1 + r, y); // Row 24
    years.push({ year: y, growth, revenue, fcf, df, pv: fcf * df }); // Row 25
  }
  const sumPv = years.reduce((s, x) => s + x.pv, 0); // C27
  const last = years[9];
  const terminalValue = (last.fcf * (1 + i.terminalGrowth)) / (r - i.terminalGrowth); // C28
  const pvTerminal = terminalValue * last.df; // C29
  const ev = sumPv + pvTerminal; // C30
  const netCash = i.cash - i.debt; // C31
  const equity = ev + netCash; // C32
  const perShare = equity / i.shares; // C33
  return {
    discountRate: r,
    years,
    sumPv,
    terminalValue,
    pvTerminal,
    ev,
    netCash,
    equity,
    perShare,
    gap: perShare - i.price, // C36
    tvShare: pvTerminal / ev, // C35
    year10Revenue: last.revenue, // C37
  };
}

/** Goal Seek equivalent: growth that makes value per share equal the price (C36 = 0). */
export function solveImpliedGrowth(i: ReverseDcfInputs): number | null {
  let lo = -0.5;
  let hi = 2;
  const f = (g: number) => reverseDcf({ ...i, growth: g }).gap;
  if (f(lo) > 0 || f(hi) < 0) return null;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}
