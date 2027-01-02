import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
const js = ["weave-core.js", "presets.js", "renderer.js", "export.js", "app.js"]
  .map((name) => fs.readFileSync(path.join(root, "src", name), "utf8"))
  .join("\n");
const html = fs
  .readFileSync(path.join(root, "src", "index.template.html"), "utf8")
  .replace("/*__CSS__*/", css)
  .replace("/*__JS__*/", js);
fs.writeFileSync(path.join(root, "index.html"), html);
console.log("built index.html", html.length, "chars");
