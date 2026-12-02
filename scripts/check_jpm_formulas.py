"""Recalculates the JPM workbooks with the `formulas` engine (an Excel formula evaluator, no Excel needed)
and saves the results to data/raw/jpm_engine_values.json. build-data.ts uses these as the reference until the
workbooks have been opened and saved in Excel; after that it uses Excel's own stored results.
Run: python scripts/check_jpm_formulas.py   (needs: pip install formulas openpyxl)
"""
import json
import os

import formulas
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = {}
for model, f in [("Standard", "JPM_DCF_Standard.xlsx"), ("Bank", "JPM_DCF_Bank.xlsx")]:
    p = os.path.join(ROOT, "data", f)
    sol = formulas.ExcelModel().loads(p).finish().calculate()
    vals = {}
    for k, v in sol.items():
        ks = str(k).upper()
        if "!" in ks:
            sheet = ks.split("]")[-1].split("'!")[0].strip("'")
            cell = ks.split("!")[1]
            try:
                vals[f"{sheet}!{cell}"] = v.value[0][0]
            except Exception:
                pass
    ws = openpyxl.load_workbook(p)["DCF"]
    row = next(r[0].row for r in ws.iter_rows() if r[0].value == "Value per share ($)")
    out[model] = {
        "file": f,
        "perShareRow": row,
        "perShare": {s: float(vals[f"DCF!{c}{row}"]) for s, c in zip(["Bear", "Base", "Bull"], "BCD")},
        "taxRate": float(vals["INPUTS!B10"]),
        "baseRevenue": float(vals["INPUTS!G21"]),
        "discountRate": float(vals["INPUTS!B16"]),
    }
json.dump(out, open(os.path.join(ROOT, "data", "raw", "jpm_engine_values.json"), "w"), indent=2)
print(json.dumps(out, indent=2))
