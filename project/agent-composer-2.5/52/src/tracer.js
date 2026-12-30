import {
  add,
  scale,
  normalize,
  sub,
  raySegmentIntersect,
  rayArcIntersect,
  rayPolygonIntersect,
  pointInPolygon,
  EPS,
} from './geom.js';
import { reflect, refractOrTIR } from './optics.js';
import { elementSurfaces } from './elements.js';
import { SPECTRUM, refractiveIndexGlass, spectrumIndicesForBlock } from './dispersion.js';

export const MAX_BOUNCES = 16;
export const MIN_INTENSITY = 0.02;
export const ENERGY_DECAY = 0.97;
export const AIR_N = 1;

/**
 * @typedef {{ x:number, y:number }} Pt
 * @typedef {{ origin: Pt, dir: Pt, nMedium: number, intensity: number, wavelengthNm: number | null, color: number[] }} Ray
 */

function intersectSurface(ray, surface) {
  const { origin, dir } = ray;
  if (surface.kind === 'mirror' || surface.kind === 'absorber' || surface.kind === 'lens-face') {
    return raySegmentIntersect(origin, dir, surface.p1, surface.p2);
  }
  if (surface.kind === 'mirror-arc') {
    return rayArcIntersect(
      origin,
      dir,
      surface.center,
      surface.radius,
      surface.angleStart,
      surface.angleEnd,
      surface.reflectInside
    );
  }
  if (surface.kind === 'glass-polygon') {
    return rayPolygonIntersect(origin, dir, surface.points);
  }
  return null;
}

function glassN(surface, wavelengthNm, el) {
  if (!wavelengthNm) return surface.n;
  if (el.type === 'prism') return refractiveIndexGlass(wavelengthNm, surface.n);
  if (el.type === 'glass-block') return spectrumIndicesForBlock(surface.n, wavelengthNm);
  return surface.n;
}

/**
 * @param {Ray} ray
 * @param {object[]} surfaces flattened
 * @param {object} meta element map
 */
function closestHit(ray, surfaces) {
  let best = null;
  for (const s of surfaces) {
    const hit = intersectSurface(ray, s);
    if (!hit) continue;
    if (!best || hit.t < best.hit.t) best = { hit, surface: s };
  }
  return best;
}

/**
 * @param {Ray} start
 * @param {object[]} elements
 * @param {object} opts
 * @returns {{ segments: object[], bounceCount: number, annotations: object[] }}
 */
export function traceRay(start, elements, opts = {}) {
  const surfaces = elements.flatMap((el) => elementSurfaces(el));
  const segments = [];
  const annotations = [];
  let ray = { ...start, dir: normalize(start.dir) };
  let bounces = 0;

  for (let step = 0; step < MAX_BOUNCES; step++) {
    if (ray.intensity < MIN_INTENSITY) break;

    const endDefault = add(ray.origin, scale(ray.dir, opts.maxTrace ?? 2000));
    const hitData = closestHit(ray, surfaces);

    if (!hitData) {
      segments.push({
        a: ray.origin,
        b: endDefault,
        intensity: ray.intensity,
        color: ray.color,
        wavelengthNm: ray.wavelengthNm,
      });
      break;
    }

    const { hit, surface } = hitData;
    const eps = 1e-4;
    const hitPoint = hit.point;

    segments.push({
      a: ray.origin,
      b: hitPoint,
      intensity: ray.intensity,
      color: ray.color,
      wavelengthNm: ray.wavelengthNm,
    });

    if (surface.kind === 'absorber') break;

    let newDir;
    let newN = ray.nMedium;

    if (surface.kind === 'mirror' || surface.kind === 'mirror-arc') {
      newDir = normalize(reflect(ray.dir, hit.normal));
      bounces++;
    } else if (surface.kind === 'glass-polygon' || surface.kind === 'lens-face') {
      const el = surface.el;
      const nGlass = glassN(surface, ray.wavelengthNm, el);
      let n1 = ray.nMedium;
      let n2 = AIR_N;
      if (surface.kind === 'glass-polygon') {
        const entering = !pointInPolygon(add(hitPoint, scale(ray.dir, -eps)), surface.points);
        if (entering) {
          n1 = AIR_N;
          n2 = nGlass;
        } else {
          n1 = nGlass;
          n2 = AIR_N;
        }
      } else {
        const entering = ray.nMedium <= AIR_N + EPS;
        n1 = entering ? AIR_N : nGlass;
        n2 = entering ? nGlass : AIR_N;
      }

      const result = refractOrTIR(ray.dir, hit.normal, n1, n2);
      newDir = result.dir;
      newN = result.kind === 'tir' ? n1 : n2 === AIR_N ? AIR_N : nGlass;
      if (opts.collectAnnotations) {
        annotations.push({
          point: hitPoint,
          normal: hit.normal,
          kind: result.kind,
          n1,
          n2,
        });
      }
      bounces++;
    } else {
      break;
    }

    ray = {
      origin: add(hitPoint, scale(newDir, eps)),
      dir: newDir,
      nMedium: newN,
      intensity: ray.intensity * ENERGY_DECAY,
      wavelengthNm: ray.wavelengthNm,
      color: ray.color,
    };
  }

  return { segments, bounceCount: bounces, annotations };
}

/**
 * Emit rays from a light definition
 */
export function raysFromLight(light, lightMode, monoColor) {
  const dirs = [];
  const { c, s } = (() => {
    const a = light.angle ?? 0;
    return { c: Math.cos(a), s: Math.sin(a) };
  })();
  const baseDir = { x: c, y: s };

  if (light.type === 'laser') {
    dirs.push({ dir: baseDir, color: light.color ?? monoColor ?? [255, 80, 80] });
  } else if (light.type === 'parallel') {
    const count = light.count ?? 5;
    const span = light.span ?? 80;
    for (let i = 0; i < count; i++) {
      const off = (-span / 2 + (span / (count - 1 || 1)) * i);
      dirs.push({
        originOffset: { x: -s * off, y: c * off },
        dir: baseDir,
        color: light.color ?? monoColor ?? [100, 220, 255],
      });
    }
  } else if (light.type === 'point') {
    const rays = light.rays ?? 24;
    const spread = light.spread ?? Math.PI * 2;
    for (let i = 0; i < rays; i++) {
      const ang = light.angle - spread / 2 + (spread / rays) * i;
      dirs.push({ dir: { x: Math.cos(ang), y: Math.sin(ang) }, color: light.color ?? monoColor ?? [255, 220, 180] });
    }
  }

  const wlList =
    lightMode === 'white'
      ? SPECTRUM.map((s) => ({ wavelengthNm: s.wavelengthNm, color: s.rgb }))
      : [{ wavelengthNm: null, color: monoColor ?? light.color ?? [200, 230, 255] }];

  const out = [];
  for (const d of dirs) {
    for (const wl of wlList) {
      out.push({
        origin: add(
          { x: light.x, y: light.y },
          d.originOffset ?? { x: 0, y: 0 }
        ),
        dir: normalize(d.dir),
        nMedium: AIR_N,
        intensity: 1,
        wavelengthNm: wl.wavelengthNm,
        color: wl.color,
      });
    }
  }
  return out;
}

export function traceScene(lights, elements, lightMode, opts = {}) {
  const allSegs = [];
  let totalBounces = 0;
  const allAnn = [];
  for (const L of lights) {
    const rays = raysFromLight(L, lightMode);
    for (const r of rays) {
      const { segments, bounceCount, annotations } = traceRay(r, elements, {
        ...opts,
        collectAnnotations: opts.collectAnnotations,
      });
      allSegs.push(...segments);
      totalBounces += bounceCount;
      allAnn.push(...annotations);
    }
  }
  return { segments: allSegs, bounceCount: totalBounces, annotations: allAnn };
}