/* ============================================================================
 * SliceFlow 3D — gcode.js
 * G-Code parser, motion/layer/time/filament analyzer and edit validator.
 * Single source of truth: the generated G-Code text is parsed back to drive
 * the 3D toolpath renderer, the playback simulation and all telemetry.
 * ========================================================================== */

import { FILAMENT_AREA, FILAMENT_DENSITY } from './geometry.js';

const KNOWN_COMMANDS = new Set([
  'G0', 'G1', 'G28', 'G90', 'G91', 'G92',
  'M82', 'M83', 'M84', 'M104', 'M105', 'M106', 'M107', 'M109', 'M140', 'M190',
]);

/**
 * Parse a G-Code program into structured layers / moves / statistics.
 * Tolerant to hand edits: layers can come from `;LAYER:` comments or from Z rises.
 *
 * Move object:
 *   { x0,y0,z0, x1,y1,z1, e0,e1, f, type, line, layer, dxy, d3, dt, t0, t1, eDelta }
 * type: 'TRAVEL' | 'WALL-OUTER' | 'WALL-INNER' | 'INFILL'
 */
export function parseGcode(text) {
  const rawLines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  if (rawLines.length && rawLines[rawLines.length - 1] === '') rawLines.pop();
  const lines = rawLines;

  const moves = [];
  const layers = [];
  let curLayer = null;
  let currentType = 'INFILL';
  let pendingZ = null;
  let lineNo = 0;

  let x = 0, y = 0, z = 0, e = 0, f = 3000;

  function openLayer(zVal, label) {
    curLayer = {
      i: layers.length,
      label: label == null ? layers.length : label,
      z: zVal == null ? 0 : zVal,
      startLine: lineNo, endLine: lineNo,
      startMove: moves.length, endMove: moves.length,
      t0: 0, t1: 0,
      extrudeLen: 0, travelLen: 0, filamentMM: 0,
    };
    layers.push(curLayer);
  }

  for (lineNo = 0; lineNo < lines.length; lineNo++) {
    const line = lines[lineNo];
    const sc = line.indexOf(';');
    let code = line;
    let comment = '';
    if (sc >= 0) {
      code = line.slice(0, sc);
      comment = line.slice(sc + 1).trim();
    }
    if (sc === 0) {
      if (/^LAYER\s*:/i.test(comment)) {
        const m = /^LAYER\s*:\s*(\d+)/i.exec(comment);
        openLayer(pendingZ, m ? +m[1] : layers.length);
        pendingZ = null;
      } else if (/^Z\s*:/i.test(comment)) {
        const v = parseFloat(comment.slice(comment.indexOf(':') + 1));
        if (Number.isFinite(v)) {
          pendingZ = v;
          if (curLayer && curLayer.endMove === curLayer.startMove) curLayer.z = v;
        }
      } else if (/^TYPE\s*:/i.test(comment)) {
        const t = comment.slice(comment.indexOf(':') + 1).trim().toUpperCase();
        if (t) currentType = t;
      }
      continue;
    }
    const trimmed = code.trim();
    if (!trimmed) continue;

    const tokens = trimmed.split(/\s+/);
    const cmd = tokens[0].toUpperCase();
    const params = {};
    for (let k = 1; k < tokens.length; k++) {
      const tk = tokens[k];
      if (!tk) continue;
      const L = tk[0].toUpperCase();
      const val = parseFloat(tk.slice(1));
      if (Number.isFinite(val)) params[L] = val;
    }

    if (cmd === 'G28') { x = 0; y = 0; z = 0; continue; }
    if (cmd === 'G92') {
      if ('E' in params) e = params.E;
      if ('X' in params) x = params.X;
      if ('Y' in params) y = params.Y;
      if ('Z' in params) z = params.Z;
      continue;
    }
    if (cmd === 'G0' || cmd === 'G1') {
      const nx = ('X' in params) ? params.X : x;
      const ny = ('Y' in params) ? params.Y : y;
      const nz = ('Z' in params) ? params.Z : z;
      const ne = ('E' in params) ? params.E : e;
      const nf = ('F' in params) ? params.F : f;
      const dx = nx - x, dy = ny - y, dz = nz - z;
      const dxy = Math.hypot(dx, dy);
      const d3 = Math.hypot(dx, dy, dz);
      const eDelta = ne - e;
      const isExtrude = cmd === 'G1' && ('E' in params) && eDelta > 1e-7 && dxy > 1e-5;
      const isTravel = !isExtrude && d3 > 1e-5;

      if (isExtrude || isTravel) {
        if (!curLayer) openLayer(nz, 0);
        // Hand-edited G-code without ;LAYER comments: a Z rise opens a new layer
        if (dz > 0.04 && ('Z' in params) && curLayer.endMove > curLayer.startMove) {
          openLayer(nz, layers.length);
        }
        if (curLayer.endMove === curLayer.startMove && curLayer.z <= 0 && nz > 0) curLayer.z = nz;
        const type = isExtrude ? currentType : 'TRAVEL';
        const move = {
          x0: x, y0: y, z0: z, x1: nx, y1: ny, z1: nz,
          e0: e, e1: ne, f: nf > 0 ? nf : 3000,
          type, line: lineNo, layer: curLayer.i,
          dxy, d3, eDelta, dt: 0, t0: 0, t1: 0,
        };
        moves.push(move);
        curLayer.endMove = moves.length;
        curLayer.endLine = lineNo;
      }
      x = nx; y = ny; z = nz; e = ne; f = nf > 0 ? nf : f;
      continue;
    }
    // M-codes and other commands do not affect motion state
  }

  // ---- drop empty layers, remap indices, compute z / thickness / timings
  const remap = new Int32Array(layers.length).fill(-1);
  const keptLayers = [];
  for (const lp of layers) {
    if (lp.endMove > lp.startMove) {
      remap[lp.i] = keptLayers.length;
      lp.i = keptLayers.length;
      keptLayers.push(lp);
    }
  }
  layers.length = 0;
  layers.push(...keptLayers);
  for (const m of moves) m.layer = remap[m.layer];

  let totalTime = 0;
  let extrudeLen = 0, travelLen = 0, extrudeMoves = 0, travelMoves = 0, filamentMM = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  const typeLen = { 'WALL-OUTER': 0, 'WALL-INNER': 0, 'INFILL': 0, 'TRAVEL': 0 };
  const prefixExtrude = new Float64Array(moves.length + 1);
  const prefixFilament = new Float64Array(moves.length + 1);

  let prevLayerZ = 0;
  for (const lp of layers) {
    lp.t0 = totalTime;
    lp.extrudeLen = 0; lp.travelLen = 0; lp.filamentMM = 0;
    // layer z: prefer max z1 in layer
    let lz = 0, lzSpecified = lp.z;
    for (let mi = lp.startMove; mi < lp.endMove; mi++) {
      const m = moves[mi];
      if (m.z1 > lz) lz = m.z1;
      m.t0 = totalTime;
      const speed = m.f / 60; // mm/s
      m.dt = m.d3 / speed;
      m.t1 = totalTime + m.dt;
      totalTime += m.dt;
      if (m.type === 'TRAVEL') {
        travelMoves++;
        travelLen += m.dxy;
        lp.travelLen += m.dxy;
        typeLen.TRAVEL += m.dxy;
      } else {
        extrudeMoves++;
        extrudeLen += m.dxy;
        lp.extrudeLen += m.dxy;
        typeLen[m.type] = (typeLen[m.type] || 0) + m.dxy;
        const ed = Math.max(0, m.eDelta || 0);
        filamentMM += ed;
        lp.filamentMM += ed;
      }
      prefixExtrude[mi + 1] = prefixExtrude[mi] + (m.type === 'TRAVEL' ? 0 : m.dxy);
      prefixFilament[mi + 1] = prefixFilament[mi] + (m.type === 'TRAVEL' ? 0 : Math.max(0, m.eDelta || 0));
      if (m.x0 < minX) minX = m.x0; if (m.x0 > maxX) maxX = m.x0;
      if (m.y0 < minY) minY = m.y0; if (m.y0 > maxY) maxY = m.y0;
      if (m.z0 < minZ) minZ = m.z0; if (m.z0 > maxZ) maxZ = m.z0;
      if (m.x1 < minX) minX = m.x1; if (m.x1 > maxX) maxX = m.x1;
      if (m.y1 < minY) minY = m.y1; if (m.y1 > maxY) maxY = m.y1;
      if (m.z1 < minZ) minZ = m.z1; if (m.z1 > maxZ) maxZ = m.z1;
    }
    if (!(lzSpecified > 0) || Math.abs(lz - lzSpecified) > Math.max(0.05, lzSpecified * 0.02)) lp.z = lz;
    else lp.z = lzSpecified;
    lp.t1 = totalTime;
    lp.thickness = Math.max(0.02, lp.z - prevLayerZ);
    prevLayerZ = lp.z;
    lp.moveCount = lp.endMove - lp.startMove;
  }

  const lineToMove = new Int32Array(lines.length).fill(-1);
  for (let i = 0; i < moves.length; i++) {
    const ln = moves[i].line;
    if (ln >= 0 && ln < lineToMove.length) lineToMove[ln] = i;
  }

  if (!moves.length) {
    minX = minY = minZ = maxX = maxY = maxZ = 0;
  }

  const weightG = (filamentMM * FILAMENT_AREA * FILAMENT_DENSITY) / 1000;
  const stats = {
    timeSec: totalTime,
    extrudeLen, travelLen, totalPathLen: extrudeLen + travelLen,
    filamentMM, weightG,
    layerCount: layers.length,
    moveCount: moves.length,
    extrudeMoves, travelMoves,
    lineCount: lines.length,
    byteLength: text ? String(text).length : 0,
    typeLen,
    bounds: { minX, minY, minZ, maxX, maxY, maxZ },
  };

  return { lines, layers, moves, stats, lineToMove, prefixExtrude, prefixFilament };
}

/**
 * Find the move index for a clicked G-Code line (nearest move at/above, else below).
 * Returns -1 when the program has no moves.
 */
export function findMoveForLine(parsed, lineNo) {
  const moves = parsed.moves;
  if (!moves.length) return -1;
  const ln = Math.max(0, Math.min(parsed.lines.length - 1, lineNo));
  if (parsed.lineToMove[ln] >= 0) return parsed.lineToMove[ln];
  let lo = 0, hi = moves.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (moves[mid].line >= ln) { ans = mid; hi = mid - 1; } else lo = mid + 1;
  }
  if (ans >= 0) return ans;
  return moves.length - 1;
}

/**
 * Validate hand-edited G-Code. Returns {ok, errors, warnings}.
 */
export function validateGcodeText(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const errors = [];
  let sawMotion = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const sc = raw.indexOf(';');
    const code = (sc >= 0 ? raw.slice(0, sc) : raw).trim();
    if (!code) continue;
    const tokens = code.split(/\s+/);
    const cmd = tokens[0].toUpperCase();
    if (!/^[GMT]\d+(\.\d+)?$/.test(cmd) || !KNOWN_COMMANDS.has(cmd)) {
      errors.push(`第 ${i + 1} 行：不支持的指令 “${tokens[0]}”`);
      continue;
    }
    for (let k = 1; k < tokens.length; k++) {
      const tk = tokens[k];
      if (cmd === 'G28' && /^[XYZ]$/i.test(tk)) continue; // bare axis flags: G28 X Y
      if (!/^[A-Za-z]-?\d+(\.\d+)?$/.test(tk)) {
        errors.push(`第 ${i + 1} 行：参数格式错误 “${tk}”`);
        break;
      }
    }
    if (cmd === 'G0' || cmd === 'G1') {
      for (let k = 1; k < tokens.length; k++) {
        const L = tokens[k][0].toUpperCase();
        const v = parseFloat(tokens[k].slice(1));
        if ((L === 'X' || L === 'Y') && (v < -0.001 || v > 200.001)) {
          errors.push(`第 ${i + 1} 行：${L}${v} 超出 200×200 热床范围`);
          break;
        }
      }
      sawMotion = true;
    }
    if (errors.length >= 12) break;
  }
  if (!errors.length && !sawMotion) errors.push('未找到任何 G0/G1 运动指令');
  return { ok: errors.length === 0, errors };
}