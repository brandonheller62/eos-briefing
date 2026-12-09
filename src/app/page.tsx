import pricesSaved from "@/data/prices.json";
import riskSaved from "@/data/risk.json";
import dcf from "@/data/dcf.json";
import jpm from "@/data/jpm.json";
import portfolioSaved from "@/data/portfolio.json";
import { liveBook, computeDisplayed, allTickers, type Book } from "@/lib/live";
import manual from "@/data/manual.json";
import jpmdcfRaw from "@/data/jpmdcf.json";
import { config, youtubeEmbed } from "@/config";
import { Section, Src, Tex, Placeholder, Stat, Sub } from "@/components/ui";
import { IndexChart, BarChart, Heatmap } from "@/components/charts";
import { DcfExplorer } from "@/components/DcfExplorer";
import { ModelCheck, JpmModelCheck } from "@/components/ModelCheck";
import { JpmDcfExplorer } from "@/components/JpmDcfExplorer";
import { BorrowedFeature } from "@/components/BorrowedFeature";
import { pct, usd, usdM, usdMx, num, tone, dateLabel } from "@/lib/format";
import type { ReverseDcfInputs } from "@/lib/dcf";

// Same as market-monitor: the page is served from cache and re-rendered with fresh Nasdaq closes
// (src/lib/live.ts) at most once a minute, triggered by the first visit after it goes stale.
export const revalidate = 60;

const PICK = "JPM" as const;

/** Saved closes from the last build: the fallback for any ticker Nasdaq doesn't answer for. */
const SAVED: Book = Object.fromEntries(
  Object.entries(pricesSaved.series).map(([t, v]) => [t, Object.fromEntries(pricesSaved.dates.map((d, k) => [d, (v as number[])[k]]))]),
);

async function loadPrices() {
  const tickers = allTickers(pricesSaved.holdings);
  const { book, failed, fetchedAt } = await liveBook(tickers, SAVED);
  const L = computeDisplayed(book, pricesSaved.holdings, riskSaved.riskFree.value, pricesSaved.weights as Record<string, number> | null);
  const prices = { ...pricesSaved, asOf: L.asOf, dates: L.dates, series: L.series as typeof pricesSaved.series };
  const risk = { ...riskSaved, window: L.window, stats: L.stats as typeof riskSaved.stats, correlation: L.correlation, attribution: L.attribution };
  const portfolio = { ...portfolioSaved, window: { start: L.window.start, end: L.asOf }, scenarios: L.scenarios as typeof portfolioSaved.scenarios, candidates: L.candidates };
  return { prices, risk, portfolio, failed, fetchedAt, live: failed.length < tickers.length };
}

const dcfInputs = dcf.inputs as ReverseDcfInputs;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const jd = jpmdcfRaw as any;
const D = config.analysis;
const F = jpm.fundamentals;
const Target = ({ v }: { v: string }) => (v.startsWith("[BRANDON") ? <Placeholder>{v}</Placeholder> : <span className="display text-[2.5rem]">{v}</span>);
const share = (a: number, b: number) => pct(a / b, 0, false);

const NAV = [
  ["verdict", "Verdict"], ["video", "Video"], ["price", "Price"], ["risk", "Risk"], ["business", "Business"],
  ["dcf", "DCF"], ["credit", "Credit"], ["portfolio", "Portfolio"], ["test", "Model test"], ["sources", "Sources"],
] as const;

export default async function Page() {
  const { prices, risk, portfolio, failed, fetchedAt, live } = await loadPrices();
  const S = risk.stats;
  const last = (t: keyof typeof prices.series) => prices.series[t][prices.series[t].length - 1];
  const first = (t: keyof typeof prices.series) => prices.series[t][0];
  const ASOF = dateLabel(prices.asOf);
  const PRICE_SRC = `As of ${ASOF} close. Source: Nasdaq daily closes (api.nasdaq.com historical quotes), not dividend-adjusted.`;
  const END_LABEL = dateLabel(prices.asOf, false);
  const RISK_SRC = `${dateLabel(risk.window.start)} – ${ASOF}, ${risk.window.nReturns} daily returns. Computed from the price data above. Risk-free ${pct(risk.riskFree.value, 2, false)} (${risk.riskFree.source}, ${dateLabel(risk.riskFree.date)}).`;

  const embed = youtubeEmbed(config.video.url);
  const q3 = manual.q3;
  const scen = portfolio.scenarios;
  const annual = jpm.annual;

  return (
    <>
      <nav className="sticky top-0 z-10 border-b border-line bg-ink/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1120px] items-center gap-5 overflow-x-auto px-6 py-3">
          <span className="eyebrow whitespace-nowrap text-accent">EOS 2026</span>
          {NAV.map(([id, label], k) => (
            <a key={id} href={`#${id}`} className="eyebrow whitespace-nowrap transition-colors duration-150 hover:text-paper">
              {k + 1}. {label}
            </a>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-[1120px] px-6">
        {/* ---------------------------------------------------------------- masthead */}
        <header className="pb-14 pt-16 md:pt-24">
          <div className="eyebrow">{config.course} · {config.author} · Data as of {ASOF}</div>
          <h1 className="display mt-5 text-[3.5rem] md:text-[6rem]">
            PLTR: keep <span className="text-muted">or</span> sell?
          </h1>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 md:grid-cols-4">
            <Stat label="PLTR bought, Sep 4" value={usd(first("PLTR"))} note={PRICE_SRC} />
            <Stat label={`PLTR, ${dateLabel(prices.asOf, false)}`} value={usd(last("PLTR"))} note={PRICE_SRC} />
            <Stat label="PLTR return" value={pct(S.PLTR.totalReturn)} className={tone(S.PLTR.totalReturn)} note={PRICE_SRC} />
            <Stat label="SPY return" value={pct(S.SPY.totalReturn)} className={tone(S.SPY.totalReturn)} note={PRICE_SRC} />
          </div>
          <Src>{PRICE_SRC}</Src>
        </header>

        {/* ---------------------------------------------------------------- 1 */}
        <Section n={1} id="verdict" title="The verdict">
          <div className="grid gap-6 md:grid-cols-3">
            <div className="border-t border-accent pt-3">
              <div className="eyebrow">PLTR decision</div>
              <div className="mt-2">{config.verdict.pltrDecision.startsWith("[BRANDON") ? <Placeholder>{config.verdict.pltrDecision}</Placeholder> : <span className="display text-[2.5rem] text-accent">{config.verdict.pltrDecision} PLTR, add {PICK}</span>}</div>
            </div>
            <div className="border-t border-line pt-3">
              <div className="eyebrow">PLTR 12-month target</div>
              <div className="mt-2"><Target v={config.verdict.pltrTarget} /></div>
              <div className="src mt-2">Now {usd(last("PLTR"))} ({ASOF})</div>
            </div>
            <div className="border-t border-line pt-3">
              <div className="eyebrow">New pick: {PICK} 12-month target</div>
              <div className="mt-2"><Target v={config.verdict.pickTarget} /></div>
              <div className="src mt-2">Now {usd(last(PICK))} ({ASOF}, Nasdaq close)</div>
            </div>
          </div>
          <div className="brief mt-10 max-w-[68ch]">
            {config.verdict.reasoning.map((p, k) => (
              <p key={k}>{p.startsWith("[BRANDON") ? <Placeholder>{p}</Placeholder> : p}</p>
            ))}
          </div>
          <>
              <Sub>PLTR: the economy, competition, and my trigger</Sub>
              <div className="mt-6 max-w-[68ch]"><div className="brief"><p><span className="text-accent">The economy. </span>{D.pltrEconomy}</p><p><span className="text-accent">Competition. </span>{D.pltrCompetition}</p></div></div>
              <div className="mt-6 max-w-[68ch]"><div className="brief"><p><span className="text-accent">Trigger. </span>{D.pltrTrigger}</p></div></div>
            </>
        </Section>

        {/* ---------------------------------------------------------------- 2 */}
        <Section n={2} id="video" title="Related video">
          {embed ? (
            <div className="aspect-video w-full max-w-[860px] border border-line">
              <iframe className="h-full w-full" src={embed} title="Related video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
            </div>
          ) : (
            <Placeholder>[BRANDON: paste a 1–3 minute YouTube link into src/config.ts → video.url]</Placeholder>
          )}
          <Src>{config.video.caption}</Src>
        </Section>

        {/* ---------------------------------------------------------------- 3 */}
        <Section n={3} id="price" title="Price since purchase" kicker={`PLTR and ${PICK} against SPY, each indexed to 100 at the purchase-date close on ${dateLabel(prices.purchaseDate)}.`}>
          <IndexChart
            dates={prices.dates}
            yLabel={`Index (${dateLabel(prices.purchaseDate, false)} close = 100)`}
            series={[
              { name: "PLTR", values: prices.series.PLTR.map((v) => (v / first("PLTR")) * 100), color: "var(--accent)" },
              { name: PICK, values: prices.series[PICK].map((v) => (v / first(PICK)) * 100), color: "var(--paper)" },
              { name: "SPY", values: prices.series.SPY.map((v) => (v / first("SPY")) * 100), color: "var(--muted)", dashed: true },
            ]}
          />
          <Src>{PRICE_SRC} Prices are not dividend-adjusted.</Src>
        </Section>

        {/* ---------------------------------------------------------------- 4 */}
        <Section n={4} id="risk" title="Risk and return">
          <table className="tbl max-w-[760px]">
            <thead>
              <tr><th>Metric</th><th>PLTR</th><th>{PICK}</th><th>SPY</th></tr>
            </thead>
            <tbody>
              {([
                ["Return", (t: "PLTR" | "JPM" | "SPY") => <span className={tone(S[t].totalReturn)}>{pct(S[t].totalReturn)}</span>],
                ["Volatility (annualized)", (t: "PLTR" | "JPM" | "SPY") => pct(S[t].vol, 1, false)],
                ["Beta vs SPY", (t: "PLTR" | "JPM" | "SPY") => num(S[t].beta)],
                ["Sharpe ratio", (t: "PLTR" | "JPM" | "SPY") => <span className={tone(S[t].sharpe)}>{num(S[t].sharpe)}</span>],
                ["Max drawdown", (t: "PLTR" | "JPM" | "SPY") => <span className="down" title={`${dateLabel(S[t].peak.date)} ${usd(S[t].peak.price)} → ${dateLabel(S[t].trough.date)} ${usd(S[t].trough.price)}`}>{pct(S[t].mdd)}</span>],
              ] as const).map(([label, f]) => (
                <tr key={label}><td>{label}</td><td>{f("PLTR")}</td><td>{f(PICK)}</td><td>{f("SPY")}</td></tr>
              ))}
            </tbody>
          </table>
          <Src>
            {RISK_SRC} PLTR drawdown: {usd(S.PLTR.peak.price)} on {dateLabel(S.PLTR.peak.date)} → {usd(S.PLTR.trough.price)} on {dateLabel(S.PLTR.trough.date)}. Hover a drawdown for its dates.
            {" "}Method check: run on the prices in {prices.file} (Sep 4 – {dateLabel(prices.workbookEnd, false)}), the same code reproduces every number in its Stats and Correlation tabs (PLTR {pct(risk.verified.pltrReturn, 2)} to {dateLabel(prices.workbookEnd, false)}; see the build check table).
          </Src>

          <Sub>Formulas</Sub>
          <div className="grid gap-x-10 gap-y-5 text-[0.95rem] md:grid-cols-2">
            <div><div className="src mb-1">Daily return</div><Tex block math={String.raw`r_t = \frac{P_t}{P_{t-1}} - 1`} /></div>
            <div><div className="src mb-1">Return over the period</div><Tex block math={String.raw`R = \frac{P_{\text{${END_LABEL}}}}{P_{\text{Sep 4}}} - 1`} /></div>
            <div><div className="src mb-1">Annualized volatility (sample st. dev.)</div><Tex block math={String.raw`\sigma = \sqrt{252}\cdot\sqrt{\tfrac{1}{n-1}\textstyle\sum_t (r_t-\bar r)^2}`} /></div>
            <div><div className="src mb-1">Beta vs SPY</div><Tex block math={String.raw`\beta = \frac{\operatorname{Cov}(r_{\text{stock}},\, r_{\text{SPY}})}{\operatorname{Var}(r_{\text{SPY}})}`} /></div>
            <div><div className="src mb-1">Sharpe ratio</div><Tex block math={String.raw`S = \frac{252\,\bar r - r_f}{\sigma}`} /></div>
            <div><div className="src mb-1">Max drawdown</div><Tex block math={String.raw`\text{MDD} = \min_t \left( \frac{P_t}{\max_{s \le t} P_s} - 1 \right)`} /></div>
          </div>

          <Sub>Where PLTR&apos;s return came from</Sub>
          <table className="tbl max-w-[560px]">
            <tbody>
              <tr><td>Market (β × SPY return)</td><td className={tone(risk.attribution.market)}>{pct(risk.attribution.market)}</td></tr>
              <tr><td>Software sector (IGV − SPY)</td><td className={tone(risk.attribution.sector)}>{pct(risk.attribution.sector)}</td></tr>
              <tr><td>Company-specific (the rest)</td><td className={tone(risk.attribution.company)}>{pct(risk.attribution.company)}</td></tr>
              <tr><td>Total PLTR return</td><td className={tone(S.PLTR.totalReturn)}>{pct(S.PLTR.totalReturn)}</td></tr>
            </tbody>
          </table>
          <Src>{RISK_SRC} IGV = iShares Expanded Tech-Software ETF.</Src>
          <div className="mt-3 text-[0.95rem]"><Tex block math={String.raw`R_{\text{PLTR}} = \underbrace{\beta R_{\text{SPY}}}_{\text{market}} + \underbrace{(R_{\text{IGV}} - R_{\text{SPY}})}_{\text{sector}} + \underbrace{\varepsilon}_{\text{company}}`} /></div>

          <Sub>Valuation vs. software peers</Sub>
          <table className="tbl max-w-[760px]">
            <thead><tr><th>Ticker</th><th>P/E</th><th>Fwd P/E</th><th>PEG</th><th>EV/EBITDA</th></tr></thead>
            <tbody>
              {manual.comps.rows.map((r) => (
                <tr key={r.ticker}>
                  <td className={r.ticker === "PLTR" ? "text-accent" : ""}>{r.ticker}</td>
                  {(["pe", "fwdPe", "peg", "evEbitda"] as const).map((k) => <td key={k}>{r[k] === "n/m" ? <span className="text-muted">n/m</span> : r[k] == null ? <span className="text-muted">—</span> : num(r[k] as number)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <Src>
            {manual.comps.source}, {dateLabel(manual.comps.date)}. n/m = not meaningful (not profitable on that measure); — = not collected. PLTR trailing P/E fell from {manual.comps.pltrHistory.peAtPurchase} at purchase to {manual.comps.pltrHistory.peNow}; EV/EBITDA from {manual.comps.pltrHistory.evEbitdaAtPurchase} to {manual.comps.pltrHistory.evEbitdaNow}.
          </Src>

          <div id="heatmap" className="scroll-mt-8"><Sub>Correlation of daily returns: class holdings + {PICK}</Sub></div>
          <Heatmap labels={risk.correlation.tickers} matrix={risk.correlation.matrix} highlight={["PLTR", PICK]} />
          <Src>{RISK_SRC} Pearson correlation of daily returns. Hover a cell for its exact value. Heatmap idea borrowed from {config.borrowed.classmate}.</Src>
        </Section>

        {/* ---------------------------------------------------------------- 5 */}
        <Section n={5} id="business" title="How the companies make money">
          <>
              <Sub>The sector: big US banks</Sub>
              <div className="mt-6 max-w-[68ch]">
                <ol className="brief">{D.sectorForces.map((t, k) => <li key={k}>{t}</li>)}</ol>
                <div className="brief mt-4"><p>{D.sectorRates}</p></div>
              </div>
            </>
          <Sub>{PICK}: three years from the 10-Ks</Sub>
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <div className="eyebrow mb-2">Revenue (net of interest expense)</div>
              <BarChart labels={annual.map((r) => `FY${r.year}`)} values={annual.map((r) => r.revenue as number)} format={(v) => usdM(v)} yLabel="USD, fiscal year" />
            </div>
            <div>
              <div className="eyebrow mb-2">Net profit margin</div>
              <BarChart labels={annual.map((r) => `FY${r.year}`)} values={annual.map((r) => r.netMargin as number)} format={(v) => pct(v, 1, false)} yLabel="Net income ÷ revenue" />
            </div>
            <div>
              <div className="eyebrow mb-2">Operating cash flow (bank: not FCF)</div>
              <BarChart labels={annual.map((r) => `FY${r.year}`)} values={annual.map((r) => r.operatingCashFlow as number)} format={(v) => usdM(v, 0)} yLabel="USD, fiscal year" />
            </div>
          </div>
          <p className="mt-6 max-w-[68ch] text-[1rem] leading-relaxed text-muted">
            Free cash flow (operating cash flow minus capex) doesn&apos;t tell you much for a bank. {PICK}&apos;s operating cash flow swings with its trading assets and loans: it went from {usdM(annual[0].operatingCashFlow as number, 0)} in FY{annual[0].year} to {usdM(annual[2].operatingCashFlow as number, 0)} in FY{annual[2].year}. It was negative in FY2024 and FY2025 even though net income was {usdM(annual[1].netIncome as number)} and {usdM(annual[2].netIncome as number)}. Net income and margin are the better guide to its earnings power. 2026 so far (9 months to Sep 30): revenue {usdM(jpm.ytd2026.revenue)}, net income {usdM(jpm.ytd2026.netIncome)}, a net margin of {pct(jpm.ytd2026.netIncome / jpm.ytd2026.revenue, 1, false)}.
          </p>
          <Src>{jpm.source}. Retrieved {dateLabel(jpm.retrieved)}. XBRL tags: {Object.values(jpm.tags).slice(0, 4).join(", ")}.</Src>

          <Sub>{PICK}: where revenue comes from, costs, returns and funding</Sub>
          <table className="tbl max-w-[860px]">
            <thead><tr><th></th><th>FY2025</th><th>9 mo. 2025</th><th>9 mo. 2026</th><th>Change</th></tr></thead>
            <tbody>
              {([
                ["Net interest income (lending)", "nii"],
                ["Noninterest income (fees, trading)", "fees"],
                ["Revenue, net of interest expense", "revenue"],
                ["Noninterest expense (costs)", "expense"],
                ["  of which compensation", "comp"],
                ["Provision for credit losses", "provision"],
                ["Net income", "netIncome"],
              ] as const).map(([l, k]) => (
                <tr key={k}>
                  <td className={l.startsWith("  ") ? "pl-6 text-muted" : ""}>{l.trim()}</td>
                  <td>{usdM(F.fy2025[k])}</td><td>{usdM(F.ytd2025[k])}</td><td>{usdM(F.ytd2026[k])}</td>
                  <td>{pct(F.ytd2026[k] / F.ytd2025[k] - 1, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <table className="tbl mt-6 max-w-[860px]">
            <tbody>
              <tr><td>Revenue mix, FY2025</td><td>{share(F.fy2025.nii, F.fy2025.revenue)} lending · {share(F.fy2025.fees, F.fy2025.revenue)} fees</td></tr>
              <tr><td>If revenue rises 10% (FY2025 base)</td><td>pretax profit {pct(F.leverage.costsFlat, 0)} with costs flat · {pct(F.leverage.costsUp5, 0)} if costs rise 5%</td></tr>
              <tr><td>Return on equity vs. cost of equity</td><td>{pct(F.roe2025, 1, false)} FY2025 · {pct(F.roe2026Annualized, 1, false)} 2026 annualized vs. {pct(jd.models.Standard.inputs.discountRate, 1, false)}</td></tr>
              <tr><td>Funding, Sep 30, 2026</td><td>deposits {usdM(F.balance["2026-09-30"].deposits, 0)} ({share(F.balance["2026-09-30"].deposits, F.balance["2026-09-30"].assets)} of assets) · long-term debt {usdM(F.balance["2026-09-30"].longDebt, 0)} · equity {usdM(F.balance["2026-09-30"].equity, 0)}</td></tr>
              <tr><td>Paid to shareholders, FY2025</td><td>buybacks {usdM(F.fy2025.buybacks)} + dividends {usdM(F.fy2025.dividends)} = {share(F.fy2025.buybacks + F.fy2025.dividends, F.fy2025.netIncome)} of net income</td></tr>
            </tbody>
          </table>
          <Src>{jpm.source}. Tags: {Object.values(F.tags).join(", ")}; StockholdersEquity, Deposits, LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities, Assets. ROE = net income ÷ average equity; 2026 = nine months × 4/3. Cost of equity = the DCF discount rate (section 6).</Src>
          <div className="mt-6 max-w-[68ch]">
              <div className="brief"><p><span className="text-accent">Costs. </span>{D.costs}</p><p><span className="text-accent">Returns. </span>{D.returns}</p><p><span className="text-accent">Funding. </span>{D.funding}</p></div>
            </div>

          <Sub>PLTR: Q3 2026 breakdown</Sub>
          <div className="max-w-[760px]">
            <div className="flex h-9 w-full overflow-hidden border border-line" role="img" aria-label="PLTR Q3 2026 revenue by segment">
              {[
                ["US commercial", q3.usCommercial, "var(--accent)"],
                ["US government", q3.usGovernment, "var(--accent-deep)"],
                ["International (derived)", q3.otherDerived, "var(--line)"],
              ].map(([l, v, c]) => (
                <div key={l as string} style={{ width: `${((v as number) / q3.revenue) * 100}%`, background: c as string }} title={`${l}: ${usdM(v as number)}`} />
              ))}
            </div>
            <table className="tbl mt-4">
              <tbody>
                <tr><td>Total revenue</td><td>{usdMx(q3.revenue)}</td><td className="up">{pct(q3.revenueGrowthYoY, 0)} y/y</td></tr>
                <tr><td><span className="mr-2 inline-block h-2 w-2 bg-accent" />US commercial</td><td>{usdMx(q3.usCommercial)}</td><td className="up">{pct(q3.usCommercialGrowthYoY, 0)} y/y</td></tr>
                <tr><td><span className="mr-2 inline-block h-2 w-2" style={{ background: "var(--accent-deep)" }} />US government</td><td>{usdMx(q3.usGovernment)}</td><td className="text-muted">first quarter below US commercial</td></tr>
                <tr><td><span className="mr-2 inline-block h-2 w-2 bg-line" />International (total − US)</td><td>{usdMx(q3.otherDerived)}</td><td className="text-muted">derived</td></tr>
                <tr><td>GAAP operating margin / adjusted</td><td>{pct(q3.gaapOperatingMargin, 0, false)}</td><td>{pct(q3.adjustedOperatingMargin, 0, false)} adj.</td></tr>
                <tr><td>Stock-based compensation</td><td>{usdMx(q3.stockBasedComp)}</td><td className="text-muted">gap between GAAP and adjusted margin</td></tr>
                <tr><td>Total contract value (TCV)</td><td>{usdMx(q3.tcv)}</td><td className="up">{pct(q3.tcvGrowthYoY, 0)} y/y</td></tr>
                <tr><td>US commercial remaining deal value</td><td>{usdMx(q3.usCommercialRDV)}</td><td className="up">{pct(q3.usCommercialRDVGrowthYoY, 0)} y/y</td></tr>
                <tr><td>FY2026 revenue guidance</td><td></td><td className="up">raised to {pct(q3.fy2026GuidanceGrowth, 0)}</td></tr>
                <tr><td>Stock the day after vs. options-implied move</td><td className={tone(q3.dayAfterMove)}>{pct(q3.dayAfterMove)}</td><td className="text-muted">±{pct(q3.optionsImpliedMove, 1, false)} implied</td></tr>
              </tbody>
            </table>
            <Src>{q3.source}, {dateLabel(q3.date)}. International = total − US commercial − US government (derived).</Src>
          </div>
        </Section>

        {/* ---------------------------------------------------------------- 6 */}
        <Section n={6} id="dcf" title="Interactive DCF" kicker="Move a slider or type a number and the value per share updates instantly. The math is a line-for-line copy of the spreadsheet's formulas.">
          <Sub>(a) PLTR reverse DCF: what growth is the price assuming?</Sub>
          <DcfExplorer defaults={dcfInputs} excelPerShare={dcf.excel.perShare} file={dcf.file} />
          <p className="mt-6 max-w-[68ch] text-[1.0625rem] leading-relaxed">
            At {usd(dcfInputs.price)}, the price implies about{" "}
            <span className="num text-accent">{pct(dcfInputs.growth, 1, false)}</span> revenue growth a year for five years, fading to {pct(dcfInputs.terminalGrowth, 0, false)} by year 10. That takes revenue from {usdM(dcfInputs.baseRevenue)} to {usdM(dcf.site.years[9].revenue, 0)}, about {num(dcf.site.years[9].revenue / dcfInputs.baseRevenue, 1)}× in ten years. The discount rate is {pct(dcf.site.discountRate, 2, false)}.
          </p>
          <Src>
            {dcf.file}, sheet &ldquo;{dcf.sheet}&rdquo;. Price: {dcf.notes.price.note}. Base revenue: {dcf.notes.baseRevenue.note}. Margin: {dcf.notes.opMargin.note}. 10Y: {dcf.notes.riskFree.note}. Beta: {dcf.notes.beta.note}. Cash: {dcf.notes.cash.note}. Shares: {dcf.notes.shares.note}.
          </Src>

          <Sub>(b) {PICK}: Bear / Base / Bull DCF</Sub>
          <JpmDcfExplorer models={jd.models} />
          <Src>
            {jd.models.Standard.file} and {jd.models.Bank.file} (Inputs, DCF and Comps tabs). Inputs: SEC 10-K / 10-Q XBRL (FY2023–FY2025, 9 months to Sep 30, 2026); price: Yahoo Finance Nov 27, 2026 close; discount rate {pct(jd.models.Standard.inputs.discountRate, 2, false)} = 10Y Treasury 4.91% (FRED DGS10, Nov 24) + Yahoo beta × 5% ERP.
          </Src>

          <Sub>{PICK} sensitivity: Base case value per share</Sub>
          <div className="grid gap-8 md:grid-cols-2">
            {(["Standard", "Bank"] as const).map((m) => {
              const sv = jd.models[m].sensitivity as { rates: number[]; terminalGrowth: number[]; perShare: number[][] };
              const price = jd.models[m].inputs.price as number;
              return (
                <div key={m}>
                  <div className="eyebrow mb-2">{m} version</div>
                  <table className="tbl">
                    <thead><tr><th className="text-muted">Discount ↓ / g →</th>{sv.terminalGrowth.map((g) => <th key={g}>{pct(g, 1, false)}</th>)}</tr></thead>
                    <tbody>
                      {sv.rates.map((r, i) => (
                        <tr key={r}>
                          <td>{pct(r, 2, false)}</td>
                          {sv.perShare[i].map((v, j) => (
                            <td key={j} className={i === 2 && j === 2 ? "text-accent" : v >= price ? "up" : "down"}>{usd(v)}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
          <Src>Base-case growth, margin and reinvestment held fixed; only the discount rate (rows) and long-term growth after year 10 (columns) change. Orange = Base case. Green = above the {usd(jd.models.Standard.inputs.price)} Nov 27 price used in the model, red = below. Same formulas as the workbooks (src/lib/jpmDcf.ts, checked to the cent in section 9).</Src>
          <div className="mt-6 max-w-[68ch]"><div className="brief"><p>{D.targetVsDcf}</p></div></div>

          <Sub>{PICK} vs. competitors</Sub>
          <table className="tbl max-w-[860px]">
            <thead><tr><th>Ticker</th><th>P/E</th><th>Fwd P/E</th><th>EV/EBITDA</th><th>Price/Book</th><th>Beta</th></tr></thead>
            <tbody>
              {jd.comps.rows.map((r: { ticker: string; name: string; pe: number | null; fwdPe: number | null; evEbitda: number | null; pb: number | null; beta: number | null }) => (
                <tr key={r.ticker}>
                  <td className={r.ticker === PICK ? "text-accent" : ""}>{r.ticker} <span className="text-muted">{r.name}</span></td>
                  {(["pe", "fwdPe", "evEbitda", "pb", "beta"] as const).map((k) => <td key={k}>{r[k] == null ? <span className="text-muted">n/m</span> : num(r[k] as number)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <Src>{jd.comps.source} {jd.comps.note}</Src>
        </Section>

        {/* ---------------------------------------------------------------- 7 */}
        <Section n={7} id="credit" title="Credit and interest rates">
          <table className="tbl max-w-[860px]">
            <thead><tr><th></th><th>PLTR</th><th>{PICK}</th></tr></thead>
            <tbody>
              <tr><td>Credit rating</td><td>{manual.credit.PLTR.rating}</td><td>{manual.credit.JPM.rating}</td></tr>
              <tr><td>Debt</td><td>{usdM(dcfInputs.debt)} (leases only)</td><td className="text-muted">large: banks fund with deposits and debt</td></tr>
              <tr>
                <td>Interest coverage, FY{annual[2].year}</td>
                <td className="text-muted">n/m: no interest-bearing debt</td>
                <td title="(pretax income + interest on long-term debt) ÷ interest on long-term debt">{num(annual[2].coverageLtd as number, 1)}× <span className="text-muted">long-term debt</span></td>
              </tr>
              <tr>
                <td>Interest coverage, incl. deposit interest</td>
                <td className="text-muted">n/m</td>
                <td>{num(annual[2].coverageTotal as number, 2)}× <span className="text-muted">all interest</span></td>
              </tr>
            </tbody>
          </table>
          <div className="mt-3 text-[0.95rem]"><Tex block math={String.raw`\text{Interest coverage} = \frac{\text{Pretax income} + \text{Interest expense}}{\text{Interest expense}}`} /></div>
          <Src>
            PLTR debt: {dcf.notes.debt.note}. {PICK}: {jpm.source}; FY{annual[2].year} pretax income {usdM(annual[2].pretax as number)}, interest on long-term debt {usdM(annual[2].interestExpenseLongTermDebt as number)}, total interest expense {usdM(annual[2].interestExpenseTotal as number)}. Ratings: {manual.credit.PLTR.ratingSource}. {manual.credit.JPM.ratingSource}.
          </Src>

          <Sub>If rates rise 1 percentage point</Sub>
          <table className="tbl max-w-[860px]">
            <thead><tr><th>Value per share</th><th>Now</th><th>Rate +1 pt</th><th>Change</th></tr></thead>
            <tbody>
              <tr>
                <td>PLTR reverse DCF ({pct(dcf.site.discountRate, 2, false)} → {pct(dcf.ratesUp1.discountRate, 2, false)})</td>
                <td>{usd(dcf.excel.perShare)}</td><td>{usd(dcf.ratesUp1.perShare)}</td><td className={tone(dcf.ratesUp1.change)}>{pct(dcf.ratesUp1.change)}</td>
              </tr>
              {(["Standard", "Bank"] as const).map((k) => (
                <tr key={k}>
                  <td>{PICK} Base, {k} version ({pct(jd.models[k].inputs.discountRate, 2, false)} → {pct(jd.models[k].ratesUp1.discountRate, 2, false)})</td>
                  <td>{usd(jd.models[k].scenarios.Base.perShare)}</td><td>{usd(jd.models[k].ratesUp1.perShare)}</td><td className={tone(jd.models[k].ratesUp1.change)}>{pct(jd.models[k].ratesUp1.change)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="h-6" />
          <Src>
            Each model re-run with the discount rate +1 point and every other input unchanged ({dcf.file}, {jd.models.Standard.file}, {jd.models.Bank.file}). All three lose 12–15%. {PICK} falls slightly more in percentage terms because its discount rate starts lower ({pct(jd.models.Standard.inputs.discountRate, 2, false)} vs. {pct(dcf.site.discountRate, 2, false)}), so one extra point is a bigger relative change. PLTR&apos;s value leans heavily on the far future (terminal value {pct(dcf.excel.tvShare, 0, false)} of EV).
          </Src>
        </Section>

        {/* ---------------------------------------------------------------- 8 */}
        <Section n={8} id="portfolio" title="Portfolio impact">
          <table className="tbl max-w-[860px]">
            <thead><tr><th>Scenario</th><th>PLTR weight</th><th>{PICK} weight</th><th>Volatility</th><th>Beta</th></tr></thead>
            <tbody>
              {Object.entries(scen).map(([k, s]) => {
                const w = s.weights as Record<string, number>;
                return (
                  <tr key={k} className={k === config.verdict.trade ? "bg-ink-2" : ""}>
                    <td>
                      {s.label}
                      {k === config.verdict.trade && <span className="eyebrow ml-3 text-accent">My trade</span>}
                    </td>
                    <td>{pct(w.PLTR ?? 0, 1, false)}</td>
                    <td>{pct(w[PICK] ?? 0, 1, false)}</td>
                    <td className={k !== "before" ? tone(scen.before.vol - s.vol) : ""}>{pct(s.vol, 1, false)}</td>
                    <td className={k !== "before" ? tone(scen.before.beta - s.beta) : ""}>{num(s.beta)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Src>
            Daily portfolio returns = Σ weight × stock return, {dateLabel(portfolio.window.start)} – {dateLabel(portfolio.window.end)}; volatility and beta use the formulas in section 4. Green = lower risk than before. Mix: {portfolio.assumption}
          </Src>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            {Object.entries(scen.before.weights).map(([t, w]) => (
              <span key={t} className="num text-[0.8125rem]"><span className={t === "PLTR" ? "text-accent" : "text-muted"}>{t}</span> {pct(w as number, 2, false)}</span>
            ))}
          </div>
          <Src>Class portfolio mix before the trade.</Src>

          <Sub>Why {PICK}: three other banks I tested</Sub>
          <table className="tbl max-w-[860px]">
            <thead><tr><th>Added at 1/17</th><th>Avg. correlation with our 16 holdings</th><th>Correlation with PLTR</th><th>Portfolio volatility</th><th>Portfolio beta</th></tr></thead>
            <tbody>
              {portfolio.candidates.map((c) => (
                <tr key={c.ticker} className={c.ticker === PICK ? "bg-ink-2" : ""}>
                  <td className={c.ticker === PICK ? "text-accent" : ""}>{c.ticker}</td>
                  <td>{num(c.avgCorrHoldings)}</td><td>{num(c.corrPltr)}</td>
                  <td className={tone(-c.volChange)}>{pct(c.vol, 1, false)} <span className="text-muted">({pct(c.volChange, 1)})</span></td>
                  <td className={tone(-c.betaChange)}>{num(c.beta)} <span className="text-muted">({c.betaChange > 0 ? "+" : ""}{num(c.betaChange)})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Src>{RISK_SRC} Each row keeps PLTR and adds that bank at an equal 1/17 weight; change is vs. the class portfolio today ({pct(scen.before.vol, 1, false)}, beta {num(scen.before.beta)}). Lower correlation = better diversifier.</Src>
          <>
              <div className="mt-6 max-w-[68ch]"><div className="brief"><p>{D.candidates}</p></div></div>
              <Sub>The pitch: risks, the bear case, and how much to buy</Sub>
              <div className="mt-6 max-w-[68ch]">
                <div className="eyebrow mb-2">Three biggest risks, most serious first</div>
                <ol className="brief">{D.risks.map((t, k) => <li key={k}>{t}</li>)}</ol>
                <div className="brief mt-4"><p>{D.bearCase}</p><p>{D.allocation}</p><p className="text-accent">{D.closing}</p></div>
              </div>
            </>
        </Section>

        {/* ---------------------------------------------------------------- 9 */}
        <Section n={9} id="test" title="Model test">
          <Sub>(a) My beta vs. Yahoo&apos;s</Sub>
          <div className="grid max-w-[860px] gap-6 md:grid-cols-2">
            <Stat label={`Mine: daily, ${risk.window.nReturns} returns vs SPY`} value={num(S.PLTR.beta)} note={RISK_SRC} />
            <Stat label="Yahoo: 5Y monthly" value={num(risk.yahooBeta.PLTR)} note={`${risk.yahooBeta.source}, ${risk.yahooBeta.date}`} />
          </div>
          <div className="brief mt-6 max-w-[68ch]">{config.betaExplanation.map((p, k) => <p key={k}>{p.replace("{N}", String(risk.window.nReturns)).replace("{END}", ASOF)}</p>)}</div>
          <Src>{RISK_SRC} Yahoo: {risk.yahooBeta.source}, {dateLabel(risk.yahooBeta.date)}.</Src>

          <Sub>(b) Does the site&apos;s DCF equal the spreadsheet?</Sub>
          <div className="max-w-[860px]">
            <ModelCheck inputs={dcfInputs} excel={dcf.excel.perShare} cell="C33" file={dcf.file} />
            <JpmModelCheck models={jd.models} />
          </div>
          <Src>PLTR: the spreadsheet value is the result Excel saved in cell C33. JPM: Excel&apos;s saved result in each workbook&apos;s value-per-share row (or, until the file has been saved in Excel, the same formulas recalculated by an independent formula engine). The site value is recalculated in your browser from the same inputs each time the page loads. ✓ means they agree to the cent.</Src>
        </Section>

        {/* ---------------------------------------------------------------- 10 */}
        <Section n={10} id="sources" title="Sources and build log">
          <Sub>Data sources</Sub>
          <ul className="brief max-w-[80ch]">
            <li>Daily closes, Sep 4 – {dateLabel(prices.asOf)}, all tickers: Nasdaq historical quotes API (api.nasdaq.com), {live ? <>fetched live (checked at most once a minute; last fetch {new Date(fetchedAt).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })} ET){failed.length > 0 && <>; saved copy from {dateLabel(prices.savedOn)} used for {failed.join(", ")}</>}</> : <>Nasdaq didn&apos;t answer, so this is the saved copy from {dateLabel(prices.savedOn)}</>}. Settled closes only. Not dividend-adjusted.</li>
            <li>Cross-check against my class price sheet ({prices.file}, Sep 3 – {dateLabel(prices.workbookEnd)}): Nasdaq and the sheet agree on {(prices.workbookVsNasdaq.overlap - prices.workbookVsNasdaq.disagreements).toLocaleString("en-US")} of {prices.workbookVsNasdaq.overlap.toLocaleString("en-US")} closes; the {prices.workbookVsNasdaq.disagreements} differences (at most {usd(prices.workbookVsNasdaq.maxDiff)}) are Nov 27 half-day values the sheet took from Google Finance.</li>
            <li>Risk-free rate: {risk.riskFree.source}, {dateLabel(risk.riskFree.date)}. 10-year Treasury: {dcf.notes.riskFree.note}.</li>
            <li>PLTR beta (Yahoo): {risk.yahooBeta.source}, {dateLabel(risk.yahooBeta.date)}.</li>
            <li>PLTR Q3 2026 figures: {q3.source}, {dateLabel(q3.date)}. Balance sheet and share count: Q3 2026 10-Q (via {dcf.file}).</li>
            <li>Valuation comps: {manual.comps.source}, {dateLabel(manual.comps.date)}.</li>
            <li>{PICK} financials: {jpm.source}. Retrieved {dateLabel(jpm.retrieved)}.</li>
            <li>Reverse DCF: {dcf.file} (my own workbook). {PICK} DCF: {jd.models.Standard.file} and {jd.models.Bank.file}.</li>
            <li>{PICK} comps: {jd.comps.source}</li>
            <li>Credit ratings: {manual.credit.JPM.ratingSource}. {manual.credit.PLTR.ratingSource}.</li>
            <li>Video: {config.video.caption}</li>
          </ul>

          <Sub>Key prompts</Sub>
          <ol className="brief max-w-[80ch]">
            {config.keyPrompts.map((k) => (
              <li key={k.prompt}>
                <span className="text-accent">&ldquo;{k.prompt}&rdquo;</span> <span className="src">({dateLabel(k.date)})</span>
                <div className="text-muted">{k.result}</div>
              </li>
            ))}
          </ol>

          <Sub>Borrowed feature</Sub>
          <BorrowedFeature />
          <p className="mt-4 text-[1rem]">
            Shout-out: thanks to <span className="text-accent">{config.borrowed.classmate}</span> for the idea behind <span className="text-accent">{config.borrowed.feature}</span>.
          </p>
        </Section>

        <footer className="section-rule py-10">
          <p className="src">
            Built with Next.js. No login. Prices are fetched from Nasdaq each time the page loads; every other number comes from a file in data/ through scripts/build-data.ts. Not investment advice. {config.author}, {config.course}.
          </p>
        </footer>
      </main>
    </>
  );
}
