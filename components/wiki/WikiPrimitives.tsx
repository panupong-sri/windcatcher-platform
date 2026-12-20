import { InlineMath } from "react-katex";
import { cn } from "@/lib/utils";

export function WikiVars({ items }: { items: { symbol: string; desc: string }[] }) {
  return (
    <ul className="my-3 space-y-1 text-sm text-ink-600">
      {items.map((v, i) => (
        <li key={i} className="flex gap-2">
          <span className="shrink-0 font-mono text-ink-900">
            <InlineMath math={v.symbol} />
          </span>
          <span>— {v.desc}</span>
        </li>
      ))}
    </ul>
  );
}

export function WikiRefTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="my-4 overflow-x-auto border border-paper-200">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-paper-50 text-left text-xs text-muted-foreground uppercase">
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-mono font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-paper-100">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2 text-ink-600">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CALLOUT_STYLES = {
  tip: "border-positive/30 bg-positive/5 text-ink-700",
  info: "border-blueprint-300 bg-blueprint-50 text-ink-700",
  warn: "border-solar-300 bg-solar-50 text-ink-700",
};

export function WikiCallout({ variant, children }: { variant: keyof typeof CALLOUT_STYLES; children: React.ReactNode }) {
  return <div className={cn("my-3 border p-3 text-sm", CALLOUT_STYLES[variant])}>{children}</div>;
}

export function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1 mt-4 font-heading text-base font-semibold text-ink-900">{children}</h3>;
}

export function P({ children }: { children: React.ReactNode }) {
  return <p className="my-2 text-sm text-ink-600">{children}</p>;
}

/** Link to another article ("w-…") or page ("/…"). */
export function WikiLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <a href={to.startsWith("w-") ? `#${to}` : to} className="text-blueprint-600 hover:underline">
      {children}
    </a>
  );
}

/** Link to a source on another site. */
export function Source({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
      {children}
    </a>
  );
}
