export const pct = (x: number, d = 1, sign = true) => {
  const r = Number((x * 100).toFixed(d)); // round first so tiny values never print as "−0.0%"
  return `${sign && r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(d)}%`;
};

/** $ millions, exact: 2313.4 → "$2,313.4M" */
export const usdMx = (m: number) => `$${m.toLocaleString("en-US", { maximumFractionDigits: 1 })}M`;

export const usd = (x: number, d = 2) =>
  `${x < 0 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;

/** $ millions → "$182.4B" or "$984M" */
export const usdM = (m: number, d = 1) =>
  Math.abs(m) >= 1000
    ? `${m < 0 ? "−" : ""}$${(Math.abs(m) / 1000).toFixed(d)}B`
    : `${m < 0 ? "−" : ""}$${Math.abs(m).toFixed(0)}M`;

export const num = (x: number, d = 2) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(d);

export const tone = (x: number) => (x > 0 ? "up" : x < 0 ? "down" : "");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dateLabel = (iso: string, year = true) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}${year ? `, ${y}` : ""}`;
};
