#!/bin/sh
# Refreshes data/raw/nasdaq_*.json from Nasdaq's free historical-quotes API (same endpoint as market-monitor).
# Only settled closes come back during market hours' days after the close; run after 4 pm ET for today's close.
# Each file is replaced only when the new download parses and has price rows, so a failed pull
# (offline, rate-limited, API error) keeps the last good data. Always exits 0 so `npm run dev` still starts.
cd "$(dirname "$0")/../data/raw" || exit 0
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
TO=$(date +%Y-%m-%d)
ok=0; bad=""
for t in SPY PLTR IGV JPM ORCL SOFI CEG NVDA ELF CROX JNJ WMT GILD NBIX LLY TTWO CVX AAPL AVGO BAC WFC C; do
  ac=stocks; { [ "$t" = SPY ] || [ "$t" = IGV ]; } && ac=etf
  tmp="nasdaq_$t.json.tmp"
  if curl -sf --max-time 15 -A "$UA" -H "Accept: application/json" \
       "https://api.nasdaq.com/api/quote/$t/historical?assetclass=$ac&fromdate=2026-09-01&todate=$TO&limit=200" -o "$tmp" \
     && python3 -c "import json,sys; r=json.load(open(sys.argv[1]))['data']['tradesTable']['rows']; sys.exit(0 if r else 1)" "$tmp" 2>/dev/null; then
    mv "$tmp" "nasdaq_$t.json"; ok=$((ok+1))
  else
    rm -f "$tmp"; bad="$bad $t"
  fi
done
latest=$(python3 -c "import json; print(json.load(open('nasdaq_PLTR.json'))['data']['tradesTable']['rows'][0]['date'])" 2>/dev/null)
echo "pull-nasdaq: $ok/22 refreshed; latest close $latest${bad:+; kept old data for:$bad}"
exit 0
