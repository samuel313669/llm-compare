import { mulberry32 } from './math.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function uploadTex(gl, canvas, opts = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, opts.flipY ? 1 : 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  const wrap = opts.clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.nearest ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, opts.nearest ? gl.NEAREST : gl.LINEAR);
  if (!opts.nearest) gl.generateMipmap(gl.TEXTURE_2D);
  return tex;
}

const SERIF = '"Noto Serif CJK SC", "Noto Serif CJK JP", serif';
const SANS = '"Noto Sans CJK SC", "Noto Sans CJK JP", sans-serif';

export function buildAllTextures(gl) {
  const map = {};

  // 1. White fallback
  {
    const [c, g] = makeCanvas(4, 4);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 4, 4);
    map.white = uploadTex(gl, c, { clamp: true });
  }

  // 2. Tatami weave with dark heri cloth borders
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(101);
    g.fillStyle = '#d8cb96';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      g.fillStyle = rng() > 0.5 ? 'rgba(182,167,104,0.34)' : 'rgba(235,224,172,0.32)';
      g.fillRect(0, y, 256, 2);
    }
    for (let x = 0; x < 256; x += 24) {
      g.fillStyle = 'rgba(148,136,88,0.08)';
      g.fillRect(x, 0, 2, 256);
    }
    // mat border edges (2x1 arrangement hint)
    g.fillStyle = '#323f35';
    g.fillRect(0, 0, 256, 10);
    g.fillRect(0, 246, 256, 10);
    g.fillRect(0, 123, 256, 10);
    g.fillStyle = '#4e5f4d';
    g.fillRect(0, 126, 256, 4);
    g.fillRect(0, 0, 6, 256);
    g.fillRect(250, 0, 6, 256);
    map.tatami = uploadTex(gl, c);
  }

  // 3. Dark aged wood planks
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(102);
    g.fillStyle = '#8b6344';
    g.fillRect(0, 0, 256, 256);
    const planks = 6;
    const ph = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const shade = Math.floor((rng() - 0.5) * 18);
      g.fillStyle = `rgb(${140 + shade}, ${99 + shade}, ${68 + Math.floor(shade * 0.6)})`;
      g.fillRect(0, y, 256, ph - 2);
      // wood grain brush streaks
      for (let s = 0; s < 16; s++) {
        g.strokeStyle = s % 2 ? 'rgba(65,42,26,0.22)' : 'rgba(182,135,92,0.16)';
        g.lineWidth = 1 + rng() * 1.4;
        g.beginPath();
        const sy = y + rng() * ph;
        g.moveTo(0, sy);
        for (let x = 0; x <= 256; x += 32) {
          g.lineTo(x, sy + Math.sin(x * 0.04 + s) * 2.8);
        }
        g.stroke();
      }
      g.fillStyle = '#4a3222';
      g.fillRect(0, y + ph - 2, 256, 2);
      const joint = Math.floor((rng() * 0.7 + 0.15) * 256);
      g.fillRect(joint, y, 2, ph);
    }
    map.wood = uploadTex(gl, c);
  }

  // 4. Polished warm honey engawa wood
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(103);
    const planks = 8;
    const ph = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const d = Math.floor((rng() - 0.5) * 14);
      g.fillStyle = `rgb(${180 + d}, ${134 + d}, ${88 + d})`;
      g.fillRect(0, y, 256, ph);
      for (let s = 0; s < 10; s++) {
        g.strokeStyle = 'rgba(116,76,42,0.16)';
        g.lineWidth = 1;
        const gy = y + rng() * ph;
        g.beginPath();
        g.moveTo(0, gy);
        g.bezierCurveTo(90, gy + 3, 170, gy - 3, 256, gy);
        g.stroke();
      }
      g.fillStyle = 'rgba(84,54,32,0.45)';
      g.fillRect(0, y + ph - 1.5, 256, 1.5);
    }
    map.engawa = uploadTex(gl, c);
  }

  // 5. Kawara dark slate roof tile texture
  {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#3f4552';
    g.fillRect(0, 0, 256, 256);
    const cols = 8;
    const cw = 256 / cols;
    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * cw;
        const y = r * rh;
        const grad = g.createLinearGradient(x, y, x + cw, y);
        grad.addColorStop(0, '#2e3440');
        grad.addColorStop(0.28, '#555d6e');
        grad.addColorStop(0.55, '#646f83');
        grad.addColorStop(0.85, '#3b4250');
        grad.addColorStop(1, '#282d38');
        g.fillStyle = grad;
        g.fillRect(x, y, cw, rh);
        // subtle overlapping horizontal lip shadow
        g.fillStyle = 'rgba(20,23,32,0.52)';
        g.fillRect(x, y + rh - 4, cw, 4);
        g.fillStyle = 'rgba(170,185,212,0.20)';
        g.fillRect(x + 2, y + 2, cw - 4, 2);
      }
    }
    map.roof = uploadTex(gl, c);
  }

  // 6. Mossy garden anime brush-dab texture
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(104);
    g.fillStyle = '#738d50';
    g.fillRect(0, 0, 256, 256);
    const palette = ['#648145', '#7e9a54', '#8ea85e', '#58743d', '#98ae62', '#7b9249'];
    for (let i = 0; i < 650; i++) {
      g.fillStyle = palette[Math.floor(rng() * palette.length)];
      g.globalAlpha = 0.25 + rng() * 0.4;
      const x = rng() * 256;
      const y = rng() * 256;
      const rx = 5 + rng() * 14;
      const ry = 3 + rng() * 8;
      g.beginPath();
      g.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // stray warm autumn fallen flecks
    for (let i = 0; i < 38; i++) {
      g.fillStyle = rng() > 0.45 ? '#c95c34' : '#dfa83a';
      g.globalAlpha = 0.55;
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 256, 3 + rng() * 3, 1.8 + rng() * 2, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    map.moss = uploadTex(gl, c);
  }

  // 7. Raked karesansui white sand with concentric rings & parallel waves
  {
    const [c, g] = makeCanvas(512, 512);
    g.fillStyle = '#efe9dc';
    g.fillRect(0, 0, 512, 512);
    // base parallel horizontal wave grooves
    for (let y = 0; y < 512; y += 12) {
      g.strokeStyle = 'rgba(196,184,164,0.68)';
      g.lineWidth = 4;
      g.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y + Math.sin(x * 0.025) * 4;
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.stroke();
      g.strokeStyle = 'rgba(255,252,245,0.85)';
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y - 3 + Math.sin(x * 0.025) * 4;
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.stroke();
    }
    // concentric rings around 2 stone centers
    const drawRings = (cx, cy, maxR) => {
      for (let r = 20; r <= maxR; r += 13) {
        g.fillStyle = r === 20 ? '#efe9dc' : 'transparent';
        g.strokeStyle = 'rgba(182,170,150,0.72)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = 'rgba(255,253,248,0.85)';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(cx, cy, r - 3.5, 0, Math.PI * 2);
        g.stroke();
      }
    };
    drawRings(180, 210, 105);
    drawRings(345, 320, 92);
    // tiny pebbles
    const rng = mulberry32(105);
    for (let i = 0; i < 450; i++) {
      g.fillStyle = rng() > 0.5 ? 'rgba(170,158,140,0.3)' : 'rgba(255,255,255,0.4)';
      g.fillRect(rng() * 512, rng() * 512, 2, 2);
    }
    map.sand = uploadTex(gl, c, { clamp: true });
  }

  // 8. Retaining wall stone masonry (ishigaki) with moss crevices
  {
    const [c, g] = makeCanvas(512, 256);
    const rng = mulberry32(106);
    g.fillStyle = '#3b4a34'; // mossy mortar gaps
    g.fillRect(0, 0, 512, 256);
    const rows = 5;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rng() * 30;
      const y = r * rh;
      while (x < 520) {
        const w = 52 + rng() * 54;
        const h = rh - 6 - rng() * 4;
        const shade = Math.floor(rng() * 38);
        const warm = Math.floor(rng() * 16);
        g.fillStyle = `rgb(${128 + shade + warm}, ${126 + shade + Math.floor(warm * 0.5)}, ${122 + shade})`;
        g.beginPath();
        g.moveTo(x + 5, y + 4);
        g.lineTo(x + w - 4, y + 3 + rng() * 3);
        g.lineTo(x + w - 2, y + h);
        g.lineTo(x + 3, y + h - 2 + rng() * 4);
        g.closePath();
        g.fill();
        // anime top highlight & bottom shade
        g.strokeStyle = 'rgba(232,226,214,0.35)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + 8, y + 6);
        g.lineTo(x + w - 8, y + 6);
        g.stroke();
        g.strokeStyle = 'rgba(42,38,44,0.45)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + 4, y + h);
        g.lineTo(x + w - 4, y + h);
        g.stroke();
        // moss tufts on joints
        if (rng() > 0.45) {
          g.fillStyle = rng() > 0.5 ? '#5c7c3e' : '#739449';
          g.beginPath();
          g.ellipse(x + w * rng(), y + h + 2, 12 + rng() * 12, 4 + rng() * 3, 0, 0, Math.PI * 2);
          g.fill();
        }
        x += w + 3;
      }
    }
    map.ishigaki = uploadTex(gl, c);
  }

  // 9. Cutaway soil strata with buried pottery shards & old coins!
  {
    const [c, g] = makeCanvas(512, 256);
    const rng = mulberry32(107);
    // Layer 1: moss & leaf humus top rim
    const l1 = g.createLinearGradient(0, 0, 0, 42);
    l1.addColorStop(0, '#5a6f3a');
    l1.addColorStop(0.55, '#4c3828');
    l1.addColorStop(1, '#5e3f28');
    g.fillStyle = l1;
    g.fillRect(0, 0, 512, 42);
    // Layer 2: rich warm brown loam
    g.fillStyle = '#795439';
    g.fillRect(0, 42, 512, 86);
    // Layer 3: ochre clay & gravel band
    g.fillStyle = '#684c3a';
    g.fillRect(0, 128, 512, 62);
    // Layer 4: deep slate-earth & bedrock
    g.fillStyle = '#4c3e3c';
    g.fillRect(0, 190, 512, 66);

    // wavy stratum boundaries
    const drawWave = (y, color, amp, freq) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, y + 30);
      for (let x = 0; x <= 512; x += 16) {
        g.lineTo(x, y + Math.sin(x * freq) * amp + Math.cos(x * freq * 2.1) * amp * 0.4);
      }
      g.lineTo(512, y + 30);
      g.closePath();
      g.fill();
    };
    drawWave(36, '#795439', 6, 0.025);
    drawWave(122, '#684c3a', 8, 0.018);
    drawWave(184, '#4c3e3c', 9, 0.022);

    // pebbles & rocks inside strata
    for (let i = 0; i < 160; i++) {
      const px = rng() * 512;
      const py = 50 + rng() * 195;
      const r = py > 180 ? 6 + rng() * 16 : 2.5 + rng() * 6;
      const shade = py > 180 ? 84 + rng() * 40 : 120 + rng() * 50;
      g.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 14})`;
      g.beginPath();
      g.ellipse(px, py, r * 1.3, r * 0.85, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(30,22,22,0.35)';
      g.lineWidth = 1;
      g.stroke();
    }
    // fine creeping tree root tendrils
    for (let i = 0; i < 14; i++) {
      g.strokeStyle = '#926741';
      g.lineWidth = 2.5 + rng() * 2.5;
      g.beginPath();
      let rx = rng() * 512;
      let ry = 18;
      g.moveTo(rx, ry);
      for (let s = 0; s < 6; s++) {
        rx += (rng() - 0.5) * 28;
        ry += 16 + rng() * 18;
        g.lineTo(rx, ry);
      }
      g.stroke();
    }
    // buried antique pottery shards
    for (let i = 0; i < 3; i++) {
      const sx = 95 + i * 155;
      const sy = 96 + (i % 2) * 34;
      g.fillStyle = '#c97b52';
      g.beginPath();
      g.moveTo(sx - 10, sy - 4);
      g.lineTo(sx + 12, sy - 8);
      g.lineTo(sx + 7, sy + 9);
      g.lineTo(sx - 6, sy + 11);
      g.closePath();
      g.fill();
      g.strokeStyle = '#5a2d1c';
      g.lineWidth = 1.6;
      g.stroke();
      g.strokeStyle = '#ebd6b8';
      g.beginPath();
      g.moveTo(sx - 4, sy);
      g.lineTo(sx + 6, sy - 2);
      g.stroke();
    }
    // buried patinated old coins (square hole mon)
    for (let i = 0; i < 3; i++) {
      const cx = 62 + i * 172;
      const cy = 148 + (i % 2) * 18;
      g.fillStyle = '#7da58a';
      g.beginPath();
      g.arc(cx, cy, 7.5, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#334d3e';
      g.lineWidth = 1.4;
      g.stroke();
      g.fillStyle = '#684c3a';
      g.fillRect(cx - 2.3, cy - 2.3, 4.6, 4.6);
    }
    map.soil = uploadTex(gl, c);
  }

  // 10. Baked golden fruit tart crust
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(108);
    g.fillStyle = '#d99e4b';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 850; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 1.5 + rng() * 5.5;
      const tone = rng();
      g.fillStyle = tone < 0.3 ? 'rgba(176,108,38,0.42)' : tone < 0.7 ? 'rgba(232,184,104,0.45)' : 'rgba(146,82,26,0.28)';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    // toasted browning rim shading band
    const bg = g.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, 'rgba(166,86,28,0.34)');
    bg.addColorStop(0.5, 'rgba(255,216,138,0.08)');
    bg.addColorStop(1, 'rgba(148,74,22,0.4)');
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 256);
    map.crust = uploadTex(gl, c);
  }

  // 11. White shikkui plaster wall
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(109);
    g.fillStyle = '#efe7d8';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 320; i++) {
      g.fillStyle = rng() > 0.5 ? 'rgba(218,206,184,0.26)' : 'rgba(255,252,246,0.35)';
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 256, 10 + rng() * 22, 6 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // subtle base stain near floor
    const sg = g.createLinearGradient(0, 180, 0, 256);
    sg.addColorStop(0, 'rgba(120,104,84,0)');
    sg.addColorStop(1, 'rgba(120,104,84,0.22)');
    g.fillStyle = sg;
    g.fillRect(0, 180, 256, 76);
    map.plaster = uploadTex(gl, c);
  }

  // 12. Flagstone & gravel path
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(110);
    g.fillStyle = '#d3cbbd';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const s = 148 + Math.floor(rng() * 72);
      g.fillStyle = `rgb(${s},${s - 4},${s - 10})`;
      g.beginPath();
      g.arc(rng() * 256, rng() * 256, 1.5 + rng() * 2.8, 0, Math.PI * 2);
      g.fill();
    }
    map.gravel = uploadTex(gl, c);
  }

  // 13. Hanging scroll (Tokonoma): 観星秋庭
  {
    const [c, g] = makeCanvas(256, 512);
    g.fillStyle = '#b98f61';
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#6c4d35';
    g.fillRect(0, 0, 256, 48);
    g.fillRect(0, 464, 256, 48);
    g.fillStyle = '#f5eedc';
    g.fillRect(26, 62, 204, 388);
    g.strokeStyle = '#8b6844';
    g.lineWidth = 4;
    g.strokeRect(26, 62, 204, 388);
    // pale gold moon circle
    g.fillStyle = 'rgba(232,190,104,0.45)';
    g.beginPath();
    g.arc(178, 134, 32, 0, Math.PI * 2);
    g.fill();
    // calligraphy
    g.fillStyle = '#261e1d';
    g.font = `700 66px ${SERIF}`;
    g.textAlign = 'center';
    ['観', '星', '秋', '庭'].forEach((ch, idx) => {
      g.fillText(ch, 114, 152 + idx * 74);
    });
    // red artist seal
    g.fillStyle = '#c43e2e';
    g.fillRect(156, 368, 28, 28);
    g.fillStyle = '#f5eedc';
    g.font = `700 18px ${SERIF}`;
    g.fillText('星', 170, 388);
    map.scroll = uploadTex(gl, c, { clamp: true });
  }

  // 14. Unfinished painting on easel (painting courtyard, pond & vermilion torii!)
  {
    const [c, g] = makeCanvas(512, 384);
    // canvas priming wash
    g.fillStyle = '#f4ecdc';
    g.fillRect(0, 0, 512, 384);
    // sky wash
    const sk = g.createLinearGradient(0, 0, 0, 175);
    sk.addColorStop(0, '#8ec0e4');
    sk.addColorStop(1, '#f4dfc4');
    g.fillStyle = sk;
    g.fillRect(16, 16, 480, 160);
    // golden ginkgo mass
    g.fillStyle = '#e6b23e';
    g.beginPath(); g.arc(195, 110, 72, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f3cb57';
    g.beginPath(); g.arc(215, 92, 46, 0, Math.PI * 2); g.fill();
    // maple splash
    g.fillStyle = '#cb4c2c';
    g.beginPath(); g.arc(90, 140, 54, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(430, 128, 52, 0, Math.PI * 2); g.fill();
    // moss ground
    g.fillStyle = '#7e9b54';
    g.fillRect(16, 170, 480, 196);
    // vermilion torii!
    g.fillStyle = '#c83e2b';
    g.fillRect(310, 110, 16, 108);
    g.fillRect(390, 110, 16, 108);
    g.fillRect(284, 102, 148, 16);
    g.fillRect(296, 134, 124, 10);
    // blue tart pond
    g.fillStyle = '#4da7d4';
    g.beginPath(); g.ellipse(190, 290, 128, 56, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#d49642';
    g.lineWidth = 10;
    g.stroke();
    // lime slices painted
    g.fillStyle = '#a8d14f';
    g.beginPath(); g.arc(140, 286, 20, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(210, 302, 16, 0, Math.PI * 2); g.fill();
    // pencil sketch corner (unfinished!)
    g.strokeStyle = 'rgba(65,58,56,0.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(350 + i * 22, 260);
      g.lineTo(395 + i * 16, 355);
      g.stroke();
    }
    map.easel = uploadTex(gl, c, { clamp: true });
  }

  // 15. Star Map poster
  {
    const [c, g] = makeCanvas(512, 384);
    const rng = mulberry32(111);
    g.fillStyle = '#1c2a44';
    g.fillRect(0, 0, 512, 384);
    g.strokeStyle = '#d6b46c';
    g.lineWidth = 5;
    g.strokeRect(10, 10, 492, 364);
    // hemispheres
    g.lineWidth = 2;
    g.beginPath(); g.arc(160, 198, 122, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(364, 198, 104, 0, Math.PI * 2); g.stroke();
    // radial lines
    g.strokeStyle = 'rgba(214,180,108,0.28)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(160, 198);
      g.lineTo(160 + Math.cos(a) * 122, 198 + Math.sin(a) * 122);
      g.stroke();
    }
    // constellations
    const drawConst = (pts) => {
      g.strokeStyle = 'rgba(148,208,248,0.72)';
      g.lineWidth = 1.6;
      g.beginPath();
      pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
      g.stroke();
      g.fillStyle = '#fff5cf';
      pts.forEach(([x, y]) => {
        g.beginPath(); g.arc(x, y, 4.2, 0, Math.PI * 2); g.fill();
      });
    };
    drawConst([[112, 150], [146, 178], [176, 166], [202, 212], [170, 240], [132, 226]]);
    drawConst([[318, 148], [344, 168], [362, 195], [392, 178], [412, 218]]);
    for (let i = 0; i < 140; i++) {
      g.fillStyle = rng() > 0.3 ? 'rgba(255,244,210,0.8)' : 'rgba(130,200,255,0.8)';
      g.beginPath();
      g.arc(24 + rng() * 464, 52 + rng() * 310, 0.8 + rng() * 2.1, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#f2d99b';
    g.font = `700 28px ${SERIF}`;
    g.textAlign = 'center';
    g.fillText('秋 天 星 図', 256, 44);
    map.starMap = uploadTex(gl, c, { clamp: true });
  }

  // 16. Moon phases chart
  {
    const [c, g] = makeCanvas(256, 384);
    g.fillStyle = '#24304c';
    g.fillRect(0, 0, 256, 384);
    g.strokeStyle = '#d6b46c';
    g.lineWidth = 4;
    g.strokeRect(8, 8, 240, 368);
    g.fillStyle = '#f2d99b';
    g.font = `700 24px ${SERIF}`;
    g.textAlign = 'center';
    g.fillText('月 齢 図', 128, 46);
    for (let i = 0; i < 6; i++) {
      const cx = 74 + (i % 2) * 108;
      const cy = 112 + Math.floor(i / 2) * 98;
      g.fillStyle = '#121828';
      g.beginPath(); g.arc(cx, cy, 28, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f6df98';
      g.beginPath();
      if (i === 2) g.arc(cx, cy, 28, 0, Math.PI * 2);
      else g.arc(cx, cy, 28, -Math.PI * 0.5, Math.PI * 0.5, i >= 3);
      g.fill();
      g.strokeStyle = '#d6b46c';
      g.lineWidth = 1.6;
      g.beginPath(); g.arc(cx, cy, 28, 0, Math.PI * 2); g.stroke();
    }
    map.moonChart = uploadTex(gl, c, { clamp: true });
  }

  // 17. Open notebook / sketches
  {
    const [c, g] = makeCanvas(256, 192);
    g.fillStyle = '#f8f0dc';
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = 'rgba(92,82,70,0.3)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 192); g.stroke();
    for (let y = 26; y < 174; y += 14) {
      g.beginPath(); g.moveTo(16, y); g.lineTo(116, y); g.stroke();
      if (y > 90) {
        g.beginPath(); g.moveTo(140, y); g.lineTo(240, y); g.stroke();
      }
    }
    // mini ink constellation sketch right page
    g.strokeStyle = '#2d476c';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(154, 42); g.lineTo(182, 54); g.lineTo(212, 36); g.lineTo(226, 68);
    g.stroke();
    [[154, 42], [182, 54], [212, 36], [226, 68]].forEach(([x, y]) => {
      g.fillStyle = '#c9942a';
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
    });
    // maple doodle left page
    g.fillStyle = '#c7482f';
    g.beginPath(); g.arc(64, 62, 14, 0, Math.PI * 2); g.fill();
    map.notebook = uploadTex(gl, c, { clamp: true });
  }

  // 18. Torii plaque: 秋星社
  {
    const [c, g] = makeCanvas(192, 256);
    g.fillStyle = '#201818';
    g.fillRect(0, 0, 192, 256);
    g.strokeStyle = '#c99d43';
    g.lineWidth = 10;
    g.strokeRect(10, 10, 172, 236);
    g.fillStyle = '#f0cb66';
    g.font = `700 56px ${SERIF}`;
    g.textAlign = 'center';
    g.fillText('秋', 96, 86);
    g.fillText('星', 96, 152);
    g.fillText('社', 96, 214);
    map.toriiPlaque = uploadTex(gl, c, { clamp: true });
  }

  // 19. Stone pillar shrine name: 星見神社
  {
    const [c, g] = makeCanvas(128, 384);
    g.fillStyle = '#c9c4ba';
    g.fillRect(0, 0, 128, 384);
    g.fillStyle = '#383432';
    g.font = `700 54px ${SERIF}`;
    g.textAlign = 'center';
    ['星', '見', '神', '社'].forEach((ch, i) => g.fillText(ch, 64, 86 + i * 82));
    map.pillarText = uploadTex(gl, c, { clamp: true });
  }

  // 20. Flower stall wooden sign: 秋の花
  {
    const [c, g] = makeCanvas(256, 192);
    g.fillStyle = '#4c382c';
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = '#c49d68';
    g.lineWidth = 8;
    g.strokeRect(8, 8, 240, 176);
    g.fillStyle = '#f6ebd7';
    g.font = `700 50px ${SERIF}`;
    g.textAlign = 'center';
    g.fillText('秋の花', 128, 92);
    g.fillStyle = '#f0b6a8';
    g.font = `500 22px ${SANS}`;
    g.fillText('Cosmos · Dahlia', 128, 140);
    // tiny painted flower
    g.fillStyle = '#e0674c';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath(); g.arc(46 + Math.cos(a) * 9, 134 + Math.sin(a) * 9, 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#f5d259';
    g.beginPath(); g.arc(46, 134, 4, 0, Math.PI * 2); g.fill();
    map.flowerSign = uploadTex(gl, c, { clamp: true });
  }

  // 21. Ema plaque with star motif
  {
    const [c, g] = makeCanvas(128, 96);
    g.fillStyle = '#e4c287';
    g.fillRect(0, 0, 128, 96);
    g.strokeStyle = '#8b6136';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 120, 88);
    g.fillStyle = '#d14c34';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
      const r = i % 2 === 0 ? 20 : 9;
      if (i === 0) g.moveTo(42 + Math.cos(a) * r, 50 + Math.sin(a) * r);
      else g.lineTo(42 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#2d2420';
    g.font = `700 22px ${SERIF}`;
    g.fillText('星願', 68, 56);
    map.ema = uploadTex(gl, c, { clamp: true });
  }

  // 22. Sake barrel label (kazari-daru)
  {
    const [c, g] = makeCanvas(256, 128);
    g.fillStyle = '#efe6d0';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#c53b29';
    g.fillRect(0, 12, 256, 18);
    g.fillRect(0, 98, 256, 18);
    g.fillStyle = '#24486b';
    g.beginPath(); g.arc(128, 64, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f2d99b';
    g.font = `700 32px ${SERIF}`;
    g.textAlign = 'center';
    g.fillText('星泉', 128, 76);
    g.strokeStyle = '#9a7d4a';
    g.lineWidth = 4;
    g.strokeRect(4, 32, 248, 64);
    map.sake = uploadTex(gl, c, { clamp: true });
  }

  // 23. Inari red nobori flag
  {
    const [c, g] = makeCanvas(128, 256);
    g.fillStyle = '#c83424';
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#f4d9a6';
    g.lineWidth = 4;
    g.strokeRect(8, 8, 112, 240);
    g.fillStyle = '#fff5e4';
    g.font = `700 40px ${SERIF}`;
    g.textAlign = 'center';
    ['奉', '納', '稲', '荷'].forEach((ch, i) => g.fillText(ch, 64, 62 + i * 52));
    map.inariFlag = uploadTex(gl, c, { clamp: true });
  }

  // 24. Lime slice texture (for tart pond!)
  {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#5c9c33';
    g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#eef5d0';
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + 0.08;
      const a1 = ((i + 1) / 8) * Math.PI * 2 - 0.08;
      g.fillStyle = i % 2 ? '#a5d74b' : '#b7e25b';
      g.beginPath();
      g.moveTo(128, 128);
      g.arc(128, 128, 98, a0, a1);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,255,220,0.45)';
      g.beginPath();
      g.arc(128 + Math.cos((a0 + a1) * 0.5) * 58, 128 + Math.sin((a0 + a1) * 0.5) * 58, 10, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#eef5d0';
    g.beginPath(); g.arc(128, 128, 12, 0, Math.PI * 2); g.fill();
    map.lime = uploadTex(gl, c, { clamp: true });
  }

  // 25. Starfruit slice texture
  {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#d4b42c';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#f8ea7e';
    g.beginPath(); g.arc(128, 128, 108, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c49626';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI * 0.5;
      g.beginPath();
      g.ellipse(128 + Math.cos(a) * 34, 128 + Math.sin(a) * 34, 6, 12, a, 0, Math.PI * 2);
      g.fill();
    }
    map.starfruit = uploadTex(gl, c, { clamp: true });
  }

  // 26. Stylized alpha-cutout maple/ginkgo/foliage cluster spray!
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(201);
    g.clearRect(0, 0, 256, 256);
    // draw overlapping 5-lobed stylized anime maple-like leaf silhouettes inside a lush cloud cluster
    const drawLeaf = (cx, cy, size, rot, shade) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.94)}, ${Math.floor(shade * 0.9)})`;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
        const r = i % 2 === 0 ? size : size * 0.44;
        if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(42,24,20,0.42)';
      g.lineWidth = 2.4;
      g.stroke();
      g.restore();
    };
    for (let i = 0; i < 24; i++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.65) * 76;
      const cx = 128 + Math.cos(a) * dist;
      const cy = 128 + Math.sin(a) * dist;
      const sz = 28 + rng() * 24;
      const shade = 195 + Math.floor(rng() * 60);
      drawLeaf(cx, cy, sz, rng() * Math.PI * 2, shade);
    }
    map.foliageMaple = uploadTex(gl, c, { clamp: true });
  }

  // 27. Ginkgo fan leaf cluster alpha texture
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(202);
    g.clearRect(0, 0, 256, 256);
    const drawFan = (cx, cy, sz, rot, shade) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.96)}, ${Math.floor(shade * 0.85)})`;
      g.beginPath();
      g.moveTo(0, sz * 0.45);
      g.arc(0, sz * 0.2, sz * 0.9, -Math.PI * 0.84, -Math.PI * 0.16);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(72,48,16,0.36)';
      g.lineWidth = 2.2;
      g.stroke();
      g.restore();
    };
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.6) * 74;
      drawFan(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 28 + rng() * 20, rng() * Math.PI * 2, 200 + Math.floor(rng() * 55));
    }
    map.foliageGinkgo = uploadTex(gl, c, { clamp: true });
  }

  // 28. Pine/Cedar/Bamboo lush spray texture
  {
    const [c, g] = makeCanvas(256, 256);
    const rng = mulberry32(203);
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 36; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.65) * 70;
      const cx = 128 + Math.cos(a) * d;
      const cy = 128 + Math.sin(a) * d;
      g.save();
      g.translate(cx, cy);
      g.rotate(rng() * Math.PI * 2);
      const s = 185 + Math.floor(rng() * 70);
      g.fillStyle = `rgb(${s},${s},${s})`;
      g.beginPath();
      g.ellipse(0, 0, 34, 15, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(20,38,24,0.35)';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }
    map.foliageNeedles = uploadTex(gl, c, { clamp: true });
  }

  // 29. Wall-taped sketches (maple leaf / torii / constellations)
  {
    const [c, g] = makeCanvas(256, 256);
    g.fillStyle = '#fbf4e4';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#e7d69e'; // masking tape top
    g.fillRect(92, 0, 72, 22);
    g.fillStyle = '#cb4529';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
      const r = i % 2 === 0 ? 58 : 26;
      if (i === 0) g.moveTo(128 + Math.cos(a) * r, 134 + Math.sin(a) * r);
      else g.lineTo(128 + Math.cos(a) * r, 134 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = '#382a26';
    g.lineWidth = 3;
    g.stroke();
    g.beginPath(); g.moveTo(128, 174); g.lineTo(128, 224); g.stroke();
    map.sketchLeaf = uploadTex(gl, c, { clamp: true });
  }

  // 30. Soft circular radial puff / glow / leaf sprites for particle system
  {
    const [c, g] = makeCanvas(128, 128);
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.65)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
    map.softGlow = uploadTex(gl, c, { clamp: true });
  }

  return map;
}
