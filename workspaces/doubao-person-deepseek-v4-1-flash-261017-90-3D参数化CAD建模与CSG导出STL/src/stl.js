/* =====================================================================
 * Standard STL serialisation (binary + ASCII) and mesh measurement.
 *
 * Inputs are world-space triangle soups: a flat array with 9 numbers per
 * triangle (3 vertices × xyz), vertices wound counter-clockwise when seen
 * from outside the solid so the right-hand rule yields the outward normal.
 * Units are millimetres (STL itself is unit-less; slicers assume mm).
 *
 * Binary layout (little endian):
 *   80 bytes  ASCII header (must not begin with "solid")
 *   uint32    triangle count
 *   per triangle (50 bytes): float32 normal xyz, float32 v0 xyz, v1 xyz,
 *                            v2 xyz, uint16 attribute byte count (0)
 * ASCII layout:
 *   solid <name> / facet normal … / outer loop / vertex … / endloop /
 *   endfacet … endsolid <name>
 * ===================================================================== */

const STL_SOLID_NAME = 'MiniCAD3D';
const STL_BINARY_HEADER = 'MiniCAD 3D - binary STL export - units: mm - generated in browser';
const STL_BINARY_HEADER_MAX = 80;
const STL_RECORD_BYTES = 50;

/** Outward unit normal of one triangle starting at positions[i] (right-hand rule). */
function stlFacetNormal(positions, i) {
  const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
  const ux = positions[i + 3] - ax, uy = positions[i + 4] - ay, uz = positions[i + 5] - az;
  const vx = positions[i + 6] - ax, vy = positions[i + 7] - ay, vz = positions[i + 8] - az;
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len > 1e-12) {
    nx /= len; ny /= len; nz /= len;
  } else {
    nx = 0; ny = 0; nz = 0;
  }
  return [nx, ny, nz];
}

/** Axis-aligned bounding box + area/volume statistics of a triangle soup. */
function measureTriangleSoup(positions) {
  const n = positions ? positions.length : 0;
  const triangles = Math.floor(n / 9);
  let minx = Infinity, miny = Infinity, minz = Infinity;
  let maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
  let area = 0;
  let vol6 = 0;
  let degenerate = 0;
  for (let t = 0; t < triangles; t++) {
    const i = t * 9;
    const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
    const bx = positions[i + 3], by = positions[i + 4], bz = positions[i + 5];
    const cx = positions[i + 6], cy = positions[i + 7], cz = positions[i + 8];
    if (ax < minx) minx = ax; if (ax > maxx) maxx = ax;
    if (ay < miny) miny = ay; if (ay > maxy) maxy = ay;
    if (az < minz) minz = az; if (az > maxz) maxz = az;
    if (bx < minx) minx = bx; if (bx > maxx) maxx = bx;
    if (by < miny) miny = by; if (by > maxy) maxy = by;
    if (bz < minz) minz = bz; if (bz > maxz) maxz = bz;
    if (cx < minx) minx = cx; if (cx > maxx) maxx = cx;
    if (cy < miny) miny = cy; if (cy > maxy) maxy = cy;
    if (cz < minz) minz = cz; if (cz > maxz) maxz = cz;
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const cr = Math.hypot(nx, ny, nz);
    if (cr < 1e-12) { degenerate++; continue; }
    area += cr * 0.5;
    vol6 += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (!triangles) return null;
  return {
    triangles,
    vertices: triangles * 3,
    degenerate,
    surfaceArea: area,
    volume: Math.abs(vol6) / 6,
    bbox: {
      min: { x: minx, y: miny, z: minz },
      max: { x: maxx, y: maxy, z: maxz },
      w: maxx - minx,
      h: maxy - miny,
      d: maxz - minz,
      center: { x: (minx + maxx) / 2, y: (miny + maxy) / 2, z: (minz + maxz) / 2 },
    },
  };
}

/** Serialise a world-space triangle soup to a binary STL ArrayBuffer. */
function buildBinarySTL(positions, opts = {}) {
  const src = positions || [];
  const triCount = Math.floor(src.length / 9);
  const buffer = new ArrayBuffer(84 + triCount * STL_RECORD_BYTES);
  const dv = new DataView(buffer);
  // 80-byte header, plain ASCII, guaranteed not to start with "solid"
  let header = String(opts.header != null ? opts.header : STL_BINARY_HEADER);
  header = header.replace(/[^\x20-\x7e]/g, ' ').slice(0, STL_BINARY_HEADER_MAX);
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i));
  dv.setUint32(80, triCount, true);
  let o = 84;
  for (let t = 0; t < triCount; t++) {
    const i = t * 9;
    const n = stlFacetNormal(src, i);
    dv.setFloat32(o, n[0], true);
    dv.setFloat32(o + 4, n[1], true);
    dv.setFloat32(o + 8, n[2], true);
    for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, src[i + k], true);
    dv.setUint16(o + 48, 0, true);
    o += STL_RECORD_BYTES;
  }
  return buffer;
}

/** Plain decimal float (no exponent) with at most 6 fractional digits. */
function formatStlFloat(v) {
  if (!Number.isFinite(v)) return '0';
  let s = v.toFixed(6);
  if (s === '-0.000000') s = '0.000000';
  s = s.replace(/0+$/, '');
  if (s.endsWith('.')) s = s.slice(0, -1);
  if (s === '-0' || s === '') s = '0';
  return s;
}

/** Serialise a world-space triangle soup to an ASCII STL text. */
function buildAsciiSTL(positions, opts = {}) {
  const src = positions || [];
  const triCount = Math.floor(src.length / 9);
  const solid = String(opts.solidName != null ? opts.solidName : STL_SOLID_NAME).trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || STL_SOLID_NAME;
  const f = formatStlFloat;
  const lines = [`solid ${solid}`];
  for (let t = 0; t < triCount; t++) {
    const i = t * 9;
    const n = stlFacetNormal(src, i);
    lines.push(`  facet normal ${f(n[0])} ${f(n[1])} ${f(n[2])}`);
    lines.push('    outer loop');
    lines.push(`      vertex ${f(src[i])} ${f(src[i + 1])} ${f(src[i + 2])}`);
    lines.push(`      vertex ${f(src[i + 3])} ${f(src[i + 4])} ${f(src[i + 5])}`);
    lines.push(`      vertex ${f(src[i + 6])} ${f(src[i + 7])} ${f(src[i + 8])}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push(`endsolid ${solid}`);
  return lines.join('\n') + '\n';
}

/** Expected byte size of a binary STL with `triCount` facets. */
function binarySTLByteLength(triCount) {
  return 84 + Math.max(0, triCount) * STL_RECORD_BYTES;
}

export {
  STL_SOLID_NAME,
  STL_BINARY_HEADER,
  STL_RECORD_BYTES,
  stlFacetNormal,
  measureTriangleSoup,
  buildBinarySTL,
  buildAsciiSTL,
  formatStlFloat,
  binarySTLByteLength,
};