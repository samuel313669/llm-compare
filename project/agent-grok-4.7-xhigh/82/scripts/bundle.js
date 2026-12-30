const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "src", "shell.html"), "utf8");
const css = fs.readFileSync(path.join(root, "src", "ui.css"), "utf8");
const engine = fs.readFileSync(path.join(root, "src", "engine.js"), "utf8");
const ui = fs.readFileSync(path.join(root, "src", "ui.js"), "utf8");
const out = html
  .replace("/*__CSS__*/", css)
  .replace("/*__ENGINE__*/", engine)
  .replace("/*__UI__*/", ui);
fs.writeFileSync(path.join(root, "index.html"), out);
console.log("wrote index.html", out.length, "chars");
