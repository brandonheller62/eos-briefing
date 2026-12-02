# EOS 2026 briefing: PLTR keep or sell?

One-page static site for Quantitative Finance EOS 2026.

- `data/`: source files (price sheet, reverse DCF workbook, Yahoo/SEC downloads in `data/raw/`, hand-entered figures in `data/manual/`)
- `scripts/build-data.ts`: reads `data/` and writes `src/data/*.json`. No number is typed into a component.
- `src/config.ts`: every placeholder Brandon fills in (search for `[BRANDON`)
- `npm run build`: data step, static export to `out/`, then the number-check table
