// Writes public/licenses.txt: the licence of everything the site is built on.
// Run `npm run licenses` after changing dependencies.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const read = (...p) => readFileSync(join(...p), "utf8").replace(/\r\n/g, "\n").trim();
const kept = [
  ["PyWake", "pywake.txt"],
  ["Inter typeface", "inter.txt"],
  ["Space Grotesk typeface", "spacegrotesk.txt"],
  ["IBM Plex Mono typeface", "ibmplexmono.txt"],
].map(([name, file]) => [name, read("scripts/licenses", file)]);

const missing = [];
const byText = new Map();
for (const [path, info] of Object.entries(JSON.parse(read("package-lock.json")).packages)) {
  if (!path || info.dev || !existsSync(path)) continue;
  const name = `${path.split("node_modules/").pop()} ${info.version}`;
  const files = readdirSync(path).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f) && !/\.(js|ts|json)$/i.test(f));
  if (!files.length) missing.push(`${name}: ${info.license ?? "not stated"}`);
  else {
    const text = files.map((f) => read(path, f)).join("\n\n");
    byText.set(text, [...(byText.get(text) ?? []), name]);
  }
}

const part = (names, text) => `${"=".repeat(78)}\n${names}\n${"=".repeat(78)}\n\n${text}\n`;
const out = [
  "Licences of the software, data tools and typefaces used by WindCatcher.\n",
  ...kept.map(([name, text]) => part(name, text)),
  ...[...byText].map(([text, names]) => part([...new Set(names)].sort().join("\n"), text)),
  part("Packages that ship no licence file, with the licence they declare", [...new Set(missing)].sort().join("\n")),
];
writeFileSync("public/licenses.txt", out.join("\n"));
console.log(`${kept.length + byText.size} licence texts, ${missing.length} without a file`);
