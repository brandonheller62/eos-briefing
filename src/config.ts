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
    pltrTarget: "[BRANDON WRITES THIS: 12-month price target, e.g. $___]",
    /** Which section-8 scenario is the trade: "keep" (keep PLTR, add JPM) or "sell" (sell PLTR, buy JPM). */
    trade: "keep" as "keep" | "sell",
    pickTarget: "[BRANDON WRITES THIS: JPM 12-month price target, e.g. $___]",
    reasoning: [
      "[BRANDON WRITES THIS: your decision and reasoning, in your own words. Add as many paragraphs as you like.]",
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
