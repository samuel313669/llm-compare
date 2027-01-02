import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = [
  "src/constants.js",
  "src/geometry.js",
  "src/idm.js",
  "src/paths.js",
  "src/signals.js",
  "src/vehicles.js",
  "src/simulation.js",
  "src/renderer.js",
  "src/dashboard.js",
  "src/main.js",
];

function stripModuleSyntax(source) {
  return source
    .replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^export\s+\{[\s\S]*?\};?\s*$/gm, "")
    .replace(/^export\s+/gm, "");
}

const bundled = files
  .map((file) => {
    try {
      return `/* ${file} */\n${stripModuleSyntax(readFileSync(join(root, file), "utf8"))}`;
    } catch {
      return `/* ${file} missing */`;
    }
  })
  .join("\n\n");

const html = readFileSync(join(root, "src/index.template.html"), "utf8").replace(
  "/*__BUNDLE__*/",
  bundled,
);
writeFileSync(join(root, "index.html"), html);
console.log("bundled index.html");
