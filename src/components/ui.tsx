import katex from "katex";

export function Section({
  n,
  id,
  title,
  kicker,
  children,
}: {
  n: number;
  id: string;
  title: string;
  kicker?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="section-rule scroll-mt-16 py-14 md:py-20">
      <div className="mb-8 grid gap-3 md:grid-cols-[7rem_1fr]">
        <div className="eyebrow pt-1">
          <span className="text-accent">{String(n).padStart(2, "0")}</span> / 10
        </div>
        <div>
          <h2 className="display text-[2rem] md:text-[2.75rem]">{title}</h2>
          {kicker && <p className="mt-3 max-w-[62ch] text-[1.0625rem] leading-relaxed text-muted">{kicker}</p>}
        </div>
      </div>
      <div className="md:pl-[7.75rem]">{children}</div>
    </section>
  );
}

/** Source caption: required under every chart, table and figure. */
export function Src({ children }: { children: React.ReactNode }) {
  return <p className="src mt-3">{children}</p>;
}

export function Placeholder({ children }: { children: React.ReactNode }) {
  return <span className="placeholder">{children}</span>;
}

export function Tex({ math, block = false }: { math: string; block?: boolean }) {
  const html = katex.renderToString(math, { displayMode: block, throwOnError: true, output: "html" });
  return block ? <div className="tex-block" dangerouslySetInnerHTML={{ __html: html }} /> : <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Stat({
  label,
  value,
  className = "",
  note,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
  note?: string;
}) {
  return (
    <div className="border-t border-line pt-3" title={note}>
      <div className="eyebrow">{label}</div>
      <div className={`num mt-1.5 text-[1.5rem] ${className}`}>{value}</div>
    </div>
  );
}

export function Sub({ children }: { children: React.ReactNode }) {
  return <h3 className="eyebrow mb-4 mt-12 text-accent first:mt-0">{children}</h3>;
}
