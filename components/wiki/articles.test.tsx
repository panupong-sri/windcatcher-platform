import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WIKI_ARTICLES } from "./articles";

const ids = WIKI_ARTICLES.map((a) => a.id);

describe("wiki articles", () => {
  it("have unique ids", () => {
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("render, and link only to articles that exist", () => {
    const html = WIKI_ARTICLES.map((a) => renderToStaticMarkup(<>{a.content}</>)).join("");
    const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
    expect(links.filter((l) => !ids.includes(l))).toEqual([]);
    expect(html).not.toMatch(/SolarHarvest|EnergyCraft/);
  });
});
