// Turns the app's wiki (components/wiki/articles.tsx) into Markdown pages for the GitHub Wiki.
// Run `npm run wiki -- <folder>`, where the folder is a clone of the repo's .wiki.git with the figure
// screenshots in images/. Stops when the wiki uses something it doesn't know, so nothing is dropped silently.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Children, createElement, Fragment, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const SITE = "https://windcatcher-platform.vercel.app";
const REPO = "https://github.com/panupong-sri/WindCatcher-Platform";
const out = process.argv[2];
if (!out) throw new Error("Give the folder to write to: npm run wiki -- <folder>");

const server = await createServer({
  configFile: false,
  appType: "custom",
  logLevel: "error",
  resolve: { alias: { "@": join(import.meta.dirname, "..") } },
  server: { middlewareMode: true, ws: false, watch: null },
  // Formulas are copied as TeX, never drawn. Vite can't read react-katex's named exports.
  plugins: [{ name: "no-katex", enforce: "pre", resolveId: (id) => (id === "react-katex" ? "\0katex" : null), load: (id) => (id === "\0katex" ? "export const BlockMath = null, InlineMath = null;" : null) }],
  ssr: { noExternal: ["react-katex"] },
  optimizeDeps: { noDiscovery: true, include: [] },
});
const load = (file) => server.ssrLoadModule(`/components/wiki/${file}`);

try {
  const { WIKI_ARTICLES } = await load("articles.tsx");
  const { WikiFormula } = await load("WikiFormula.tsx");
  const { H3, P, Source, WikiCallout, WikiLink, WikiRefTable, WikiVars } = await load("WikiPrimitives.tsx");
  const { FinanceExample } = await load("figures/finance.tsx");
  const figures = new Map();
  for (const file of ["resource", "turbine", "wake"])
    for (const [name, component] of Object.entries(await load(`figures/${file}.tsx`)))
      if (/(Figure|Diagram)$/.test(name)) figures.set(component, name);

  // GitHub takes a page's title from its file name, where a hyphen is a space.
  const slug = (a) => a.title.replaceAll("&", "and").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
  const url = (a) => `${REPO}/wiki/${slug(a)}`;
  const problems = [];

  const escape = (text) => text.replace(/[\\`*_[\]<>|~]/g, "\\$&");
  // Two dollar signs in one paragraph could be read as maths.
  const money = (text) => ((text.match(/\$/g) ?? []).length > 1 ? text.replaceAll("$", "<span>$</span>") : text);
  const plain = (html) =>
    html.replace(/<[^>]+>/g, "").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&amp;", "&");
  const nameOf = (type) => (typeof type === "string" ? `<${type}>` : type.name || String(type));

  function target(to) {
    if (!to.startsWith("w-")) return SITE + to;
    const article = WIKI_ARTICLES.find((a) => a.id === to);
    if (!article) throw new Error(`Link to an article that doesn't exist: ${to}`);
    return url(article);
  }

  function inline(node) {
    return Children.toArray(node)
      .map((child) => {
        if (!isValidElement(child)) return escape(String(child));
        const { type, props } = child;
        if (type === Fragment) return inline(props.children);
        if (type === "strong") return `**${inline(props.children)}**`;
        if (type === "em") return `*${inline(props.children)}*`;
        if (type === "a" || type === Source) return `[${inline(props.children)}](${props.href})`;
        if (type === WikiLink) return `[${inline(props.children)}](${target(props.to)})`;
        throw new Error(`No Markdown for ${nameOf(type)} inside a paragraph`);
      })
      .join("");
  }
  const text = (node) => money(inline(node).replace(/\s+/g, " ").trim());

  function figure(type, name, article) {
    const html = renderToStaticMarkup(createElement(type));
    const title = plain(html.match(/<span[^>]*>(.*?)<\/span>/)[1]);
    const caption = html.match(/<figcaption[^>]*>(.*?)<\/figcaption>/s);
    const image = `images/${name}.png`;
    if (!existsSync(join(out, image))) problems.push(`Screenshot missing: ${image}`);
    const live = `${SITE}/wiki#${article.id}`;
    return [`[![${escape(title)}](${image})](${live})`, caption && money(escape(plain(caption[1]))), `[Try it live →](${live})`].filter(Boolean).join("\n\n");
  }

  function blocks(node, article) {
    return Children.toArray(node).map((child) => {
      if (!isValidElement(child)) throw new Error(`Loose text in ${article.id}: ${child}`);
      const { type, props } = child;
      if (type === Fragment) return blocks(props.children, article);
      if (type === "p" || type === P) return text(props.children);
      if (type === "h3" || type === H3) return `## ${text(props.children)}`;
      if (type === "ul" || type === "ol")
        return Children.toArray(props.children).map((li, i) => `${type === "ol" ? `${i + 1}.` : "-"} ${text(li.props.children)}`).join("\n");
      if (type === WikiFormula) return ["```math\n" + props.tex + "\n```", props.caption && `*${text(props.caption)}*`].filter(Boolean).join("\n\n");
      if (type === WikiVars) return props.items.map((v) => `- $\`${v.symbol}\`$: ${text(v.desc)}`).join("\n");
      if (type === WikiRefTable) {
        const row = (cells) => `| ${cells.map(text).join(" | ")} |`;
        return [row(props.head), `|${" --- |".repeat(props.head.length)}`, ...props.rows.map(row)].join("\n");
      }
      if (type === WikiCallout) return `> [!${{ tip: "TIP", info: "NOTE", warn: "WARNING" }[props.variant]}]\n> ${text(props.children)}`;
      if (type === FinanceExample) return blocks(FinanceExample(), article);
      if (figures.has(type)) return figure(type, figures.get(type), article);
      throw new Error(`No Markdown for ${nameOf(type)} in ${article.id}`);
    }).flat().join("\n\n");
  }

  const sections = [...new Set(WIKI_ARTICLES.map((a) => a.section))];
  const contents = (line) =>
    sections.map((s) => `**${s}**\n\n${WIKI_ARTICLES.filter((a) => a.section === s).map(line).join("\n")}`).join("\n\n");

  const pages = {
    Home: [
      `[WindCatcher](${SITE}) shows where wind power is cheap, estimates what a turbine makes in a year, designs wind farms with their wakes, and works out what they cost and earn. This wiki explains the data and physics behind each number.`,
      `It is the same text as the [wiki in the app](${SITE}/wiki), where the figures are interactive. To run or change the platform, see the [README](${REPO}#readme).`,
      "## Contents",
      contents((a) => `- [${escape(a.title)}](${url(a)}): ${escape(a.tagline)}`),
    ].join("\n\n"),
    _Sidebar: [`**[Home](${REPO}/wiki)**`, contents((a) => `- [${escape(a.title)}](${url(a)})`), `**[Open WindCatcher](${SITE})**`].join("\n\n"),
    _Footer: `[Open WindCatcher](${SITE}) · [Code](${REPO}) · [Data sources](${SITE}/#sources) · MIT License`,
  };
  for (const a of WIKI_ARTICLES) pages[slug(a)] = `*${escape(a.tagline)}*\n\n${blocks(a.content, a)}`;

  if (problems.length) throw new Error(problems.join("\n"));
  mkdirSync(out, { recursive: true });
  for (const [name, body] of Object.entries(pages)) writeFileSync(join(out, `${name}.md`), `${body}\n`);
  console.log(`${Object.keys(pages).length} files written to ${out}`);
} finally {
  await server.close();
}
