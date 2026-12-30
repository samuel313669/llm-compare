import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const shell = fs.readFileSync(path.join(root, "src", "shell.html"), "utf8");
const css = fs.readFileSync(path.join(root, "src", "app.css"), "utf8");
const core = fs.readFileSync(path.join(root, "src", "core.js"), "utf8");
const app = fs.readFileSync(path.join(root, "src", "app.js"), "utf8");

if (!shell.includes("/* APP_CSS */") || !shell.includes("/* APP_JS */")) {
  throw new Error("shell.html missing APP_CSS / APP_JS placeholders");
}

const html = shell.replace("/* APP_CSS */", css).replace("/* APP_JS */", core + "\n" + app);
const out = path.join(root, "index.html");
fs.writeFileSync(out, html, "utf8");
console.log("built", out, "bytes", Buffer.byteLength(html, "utf8"));
