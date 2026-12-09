# EOS 2026 Briefing: PLTR Keep or Sell?

One-page briefing site for Quantitative Finance EOS 2026 by Brandon Heller. Verdict: keep PLTR, add JPM.

Live site: https://eos-briefing.vercel.app

## How it works

- `data/`: source files. Excel workbooks (PLTR reverse DCF, JPM DCF, stats), Nasdaq and SEC downloads in `data/raw/`, hand-entered figures in `data/manual/`.
- `scripts/build-data.ts`: reads `data/` and writes `src/data/*.json`, checking every number against its source.
- `src/lib/live.ts`: fetches Nasdaq closes each time the page loads and computes the price-based numbers. Falls back to the saved copy if Nasdaq does not answer within 8 seconds.
- `src/config.ts`: the verdict, analysis text, video and borrowed feature.

## Run it

```
npm install
npm run dev     # saves fresh prices, builds data, starts http://localhost:3000
npm run build   # production build plus the number-check table
```

Correlation heatmap idea borrowed from James.
