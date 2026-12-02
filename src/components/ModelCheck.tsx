"use client";

import { useEffect, useState } from "react";
import { reverseDcf, type ReverseDcfInputs } from "@/lib/dcf";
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
