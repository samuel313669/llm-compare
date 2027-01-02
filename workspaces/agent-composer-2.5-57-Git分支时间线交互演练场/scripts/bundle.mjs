import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const engine = read("lib/git-engine.js").replace(/^export /gm, "");
const layout = read("lib/graph-layout.js").replace(/^export /gm, "");
const challenges = read("lib/challenges.js")
  .replace(/^import .*$/gm, "")
  .replace(/^export /gm, "");

const appJs = read("lib/app-shell.js");

const html = read("templates/index.template.html")
  .replace("<!-- INJECT_CSS -->", read("templates/styles.css"))
  .replace(
    "/* INJECT_JS */",
    [engine, layout, challenges, appJs].join("\n\n")
  );

fs.writeFileSync(path.join(root, "index.html"), html, "utf8");
console.log("Wrote index.html");