import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const shell = fs.readFileSync(path.join(src, "shell.html"), "utf8");
const css = fs.readFileSync(path.join(src, "app.css"), "utf8");
const core = fs.readFileSync(path.join(src, "core.js"), "utf8");
const app = fs.readFileSync(path.join(src, "app.js"), "utf8");

if (!shell.includes("/*__CSS__*/") || !shell.includes("/*__CORE__*/") || !shell.includes("/*__APP__*/")) {
  throw new Error("shell.html missing /*__CSS__*/ /*__CORE__*/ /*__APP__*/ placeholders");
}

const out = shell
  .replace("/*__CSS__*/", () => css)
  .replace("/*__CORE__*/", () => core)
  .replace("/*__APP__*/", () => app);
const dest = path.join(root, "index.html");
fs.writeFileSync(dest, out, "utf8");
console.log(`Built index.html (${(Buffer.byteLength(out) / 1024).toFixed(1)} KB)`);
