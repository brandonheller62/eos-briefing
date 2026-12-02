"""Builds data/JPM_DCF_Standard.xlsx and data/JPM_DCF_Bank.xlsx (Part 2: Inputs, DCF Bear/Base/Bull, Comps).

Every fact comes from a file in data/raw (SEC XBRL company facts, Yahoo quote statistics).
Yellow = input. Orange = DRAFT judgment (scenario assumptions + reasons) for Brandon to review and rewrite.
Run with a Python that has openpyxl:  python scripts/make_jpm_workbooks.py
Then open each file in Excel once and save (or let the Claude session do it) so the formula results are stored.
"""
import json
import os

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")

YELLOW = PatternFill("solid", fgColor="FFF2CC")
DRAFT = PatternFill("solid", fgColor="FCE4D6")
HEAD = Font(bold=True)
TITLE = Font(bold=True, size=14)
NOTE = Font(italic=True, color="666666", size=9)
THIN = Border(bottom=Side(style="thin", color="999999"))
M = 1e6

# ------------------------------------------------------------------ facts
facts = json.load(open(os.path.join(RAW, "sec_JPM_companyfacts.json")))["facts"]["us-gaap"]


def fy(tag, year):
    best = None
    for x in facts[tag]["units"]["USD"]:
        if x["form"] == "10-K" and x.get("fp") == "FY" and x.get("start") == f"{year}-01-01" and x["end"] == f"{year}-12-31":
            if best is None or x["filed"] > best["filed"]:
                best = x
    return best["val"] / M


def period(tag, start, end, unit="USD"):
    for x in facts[tag]["units"][unit]:
        if x.get("start") == start and x["end"] == end:
            return x["val"]
    raise KeyError((tag, start, end))


def instant(tag, end):
    vals = [x for x in facts[tag]["units"]["USD"] if x["end"] == end and "start" not in x]
    return vals[-1]["val"] / M


TAGS = {
    "Revenue (net of interest expense)": "RevenuesNetOfInterestExpense",
    "Pretax income": "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
    "Income tax": "IncomeTaxExpenseBenefit",
    "Net income": "NetIncomeLoss",
}
YEARS = ["2023", "2024", "2025"]


def yahoo(t):
    r = json.load(open(os.path.join(RAW, f"yahoo_stats_{t}.json")))["quoteSummary"]["result"][0]
    g = lambda m, k: (r[m].get(k) or {}).get("raw") if isinstance(r[m].get(k), dict) else None
    return {
        "pe": g("summaryDetail", "trailingPE"),
        "fpe": g("summaryDetail", "forwardPE"),
        "evEbitda": g("defaultKeyStatistics", "enterpriseToEbitda"),
        "pb": g("defaultKeyStatistics", "priceToBook"),
        "beta": g("summaryDetail", "beta"),
    }


def yahoo_close(t, day):
    import datetime
    j = json.load(open(os.path.join(RAW, f"yahoo_{t}.json")))["chart"]["result"][0]
    for ts, c in zip(j["timestamp"], j["indicators"]["quote"][0]["close"]):
        if datetime.datetime.utcfromtimestamp(ts).date().isoformat() == day:
            return round(c, 2)
    raise KeyError(day)


# ------------------------------------------------------------------ draft scenarios (Brandon reviews these)
SCEN = ["Bear", "Base", "Bull"]
COMMON = {
    "growth": ([0.01, 0.05, 0.08],
               "DRAFT. Bear 1%: rate cuts shrink net interest income and loan growth stalls. Base 5%: close to JPM's long-run pace (FY2023-25 averaged about 7%, but 2023 was boosted by buying First Republic). Bull 8%: 2026 revenue is running about 15% above 2025, and part of that continues."),
    "terminal": ([0.025, 0.03, 0.03],
                 "DRAFT. Long-run growth after year 10, about nominal GDP. Bear is a bit lower because big banks are mature."),
}
MODELS = {
    "Standard": {
        "file": "JPM_DCF_Standard.xlsx",
        "about": "Same layout as the class template (and the PLTR reverse DCF): FCF = revenue x (margin x (1 - tax) - reinvestment), discounted at the cost of equity, then add cash and subtract debt.",
        "margin_label": "Pretax margin (stands in for operating margin)",
        "margin": ([0.36, 0.40, 0.43],
                   "DRAFT. FY2023-25 pretax margin averaged about 40%. Bear 36%: higher credit losses in a slowdown. Bull 43%: the 2026 level (about 43% so far) holds."),
        "reinv_label": "Reinvestment (% of revenue)",
        "reinv": ([0.03, 0.02, 0.01],
                  "DRAFT. Spending on technology and branches that the business needs to grow. Bear spends more to defend share; Bull spends less."),
    },
    "Bank": {
        "file": "JPM_DCF_Bank.xlsx",
        "about": "Bank version (cash flow to shareholders). A bank's 'debt' is its raw material, so there is no cash/debt step. Each year: net income minus the equity JPM must keep to grow (regulators require capital to grow with the balance sheet). What is left could be paid out as dividends and buybacks.",
        "margin_label": "Net margin (net income / revenue)",
        "margin": ([0.28, 0.31, 0.335],
                   "DRAFT. FY2023-25 net margin averaged about 32%. Bear 28%: credit losses rise and rate cuts squeeze lending profits. Bull 33.5%: matches 2026 so far (33.7%)."),
        "reinv_label": "Reinvestment: equity growth per 1% revenue growth",
        "reinv": ([1.2, 1.0, 0.8],
                  "DRAFT. 1.0 = equity has to grow as fast as revenue. Bear 1.2: stricter capital rules force JPM to keep more. Bull 0.8: capital relief frees money for buybacks."),
    },
}


def build(model):
    spec = MODELS[model]
    wb = Workbook()

    # ============================================================ Inputs
    ws = wb.active
    ws.title = "Inputs"
    ws["A1"] = f"JPM DCF ({model} version): inputs"
    ws["A1"].font = TITLE
    ws["A2"] = "Yellow cells are inputs. $ millions except per-share. Sources in column C."
    ws["A2"].font = NOTE

    price = yahoo_close("JPM", "2026-11-27")
    shares = period("WeightedAverageNumberOfDilutedSharesOutstanding", "2026-07-01", "2026-09-30", "shares") / M
    cash_due = instant("CashAndDueFromBanks", "2026-09-30")
    dep = instant("InterestBearingDepositsInBanks", "2026-09-30")
    ltd = instant("LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities", "2026-09-30")
    eq = instant("StockholdersEquity", "2026-09-30")
    beta = yahoo("JPM")["beta"]

    rows = [
        ("Company facts", None, None),
        ("Company", "JPMorgan Chase & Co. (NYSE: JPM)", ""),
        ("Share price ($)", price, "Yahoo Finance, Nov 27, 2026 close"),
        ("Diluted shares (millions)", round(shares, 3), "Q3 2026 10-Q, weighted-average diluted shares (SEC XBRL)"),
        ("Cash + deposits with banks ($M)", round(cash_due + dep, 1), f"10-Q 9/30/2026: cash and due from banks {cash_due:,.0f} + deposits with banks {dep:,.0f}"),
        ("Long-term debt ($M)", round(ltd, 1), "10-Q 9/30/2026 (SEC XBRL LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities)"),
        ("Book equity ($M)", round(eq, 1), "10-Q 9/30/2026, total stockholders' equity"),
        ("Tax rate (effective, last 12 months)", "=G27", "Income tax / pretax income, 12 months to Sep 30, 2026 (row 27)"),
        (None, None, None),
        ("Discount rate", None, None),
        ("10-year Treasury", 0.0491, "FRED DGS10, 2026-11-24 (same as PLTR workbook)"),
        ("Beta", beta, "Yahoo Finance, Beta (5Y monthly), retrieved Dec 2, 2026"),
        ("Equity risk premium", 0.05, "Same as PLTR workbook. CONFIRM with class template"),
        ("Discount rate = Rf + beta x ERP", "=B13+B14*B15", "Cost of equity (CAPM)"),
    ]
    r0 = 3
    for i, (a, b, c) in enumerate(rows):
        r = r0 + i
        if a:
            ws.cell(r, 1, a)
        if b is not None:
            ws.cell(r, 2, b)
            if not (isinstance(b, str) and b.startswith("=")) and a != "Company":
                ws.cell(r, 2).fill = YELLOW
        if c:
            ws.cell(r, 3, c).font = NOTE
        if b is None and a:
            ws.cell(r, 1).font = HEAD
    # row map: 5 price, 6 shares, 7 cash, 8 debt, 9 equity, 10 tax, 13 rf, 14 beta, 15 erp, 16 discount rate

    # 3 years from the 10-K + last 12 months
    ws["A19"] = "3 years from the 10-K (plus the last 12 months from the 10-Q)"
    ws["A19"].font = HEAD
    hdr = ["Item ($M)", "FY2023", "FY2024", "FY2025", "9M 2025", "9M 2026", "Last 12 mo (to Sep 30, 2026)"]
    for j, h in enumerate(hdr):
        c = ws.cell(20, 1 + j, h)
        c.font = HEAD
        c.border = THIN
    for i, (label, tag) in enumerate(TAGS.items()):
        r = 21 + i
        ws.cell(r, 1, label)
        for j, y in enumerate(YEARS):
            ws.cell(r, 2 + j, round(fy(tag, y), 1)).fill = YELLOW
        ws.cell(r, 5, round(period(tag, "2025-01-01", "2025-09-30") / M, 1)).fill = YELLOW
        ws.cell(r, 6, round(period(tag, "2026-01-01", "2026-09-30") / M, 1)).fill = YELLOW
        ws.cell(r, 7, f"=D{r}-E{r}+F{r}")
    # rows 21 revenue, 22 pretax, 23 tax, 24 net income
    ws["A25"] = "Pretax margin"
    ws["A26"] = "Net margin"
    ws["A27"] = "Effective tax rate"
    ws["A28"] = "Revenue growth"
    for j, col in enumerate("BCDEFG"):
        ws[f"{col}25"] = f"={col}22/{col}21"
        ws[f"{col}26"] = f"={col}24/{col}21"
        ws[f"{col}27"] = f"={col}23/{col}22"
    ws["C28"] = "=C21/B21-1"
    ws["D28"] = "=D21/C21-1"
    ws["F28"] = "=F21/E21-1"
    ws["A29"] = "Book equity, end of period"
    for col, end in [("B", "2023-12-31"), ("C", "2024-12-31"), ("D", "2025-12-31"), ("F", "2026-09-30")]:
        ws[f"{col}29"] = round(instant("StockholdersEquity", end), 1)
        ws[f"{col}29"].fill = YELLOW
    ws["A30"] = "Return on equity (net income / equity)"
    for col in "BCD":
        ws[f"{col}30"] = f"={col}24/{col}29"
    ws["A31"] = "Source: SEC EDGAR XBRL company facts, JPMorgan Chase & Co. (CIK 0000019617): FY2023-FY2025 10-Ks and the Q3 2026 10-Q. 9M = January-September. FY2023 includes the First Republic acquisition (May 2023)."
    ws["A31"].font = NOTE

    # ============================================================ DCF
    d = wb.create_sheet("DCF")
    d["A1"] = f"JPM DCF ({model} version): Bear / Base / Bull"
    d["A1"].font = TITLE
    d["A2"] = spec["about"]
    d["A2"].font = NOTE
    d["A3"] = "Orange = DRAFT assumptions and reasons. Review and rewrite each reason in your own words."
    d["A3"].font = NOTE
    for j, h in enumerate(["Assumption", "Bear", "Base", "Bull", "Reason"]):
        c = d.cell(5, 1 + j, h)
        c.font = HEAD
        c.border = THIN
    arows = [
        ("Revenue growth, years 1-5", *COMMON["growth"]),
        (spec["margin_label"], *spec["margin"]),
        (spec["reinv_label"], *spec["reinv"]),
        ("Terminal growth (after year 10)", *COMMON["terminal"]),
    ]
    for i, (label, vals, why) in enumerate(arows):
        r = 6 + i
        d.cell(r, 1, label)
        for j, v in enumerate(vals):
            d.cell(r, 2 + j, v).fill = DRAFT
        d.cell(r, 5, why).fill = DRAFT
        d.cell(r, 5).alignment = Alignment(wrap_text=True, vertical="top")
    # rows: 6 growth, 7 margin, 8 reinvestment, 9 terminal
    d["A10"] = "Base revenue: last 12 months ($M)"
    d["B10"] = "=Inputs!G21"
    d["A11"] = "Discount rate"
    d["B11"] = "=Inputs!B16"
    if model == "Bank":
        d["A12"] = "Starting book equity ($M)"
        d["B12"] = "=Inputs!B9"

    # Projection blocks: one per scenario, years 0-10 in columns B..L
    START = 15
    BLOCK = 13
    out_rows = {}
    for s, name in enumerate(SCEN):
        top = START + s * BLOCK
        sc = "BCD"[s]  # scenario column in the assumption table
        d.cell(top, 1, f"{name} case").font = HEAD
        d.cell(top + 1, 1, "Year")
        for y in range(11):
            d.cell(top + 1, 2 + y, y).font = HEAD
        labels = ["Growth", "Revenue"]
        if model == "Standard":
            labels += ["Free cash flow", "Discount factor", "PV of free cash flow"]
        else:
            labels += ["Net income", "Required equity", "Reinvestment (equity kept)", "Cash to shareholders", "Discount factor", "PV of cash to shareholders"]
        for k, lab in enumerate(labels):
            d.cell(top + 2 + k, 1, lab)
        rg, rrev = top + 2, top + 3
        d.cell(rrev, 2, "=$B$10")
        if model == "Bank":
            req = top + 5
            d.cell(req, 2, "=$B$12")
        for y in range(1, 11):
            col = chr(ord("B") + y)
            prev = chr(ord("B") + y - 1)
            g = f"${sc}$6" if y <= 5 else f"${sc}$6+(${sc}$9-${sc}$6)*{y - 5}/5"
            d[f"{col}{rg}"] = f"={g}"
            d[f"{col}{rrev}"] = f"={prev}{rrev}*(1+{col}{rg})"
            if model == "Standard":
                d[f"{col}{top + 4}"] = f"={col}{rrev}*(${sc}$7*(1-Inputs!$B$10)-${sc}$8)"
                d[f"{col}{top + 5}"] = f"=1/(1+$B$11)^{col}${top + 1}"
                d[f"{col}{top + 6}"] = f"={col}{top + 4}*{col}{top + 5}"
            else:
                ni, re_, rv, cf, df, pv = top + 4, top + 5, top + 6, top + 7, top + 8, top + 9
                d[f"{col}{ni}"] = f"={col}{rrev}*${sc}$7"
                d[f"{col}{re_}"] = f"={prev}{re_}*(1+{col}{rg}*${sc}$8)"
                d[f"{col}{rv}"] = f"={col}{re_}-{prev}{re_}"
                d[f"{col}{cf}"] = f"={col}{ni}-{col}{rv}"
                d[f"{col}{df}"] = f"=1/(1+$B$11)^{col}${top + 1}"
                d[f"{col}{pv}"] = f"={col}{cf}*{col}{df}"
        cfrow = top + 4 if model == "Standard" else top + 7
        dfrow = top + 5 if model == "Standard" else top + 8
        pvrow = top + 6 if model == "Standard" else top + 9
        out_rows[name] = (cfrow, dfrow, pvrow, sc)

    # Summary
    S = START + 3 * BLOCK + 1
    d.cell(S, 1, "Valuation summary").font = HEAD
    for j, name in enumerate(SCEN):
        d.cell(S + 1, 2 + j, name).font = HEAD
    lines = ["Sum of PV, years 1-10", "Terminal value at year 10", "PV of terminal value"]
    lines += ["Enterprise value", "Plus cash, minus debt"] if model == "Standard" else []
    lines += ["Equity value", "Value per share ($)", "Share price ($)", "Upside / downside", "Terminal value share of value"]
    for k, lab in enumerate(lines):
        d.cell(S + 2 + k, 1, lab)
    for j, name in enumerate(SCEN):
        col = "BCD"[j]
        cfrow, dfrow, pvrow, sc = out_rows[name]
        r = S + 2
        d[f"{col}{r}"] = f"=SUM(C{pvrow}:L{pvrow})"
        d[f"{col}{r + 1}"] = f"=L{cfrow}*(1+{sc}9)/($B$11-{sc}9)"
        d[f"{col}{r + 2}"] = f"={col}{r + 1}*L{dfrow}"
        if model == "Standard":
            d[f"{col}{r + 3}"] = f"={col}{r}+{col}{r + 2}"
            d[f"{col}{r + 4}"] = "=Inputs!$B$7-Inputs!$B$8"
            d[f"{col}{r + 5}"] = f"={col}{r + 3}+{col}{r + 4}"
            eqr = r + 5
        else:
            d[f"{col}{r + 3}"] = f"={col}{r}+{col}{r + 2}"
            eqr = r + 3
        d[f"{col}{eqr + 1}"] = f"={col}{eqr}/Inputs!$B$6"
        d[f"{col}{eqr + 2}"] = "=Inputs!$B$5"
        d[f"{col}{eqr + 3}"] = f"={col}{eqr + 1}/{col}{eqr + 2}-1"
        d[f"{col}{eqr + 4}"] = f"={col}{r + 2}/{col}{eqr}"
    per_share_row = S + 2 + lines.index("Value per share ($)")
    d.cell(per_share_row + 6, 1, "Formulas: " + (
        "FCF = revenue x (pretax margin x (1 - tax) - reinvestment). Terminal value = year-10 FCF x (1 + g) / (discount rate - g). Value per share = (EV + cash - debt) / diluted shares."
        if model == "Standard" else
        "Required equity grows with revenue: equity(t) = equity(t-1) x (1 + growth x reinvestment factor). Cash to shareholders = net income - increase in equity. Terminal value = year-10 cash x (1 + g) / (discount rate - g). Value per share = (PV of cash + PV of terminal value) / diluted shares."
    )).font = NOTE
    d.column_dimensions["A"].width = 44
    d.column_dimensions["E"].width = 70

    # ============================================================ Comps
    c = wb.create_sheet("Comps")
    c["A1"] = "JPM vs. 3 competitors (Yahoo Finance)"
    c["A1"].font = TITLE
    for j, h in enumerate(["Ticker", "Company", "P/E (trailing)", "Forward P/E", "EV/EBITDA", "Price/Book", "Beta (5Y monthly)"]):
        cc = c.cell(3, 1 + j, h)
        cc.font = HEAD
        cc.border = THIN
    names = {"JPM": "JPMorgan Chase", "BAC": "Bank of America", "WFC": "Wells Fargo", "C": "Citigroup"}
    for i, t in enumerate(["JPM", "BAC", "WFC", "C"]):
        y = yahoo(t)
        r = 4 + i
        c.cell(r, 1, t)
        c.cell(r, 2, names[t])
        for j, k in enumerate(["pe", "fpe", "evEbitda", "pb", "beta"]):
            v = y[k]
            cell = c.cell(r, 3 + j, round(v, 2) if v is not None else "n/a")
            cell.fill = YELLOW
    c["A8"] = "Peer average (excluding JPM)"
    for col in "CDF":
        c[f"{col}8"] = f"=AVERAGE({col}5:{col}7)"
    c["A10"] = "Source: Yahoo Finance quote statistics (quoteSummary), retrieved Dec 2, 2026 (live values that day, not Nov 27)."
    c["A11"] = "EV/EBITDA shows n/a for every bank on Yahoo: for a lender, interest is the cost of doing business, so EBITDA and EV aren't meaningful. Price/Book is the usual bank multiple instead."
    c["A12"] = "JPM trades at a premium to all three peers on P/E and Price/Book."
    for a in ("A10", "A11", "A12"):
        c[a].font = NOTE
    c.column_dimensions["A"].width = 30
    c.column_dimensions["B"].width = 20
    ws.column_dimensions["A"].width = 40
    ws.column_dimensions["B"].width = 34

    path = os.path.join(ROOT, "data", spec["file"])
    wb.save(path)
    print("wrote", path)


if __name__ == "__main__":
    for m in MODELS:
        build(m)
