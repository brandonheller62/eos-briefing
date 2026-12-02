// Hand-built SVG charts. No chart library: every mark is drawn from the JSON produced by scripts/build-data.ts.
import { dateLabel } from "@/lib/format";

type Series = { name: string; values: number[]; color: string; dashed?: boolean };

export function IndexChart({ dates, series, yLabel }: { dates: string[]; series: Series[]; yLabel: string }) {
  const W = 760, H = 340, L = 52, R = 78, T = 16, B = 42;
  const all = series.flatMap((s) => s.values);
  const lo = Math.floor(Math.min(...all) / 5) * 5;
  const hi = Math.ceil(Math.max(...all) / 5) * 5;
  const x = (k: number) => L + (k / (dates.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const yTicks: number[] = [];
  for (let v = lo; v <= hi; v += hi - lo > 40 ? 10 : 5) yTicks.push(v);
  const monthStarts = dates.map((d, k) => [d, k] as const).filter(([d], k) => k === 0 || d.slice(5, 7) !== dates[k - 1].slice(5, 7));
  // Space end labels so they never collide.
  const ends = series.map((s) => ({ s, y: y(s.values.at(-1)!) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${series.map((s) => s.name).join(", ")} indexed to 100`}>
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 100 ? "var(--muted)" : "var(--line-soft)"} strokeWidth={1} strokeDasharray={v === 100 ? "2 3" : undefined} />
          <text x={L - 8} y={y(v) + 4} textAnchor="end" className="num" fontSize={11} fill="var(--muted)">{v}</text>
        </g>
      ))}
      {monthStarts.map(([d, k]) => (
        <g key={d}>
          <line x1={x(k)} x2={x(k)} y1={H - B} y2={H - B + 5} stroke="var(--line)" />
          <text x={x(k)} y={H - B + 18} textAnchor="middle" className="num" fontSize={11} fill="var(--muted)">{dateLabel(d, false)}</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="var(--line)" />
      <text x={14} y={T + (H - T - B) / 2} transform={`rotate(-90 14 ${T + (H - T - B) / 2})`} textAnchor="middle" fontSize={11} fill="var(--muted)" className="num">{yLabel}</text>
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--muted)" className="num">Trading day, 2026</text>
      {series.map((s) => (
        <polyline key={s.name} fill="none" stroke={s.color} strokeWidth={s.dashed ? 1.25 : 1.75} strokeDasharray={s.dashed ? "4 3" : undefined} strokeLinejoin="round"
          points={s.values.map((v, k) => `${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} />
      ))}
      {ends.map(({ s, y: ly }) => (
        <text key={s.name} x={W - R + 8} y={ly + 4} fontSize={11} className="num" fill={s.color}>
          {s.name} {s.values.at(-1)!.toFixed(1)}
        </text>
      ))}
    </svg>
  );
}

export function BarChart({
  labels,
  values,
  format,
  yLabel,
  color = "var(--accent)",
  hatched,
}: {
  labels: string[];
  values: number[];
  format: (v: number) => string;
  yLabel: string;
  color?: string;
  hatched?: boolean[];
}) {
  const W = 340, H = 220, L = 14, R = 8, T = 22, B = 40;
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const y = (v: number) => T + ((max - v) / (max - min || 1)) * (H - T - B);
  const bw = (W - L - R) / labels.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={yLabel}>
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke={color} strokeWidth="1.5" />
        </pattern>
      </defs>
      <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--line)" />
      {values.map((v, k) => {
        const x0 = L + k * bw + bw * 0.22;
        const top = Math.min(y(v), y(0));
        const h = Math.abs(y(v) - y(0));
        const c = v < 0 ? "var(--down)" : color;
        return (
          <g key={labels[k]}>
            <rect x={x0} y={top} width={bw * 0.56} height={Math.max(h, 1)} fill={hatched?.[k] ? "url(#hatch)" : c} stroke={hatched?.[k] ? c : "none"} />
            <text x={x0 + bw * 0.28} y={v < 0 ? y(0) - 6 : top - 6} textAnchor="middle" fontSize={11} className="num" fill="var(--paper)">{format(v)}</text>
            <text x={x0 + bw * 0.28} y={H - B + 17} textAnchor="middle" fontSize={11} className="num" fill="var(--muted)">{labels[k]}</text>
          </g>
        );
      })}
      <text x={(L + W - R) / 2} y={H - 4} textAnchor="middle" fontSize={10.5} fill="var(--muted)" className="num">{yLabel}</text>
    </svg>
  );
}

export function Heatmap({ labels, matrix, highlight = [] }: { labels: string[]; matrix: number[][]; highlight?: string[] }) {
  const n = labels.length;
  const cell = 30, L = 48, T = 48;
  const W = L + n * cell + 4, H = T + n * cell + 4;
  const fill = (v: number) => {
    const a = Math.min(1, Math.abs(v));
    const base = v >= 0 ? "var(--accent)" : "var(--down)";
    return `color-mix(in srgb, ${base} ${Math.round(a * 85)}%, var(--ink))`;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[640px]" role="img" aria-label="Correlation of daily returns between class holdings">
      {labels.map((t, k) => (
        <g key={t}>
          <text x={L - 6} y={T + k * cell + cell / 2 + 4} textAnchor="end" fontSize={10} className="num" fill={highlight.includes(t) ? "var(--accent)" : "var(--muted)"}>{t}</text>
          <text x={L + k * cell + cell / 2} y={T - 8} textAnchor="start" fontSize={10} className="num" fill={highlight.includes(t) ? "var(--accent)" : "var(--muted)"} transform={`rotate(-50 ${L + k * cell + cell / 2} ${T - 8})`}>{t}</text>
        </g>
      ))}
      {matrix.map((row, i) =>
        row.map((v, j) => (
          <g key={`${i}-${j}`}>
            <title>{`${labels[i]} / ${labels[j]}: ${v.toFixed(2)}`}</title>
            <rect x={L + j * cell} y={T + i * cell} width={cell - 1} height={cell - 1} fill={fill(v)} />
            <text x={L + j * cell + cell / 2} y={T + i * cell + cell / 2 + 3.5} textAnchor="middle" fontSize={8.5} className="num" fill={Math.abs(v) > 0.55 ? "var(--ink)" : "var(--paper)"}>
              {i === j ? "" : v.toFixed(2).replace("0.", ".").replace("-.", "−.")}
            </text>
          </g>
        )),
      )}
    </svg>
  );
}
