import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Shared colour palette — bright, clean summer-anime tones
// ---------------------------------------------------------------------------
export const PAL = {
  white: 0xffffff,
  warmWhite: 0xfff9ef,
  cream: 0xfff0cf,
  paper: 0xfff6e6,
  foam: 0xf4ffff,
  ice: 0xe7fbff,

  sky: 0x35c6ff,
  skyDeep: 0x129ee8,
  skyMid: 0x6fdcff,
  skyPale: 0xc8f3ff,
  aqua: 0x45e2df,
  turquoise: 0x18cbcf,
  teal: 0x1cb8b0,
  seaDeep: 0x198fce,

  lemon: 0xffdc3f,
  yellow: 0xffc53a,
  gold: 0xffad2e,
  orange: 0xff8b45,
  peach: 0xffb58a,
  coral: 0xff746f,
  red: 0xff5169,

  pink: 0xff9fc0,
  sakura: 0xffc9dc,
  rose: 0xff7ca5,
  purple: 0xb497ff,
  lavender: 0xdccfff,

  mint: 0x7df0bc,
  green: 0x50d47f,
  leaf: 0x31bd67,
  leafDark: 0x1d9a5a,
  leafDeep: 0x177c54,
  leafLight: 0xa5e85a,
  lime: 0xc9ef74,
  grass: 0xaee585,
  grassLight: 0xc9f19a,
  grassDark: 0x7fd07c,

  sand: 0xf5e1b8,
  sandLight: 0xfff0d1,
  sandDark: 0xe8cc9c,
  wood: 0xe2b27b,
  woodLight: 0xf0c996,
  woodDark: 0xba8254,
  deck: 0xd6a777,

  rock: 0xc5c2b8,
  rockLight: 0xdedbd0,
  rockDark: 0x9ba3aa,
  rockWarm: 0xd4bea7,
  rockBlue: 0x8da2b0,

  chrome: 0xdcebf5,
  steel: 0xb8ccda,
  navy: 0x20325c,
  night: 0x17223f,
  ink: 0x34435e,
  charcoal: 0x48566e,
  glass: 0xbdefff,
  glassBlue: 0x8fdcff,
  glassDark: 0x6cbce6,
  water: 0x39d6f5,
  waterDeep: 0x1684d8,
  waterLight: 0x9bf4ff,
};

const rgbCache = new Map();
export function hexToLinearRGB(hex) {
  let c = rgbCache.get(hex);
  if (!c) {
    const col = new THREE.Color(hex);
    c = [col.r, col.g, col.b];
    rgbCache.set(hex, c);
  }
  return c;
}

export function hash01(x, y, z = 0) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function smoothFactor(dist, a, b) {
  const t = Math.min(1, Math.max(0, (dist - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------
// Voxel material library — one shared voxel-grid shader injected into PBR mats
// ---------------------------------------------------------------------------
function addVoxelGrid(material, grid = 0.25, strength = 0.9) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vVoxWorld;
         varying vec3 vVoxNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vVoxWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vVoxNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vVoxWorld;
         varying vec3 vVoxNormal;
         float voxHash(vec3 p) {
           return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         {
           vec3 p = vVoxWorld / ${grid.toFixed(3)};
           vec3 n = abs(vVoxNormal);
           vec2 uv = n.x > 0.5 ? p.zy : (n.y > 0.5 ? p.xz : p.xy);
           vec2 f = abs(fract(uv) - 0.5);
           float aa = max(fwidth(uv.x), fwidth(uv.y));
           float fade = 1.0 - smoothstep(0.12, 0.55, aa);
           float edgeDist = 0.5 - max(f.x, f.y);
           float face = smoothstep(0.0, 0.085, edgeDist);
           vec3 cell = floor(p + n * 0.01);
           float h = voxHash(cell);
           float jitter = 0.965 + h * 0.07;
           float edge = mix(0.935, 1.0, face);
           diffuseColor.rgb *= mix(1.0, edge * jitter, fade * ${strength.toFixed(2)});
         }`
      );
  };
  material.customProgramCacheKey = () => `vox-${grid}-${strength}`;
  return material;
}

function makeVoxelMaterial(kind) {
  let mat;
  if (kind === 'matte') {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    addVoxelGrid(mat, 0.25, 0.85);
  } else if (kind === 'gloss') {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.2,
      metalness: 0.06,
      envMapIntensity: 0.9,
    });
    addVoxelGrid(mat, 0.25, 0.65);
  } else if (kind === 'metal') {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.55,
      envMapIntensity: 1.1,
    });
    addVoxelGrid(mat, 0.25, 0.45);
  } else if (kind === 'emissive') {
    mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  } else if (kind === 'glass') {
    mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.0,
    });
    addVoxelGrid(mat, 0.25, 0.45);
  } else if (kind === 'shine') {
    // saturated wet fibreglass / tiles — extra bright response
    mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.16,
      metalness: 0.02,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.95,
    });
    addVoxelGrid(mat, 0.25, 0.55);
  } else {
    throw new Error(`Unknown voxel material: ${kind}`);
  }
  mat.name = `voxel-${kind}`;
  return mat;
}

export const VOXEL_MATERIALS = {
  matte: makeVoxelMaterial('matte'),
  gloss: makeVoxelMaterial('gloss'),
  metal: makeVoxelMaterial('metal'),
  emissive: makeVoxelMaterial('emissive'),
  glass: makeVoxelMaterial('glass'),
  shine: makeVoxelMaterial('shine'),
};

const FACE_DEFS = [
  // +x
  {
    n: [1, 0, 0],
    shade: 0.94,
    c: [
      [1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1],
    ],
  },
  // -x
  {
    n: [-1, 0, 0],
    shade: 0.83,
    c: [
      [0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0],
    ],
  },
  // +y
  {
    n: [0, 1, 0],
    shade: 1.05,
    c: [
      [0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0],
    ],
  },
  // -y
  {
    n: [0, -1, 0],
    shade: 0.7,
    c: [
      [0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1],
    ],
  },
  // +z
  {
    n: [0, 0, 1],
    shade: 1.0,
    c: [
      [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
    ],
  },
  // -z
  {
    n: [0, 0, -1],
    shade: 0.86,
    c: [
      [1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0],
    ],
  },
];

// ---------------------------------------------------------------------------
// VoxelBuilder — merges axis-aligned voxel cuboids into efficient meshes
// ---------------------------------------------------------------------------
export class VoxelBuilder {
  constructor() {
    this.buckets = new Map();
    this.boxCount = 0;
  }

  _bucket(mat) {
    let b = this.buckets.get(mat);
    if (!b) {
      b = { pos: [], nor: [], col: [] };
      this.buckets.set(mat, b);
    }
    return b;
  }

  /**
   * Add an axis-aligned voxel cuboid using min/max world coordinates.
   * opts: { noBottom, noTop, flat, shade, jitter, faces }
   */
  box(x0, y0, z0, x1, y1, z1, color, mat = 'matte', opts = {}) {
    if (x1 < x0) [x0, x1] = [x1, x0];
    if (y1 < y0) [y0, y1] = [y1, y0];
    if (z1 < z0) [z0, z1] = [z1, z0];
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return this;

    const b = this._bucket(mat);
    const base = hexToLinearRGB(color);
    const jitterAmt = opts.jitter ?? 0.035;
    const j = 1 + (hash01(x0 * 0.73 + z1 * 0.31, y0 * 0.57 + x1 * 0.19, z0) - 0.5) * 2 * jitterAmt;
    const flat = opts.flat === true || opts.shade === false;
    const dims = [x1 - x0, y1 - y0, z1 - z0];
    const mins = [x0, y0, z0];
    const faceMask = opts.faces ?? 0x3f;

    for (let fi = 0; fi < 6; fi++) {
      if (!(faceMask & (1 << fi))) continue;
      if (fi === 3 && opts.noBottom) continue;
      if (fi === 2 && opts.noTop) continue;
      const face = FACE_DEFS[fi];
      const shade = flat ? 1.0 : face.shade * (opts.shade ?? 1);
      const r = Math.min(1, base[0] * shade * j);
      const g = Math.min(1, base[1] * shade * j);
      const bl = Math.min(1, base[2] * shade * j);
      const n = face.n;

      const verts = face.c.map((c) => [
        mins[0] + c[0] * dims[0],
        mins[1] + c[1] * dims[1],
        mins[2] + c[2] * dims[2],
      ]);
      // two triangles: 0-1-2, 0-2-3
      const order = [0, 1, 2, 0, 2, 3];
      for (let k = 0; k < 6; k++) {
        const v = verts[order[k]];
        b.pos.push(v[0], v[1], v[2]);
        b.nor.push(n[0], n[1], n[2]);
        b.col.push(r, g, bl);
      }
    }
    this.boxCount++;
    return this;
  }

  /** Centered voxel cube (useful for true 0.25 m details). */
  vox(cx, cy, cz, color, mat = 'matte', size = 0.25, opts = {}) {
    const h = size * 0.5;
    return this.box(cx - h, cy - h, cz - h, cx + h, cy + h, cz + h, color, mat, opts);
  }

  /** Add a block whose bottom sits at y0, centred on x,z. */
  post(cx, y0, cz, w, h, d, color, mat = 'matte', opts = {}) {
    return this.box(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, color, mat, opts);
  }

  /**
   * Voxel cylinder made of vertical square columns (stepped edge).
   * opts: { hollow, innerScale, y1, step }
   */
  cylY(cx, cz, radius, y0, y1, color, mat = 'matte', opts = {}) {
    const step = opts.step ?? 0.5;
    const r2 = radius * radius;
    const rIn = opts.hollow ? Math.pow(radius - (opts.thickness ?? 0.5), 2) : -1;
    const n = Math.ceil(radius / step);
    for (let ix = -n; ix <= n; ix++) {
      for (let iz = -n; iz <= n; iz++) {
        const x = ix * step;
        const z = iz * step;
        const d2 = x * x + z * z;
        if (d2 > r2 || d2 < rIn) continue;
        const xCenter = Math.round((cx + x) / 0.25) * 0.25;
        const zCenter = Math.round((cz + z) / 0.25) * 0.25;
        this.box(
          xCenter - step / 2, y0, zCenter - step / 2,
          xCenter + step / 2, y1, zCenter + step / 2,
          color, mat, { noBottom: y0 <= 0.01 }
        );
      }
    }
    return this;
  }

  /** Filled voxel disc (flat), top at y1. */
  discY(cx, cz, radius, y0, y1, color, mat = 'matte', opts = {}) {
    return this.cylY(cx, cz, radius, y0, y1, color, mat, opts);
  }

  /** Annular voxel ring lying flat. */
  ringY(cx, cz, rOuter, rInner, y0, y1, color, mat = 'matte', opts = {}) {
    const step = opts.step ?? 0.5;
    const ro2 = rOuter * rOuter;
    const ri2 = rInner * rInner;
    const n = Math.ceil(rOuter / step);
    for (let ix = -n; ix <= n; ix++) {
      for (let iz = -n; iz <= n; iz++) {
        const x = ix * step;
        const z = iz * step;
        const d2 = x * x + z * z;
        if (d2 > ro2 || d2 < ri2) continue;
        const xC = Math.round((cx + x) / 0.25) * 0.25;
        const zC = Math.round((cz + z) / 0.25) * 0.25;
        this.box(xC - step / 2, y0, zC - step / 2, xC + step / 2, y1, zC + step / 2, color, mat);
      }
    }
    return this;
  }

  /** A stepped wire/block ring in an arbitrary axis plane (for funnels, loops). */
  ringAxis(cx, cy, cz, radius, thickness, color, mat = 'matte', axis = 'z', steps = 20) {
    const segLen = Math.max(0.35, (2 * Math.PI * Math.max(radius, 0.8)) / steps);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const u = Math.cos(a) * radius;
      const v = Math.sin(a) * radius;
      if (axis === 'z') {
        const px = Math.round((cx + u) / 0.25) * 0.25;
        const py = Math.round((cy + v) / 0.25) * 0.25;
        this.box(px - segLen / 2, py - segLen / 2, cz - thickness / 2, px + segLen / 2, py + segLen / 2, cz + thickness / 2, color, mat);
      } else if (axis === 'x') {
        const pz = Math.round((cz + u) / 0.25) * 0.25;
        const py = Math.round((cy + v) / 0.25) * 0.25;
        this.box(cx - thickness / 2, py - segLen / 2, pz - segLen / 2, cx + thickness / 2, py + segLen / 2, pz + segLen / 2, color, mat);
      } else {
        const px = Math.round((cx + u) / 0.25) * 0.25;
        const pz = Math.round((cz + v) / 0.25) * 0.25;
        this.box(px - segLen / 2, cy - thickness / 2, pz - segLen / 2, px + segLen / 2, cy + thickness / 2, pz + segLen / 2, color, mat);
      }
    }
    return this;
  }

  /** Build (and cache) BufferGeometry for one material bucket. */
  toGeometry(mat) {
    const b = this.buckets.get(mat);
    if (!b || b.pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }

  /** Build all buckets as one Group of meshes. */
  toGroup({ castShadow = true, receiveShadow = true } = {}) {
    const group = new THREE.Group();
    for (const mat of this.buckets.keys()) {
      const geo = this.toGeometry(mat);
      if (!geo) continue;
      const material = VOXEL_MATERIALS[mat] ?? VOXEL_MATERIALS.matte;
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = castShadow && mat !== 'glass' && mat !== 'emissive';
      mesh.receiveShadow = receiveShadow && mat !== 'emissive';
      mesh.name = `voxel-${mat}`;
      if (mat === 'glass') mesh.renderOrder = 3;
      if (mat === 'emissive') mesh.renderOrder = 2;
      group.add(mesh);
    }
    return group;
  }

  toMesh(mat, { castShadow = true, receiveShadow = true } = {}) {
    const geo = this.toGeometry(mat);
    if (!geo) return null;
    const mesh = new THREE.Mesh(geo, VOXEL_MATERIALS[mat] ?? VOXEL_MATERIALS.matte);
    mesh.castShadow = castShadow && mat !== 'glass' && mat !== 'emissive';
    mesh.receiveShadow = receiveShadow && mat !== 'emissive';
    return mesh;
  }
}

// ---------------------------------------------------------------------------
// Shared deterministic RNG
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);