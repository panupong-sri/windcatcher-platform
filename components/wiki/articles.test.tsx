import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WIKI_ARTICLES } from "./articles";
import { JENSEN_K } from "./figures/wakeMath";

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

describe("what the wiki says about the simulator", () => {
  const html = renderToStaticMarkup(<>{WIKI_ARTICLES.map((a) => <div key={a.id}>{a.content}</div>)}</>);

  it("names the wake decay the simulator uses", () => {
    const python = readFileSync("backend/app/services/pywake_calc.py", "utf8");
    expect(python).toContain(`JENSEN_DECAY = {'land': ${JENSEN_K.land}, 'sea': ${JENSEN_K.sea}}`);
    expect(html).toContain(`${JENSEN_K.land} on land`);
  });

  it("counts every turbine of the catalog", () => {
    const python = readFileSync("backend/app/services/wind_turbines.py", "utf8");
    const named = python.slice(python.indexOf("PRESETS = {")).match(/^ {4}'\w+': \{$/gm)!.length;
    const generic = python.match(/'GEN\w+': \(/g)!.length;
    expect(html).toContain(`The catalog holds ${named + generic} turbines`);
  });

  it("works the example through", () => {
    expect(html).toMatch(/Project IRR after tax<\/td><td[^>]*>\d+\.\d%/);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
});
