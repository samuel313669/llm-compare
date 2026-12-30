import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

const html = read("src/shell.html")
  .replace("/*__CSS__*/", read("src/app.css"))
  .replace("/*__CORE__*/", read("src/core.js"))
  .replace("/*__APP__*/", read("src/app.js"));

if (html.includes("/*__")) {
  throw new Error("build placeholder remains");
}
if (/\bTODO\b/.test(html)) {
  throw new Error("TODO found in built html");
}

fs.writeFileSync(path.join(root, "index.html"), html);
console.log("built index.html", html.length, "bytes");
