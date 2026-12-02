// JPM Bear/Base/Bull DCF: line-for-line copies of data/JPM_DCF_Standard.xlsx and data/JPM_DCF_Bank.xlsx (tab "DCF").
// Used by scripts/build-data.ts (checked against the workbooks) and by the interactive page.

export type JpmModel = "Standard" | "Bank";

export type JpmInputs = {
  price: number; // Inputs!B5
  shares: number; // Inputs!B6 (millions)
  cash: number; // Inputs!B7 ($M)
  debt: number; // Inputs!B8 ($M)
  equity: number; // Inputs!B9 book equity ($M)
  taxRate: number; // Inputs!B10
  baseRevenue: number; // DCF!B10 = Inputs!G21 (last 12 months)
  discountRate: number; // DCF!B11 = Inputs!B16
};

export type JpmScenario = {
  growth: number; // DCF row 6
  margin: number; // row 7: pretax margin (Standard) or net margin (Bank)
  reinvestment: number; // row 8: % of revenue (Standard) or equity-growth factor (Bank)
  terminalGrowth: number; // row 9
};

export function jpmDcf(model: JpmModel, i: JpmInputs, s: JpmScenario) {
  const r = i.discountRate;
  let revenue = i.baseRevenue;
  let reqEquity = i.equity;
  let sumPv = 0;
  let lastCf = 0;
  let lastDf = 0;
  for (let y = 1; y <= 10; y++) {
    const g = y <= 5 ? s.growth : s.growth + ((s.terminalGrowth - s.growth) * (y - 5)) / 5;
    revenue = revenue * (1 + g);
    let cf: number;
    if (model === "Standard") {
      cf = revenue * (s.margin * (1 - i.taxRate) - s.reinvestment); // FCF
    } else {
      const netIncome = revenue * s.margin;
      const newEquity = reqEquity * (1 + g * s.reinvestment);
      cf = netIncome - (newEquity - reqEquity); // cash to shareholders
      reqEquity = newEquity;
    }
    const df = 1 / Math.pow(1 + r, y);
    sumPv += cf * df;
    lastCf = cf;
    lastDf = df;
  }
  const terminalValue = (lastCf * (1 + s.terminalGrowth)) / (r - s.terminalGrowth);
  const pvTerminal = terminalValue * lastDf;
  const equityValue = model === "Standard" ? sumPv + pvTerminal + (i.cash - i.debt) : sumPv + pvTerminal;
  const perShare = equityValue / i.shares;
  return { sumPv, terminalValue, pvTerminal, equityValue, perShare, upside: perShare / i.price - 1, tvShare: pvTerminal / equityValue };
}
