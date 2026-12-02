"use client";

import { useState } from "react";
import { jpmDcf, type JpmInputs, type JpmModel, type JpmScenario } from "@/lib/jpmDcf";
import { pct, usd, num } from "@/lib/format";

type ModelData = {
  file: string;
  excelSaved: boolean;
  inputs: JpmInputs;
  scenarios: Record<string, { inputs: JpmScenario; perShare: number; reference: number; referenceBy: string }>;
  labels: Record<keyof JpmScenario, string>;
  reasons: Record<keyof JpmScenario, string>;
  about: string;
};

const SCEN = ["Bear", "Base", "Bull"] as const;

export function JpmDcfExplorer({ models }: { models: Record<JpmModel, ModelData> }) {
  const [model, setModel] = useState<JpmModel>("Standard");
  const [scen, setScen] = useState<(typeof SCEN)[number]>("Base");
  const m = models[model];
  const preset = m.scenarios[scen].inputs;
  const [over, setOver] = useState<Partial<JpmScenario & { discountRate: number }>>({});
  const s: JpmScenario = { ...preset, ...over };
  const inputs = { ...m.inputs, discountRate: over.discountRate ?? m.inputs.discountRate };
  const valid = inputs.discountRate > s.terminalGrowth + 0.005;
  const out = jpmDcf(model, inputs, s);
  const untouched = Object.keys(over).length === 0;
  const ref = m.scenarios[scen].reference;

  const knobs: { key: keyof JpmScenario | "discountRate"; label: string; min: number; max: number; isPct: boolean }[] = [
    { key: "growth", label: m.labels.growth, min: -0.05, max: 0.15, isPct: true },
    { key: "margin", label: m.labels.margin, min: 0.15, max: 0.55, isPct: true },
    { key: "reinvestment", label: m.labels.reinvestment, min: model === "Bank" ? 0 : 0, max: model === "Bank" ? 2 : 0.1, isPct: model === "Standard" },
    { key: "discountRate", label: "Discount rate (cost of equity)", min: 0.06, max: 0.16, isPct: true },
    { key: "terminalGrowth", label: m.labels.terminalGrowth, min: 0, max: 0.05, isPct: true },
  ];
  const get = (k: (typeof knobs)[number]["key"]) => (k === "discountRate" ? inputs.discountRate : s[k]);

  const btn = (active: boolean) =>
    `num border px-3 py-1.5 text-[0.8125rem] transition-colors duration-150 ${active ? "border-accent text-accent" : "border-line hover:border-accent"}`;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-6">
        <div className="flex gap-2" role="group" aria-label="Model">
          {(["Standard", "Bank"] as JpmModel[]).map((x) => (
            <button key={x} className={btn(model === x)} aria-pressed={model === x} onClick={() => { setModel(x); setOver({}); }}>
              {x} version
            </button>
          ))}
        </div>
        <div className="flex gap-2" role="group" aria-label="Scenario">
          {SCEN.map((x) => (
            <button key={x} className={btn(scen === x)} aria-pressed={scen === x} onClick={() => { setScen(x); setOver({}); }}>
              {x}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-6 max-w-[72ch] text-[1rem] leading-relaxed text-muted">{m.about}</p>

      <div className="panel grid gap-8 p-6 md:grid-cols-[1fr_17rem] md:p-8">
        <div className="space-y-5">
          {knobs.map((k) => (
            <label key={k.key} className="block">
              <div className="mb-2 flex items-baseline justify-between gap-4">
                <span className="text-[1rem]">{k.label}</span>
                <span className="flex items-center gap-1">
                  <input
                    type="number"
                    className="num w-24 border border-line bg-ink px-2 py-1 text-right text-[0.875rem]"
                    step={k.isPct ? 0.1 : 0.05}
                    value={k.isPct ? +(get(k.key) * 100).toFixed(2) : +get(k.key).toFixed(2)}
                    onChange={(e) => e.target.value !== "" && setOver((o) => ({ ...o, [k.key]: Number(e.target.value) / (k.isPct ? 100 : 1) }))}
                    aria-label={k.label}
                  />
                  <span className="num w-3 text-muted">{k.isPct ? "%" : "×"}</span>
                </span>
              </div>
              <input type="range" min={k.min} max={k.max} step={0.0005} value={get(k.key)} onChange={(e) => setOver((o) => ({ ...o, [k.key]: Number(e.target.value) }))} aria-label={k.label} />
            </label>
          ))}
          <button className={btn(false)} onClick={() => setOver({})}>Reset to {scen} case</button>
        </div>

        <div className="flex flex-col gap-5 border-line md:border-l md:pl-8">
          <div>
            <div className="eyebrow">{scen} · value per share</div>
            <div className="num mt-2 text-[2.5rem] leading-none text-accent" aria-live="polite">{valid ? usd(out.perShare) : "n/a"}</div>
            <div className="src mt-2">vs. price {usd(m.inputs.price)} (Nov 27 close)</div>
            {valid && <div className={`num mt-1 text-[0.9375rem] ${out.upside > 0 ? "up" : "down"}`}>{pct(out.upside)} {out.upside > 0 ? "upside" : "downside"}</div>}
            {!valid && <p className="src mt-2 text-down">Discount rate must be above long-term growth.</p>}
          </div>
          <dl className="num grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-[0.8125rem]">
            <dt className="text-muted">Tax rate (12 mo)</dt><dd>{pct(m.inputs.taxRate, 1, false)}</dd>
            <dt className="text-muted">Base revenue (12 mo)</dt><dd>${(m.inputs.baseRevenue / 1000).toFixed(1)}B</dd>
            <dt className="text-muted">Terminal value share</dt><dd>{pct(out.tvShare, 0, false)}</dd>
          </dl>
          <div className={`src border-t border-line pt-3 ${untouched ? "" : "opacity-50"}`}>
            {untouched ? (
              <>
                {m.excelSaved ? "Spreadsheet" : "Spreadsheet (formula engine)"}: {usd(ref)} · Site: {usd(out.perShare)}{" "}
                <span className={out.perShare.toFixed(2) === ref.toFixed(2) ? "up" : "down"}>{out.perShare.toFixed(2) === ref.toFixed(2) ? "✓ match to the cent" : "✗ differs"}</span>
              </>
            ) : (
              <>Inputs changed. Reset to compare with the spreadsheet.</>
            )}
          </div>
        </div>
      </div>

      <table className="tbl mt-8 max-w-[860px]">
        <thead>
          <tr><th>Assumption ({model})</th>{SCEN.map((x) => <th key={x}>{x}</th>)}</tr>
        </thead>
        <tbody>
          {(["growth", "margin", "reinvestment", "terminalGrowth"] as const).map((k) => (
            <tr key={k}>
              <td>{m.labels[k]}</td>
              {SCEN.map((x) => {
                const v = m.scenarios[x].inputs[k];
                return <td key={x}>{k === "reinvestment" && model === "Bank" ? `${num(v, 1)}×` : pct(v, 1, false)}</td>;
              })}
            </tr>
          ))}
          <tr>
            <td className="text-accent">Value per share</td>
            {SCEN.map((x) => <td key={x} className="text-accent">{usd(m.scenarios[x].perShare)}</td>)}
          </tr>
        </tbody>
      </table>
      <ul className="mt-6 max-w-[80ch] space-y-2 text-[0.95rem] leading-relaxed">
        {(["growth", "margin", "reinvestment", "terminalGrowth"] as const).map((k) => (
          <li key={k}><span className="eyebrow mr-2 text-accent">{m.labels[k]}</span>{m.reasons[k]}</li>
        ))}
      </ul>
    </div>
  );
}
