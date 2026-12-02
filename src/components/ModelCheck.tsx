"use client";

import { useEffect, useState } from "react";
import { reverseDcf, type ReverseDcfInputs } from "@/lib/dcf";
import { jpmDcf, type JpmInputs, type JpmModel, type JpmScenario } from "@/lib/jpmDcf";
import { usd } from "@/lib/format";

/** Runs the DCF in the visitor's browser and compares it with the value Excel saved in the workbook. */
export function ModelCheck({ inputs, excel, cell, file }: { inputs: ReverseDcfInputs; excel: number; cell: string; file: string }) {
  const [site, setSite] = useState<number | null>(null);
  useEffect(() => setSite(reverseDcf(inputs).perShare), [inputs]);
  const ok = site != null && site.toFixed(2) === excel.toFixed(2);
  return (
    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-6 border-y border-line py-6">
      <div>
        <div className="eyebrow">Spreadsheet · {file} {cell}</div>
        <div className="num mt-2 text-[2rem]">{usd(excel)}</div>
        <div className="src">{excel.toFixed(10)}</div>
      </div>
      <div>
        <div className="eyebrow">This site · computed in your browser</div>
        <div className="num mt-2 text-[2rem]">{site == null ? "…" : usd(site)}</div>
        <div className="src">{site == null ? "" : site.toFixed(10)}</div>
      </div>
      <div className={`num text-[2.5rem] leading-none ${ok ? "up" : "down"}`} aria-label={ok ? "Match" : "No match"}>
        {site == null ? "" : ok ? "✓" : "✗"}
      </div>
    </div>
  );
}

type JpmModels = Record<JpmModel, { file: string; excelSaved: boolean; inputs: JpmInputs; scenarios: Record<string, { inputs: JpmScenario; reference: number }> }>;

/** Same check for the six JPM values (2 models × Bear/Base/Bull), computed in the visitor's browser. */
export function JpmModelCheck({ models }: { models: JpmModels }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <table className="tbl mt-6">
      <thead><tr><th>JPM</th><th>Spreadsheet</th><th>This site</th><th></th></tr></thead>
      <tbody>
        {(["Standard", "Bank"] as JpmModel[]).flatMap((m) =>
          ["Bear", "Base", "Bull"].map((s) => {
            const ref = models[m].scenarios[s].reference;
            const site = ready ? jpmDcf(m, models[m].inputs, models[m].scenarios[s].inputs).perShare : null;
            const ok = site != null && site.toFixed(2) === ref.toFixed(2);
            return (
              <tr key={m + s}>
                <td>{m} · {s}</td>
                <td>{usd(ref)}</td>
                <td>{site == null ? "…" : usd(site)}</td>
                <td className={ok ? "up" : "down"}>{site == null ? "" : ok ? "✓" : "✗"}</td>
              </tr>
            );
          }),
        )}
      </tbody>
    </table>
  );
}
