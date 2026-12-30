import { commandsToPaths, clonePaths, translatePaths, pathBounds } from "./geom.js";

const fonts = {};
let ready = null;

export function fontState() { return fonts; }

export async function loadFonts() {
  if (ready) return ready;
  ready = (async () => {
    const ot = window.opentype;
    if (!ot) throw new Error("opentype.js 未加载");
    const load = async (url, name) => {
      const buf = await fetch(url).then((r) => {
        if (!r.ok) throw new Error("字体加载失败 " + url);
        return r.arrayBuffer();
      });
      fonts[name] = ot.parse(buf);
    };
    await load("./assets/fonts/NotoSansSC-Subset.otf", "Noto Sans SC");
    await load("./assets/fonts/NotoSans-Subset.ttf", "Noto Sans");
    const face = new FontFace("Noto Sans SC", "url(./assets/fonts/NotoSansSC-Subset.otf)");
    await face.load();
    document.fonts.add(face);
    const face2 = new FontFace("Noto Sans UI", "url(./assets/fonts/NotoSans-Subset.ttf)");
    await face2.load();
    document.fonts.add(face2);
    return fonts;
  })();
  return ready;
}

export function glyphSupported(ch, family = "Noto Sans SC") {
  const f = fonts[family] || fonts["Noto Sans SC"];
  if (!f) return false;
  if (ch === "\n" || ch === " ") return true;
  return f.charToGlyphIndex(ch) > 0;
}

export function layoutText(text, opts) {
  const family = opts.font || "Noto Sans SC";
  const font = fonts[family] || fonts["Noto Sans SC"];
  const size = opts.size ?? 120;
  const leading = opts.leading ?? size * 1.2;
  const tracking = opts.tracking ?? 0;
  const align = opts.align || "center";
  const content = String(text ?? "");
  const lines = content.split("\n");
  const glyphs = [];
  if (!font) return { glyphs, width: 0, height: 0, lines: [] };
  const scale = size / font.unitsPerEm;
  const lineInfos = [];
  lines.forEach((line, li) => {
    let x = 0;
    const items = [];
    const chars = [...line];
    chars.forEach((ch, ci) => {
      const g = font.charToGlyph(ch);
      const adv = (g.advanceWidth || font.unitsPerEm) * scale + tracking;
      items.push({ ch, glyph: g, x, adv, ci, li, word: 0 });
      x += adv;
    });
    let word = 0;
    for (const it of items) {
      if (/\s/.test(it.ch)) word++;
      it.word = word;
    }
    lineInfos.push({ items, width: x, y: li * leading });
  });
  const maxW = Math.max(0, ...lineInfos.map((l) => l.width));
  lineInfos.forEach((line, li) => {
    let ox = 0;
    if (align === "center") ox = -line.width / 2;
    if (align === "right") ox = -line.width;
    if (align === "left") ox = -maxW / 2;
    for (const it of line.items) {
      const paths = commandsToPaths(it.glyph.path.commands, true).map((p) => ({
        closed: p.closed,
        verts: p.verts.map((v) => ({
          x: v.x * scale, y: v.y * scale, ix: v.ix * scale, iy: v.iy * scale, ox: v.ox * scale, oy: v.oy * scale,
        })),
      }));
      const placed = translatePaths(paths, ox + it.x, line.y);
      const b = pathBounds(placed);
      glyphs.push({
        ch: it.ch,
        index: glyphs.length,
        charIndex: it.ci,
        line: li,
        word: it.word,
        x: ox + it.x,
        y: line.y,
        cx: (b.minx + b.maxx) / 2 || ox + it.x + it.adv / 2,
        cy: (b.miny + b.maxy) / 2 || line.y - size * 0.35,
        adv: it.adv,
        paths: placed,
        supported: glyphSupported(it.ch, family),
      });
    }
  });
  return { glyphs, width: maxW, height: lines.length * leading, lines: lineInfos };
}

export function textToPaths(text, opts) {
  const layout = layoutText(text, opts);
  const paths = [];
  for (const g of layout.glyphs) paths.push(...clonePaths(g.paths));
  return { paths, layout };
}

export function animatorWeight(anim, glyph, count, timeEval) {
  if (!anim?.enabled) return 0;
  const based = anim.basedOn || "chars";
  let idx = glyph.index, n = count;
  if (based === "lines") { idx = glyph.line; n = Math.max(1, glyph.line + 1); }
  if (based === "words") { idx = glyph.word; n = Math.max(1, glyph.word + 1); }
  const start = timeEval.start, end = timeEval.end, offset = timeEval.offset, soft = Math.max(0.001, timeEval.softness);
  const u = n <= 1 ? 50 : (idx / Math.max(1, n - (based === "chars" ? 1 : 0))) * 100;
  const a = start + offset, b = end + offset;
  const lo = Math.min(a, b), hi = Math.max(a, b);
  if (u < lo - soft || u > hi + soft) return 0;
  if (u >= lo && u <= hi) return 1;
  if (u < lo) return 1 - (lo - u) / soft;
  return 1 - (u - hi) / soft;
}
