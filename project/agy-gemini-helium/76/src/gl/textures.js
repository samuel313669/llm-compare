// Procedural high-resolution Canvas2D textures uploaded as WebGL2 textures (zero external images).

import { mulberry32 } from '../math.js';

function uploadCanvas(gl, canvas, { repeat = false, anisotropy = true } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (anisotropy) {
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) {
      const maxAniso = Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
      gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }
  }
  gl.bindTexture(gl.TEXTURE_2D, null);
  return tex;
}

// Detailed Blackwell compute die lithography floorplan (albedo + emissive city mask in alpha).
function makeDieAtlas(gl) {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(2026076);

  // Obsidian wafer base
  ctx.fillStyle = 'rgba(18, 24, 30, 0.08)';
  ctx.fillRect(0, 0, size, size);

  // Micro wafer grid
  ctx.strokeStyle = 'rgba(85, 115, 130, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }

  // Outer perimeter ring: HBM PHY & high-speed I/O lanes
  const pad = 42;
  ctx.fillStyle = 'rgba(54, 108, 128, 0.42)';
  for (let y = pad; y < size - pad; y += 30) {
    ctx.fillRect(10, y, 22, 20);
    ctx.fillRect(size - 32, y, 22, 20);
    // Tiny copper bond pins
    ctx.fillStyle = 'rgba(218, 168, 98, 0.55)';
    ctx.fillRect(34, y + 4, 8, 3);
    ctx.fillRect(34, y + 12, 8, 3);
    ctx.fillRect(size - 42, y + 4, 8, 3);
    ctx.fillRect(size - 42, y + 12, 8, 3);
    ctx.fillStyle = 'rgba(54, 108, 128, 0.42)';
  }

  // Inner seal ring & corner fiducial brackets
  ctx.strokeStyle = 'rgba(212, 164, 96, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 24, size - 88, size - 48);

  // Architectural GPC districts: 4 columns × 4 rows with crisp avenue corridors
  const cols = 4;
  const rows = 4;
  const gx0 = 66, gy0 = 46;
  const gw = size - 132, gh = size - 92;
  const gapX = 24, gapY = 20;
  const cellW = (gw - gapX * (cols - 1)) / cols;
  const cellH = (gh - gapY * (rows - 1)) / rows;

  // Central horizontal L2 cache boulevard (reminiscent of real monolithic cache spine)
  const midY = size * 0.5;
  ctx.fillStyle = 'rgba(205, 162, 92, 0.28)';
  ctx.fillRect(54, midY - 24, size - 108, 48);
  for (let x = 62; x < size - 64; x += 14) {
    const lit = rng() > 0.2 ? 0.8 : 0.3;
    ctx.fillStyle = `rgba(145, 224, 52, ${lit * 0.42})`;
    ctx.fillRect(x, midY - 16, 10, 12);
    ctx.fillRect(x, midY + 4, 10, 12);
  }

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const cx = gx0 + col * (cellW + gapX);
      let cy = gy0 + r * (cellH + gapY);
      // Slight shift away from central L2 spine
      if (r < 2) cy -= 14;
      else cy += 14;

      // GPC dark plinth
      ctx.fillStyle = 'rgba(26, 36, 44, 0.82)';
      ctx.fillRect(cx, cy, cellW, cellH);
      ctx.strokeStyle = 'rgba(130, 155, 168, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx + 1, cy + 1, cellW - 2, cellH - 2);

      // Subdivide each GPC into 2x4 SM courtyards
      const smCols = 2, smRows = 4;
      const smGap = 6;
      const smW = (cellW - 16 - smGap * (smCols - 1)) / smCols;
      const smH = (cellH - 16 - smGap * (smRows - 1)) / smRows;

      for (let sr = 0; sr < smRows; sr++) {
        for (let sc = 0; sc < smCols; sc++) {
          const sx = cx + 8 + sc * (smW + smGap);
          const sy = cy + 8 + sr * (smH + smGap);
          const tone = rng();

          // Dark metallic body
          ctx.fillStyle = tone > 0.55
            ? 'rgba(34, 48, 56, 0.72)'
            : 'rgba(22, 32, 42, 0.65)';
          ctx.fillRect(sx, sy, smW, smH);

          // Tiny city-window lit micro-lanes inside each SM
          const subCols = 6, subRows = 3;
          const bw = (smW - 6) / subCols;
          const bh = (smH - 6) / subRows;
          for (let br = 0; br < subRows; br++) {
            for (let bc = 0; bc < subCols; bc++) {
              const v = rng();
              if (v < 0.22) continue;
              const bx = sx + 3 + bc * bw;
              const by = sy + 3 + br * bh;
              if (v > 0.82) {
                // Bright phosphor compute window (alpha encodes emission strongly!)
                ctx.fillStyle = 'rgba(168, 240, 80, 0.95)';
              } else if (v > 0.64) {
                // Copper/amber control & tensor lane
                ctx.fillStyle = 'rgba(232, 180, 96, 0.82)';
              } else if (v > 0.45) {
                // Cerulean register/SRAM window
                ctx.fillStyle = 'rgba(92, 198, 228, 0.62)';
              } else {
                // Quiet obsidian structure
                ctx.fillStyle = 'rgba(65, 88, 102, 0.32)';
              }
              ctx.fillRect(bx + 0.8, by + 0.8, Math.max(1, bw - 1.6), Math.max(1, bh - 1.6));
            }
          }
        }
      }

      // Crisp copper avenue power ring around each GPC
      ctx.strokeStyle = 'rgba(220, 170, 98, 0.4)';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 4, cy - 4, cellW + 8, cellH + 8);
    }
  }

  // Orthogonal avenue signal lines fanning across the entire die
  ctx.strokeStyle = 'rgba(110, 210, 232, 0.28)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < cols - 1; i++) {
    const ax = gx0 + (i + 1) * cellW + i * gapX + gapX * 0.5;
    ctx.beginPath(); ctx.moveTo(ax, 28); ctx.lineTo(ax, size - 28); ctx.stroke();
    ctx.strokeStyle = 'rgba(225, 174, 92, 0.24)';
    ctx.beginPath(); ctx.moveTo(ax + 4, 28); ctx.lineTo(ax + 4, size - 28); ctx.stroke();
    ctx.strokeStyle = 'rgba(110, 210, 232, 0.28)';
  }

  // NV-HBI seam edge strip accents on one side (UV mirrored on Die B!)
  for (let y = 32; y < size - 32; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(240, 192, 108, 0.88)' : 'rgba(150, 232, 65, 0.72)';
    ctx.fillRect(size - 9, y, 8, 4);
  }

  return uploadCanvas(gl, c, { repeat: false });
}

// CoWoS-L silicon interposer copper routing texture fanning between HBM towers and twin dies.
function makeInterposerAtlas(gl) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(424276);

  ctx.fillStyle = 'rgba(14, 22, 28, 1)';
  ctx.fillRect(0, 0, size, size);

  // Subtle etched grid
  ctx.strokeStyle = 'rgba(42, 72, 86, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }

  // Horizontal dense routing channels connecting left/right HBM zones to twin central dies
  for (let y = 24; y < size - 24; y += 7) {
    const isAccent = rng() > 0.72;
    ctx.strokeStyle = isAccent ? 'rgba(94, 200, 232, 0.55)' : 'rgba(195, 148, 86, 0.38)';
    ctx.lineWidth = isAccent ? 1.4 : 0.9;
    ctx.beginPath();
    const jog = (rng() - 0.5) * 14;
    ctx.moveTo(8, y);
    ctx.lineTo(96, y);
    ctx.lineTo(116, y + jog);
    ctx.lineTo(size - 116, y + jog);
    ctx.lineTo(size - 96, y);
    ctx.lineTo(size - 8, y);
    ctx.stroke();
  }

  // Central LSI stitch bridge vias down x = 0.5
  for (let y = 38; y < size - 38; y += 10) {
    ctx.fillStyle = 'rgba(232, 184, 102, 0.72)';
    ctx.fillRect(size * 0.5 - 10, y, 20, 4);
  }

  // Copper via dot matrix
  for (let y = 32; y < size - 32; y += 16) {
    for (let x = 24; x < size - 24; x += 24) {
      if (rng() > 0.6) {
        ctx.fillStyle = 'rgba(220, 172, 102, 0.35)';
        ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  return uploadCanvas(gl, c, { repeat: false });
}

// Dark organic PCB substrate fiber weave + micro diagonal pairs.
function makeSubstrateAtlas(gl) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(991176);

  ctx.fillStyle = 'rgba(13, 17, 21, 1)';
  ctx.fillRect(0, 0, size, size);

  // Fine fiberglass weave
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(28, 36, 42, 0.35)' : 'rgba(10, 13, 16, 0.35)';
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);
  }

  // Diagonal copper micro-traces beneath dark solder mask
  ctx.strokeStyle = 'rgba(122, 92, 54, 0.25)';
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size * 0.45, size * 0.45);
    ctx.lineTo(i + size * 0.45, size);
    ctx.stroke();
  }

  // Tiny gold solder-mask fiducial rings
  ctx.strokeStyle = 'rgba(216, 164, 92, 0.42)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 24; k++) {
    const x = 32 + rng() * (size - 64);
    const y = 32 + rng() * (size - 64);
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  return uploadCanvas(gl, c, { repeat: true });
}

// Brushed rack / cold-plate faceplate louvers with subtle phosphor slit highlights.
function makeRackFaceAtlas(gl) {
  const w = 512, h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rng = mulberry32(727276);

  ctx.fillStyle = '#14191f';
  ctx.fillRect(0, 0, w, h);

  // Horizontal brushed aluminum grain
  for (let y = 0; y < h; y += 2) {
    const a = 0.04 + rng() * 0.05;
    ctx.fillStyle = `rgba(180, 195, 205, ${a})`;
    ctx.fillRect(0, y, w, 1);
  }

  // Precision hex/slot intake grilles
  for (let x = 22; x < w - 58; x += 14) {
    for (let y = 18; y < h - 18; y += 16) {
      ctx.fillStyle = 'rgba(4, 6, 8, 0.85)';
      ctx.fillRect(x, y, 9, 10);
      ctx.fillStyle = 'rgba(95, 112, 126, 0.25)';
      ctx.fillRect(x, y + 10, 9, 1);
    }
  }

  // Copper latch accents & status phosphor slit
  ctx.fillStyle = 'rgba(218, 166, 94, 0.78)';
  ctx.fillRect(6, 10, 6, h - 20);
  ctx.fillRect(w - 12, 10, 6, h - 20);

  ctx.fillStyle = 'rgba(139, 224, 26, 0.9)';
  ctx.fillRect(w - 42, h * 0.5 - 6, 18, 4);
  ctx.fillStyle = 'rgba(94, 200, 232, 0.75)';
  ctx.fillRect(w - 42, h * 0.5 + 4, 10, 3);

  return uploadCanvas(gl, c, { repeat: false });
}

// Etched architectural grid floor for Data Center Hall.
function makeFloorAtlas(gl) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, size, size);

  // Subtle tile bevels
  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = ((x / step + y / step) % 2 === 0) ? 14 : 10;
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 8})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      // Perforated cold-aisle vent dots in alternating rows
      if ((x / step) % 2 === 0) {
        ctx.fillStyle = 'rgba(90, 195, 226, 0.08)';
        for (let dy = 12; dy < step - 10; dy += 10) {
          for (let dx = 12; dx < step - 10; dx += 10) {
            ctx.fillRect(x + dx, y + dy, 3, 3);
          }
        }
      }
    }
  }
  ctx.strokeStyle = 'rgba(130, 150, 165, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
  }
  return uploadCanvas(gl, c, { repeat: true });
}

export function createTextures(gl) {
  return {
    die: makeDieAtlas(gl),
    interposer: makeInterposerAtlas(gl),
    substrate: makeSubstrateAtlas(gl),
    rackFace: makeRackFaceAtlas(gl),
    floor: makeFloorAtlas(gl),
  };
}
