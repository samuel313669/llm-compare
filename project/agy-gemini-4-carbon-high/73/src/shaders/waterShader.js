import * as THREE from '../vendor/three.module.min.js';
import { globalUniforms } from '../materials/toonMaterials.js';

/**
 * Shared dynamic uniforms for water, posterized boat/lighthouse reflections, ripples, and puddles.
 */
export const waterUniforms = {
  uBoats: {
    value: [
      new THREE.Vector4(-0.9, 4.3, 0.0, 1.8),
      new THREE.Vector4(-0.6, 0.6, 0.0, 2.5),
      new THREE.Vector4(-0.3, -3.2, 0.0, 2.7),
      new THREE.Vector4(0.3, -6.9, 0.0, 2.8),
    ],
  },
  uLighthousePos: { value: new THREE.Vector2(4.8, -9.7) },
  uLighthouseLit: { value: 0.0 },
  uGulls: {
    value: [
      new THREE.Vector3(3.0, 6.5, 4.0),
      new THREE.Vector3(-2.0, 7.2, 8.0),
      new THREE.Vector3(6.0, 5.8, -2.0),
      new THREE.Vector3(1.0, 8.0, 11.0),
    ],
  },
};

const WAVE_GLSL = /* glsl */ `
  float computeWaveHeight(vec2 xz, float t, float gustFront, float gustStrength, vec4 boatWake) {
    float h = sin(xz.x * 0.52 + t * 1.15) * 0.038
            + cos(xz.y * 0.64 - t * 0.92) * 0.032
            + sin((xz.x - xz.y) * 0.85 + t * 1.65) * 0.018;

    if (gustStrength > 0.001) {
      float proj = -(xz.x - 16.0) * 0.78 + (xz.y + 16.0) * 0.62;
      float band = exp(-pow((proj - gustFront) * 0.14, 2.0)) * gustStrength;
      h += sin(proj * 3.4 - t * 7.5) * 0.025 * band;
    }

    if (boatWake.w > 0.05) {
      vec2 d = xz - boatWake.xy;
      float dist = length(d);
      if (dist < 14.0) {
        float env = exp(-dist * 0.24) * smoothstep(0.2, 2.2, dist) * boatWake.w;
        h += sin(dist * 2.9 - t * 5.8) * 0.055 * env;
      }
    }
    return h;
  }
`;

/**
 * Anime harbor water surface material featuring:
 * - Crisp posterized block reflections (色块化平涂倒影: sea-teal, deep marine blue, white hull blocks, orange lifebuoy accents, red-white lighthouse shards)
 * - Wave deformation, fragmentation, and recombination (随波浪变形、碎裂与重组)
 * - Translucent clarity into underwater seabed & swimming fish
 * - Intermittent warm-golden & white sparkles (细碎粼光间歇闪烁)
 */
export function createHarborWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: globalUniforms.uTime,
      uSunDir: globalUniforms.uSunDir,
      uCloudCenter: globalUniforms.uCloudCenter,
      uCloudStrength: globalUniforms.uCloudStrength,
      uDayDarken: globalUniforms.uDayDarken,
      uGustFront: globalUniforms.uGustFront,
      uGustStrength: globalUniforms.uGustStrength,
      uBoatWake: globalUniforms.uBoatWake,
      uBoats: waterUniforms.uBoats,
      uLighthousePos: waterUniforms.uLighthousePos,
      uLighthouseLit: waterUniforms.uLighthouseLit,
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGustFront;
      uniform float uGustStrength;
      uniform vec4 uBoatWake;
      varying vec3 vWorldPos;

      ${WAVE_GLSL}

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += computeWaveHeight(wp.xz, uTime, uGustFront, uGustStrength, uBoatWake);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec2 uCloudCenter;
      uniform float uCloudStrength;
      uniform float uDayDarken;
      uniform float uGustFront;
      uniform float uGustStrength;
      uniform vec4 uBoatWake;
      uniform vec4 uBoats[4];
      uniform vec2 uLighthousePos;
      uniform float uLighthouseLit;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;

        // Cloud shadow factor
        float cloudProj = dot(p - uCloudCenter, normalize(vec2(0.76, -0.65)));
        float cloudMask = exp(-pow(cloudProj * 0.085, 2.0)) * uCloudStrength;
        float sunVis = clamp(1.0 - cloudMask * 0.68 - uDayDarken * 0.35, 0.22, 1.0);

        // Gust capillary ripple band
        float gustProj = -(p.x - 16.0) * 0.78 + (p.y + 16.0) * 0.62;
        float gustBand = exp(-pow((gustProj - uGustFront) * 0.15, 2.0)) * uGustStrength;

        // Quantized anime wave ribbons for posterized reflection fragmentation
        float stripFreq = 4.6;
        float stripRow = floor(p.y * stripFreq + sin(p.x * 0.7 + uTime * 1.1) * 1.4);
        float stripShift = sin(stripRow * 1.73 + uTime * 1.45) * 0.42
                         + cos(stripRow * 0.91 - uTime * 1.05) * 0.24
                         + sin(p.y * 8.0 - uTime * 6.5) * 0.28 * gustBand;
        float stripBreak = sin(p.x * 2.1 - stripRow * 1.3 + uTime * 1.6);

        // Base sea-glass water palette (high-key teal-cyan to deeper harbor jade)
        float shallow = smoothstep(4.0, -9.0, p.x) * 0.45 + smoothstep(3.0, 14.0, p.y) * 0.35;
        vec3 colDeep = vec3(0.24, 0.56, 0.63);
        vec3 colMid = vec3(0.39, 0.74, 0.77);
        vec3 colShallow = vec3(0.57, 0.85, 0.84);
        vec3 waterCol = mix(colDeep, colMid, clamp(0.45 + shallow * 0.5, 0.0, 1.0));

        // Posterized wave contour bands across entire basin
        float waveCell = sin(p.x * 0.95 + uTime * 0.85 + sin(p.y * 0.8 - uTime * 0.7))
                       + cos(p.y * 1.15 - uTime * 0.95) * 0.65;
        float bandLight = smoothstep(0.42, 0.48, waveCell);
        float bandDark = 1.0 - smoothstep(-0.52, -0.45, waveCell);
        waterCol = mix(waterCol, colShallow, bandLight * 0.42);
        waterCol = mix(waterCol, vec3(0.19, 0.46, 0.55), bandDark * 0.35);

        // Advancing sea-gust fine ripple highlight patch (海面先泛起一片细碎波纹向码头推进)
        float gustRipple = smoothstep(0.42, 0.55, sin(gustProj * 5.8 - uTime * 10.5 + sin(p.x * 3.5)));
        waterCol = mix(waterCol, vec3(0.75, 0.93, 0.93), gustRipple * gustBand * 0.46);

        // Posterized L-quay & short-breakwater seawall dark teal reflection blocks
        float nearWestQuay = smoothstep(-2.4, -5.2, p.x + stripShift * 0.65) * step(-9.2, p.y);
        float nearSouthQuay = smoothstep(4.8, 7.3, p.y + stripShift * 0.45) * step(p.x, 12.2);
        float nearShortBw = smoothstep(2.2, 0.4, abs(p.y - (-9.7) + stripShift * 0.35)) * step(p.x, 5.8) * step(-5.5, p.x);
        float wallRefl = max(max(nearWestQuay, nearSouthQuay), nearShortBw);
        float wallFrag = step(-0.25, stripBreak + wallRefl * 0.55);
        waterCol = mix(waterCol, vec3(0.16, 0.39, 0.49), wallRefl * wallFrag * 0.62);

        // Posterized reflections of the 4 boats (white cabin/hull blocks, deep-blue hull shadow, orange lifebuoy)
        for (int i = 0; i < 4; i++) {
          vec4 b = uBoats[i];
          vec2 rel = p - b.xy;
          // Reflection stretches slightly toward +z/+x viewing angle
          vec2 reflOffset = vec2(rel.x - 0.55 + stripShift * 0.52, (rel.y - 1.15) * 0.78);
          float c = cos(-b.z);
          float s = sin(-b.z);
          vec2 local = vec2(reflOffset.x * c - reflOffset.y * s, reflOffset.x * s + reflOffset.y * c);

          float halfL = b.w * 0.58;
          float halfW = 0.95;
          float hullBox = (1.0 - smoothstep(halfL - 0.12, halfL, abs(local.x)))
                        * (1.0 - smoothstep(halfW - 0.10, halfW, abs(local.y)));
          float fragMask = step(-0.18, sin(stripRow * 2.1 + float(i) * 1.7 + uTime * 1.8) + hullBox * 0.48);

          if (hullBox * fragMask > 0.5) {
            // Deep blue hull underside block vs crisp white superstructure block
            float isWhiteBlock = step(0.15, sin(stripRow * 1.35 + local.x * 1.2));
            vec3 boatReflCol = mix(vec3(0.14, 0.36, 0.52), vec3(0.93, 0.97, 0.98), isWhiteBlock);
            // Occasional orange lifebuoy / rust accent shard
            float isOrangeShard = step(0.84, sin(stripRow * 3.7 + local.x * 2.9));
            boatReflCol = mix(boatReflCol, vec3(0.91, 0.49, 0.28), isOrangeShard * 0.85);
            waterCol = mix(waterCol, boatReflCol, 0.82);
          }
        }

        // Posterized red-and-white striped lighthouse reflection near breakwater tip
        vec2 lhRel = p - (uLighthousePos + vec2(0.4, 1.5));
        lhRel.x += stripShift * 0.58;
        float lhMask = (1.0 - smoothstep(0.65, 0.82, abs(lhRel.x)))
                     * (1.0 - smoothstep(1.6, 1.9, abs(lhRel.y)));
        float lhFrag = step(-0.1, sin(stripRow * 2.4 - uTime * 1.5));
        if (lhMask * lhFrag > 0.5) {
          float redStripe = step(0.0, sin(lhRel.y * 4.2));
          vec3 lhCol = mix(vec3(0.95, 0.97, 0.97), vec3(0.85, 0.33, 0.28), redStripe);
          if (uLighthouseLit > 0.1) {
            lhCol = mix(lhCol, vec3(1.0, 0.89, 0.55), smoothstep(1.4, 0.2, abs(lhRel.y - 1.1)) * uLighthouseLit);
          }
          waterCol = mix(waterCol, lhCol, 0.78);
        }

        // Boat #4 white wake trail ripple ring accent in water shader
        if (uBoatWake.w > 0.08) {
          float wd = length(p - uBoatWake.xy);
          float wakeRing = smoothstep(0.72, 0.82, sin(wd * 3.1 - uTime * 6.0)) * exp(-wd * 0.25) * uBoatWake.w;
          waterCol = mix(waterCol, vec3(0.94, 0.99, 0.99), wakeRing * 0.65);
        }

        // Concentric raindrop ripples across the harbor surface
        vec2 ripGrid = p * 0.95;
        vec2 ripId = floor(ripGrid);
        vec2 ripUv = fract(ripGrid) - 0.5;
        float rnd = hash21(ripId);
        float cycle = fract(uTime * (0.45 + rnd * 0.35) + rnd * 10.0);
        float rad = cycle * 0.44;
        float ring = smoothstep(0.035, 0.01, abs(length(ripUv) - rad)) * (1.0 - cycle);
        waterCol = mix(waterCol, vec3(0.88, 0.97, 0.98), ring * 0.48);

        // Intermittent warm-gold & white sunshower sparkles (粼光间歇闪烁)
        vec2 spGrid = p * 2.7;
        vec2 spId = floor(spGrid + vec2(sin(uTime * 0.4) * 0.2, 0.0));
        vec2 spUv = fract(spGrid) - 0.5;
        float sr = hash21(spId + 19.7);
        float blink = sin(uTime * (3.2 + sr * 4.0) + sr * 31.4);
        if (sr > 0.74 && blink > 0.76) {
          float star = smoothstep(0.20, 0.04, abs(spUv.x) + abs(spUv.y));
          waterCol = mix(waterCol, vec3(1.0, 0.95, 0.76), star * sunVis * 0.92);
        }

        waterCol *= mix(0.82, 1.03, sunVis);

        // Keep harbor water clear and translucent so seabed, tires, kelp, and fish remain visible
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - abs(viewDir.y), 2.3);
        float alpha = clamp(0.54 + fresnel * 0.24, 0.50, 0.82);

        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });
}

/**
 * Translucent teal-green water cross-section material for the outer cut-away walls of the 36x36 square base.
 * Dynamically tracks surface wave height at top vertices (uv.y == 1) so the meniscus aligns seamlessly.
 */
export function createWaterCrossSectionMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: globalUniforms.uTime,
      uGustFront: globalUniforms.uGustFront,
      uGustStrength: globalUniforms.uGustStrength,
      uBoatWake: globalUniforms.uBoatWake,
      uCloudStrength: globalUniforms.uCloudStrength,
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGustFront;
      uniform float uGustStrength;
      uniform vec4 uBoatWake;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      ${WAVE_GLSL}

      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Top edge of cross-section follows exact harbor wave surface
        if (uv.y > 0.95) {
          wp.y = computeWaveHeight(wp.xz, uTime, uGustFront, uGustStrength, uBoatWake);
        }
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCloudStrength;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        // Sea-glass depth gradient from bright cyan meniscus down to cool jade seabed
        vec3 topCol = vec3(0.54, 0.88, 0.87);
        vec3 midCol = vec3(0.26, 0.65, 0.70);
        vec3 botCol = vec3(0.16, 0.44, 0.52);
        vec3 col = mix(botCol, midCol, smoothstep(0.0, 0.62, vUv.y));
        col = mix(col, topCol, smoothstep(0.62, 1.0, vUv.y));

        // Subtle diagonal underwater sunbeams
        float coord = (vWorldPos.x + vWorldPos.z) * 0.42 + vWorldPos.y * 0.28;
        float ray = smoothstep(0.35, 0.92, sin(coord * 2.4 - uTime * 0.55) * 0.5 + 0.5);
        col += vec3(0.45, 0.86, 0.82) * ray * vUv.y * (1.0 - uCloudStrength * 0.55) * 0.16;

        // Crisp bright meniscus line right at the water surface
        float meniscus = smoothstep(0.965, 0.995, vUv.y);
        col = mix(col, vec3(0.89, 0.98, 0.98), meniscus * 0.78);

        // Highly transparent so gravel seabed, sunken tires, anchor chain & fish are crystal clear
        float alpha = mix(0.38, 0.29, vUv.y) + meniscus * 0.35;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Shallow concrete quay rain puddle material reflecting sky, moored boat masts, lamp posts, and passing seagulls,
 * disturbed by animated concentric raindrop ripples.
 */
export function createPuddleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: globalUniforms.uTime,
      uCloudStrength: globalUniforms.uCloudStrength,
      uGulls: waterUniforms.uGulls,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCloudStrength;
      uniform vec3 uGulls[4];
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 19.19);
        return fract(p.x * p.y);
      }

      void main() {
        // Organic irregular puddle outline
        vec2 c = vUv * 2.0 - 1.0;
        float ang = atan(c.y, c.x);
        float wobble = 0.80 + 0.11 * sin(ang * 3.0 + 0.8) + 0.07 * cos(ang * 5.0 - 0.4);
        float edgeMask = 1.0 - smoothstep(wobble - 0.10, wobble, length(c));
        if (edgeMask < 0.02) discard;

        // Concentric raindrop ripples in puddle
        float rippleAcc = 0.0;
        vec2 rippleDisp = vec2(0.0);
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          vec2 center = vec2(sin(fi * 2.4 + 1.1) * 0.35, cos(fi * 1.9 + 0.4) * 0.32);
          float phase = fract(uTime * (0.48 + fi * 0.11) + fi * 0.37);
          float r = phase * 0.72;
          float d = length(c - center);
          float ring = smoothstep(0.045, 0.008, abs(d - r)) * (1.0 - phase);
          rippleAcc += ring;
          rippleDisp += normalize(c - center + 0.001) * ring * 0.06;
        }

        vec2 rp = c + rippleDisp;

        // Sky reflection base
        vec3 reflCol = mix(vec3(0.79, 0.92, 0.95), vec3(0.89, 0.96, 0.97), vUv.y);

        // Reflected harbor lamp post & ring hood silhouette
        float lampPole = (1.0 - smoothstep(0.022, 0.036, abs(rp.x + 0.28 - rp.y * 0.08))) * step(-0.55, rp.y) * step(rp.y, 0.55);
        float lampRing = (1.0 - smoothstep(0.09, 0.12, length(rp - vec2(-0.24, 0.52))));
        reflCol = mix(reflCol, vec3(0.26, 0.40, 0.47), max(lampPole, lampRing) * 0.72);
        reflCol = mix(reflCol, vec3(1.0, 0.92, 0.70), smoothstep(0.06, 0.01, length(rp - vec2(-0.24, 0.52))) * 0.65);

        // Reflected white boat cabin & mast silhouette
        float boatCabin = (1.0 - smoothstep(0.32, 0.36, abs(rp.x - 0.24)))
                        * (1.0 - smoothstep(0.18, 0.22, abs(rp.y + 0.18)));
        float boatMast = (1.0 - smoothstep(0.015, 0.028, abs(rp.x - 0.24))) * step(-0.18, rp.y) * step(rp.y, 0.48);
        reflCol = mix(reflCol, vec3(0.95, 0.98, 0.99), boatCabin * 0.75);
        reflCol = mix(reflCol, vec3(0.32, 0.52, 0.60), boatMast * 0.65);

        // Reflected flying seagulls gliding across the sky above the puddle
        for (int g = 0; g < 4; g++) {
          vec2 gp = (uGulls[g].xz - vWorldPos.xz) * 0.085;
          vec2 gd = rp - gp;
          float wing = (1.0 - smoothstep(0.09, 0.12, abs(gd.x)))
                     * (1.0 - smoothstep(0.016, 0.030, abs(gd.y - abs(gd.x) * 0.32)));
          reflCol = mix(reflCol, vec3(0.29, 0.45, 0.53), wing * 0.70);
        }

        // Brighten concentric ripple crests
        reflCol = mix(reflCol, vec3(0.96, 0.99, 1.0), clamp(rippleAcc, 0.0, 1.0) * 0.72);
        reflCol *= (1.0 - uCloudStrength * 0.18);

        gl_FragColor = vec4(reflCol, edgeMask * 0.76);
      }
    `,
  });
}

/**
 * High-key sunshower sky dome, volumetric pale-golden sunbeams, drifting sea mist, and fleeting cel-shaded rainbow.
 */
export function createSkyAndAtmosphere(scene) {
  const group = new THREE.Group();
  group.name = 'SkyAndAtmosphere';

  // 1. High-key watercolor sky dome (浅青白色天空，云层很薄，阳光充足)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: globalUniforms.uTime,
      uSunDir: globalUniforms.uSunDir,
      uDayDarken: globalUniforms.uDayDarken,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uDayDarken;
      varying vec3 vDir;

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Pale cyan-white high-key watercolor gradient
        vec3 horizon = vec3(0.94, 0.98, 0.97);
        vec3 midSky = vec3(0.84, 0.94, 0.96);
        vec3 zenith = vec3(0.74, 0.89, 0.94);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.35, h));
        col = mix(col, zenith, smoothstep(0.35, 0.92, h));

        // Thin drifting anime cloud wisps
        vec2 cloudUv = d.xz / (d.y + 0.26) * 1.15 + vec2(uTime * 0.012, -uTime * 0.008);
        float wisp = sin(cloudUv.x * 2.2 + sin(cloudUv.y * 1.7)) * 0.5
                   + cos(cloudUv.y * 2.8 - cloudUv.x * 1.3) * 0.5;
        float cloudBand = smoothstep(0.28, 0.52, wisp) * smoothstep(0.04, 0.28, h);
        col = mix(col, vec3(0.98, 0.99, 0.99), cloudBand * 0.42);

        // Soft warm golden sunshower halo
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.95, 0.80) * pow(sunDot, 7.0) * 0.26 * (1.0 - uDayDarken * 0.5);
        col += vec3(1.0, 0.98, 0.90) * pow(sunDot, 42.0) * 0.32 * (1.0 - uDayDarken * 0.65);

        // Rare momentary cloud-darkening tint (triggers daytime lighthouse flash)
        col *= mix(1.0, 0.82, uDayDarken);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), skyMat);
  group.add(skyDome);

  // 2. Fleeting pale cel-shaded rainbow above the outer harbor sea (雨势短暂转弱时浮现一道极淡的彩虹)
  const rainbowUniform = { value: 0.0 };
  const rainbowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAlpha: rainbowUniform,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec2 vUv;
      void main() {
        if (uAlpha < 0.005) discard;
        // Soft cel-shaded pastel spectral bands across vUv.y
        float t = vUv.y;
        vec3 c1 = vec3(0.98, 0.62, 0.62);
        vec3 c2 = vec3(0.99, 0.86, 0.58);
        vec3 c3 = vec3(0.66, 0.93, 0.78);
        vec3 c4 = vec3(0.62, 0.84, 0.98);
        vec3 col = mix(c1, c2, smoothstep(0.18, 0.42, t));
        col = mix(col, c3, smoothstep(0.42, 0.66, t));
        col = mix(col, c4, smoothstep(0.66, 0.88, t));

        // Posterize slightly for anime background illustration feel
        col = floor(col * 6.0) / 6.0;

        float radialFade = smoothstep(0.02, 0.24, t) * (1.0 - smoothstep(0.76, 0.98, t));
        float arcEndFade = smoothstep(0.02, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 0.98, vUv.x));
        gl_FragColor = vec4(col, radialFade * arcEndFade * uAlpha * 0.24);
      }
    `,
  });
  const rainbowGeom = new THREE.RingGeometry(15.5, 18.2, 48, 4, 0.18, Math.PI * 0.64);
  const rainbowMesh = new THREE.Mesh(rainbowGeom, rainbowMat);
  rainbowMesh.position.set(7.5, 1.2, -16.8);
  rainbowMesh.rotation.y = -0.28;
  group.add(rainbowMesh);

  // 3. Drifting cel-shaded distant sea-mist ribbons near outer breakwater (远处海面极淡的雾气缓慢流动)
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: globalUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float drift = sin(vUv.x * 5.2 - uTime * 0.22) * 0.5 + 0.5;
        float puff = smoothstep(0.22, 0.55, drift * (1.0 - abs(vUv.y - 0.5) * 2.0));
        float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float edgeY = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        gl_FragColor = vec4(vec3(0.91, 0.97, 0.97), puff * edgeX * edgeY * 0.36);
      }
    `,
  });
  for (let i = 0; i < 3; i++) {
    const mist = new THREE.Mesh(new THREE.PlaneGeometry(18 - i * 2, 2.2 + i * 0.35), mistMat);
    mist.position.set(8.8 + i * 0.6, 0.9 + i * 0.35, -15.4 - i * 0.9);
    group.add(mist);
  }

  scene.add(group);
  return { group, rainbowUniform };
}

/**
 * Pale-golden volumetric sunlight shaft material (穿过仓库高窗与船舱玻璃的淡金色光柱，随云影明暗).
 */
export function createSunbeamMaterial(baseAlpha = 0.18) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: globalUniforms.uTime,
      uCloudCenter: globalUniforms.uCloudCenter,
      uCloudStrength: globalUniforms.uCloudStrength,
      uDayDarken: globalUniforms.uDayDarken,
      uBaseAlpha: { value: baseAlpha },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uCloudCenter;
      uniform float uCloudStrength;
      uniform float uDayDarken;
      uniform float uBaseAlpha;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        float cloudProj = dot(vWorldPos.xz - uCloudCenter, normalize(vec2(0.76, -0.65)));
        float cloudMask = exp(-pow(cloudProj * 0.085, 2.0)) * uCloudStrength;
        float sunVis = clamp(1.0 - cloudMask * 0.82 - uDayDarken * 0.65, 0.08, 1.0);

        float horiz = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
        float vert = smoothstep(0.0, 0.20, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));

        // Sparkling diagonal rain streaks slicing through the sunbeam (光柱中斜斜划过、闪闪发亮的雨丝)
        float rainCoord = vUv.x * 16.0 + vUv.y * 5.5 + uTime * 9.5;
        float streak = smoothstep(0.92, 0.99, sin(rainCoord * 3.14159))
                     * smoothstep(0.7, 0.98, sin((vUv.y * 22.0 - uTime * 14.0)));

        vec3 beamCol = vec3(1.0, 0.93, 0.72) + vec3(1.0, 0.97, 0.85) * streak * 0.65;
        float alpha = horiz * vert * uBaseAlpha * sunVis + streak * horiz * vert * 0.14 * sunVis;
        gl_FragColor = vec4(beamCol, alpha);
      }
    `,
  });
}
