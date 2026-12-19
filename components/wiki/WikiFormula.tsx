"use client";

import { BlockMath } from "react-katex";

export function WikiFormula({ tex, caption }: { tex: string; caption?: string }) {
  return (
    <div className="my-3 border border-paper-200 bg-paper-50 px-4 py-3 text-sm">
      <div className="overflow-x-auto">
        <BlockMath math={tex} />
      </div>
      {caption && <p className="mt-2 text-xs text-muted-foreground">{caption}</p>}
    </div>
  );
}
