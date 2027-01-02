import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const bundled = spawnSync(process.execPath, [path.join(root, "scripts", "bundle.mjs")], {
  cwd: root,
  encoding: "utf8",
});
if (bundled.status !== 0) {
  process.stderr.write(bundled.stderr || bundled.stdout || "bundle failed\n");
  process.exit(1);
}

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
if (!html.includes("<script>") && !html.includes("<script ")) {
  console.error("index.html missing inline script");
  process.exit(1);
}
if (/src=["']https?:/i.test(html) || /cdn\./i.test(html)) {
  console.error("external script or CDN reference found");
  process.exit(1);
}
if (/\bTODO\b|\bFIXME\b|\bplaceholder\b/i.test(html)) {
  console.error("TODO/placeholder found in index.html");
  process.exit(1);
}
console.log("index.html bundle OK (" + (html.length / 1024).toFixed(1) + " KB)");
