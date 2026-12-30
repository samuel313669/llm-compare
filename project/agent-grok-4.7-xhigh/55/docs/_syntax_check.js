const fs = require("fs");
const html = fs.readFileSync("D:/source/test-md/workspaces/agent-grok-4.7-xhigh-55-排序算法音画竞技场/index.html", "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) throw new Error("no script");
new Function(m[1]);
console.log("syntax ok", m[1].length);
