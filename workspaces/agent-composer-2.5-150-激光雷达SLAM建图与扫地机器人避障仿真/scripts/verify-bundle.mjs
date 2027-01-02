import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
if (!html.includes("<script>") && !html.includes("<script ")) {
  console.error("index.html missing inline script");
  process.exit(1);
}
if (html.includes('src="http')) {
  console.error("external script reference found");
  process.exit(1);
}
console.log("index.html bundle OK (" + (html.length / 1024).toFixed(1) + " KB)");