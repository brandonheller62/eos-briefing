// Everything written by hand for the briefing lives here: the verdict, video, analysis text and borrowed feature.
// No numbers go in this file: those come from data/ through scripts/build-data.ts.

export const config = {
  title: "PLTR: keep or sell?",
  course: "Quantitative Finance · EOS 2026",
  author: "Brandon Heller",
  due: "December 14, 2026",

  /* 1. The verdict. Rubric: you must write the decision and the reasoning yourself. */
  verdict: {
    pltrDecision: "Keep",
    pltrTarget: "$200",
    /** Which section-8 scenario is the trade: "keep" (keep PLTR, add JPM) or "sell" (sell PLTR, buy JPM). */
    trade: "keep" as "keep" | "sell",
    pickTarget: "$355",
    // Brandon's own words (Dec 3, 2026); grammar cleaned and prices updated to the Dec 4 close on Dec 7.
    reasoning: [
      "JPMorgan (JPM): $355 target. JPM closed at $317.85 on Dec 4, 2026, so $355 is about 12% upside, or about 14% including the dividend. The bank is very profitable: excluding a one-time securities loss, it earned a 21% return on tangible common equity last quarter. Its forward P/E of 13.08 (as of Dec 2) implies about $25 in next-year EPS. If earnings grow about 6% to $26.50 and the stock keeps a 13.5x multiple, that gives roughly $355. I'm below the $374 analyst consensus because costs are outpacing revenue: expenses rose 12% while revenue rose 8%. Bottom line: JPM is a best-in-class bank that's already fairly priced, so I expect steady gains, not a big jump.",
      "Palantir (PLTR): $200 target. PLTR closed at $177.92 on Dec 4, 2026, so $200 is about 12% upside, with a very wide range around it. The business is booming: revenue rose 96% last quarter to $2.3 billion, and management raised full-year guidance to roughly 91% growth. The problem is the price. At a forward P/E of 80.10 (as of Dec 2), investors are paying about 80 times next year's EPS of roughly $2.30. If earnings grow about 45% to $3.35 and the multiple cools to 60x as growth slows, the stock lands near $200. That's the base case. A stumble could send it toward $120, and if growth stays above 70%, it could reach $270. Bottom line: the company is great, but the stock already prices in years of great results.",
    ],
  },

  /* 2. Related video, 1 to 3 minutes. Paste the normal YouTube link (watch?v=... or youtu.be/...). */
  video: {
    url: "https://www.youtube.com/watch?v=S6S4gFtl1VU",
    caption: "CNBC Television, Nov 3, 2026 (2:00): Palantir CEO Alex Karp on Q3 results and the boom in its US commercial business. Alternative (1:14): youtube.com/watch?v=-Ctu4BHBKTo, analysts on the slowdown in total contract value.",
  },

  /* Written analysis for the rubric items. Every number is on the site with a source. */
  analysis: {
    /* Part 1, step 2: the economy and competition */
    pltrEconomy:
      "Rates hit PLTR through its valuation, not its business. It has no debt and about $10.6B of cash (Sep 30, 2026), so higher rates don't raise its costs; its cash earns more. But most of its value sits far in the future: in my reverse DCF, 60% of the value is the terminal value, and a 1-point higher discount rate cuts the value about 12% (section 7). That's why PLTR swings harder than the market when Treasury yields move. Its customers are less rate-sensitive: US government revenue ($953M last quarter) depends on federal budgets, and US commercial customers grew 148% even with the 10-year Treasury near 4.9%.",
    pltrCompetition:
      "What protects PLTR's profits: years of security clearances and deployments inside US defense and intelligence agencies, which are slow and expensive for a rival to copy, and high switching costs once its software runs a customer's operations. US commercial remaining deal value rose 79% to $6.5B, so customers are signing multi-year commitments. What could hurt it in the next year: Microsoft, Amazon, Google, Snowflake and Databricks all sell AI and data tools, and cheaper AI models could make its software easier to replace. The early warning is new deals: total contract value grew only 6% year over year in Q3 while revenue grew 96%.",
    /* Part 1, step 3: the trigger */
    pltrTrigger:
      "My trigger: I'd sell PLTR if US commercial revenue growth falls below 50% year over year for two quarters in a row (it was 148% in Q3 2026), or if total contract value shrinks year over year for two quarters (it grew only 6% in Q3). Either would mean the roughly 58% a year growth the price assumes (my reverse DCF) isn't going to happen.",

    /* Part 2, step 1: the sector */
    sectorForces: [
      "Interest rates. Net interest income (what JPM earns on loans and bonds minus what it pays on deposits) was $95.4B in FY2025, about 52% of revenue. Where the Fed takes rates decides how wide that spread is.",
      "Trading and deal activity. Noninterest income (trading, investment banking, asset management, card fees) is the other 48%, and it's growing fastest: $79.4B in the first nine months of 2026, up 20% from a year earlier, while net interest income rose 11%.",
      "Credit and regulation. Loan losses rise in a slowdown (JPM set aside $14.2B in FY2025), and capital rules decide how much profit banks can pay out instead of holding back.",
    ],
    sectorRates:
      "How banks usually do when rates move: rising rates usually help at first, because loan rates reset faster than deposit rates, so net interest income grows (JPM's went from $89.3B in FY2023 to $95.4B in FY2025). Rates that rise too fast hurt the value of bonds banks hold and push some borrowers into default, as in the 2023 regional bank failures. Falling rates squeeze lending spreads but usually lift trading, mortgage and deal activity. JPM is less exposed than most banks because almost half its revenue is fees.",

    /* Part 2, step 2: why JPM over the other banks */
    candidates:
      "I tested JPM against three other big US banks. All four lower the portfolio's volatility and beta when added. Wells Fargo actually spreads our risk slightly more (lowest correlation with our holdings and with PLTR), so this was a judgment call. I picked JPM for the business: it earns about 16–19% on its equity, gets almost half its revenue from fees, and has the highest price-to-book of the group (2.46×), which shows the market trusts its earnings more. The extra risk reduction from WFC is a fraction of a percentage point.",

    /* Part 2, step 3: costs, returns, funding */
    costs:
      "Most of JPM's costs are fixed in the short run: technology, buildings and salaried staff. Pay is $54.5B, 57% of noninterest expense, and bonuses move with revenue, so part of it is variable. If revenue rose 10% with costs flat, pretax profit would rise about 25%; if costs also rose 5%, about 19%. That operating leverage works in reverse too.",
    returns:
      "JPM earns more on its investments than its money costs. Return on equity was 16.1% in FY2025 and about 19% (annualized) so far in 2026, against a cost of equity of about 10% (my DCF discount rate).",
    funding:
      "JPM pays for growth mostly with customer deposits ($2.78 trillion on Sep 30, 2026, 55% of its assets), plus $460B of long-term debt. It doesn't sell new shares; it buys them back. In FY2025 it paid out $48.2B ($31.6B of buybacks and $16.6B of dividends), 85% of its net income, and kept the rest to grow its equity.",

    /* Part 2, steps 4-5: target vs DCF, risks, bear case, size, closing */
    targetVsDcf:
      "Why my $355 target is above my DCF base case ($310): a free-cash-flow DCF fits a bank poorly, because deposits and loans are a bank's raw material, not debt and investment. I use the DCF as a floor and set the target from earnings: about $26.50 of EPS × 13.5 times earnings ≈ $355. The DCF bull case ($424) shows $355 is reachable if growth holds near 2026's pace.",
    risks: [
      "Falling rates squeeze lending income. Net interest income is about half of revenue; if the Fed cuts faster than expected, it shrinks. My DCF bear case (1% growth) assumes this.",
      "A recession raises loan losses. JPM set aside $14.2B for bad loans in FY2025; a downturn could multiply that and cut earnings.",
      "Costs keep outgrowing revenue. In Q3 2026 noninterest expense rose 12% while revenue rose 8%. If that continues, margins shrink even in a good economy.",
    ],
    bearCase:
      "What someone betting against JPM believes: it's a bank at the top of the cycle, priced for perfection. It trades at 2.46× book value, more than double Citigroup (1.03×), and its 2026 earnings are lifted by unusually strong trading and deal fees that could fade. Why I think they're wrong: the premium is earned. JPM makes 16–19% on its equity against a cost of about 10%, its credit ratings are strong (A1 / A / AA−), and most of its 2026 growth came from fees, not a one-time rate windfall. Even my DCF base case is close to today's price, so the downside if the bull story fails is limited.",
    allocation:
      "How much to buy: keep PLTR and add JPM at the same weight as every other holding, 1/17 of the portfolio, or about 5.9%. That lowers both the portfolio's volatility and its beta (table above) without selling our winner.",
    closing:
      "My strongest reason to buy: JPM gives the portfolio a high-quality bank that earns well above its cost of capital, returns most of its profit to shareholders, and is priced for modest growth, so we aren't paying for a miracle the way we are with PLTR.",
  },

  /* 9a. Beta comparison. {N} and {END} are filled in from the price data. */
  betaExplanation: [
    "The two betas measure different things. Mine uses {N} daily returns from Sep 4 to {END}, measured against SPY. Yahoo's uses 60 monthly returns over five years against the S&P 500.",
    "A short window is dominated by recent events. In this quarter PLTR moved about twice as much as SPY on a typical day, and the window includes the November selloff, when SPY fell about 11% from its peak. Five years of monthly data average across calmer periods. They also smooth out daily noise that doesn't carry over from one day to the next.",
    "For the discount rate I used Yahoo's 1.61, because about three months of daily data is too short to estimate a long-run beta reliably.",
  ],

  /* 10. Build log: key prompts. */
  keyPrompts: [
    { date: "2026-12-03", prompt: "can you use the same free nasdaq api to pull", result: "Prices moved to Nasdaq's free historical API, the same one my market-monitor site uses." },
    { date: "2026-12-07", prompt: "credit the heatmap to james", result: "Shout-out added next to the heatmap." },
    { date: "2026-12-07", prompt: "for the jpm and pltr write up fix the grammar and correct dates", result: "Caught a Dec 2 close labeled Dec 3; prices and upside corrected." },
    { date: "2026-12-07", prompt: "is anything missing from the website check back with the rubric", result: "Found and added the missing trigger, sensitivity table, candidate stocks and JPM funding." },
    { date: "2026-12-09", prompt: "make prices refresh on every reload - pull from nasdaq api same as market monitor", result: "Prices now load live from Nasdaq, refreshed at most once a minute." },
  ],

  /* 10. Borrowed feature + shout-out. Fill both, then build the feature in src/components/BorrowedFeature.tsx */
  borrowed: {
    feature: "the correlation heatmap",
    classmate: "James",
    link: "", // optional link to their briefing
  },
} as const;

export function youtubeEmbed(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}
