#!/bin/sh
# Refreshes data/raw/nasdaq_*.json from Nasdaq's free historical-quotes API (same endpoint as market-monitor).
# Only settled closes come back during market hours' days after the close; run after 4 pm ET for today's close.
cd "$(dirname "$0")/../data/raw" || exit 1
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
TO=$(date +%Y-%m-%d)
for t in SPY PLTR IGV JPM ORCL SOFI CEG NVDA ELF CROX JNJ WMT GILD NBIX LLY TTWO CVX AAPL AVGO; do
  ac=stocks; { [ "$t" = SPY ] || [ "$t" = IGV ]; } && ac=etf
  curl -s --max-time 15 -A "$UA" -H "Accept: application/json" \
    "https://api.nasdaq.com/api/quote/$t/historical?assetclass=$ac&fromdate=2026-09-01&todate=$TO&limit=200" -o "nasdaq_$t.json" && echo "pulled $t"
done
