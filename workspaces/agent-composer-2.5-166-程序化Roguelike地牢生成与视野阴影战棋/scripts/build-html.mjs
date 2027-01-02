import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

let esbuild;
try {
  esbuild = await import("esbuild");
} catch {
  console.error("请先安装 esbuild: npm install -D esbuild");
  process.exit(1);
}

const result = await esbuild.build({
  entryPoints: [path.join(root, "src/client/main.js")],
  bundle: true,
  write: false,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  minify: true,
});

const template = fs.readFileSync(
  path.join(root, "src/client/index.template.html"),
  "utf8",
);
const script = `<script>${result.outputFiles[0].text}</script>`;
const html = template.replace("<!--BUNDLE-->", script);
fs.writeFileSync(path.join(root, "index.html"), html);
console.log("Built index.html", `(${(html.length / 1024).toFixed(1)} KB)`);