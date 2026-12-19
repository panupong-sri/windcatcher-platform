"use client";

import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { WIKI_ARTICLES } from "./articles";

const SECTIONS = Array.from(new Set(WIKI_ARTICLES.map((a) => a.section)));

export function WikiIndex() {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav className="sticky top-20 hidden h-fit space-y-6 lg:block">
        {SECTIONS.map((section) => (
          <div key={section}>
            <AnnotationLabel className="mb-2 block">{section}</AnnotationLabel>
            <ul className="space-y-1.5">
              {WIKI_ARTICLES.filter((a) => a.section === section).map((a) => (
                <li key={a.id}>
                  <a href={`#${a.id}`} className="text-sm text-ink-600 hover:text-blueprint-600 pointer-coarse:block pointer-coarse:py-1.5">
                    {a.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <details className="border border-paper-200 bg-card lg:hidden">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink-900">Contents</summary>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto border-t border-paper-200 p-4">
          {SECTIONS.map((section) => (
            <div key={section}>
              <AnnotationLabel className="mb-1 block">{section}</AnnotationLabel>
              <ul>
                {WIKI_ARTICLES.filter((a) => a.section === section).map((a) => (
                  <li key={a.id}>
                    <a
                      href={`#${a.id}`}
                      onClick={(e) => e.currentTarget.closest("details")?.removeAttribute("open")}
                      className="block py-2.5 text-sm text-ink-600"
                    >
                      {a.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>

      <div className="min-w-0 space-y-10">
        {WIKI_ARTICLES.map((a) => (
          <AnnotatedCard key={a.id} accent="blueprint" id={a.id} className="scroll-mt-24">
            <AnnotationLabel>{a.id}</AnnotationLabel>
            <h2 className="mt-1 font-heading text-xl font-semibold text-ink-900">{a.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{a.tagline}</p>
            <div className="mt-3">{a.content}</div>
          </AnnotatedCard>
        ))}
      </div>
    </div>
  );
}
