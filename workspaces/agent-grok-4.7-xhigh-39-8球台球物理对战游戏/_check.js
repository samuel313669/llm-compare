const fs = require("fs");
const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const start = html.indexOf("<script>");
const end = html.lastIndexOf("</script>");
if (start < 0 || end < 0) throw new Error("no script");
const code = html.slice(start + 8, end);
fs.writeFileSync(__dirname + "/_extracted.js", code);
try {
  new Function(code);
  console.log("syntax_ok", code.length);
} catch (err) {
  console.error(err);
  process.exit(1);
}
