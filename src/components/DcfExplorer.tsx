"use client";

import { useMemo, useState } from "react";
import { reverseDcf, solveImpliedGrowth, type ReverseDcfInputs } from "@/lib/dcf";
import { usd, pct, usdM } from "@/lib/format";

type Knob = {
  key: "growth" | "opMargin" | "discountRate" | "terminalGrowth";
  label: string;
  cell: string;
  min: number;
  max: number;
  step: number;
};

const KNOBS: Knob[] = [
  { key: "growth", label: "Revenue growth, years 1–5", cell: "C17", min: 0, max: 0.9, step: 0.0001 },
  { key: "opMargin", label: "Operating margin", cell: "C6", min: 0.1, max: 0.7, step: 0.0001 },
  { key: "discountRate", label: "Discount rate", cell: "C18", min: 0.07, max: 0.2, step: 0.0001 },
  { key: "terminalGrowth", label: "Long-term growth", cell: "C12", min: 0, max: 0.05, step: 0.0001 },
];

export function DcfExplorer({ defaults, excelPerShare, file }: { defaults: ReverseDcfInputs; excelPerShare: number; file: string }) {
  const base = useMemo(() => ({ ...defaults, discountRate: defaults.riskFree + defaults.beta * defaults.erp }), [defaults]);
  const [v, setV] = useState(base);
  const out = reverseDcf(v);
  const isDefault = KNOBS.every((k) => v[k.key] === base[k.key]);
  const valid = (v.discountRate ?? 0) > v.terminalGrowth + 0.005;
  const set = (k: Knob["key"], x: number) => setV((s) => ({ ...s, [k]: Math.min(k === "growth" ? 2 : 1, Math.max(-0.5, x)) }));

  return (
    <div className="panel grid gap-8 p-6 md:grid-cols-[1fr_17rem] md:p-8">
      <div className="space-y-6">
        {KNOBS.map((k) => (
          <label key={k.key} className="block">
            <div className="mb-2 flex items-baseline justify-between gap-4">
              <span className="text-[1rem]">
                {k.label} <span className="src">({file} {k.cell})</span>
              </span>
              <span className="flex items-center gap-1">
                <input
                  type="number"
                  className="num w-24 border border-line bg-ink px-2 py-1 text-right text-[0.875rem]"
                  step={0.01}
                  value={+((v[k.key] ?? 0) * 100).toFixed(2)}
                  onChange={(e) => e.target.value !== "" && set(k.key, Number(e.target.value) / 100)}
                  aria-label={`${k.label} in percent`}
                />
                <span className="num text-muted">%</span>
              </span>
            </div>
            <input type="range" min={k.min} max={k.max} step={k.step} value={v[k.key] ?? 0} onChange={(e) => set(k.key, Number(e.target.value))} aria-label={k.label} />
          </label>
        ))}
        <div className="flex flex-wrap gap-3 pt-2">
          <button className="num border border-line px-3 py-1.5 text-[0.8125rem] transition-colors duration-150 hover:border-accent" onClick={() => setV(base)}>
            Reset to spreadsheet
          </button>
          <button
            className="num border border-line px-3 py-1.5 text-[0.8125rem] transition-colors duration-150 hover:border-accent"
            onClick={() => {
              const g = solveImpliedGrowth(v);
              if (g != null) setV((s) => ({ ...s, growth: g }));
            }}
          >
            Goal Seek: growth that equals the price
          </button>
        </div>
        <p className="src">
          Discount rate default = 10Y Treasury {pct(defaults.riskFree, 2, false)} + beta {defaults.beta} × ERP {pct(defaults.erp, 1, false)}. Years 6–10 fade evenly to long-term growth. FCF = revenue × (margin × (1 − tax {pct(defaults.taxRate, 0, false)}) − reinvestment {pct(defaults.reinvestment, 0, false)}).
        </p>
      </div>

      <div className="flex flex-col gap-5 border-line md:border-l md:pl-8">
        <div>
          <div className="eyebrow">Value per share</div>
          <div className="num mt-2 text-[2.5rem] leading-none text-accent" aria-live="polite">
            {valid ? usd(out.perShare) : "n/a"}
          </div>
          <div className="src mt-2">vs. price {usd(defaults.price)} (Nov 27 close)</div>
          {valid && (
            <div className={`num mt-1 text-[0.9375rem] ${Math.abs(out.gap) < 0.005 ? "text-muted" : out.gap > 0 ? "up" : "down"}`}>
              {Math.abs(out.gap) < 0.005 ? "= the market price" : `${pct(out.perShare / defaults.price - 1)} ${out.gap > 0 ? "upside" : "downside"}`}
            </div>
          )}
          {!valid && <p className="src mt-2 text-down">Discount rate must be above long-term growth.</p>}
        </div>
        <dl className="num grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[0.8125rem]">
          <dt className="text-muted">Enterprise value</dt><dd>{usdM(out.ev)}</dd>
          <dt className="text-muted">+ Net cash</dt><dd>{usdM(out.netCash)}</dd>
          <dt className="text-muted">Terminal value share</dt><dd>{pct(out.tvShare, 0, false)}</dd>
          <dt className="text-muted">Year-10 revenue</dt><dd>{usdM(out.year10Revenue, 0)}</dd>
        </dl>
        <div className={`src border-t border-line pt-3 ${isDefault ? "" : "opacity-50"}`}>
          {isDefault ? (
            <>
              Spreadsheet C33: {usd(excelPerShare)} · Site: {usd(out.perShare)}{" "}
              <span className="up">{out.perShare.toFixed(2) === excelPerShare.toFixed(2) ? "✓ match to the cent" : "✗ differs"}</span>
            </>
          ) : (
            <>Inputs changed. Reset to compare with the spreadsheet.</>
          )}
        </div>
      </div>
    </div>
  );
}
