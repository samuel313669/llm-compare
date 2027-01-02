const fs = require("fs");
const html = fs.readFileSync(__dirname + "/../index.html", "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) {
  console.error("no script");
  process.exit(1);
}
try {
  new Function(m[1]);
  console.log("JS syntax OK", m[1].length);
} catch (e) {
  console.error("JS syntax error", e);
  process.exit(1);
}
const need = ["记事本", "计算器", "画图", "扫雷", "MS-DOS", "createWindow", "localStorage", "help", "dir", "ver", "cls", "color"];
for (const s of need) {
  if (!html.includes(s)) {
    console.error("missing", s);
    process.exit(1);
  }
}
console.log("html bytes", html.length);
console.log("checks ok");
