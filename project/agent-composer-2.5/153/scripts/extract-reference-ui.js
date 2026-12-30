import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const ref = path.join(
  root,
  "..",
  "agy-gemini-helium-153-微观经济学供需均衡与央行货币政策沙盒",
  "index.html"
);

const html = fs.readFileSync(ref, "utf8");
const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
const bodyMatch = html.match(/<body>([\s\S]*?)<script>/);
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
if (!styleMatch || !bodyMatch || !scriptMatch) {
  throw new Error("Failed to parse reference index.html");
}

fs.mkdirSync(path.join(root, "assets"), { recursive: true });
fs.writeFileSync(path.join(root, "assets", "lab.css"), styleMatch[1], "utf8");
fs.writeFileSync(path.join(root, "assets", "body.html"), bodyMatch[1].trim() + "\n", "utf8");

let script = scriptMatch[1]
  .replace(/^\(\(\) => \{\s*'use strict';\s*/m, "")
  .replace(/\}\)\(\);\s*$/m, "");

const stripRanges = [
  [/const MACRO_CONST = \{[\s\S]*?historyMax: 80[\s\S]*?\};\s*/m, ""],
  [/const MACRO_SHOCKS = \{[\s\S]*?credit:[\s\S]*?\}\s*};\s*/m, ""],
  [/const MICRO_PRESETS = \{[\s\S]*?housing:[\s\S]*?\}\s*};\s*/m, ""],
  [/function solveMicro\(\) \{[\s\S]*?sellerShare\s*\};\s*\}\s*/m, ""],
  [
    /function stepMacroCore\(noiseScale[\s\S]*?updateMacroNarrative\(\);\s*\}\s*/m,
    "",
  ],
  [/function calcMoneyMultiplier\([\s\S]*?\}\s*/m, ""],
  [/function calcTaylorRate\([\s\S]*?\}\s*/m, ""],
  [/function pushLog\([\s\S]*?macro\.eventLog\.length = 20;\s*\}\s*/m, ""],
  [/function updateMacroNarrative\(\) \{[\s\S]*?macro\.statusTone = 'calm';\s*\}\s*/m, ""],
  [/function initMacroBaseline\(\) \{[\s\S]*?pushLog\(macro\.totalQ[\s\S]*?\);\s*\}\s*/m, ""],
  [/function applyScenario\(name\) \{[\s\S]*?renderMacroCharts\(\);\s*\}\s*/m, ""],
  [/function triggerMacroShock\(kind\) \{[\s\S]*?renderMacroCharts\(\);\s*\}\s*/m, ""],
  [/function elasticityTag\([\s\S]*?return '单位';\s*\}\s*/m, ""],
  [/const clamp = \(v, lo, hi\)[\s\S]*?const fmtSign = [\s\S]*?;\s*/m, ""],
  [
    /function integrateLinearPos\([\s\S]*?return 0\.5 \* f1 \* \(q1 - qr\);\s*\}\s*/m,
    "",
  ],
  [
    /function integrateWelfareSlice\([\s\S]*?return area;\s*\}\s*/m,
    "",
  ],
  [
    /function integrateOverprodLoss\([\s\S]*?return area;\s*\}\s*/m,
    "",
  ],
];

for (const [re, rep] of stripRanges) {
  script = script.replace(re, rep);
}

script = script
  .replace(/\bsolveMicro\(\)/g, "solveMicro(micro)")
  .replace(/\bstepMacroCore\(/g, "stepMacroCore(macro, ")
  .replace(/\bpushLog\(/g, "pushLog(macro, ")
  .replace(/\bupdateMacroNarrative\(\)/g, "updateMacroNarrative(macro)")
  .replace(/\binitMacroBaseline\(\)/g, "initMacroBaseline(macro)")
  .replace(/\bapplyScenario\(/g, "applyScenario(macro, ")
  .replace(/\btriggerMacroShock\(/g, "triggerMacroShock(macro, ");

const bootstrap = `
function bootstrapMacroEconSim(root = document) {
  if (root.__macroEconSimBooted) return;
  root.__macroEconSimBooted = true;
${script}
  initMacroBaseline(macro);
  renderMicro();
  syncMacroUI();
  renderMacroCharts();
  renderFlowDiagram(0);
  requestAnimationFrame(tick);
}
if (typeof document !== "undefined" && document.currentScript && !document.currentScript.hasAttribute("data-test")) {
  bootstrapMacroEconSim(document);
}
`;

fs.writeFileSync(path.join(root, "src", "app-ui.js"), bootstrap, "utf8");
console.log("Wrote assets/ and src/app-ui.js");