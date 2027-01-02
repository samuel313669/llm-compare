import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const shell = fs.readFileSync(path.join(root, "src", "shell.html"), "utf8");
const app = fs.readFileSync(path.join(root, "src", "mortise-app.js"), "utf8");
const html = shell.replace("    /* APP_RUNTIME */", app);
fs.writeFileSync(path.join(root, "index.html"), html);
console.log(`built index.html (${Math.round(html.length / 1024)} KB)`);
