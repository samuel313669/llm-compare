const fs = require("fs");
const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error("no script");
try {
  new Function(m[1]);
  console.log("syntax ok", m[1].length);
} catch (e) {
  console.error(e);
  process.exit(1);
}
if (/\beval\s*\(/.test(m[1]) || /new Function/.test(m[1])) {
  console.error("forbidden eval/Function found");
  process.exit(1);
}
console.log("no eval");
