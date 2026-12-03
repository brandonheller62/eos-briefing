// Everything Brandon fills in by hand lives here. Search the project for "[BRANDON" to find every gap.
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
    // Brandon's own words (Dec 3, 2026). Prices quoted here are Dec 3 closes, later than the site's Nov 27 data.
    reasoning: [
      "JPMorgan (JPM): $355 target. JPM trades around $321.75 as of dec 3rd, so $355 is about 10% upside, or about 12% with the dividend. The bank is very profitable: it earned a 21% return on tangible common equity last quarter once you strip out a one-time securities loss, and its forward P/E of 13.08 implies about $25 in next-year EPS. If earnings grow about 6% to $26.50 and the stock keeps its 13.5x multiple, you get roughly $355. I'm below the $374 analyst consensus because costs are outpacing revenue: expenses rose 12% while revenue rose 8%. Bottom line: JPM is a best-in-class bank that's already priced fairly, so expect steady gains, not a big jump.",
      "Palantir (PLTR): $200 target. PLTR closed at $183.84 as of december 3rd, so $200 is about 9% upside, with a very wide range around it. The business is booming: revenue rose 96% last quarter to $2.3 billion, and management raised full-year guidance to roughly 91% growth. The problem is the price. At a forward P/E of 80.10, investors are paying about 80 times next year's EPS of roughly $2.30. If earnings grow about 45% to $3.35 and the multiple cools to 60x as growth slows, the stock lands near $200. That's the base case. A stumble could send it toward $120, and if growth stays above 70% it could reach $270. Bottom line: the company is great, but the stock already prices in years of great results.",
    ],
  },

  /* 2. Related video, 1 to 3 minutes. Paste the normal YouTube link (watch?v=... or youtu.be/...). */
  video: {
    url: "https://www.youtube.com/watch?v=S6S4gFtl1VU",
    caption: "CNBC Television, Nov 3, 2026 (2:00): Palantir CEO Alex Karp on Q3 results and the boom in its US commercial business. Alternative (1:14): youtube.com/watch?v=-Ctu4BHBKTo, analysts on the slowdown in total contract value.",
  },

  /* 9a. Beta comparison. This draft states the facts; edit it into your own words if your teacher wants that. */
  betaExplanation: [
    "The two betas measure different things. Mine uses 58 daily returns from Sep 4 to Nov 27, 2026, measured against SPY. Yahoo's uses 60 monthly returns over five years against the S&P 500.",
    "A short window is dominated by recent events. In this quarter PLTR moved about twice as much as SPY on a typical day, and the window includes the November selloff, when SPY fell about 11% from its peak. Five years of monthly data average across calmer periods. They also smooth out daily noise that doesn't carry over from one day to the next.",
    "For the discount rate I used Yahoo's 1.61, because 58 days is too short to estimate a long-run beta reliably.",
  ],

  /* 10. Borrowed feature + shout-out. Fill both, then build the feature in src/components/BorrowedFeature.tsx */
  borrowed: {
    feature: "[BRANDON: feature name]",
    classmate: "[BRANDON: classmate's name]",
    link: "", // optional link to their briefing
  },
} as const;

export function youtubeEmbed(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : null;
}
