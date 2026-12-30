// Deterministic axis-aligned voxel splash particles, flowing waterfall blocks,
// fountain show jets, tipping bucket deluge, onsen bubbles, and grid-aligned foam chips!
// Every cube remains STRICTLY axis-aligned (zero tumbling) and decays smoothly in size & alpha.

import { clamp, hash2i } from '../math.js';
import { PAL } from '../palette.js';

// Particle instance layout (8 floats): x, y, z, scale, r, g, b, alpha
export function createParticleSystem(poolsData, slidesData, kidsData) {
  const push = (arr, x, y, z, s, col, alpha) => {
    arr.push(x, y, z, s, col[0], col[1], col[2], alpha);
  };

  return function updateParticles(time, ev) {
    const out = [];
    const paleWater = [0.87, 0.98, 1.0];
    const brightFoam = [0.96, 0.995, 1.0];
    const crystalMist = [0.76, 0.96, 1.0];

    // === 1. Mountain Waterfalls & Lazy River Waterfall Curtain ===
    for (const wf of slidesData.waterfalls) {
      const span = wf.x1 - wf.x0;
      const cols = Math.max(8, Math.floor(span * 1.45));
      const height = wf.yTop - wf.yBot;
      for (let i = 0; i < cols; i++) {
        const x = wf.x0 + ((i + 0.5) / cols) * span;
        for (let k = 0; k < 12; k++) {
          const life = ((time * 1.2 + k / 12 + hash2i(i, k) * 0.08) % 1);
          const y = wf.yTop - life * life * height;
          const z = wf.z + life * 1.4;
          const s = 0.85 + Math.sin(life * Math.PI) * 0.25;
          push(out, x, y, z, s, life > 0.84 ? brightFoam : crystalMist, 0.88 - life * 0.14);
        }
        // Boiling splash at foot
        for (let b = 0; b < 3; b++) {
          const bl = ((time * 2.0 + hash2i(i, b + 40)) % 1);
          const bx = x + (hash2i(b, i) - 0.5) * 1.2;
          const by = wf.yBot + bl * (1 - bl) * 3.8;
          const bz = wf.z + 1.2 + bl * 1.6;
          push(out, bx, by, bz, (1 - bl * 0.5) * 0.72, brightFoam, (1 - bl) * 0.9);
        }
      }
    }
    // River Waterfall Curtain (dense luminous sheet!)
    const wc = poolsData.waterfallCurtain;
    for (let i = 0; i < 20; i++) {
      const x = wc.x0 + (i / 19) * (wc.x1 - wc.x0);
      for (let k = 0; k < 10; k++) {
        const life = ((time * 1.25 + k / 10 + hash2i(i, k + 9) * 0.06) % 1);
        const y = wc.yTop - life * life * (wc.yTop - wc.yBot);
        push(out, x, y, wc.z + 0.3 + life * 0.45, 0.82, life > 0.82 ? brightFoam : crystalMist, 0.78 - life * 0.12);
      }
    }

    // === 2. Kids Splash Castle: Giant Tipping Bucket Deluge + Fountain Umbrellas + Jets ===
    const [bpx, bpy, bpz] = kidsData.bucketPivot;
    if (ev.bucketPour > 0.04) {
      const count = Math.floor(24 + ev.bucketPour * 55);
      for (let i = 0; i < count; i++) {
        const life = ((time * 1.8 + hash2i(i, 7) + (i / count)) % 1);
        const sx = bpx + (hash2i(i, 3) - 0.5) * 4.2;
        const zFwd = bpz + 1.4 + life * (4.2 * ev.bucketPour + 1.5);
        const yDrop = bpy + 0.5 - life * life * 14.5;
        const s = 0.45 + (1 - life) * 0.55 * ev.bucketPour;
        push(out, sx, Math.max(2.9, yDrop), zFwd, s, life > 0.72 ? brightFoam : paleWater, (1 - life * 0.45) * 0.92 * ev.bucketPour);
      }
    } else {
      // Gentle trickling overflow stream filling bucket
      for (let i = 0; i < 5; i++) {
        const l = ((time * 1.5 + i * 0.2) % 1);
        push(out, bpx + (i - 2) * 0.6, bpy + 2.2 - l * 1.8, bpz - 0.4, 0.28, paleWater, 0.7);
      }
    }
    // Mushroom & flower umbrella dripping rings
    for (const um of kidsData.mushroomUmbrellas) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + time * 0.25;
        const life = ((time * 1.6 + i * 0.13) % 1);
        push(out, um.x + Math.cos(ang) * (2.6 + life * 0.3), um.y - life * life * 3.4, um.z + Math.sin(ang) * (2.6 + life * 0.3), 0.24, paleWater, 0.75 * (1 - life * 0.5));
      }
    }
    // Kids Ground Jets & Animal Spouts
    for (let j = 0; j < kidsData.groundJets.length; j++) {
      const [jx, jy, jz] = kidsData.groundJets[j];
      const pulse = 0.6 + 0.4 * Math.sin(time * 2.2 + j * 1.1);
      for (let k = 0; k < 4; k++) {
        const l = ((time * 1.9 + k * 0.25 + j * 0.1) % 1);
        const h = (l * 4.5 - l * l * 4.5) * 2.2 * pulse;
        push(out, jx, jy + h, jz, 0.22 * (1 - l * 0.5), brightFoam, 0.85 * (1 - l * 0.6));
      }
    }
    for (const sp of kidsData.animalSpouts) {
      for (let k = 0; k < 5; k++) {
        const l = ((time * 1.8 + k * 0.2) % 1);
        push(out, sp.pos[0] + sp.vel[0] * l * 0.7, sp.pos[1] + sp.vel[1] * l - 4.9 * l * l * 0.65, sp.pos[2] + sp.vel[2] * l * 0.7, 0.22, brightFoam, 0.85 * (1 - l * 0.7));
      }
    }

    // === 3. Entrance Plaza Choreographed Fountain Show (0, 3.3, 82) ===
    const fCenter = [0, 3.55, 82];
    const showBoost = ev.fountainActive ? 1.55 + Math.sin(ev.fountainPhase * Math.PI * 6) * 0.45 : 1.0;
    // Center soaring plume
    for (let k = 0; k < 12; k++) {
      const l = ((time * 1.65 + k / 12) % 1);
      const y = fCenter[1] + (l * 8.2 - l * l * 6.5) * showBoost;
      push(out, fCenter[0] + (hash2i(k, 1) - 0.5) * 0.5, y, fCenter[2] + (hash2i(1, k) - 0.5) * 0.5, 0.34 * (1 - l * 0.35), brightFoam, 0.9 * (1 - l * 0.55));
    }
    // 8 radial arching fountain jets!
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const wave = ev.fountainActive ? Math.sin(ev.fountainPhase * Math.PI * 8 + i * 0.8) * 0.45 + 1.0 : 0.75;
      for (let k = 0; k < 6; k++) {
        const l = ((time * 1.8 + k / 6 + i * 0.12) % 1);
        const r = 3.5 - l * 3.1;
        const y = fCenter[1] + (l * 4.5 - l * l * 4.5) * wave * 2.2;
        push(out, fCenter[0] + Math.cos(ang) * r, y, fCenter[2] + Math.sin(ang) * r, 0.24 * (1 - l * 0.4), paleWater, 0.85 * (1 - l * 0.5));
      }
    }

    // === 4. Lazy River Spray Arches & Water Cannons ===
    for (const ar of poolsData.sprayArches) {
      for (let i = -3; i <= 3; i++) {
        const l = ((time * 1.7 + (i + 3) * 0.17) % 1);
        push(out, ar.x + i * 1.2, ar.y - l * l * 4.6, ar.z, 0.26, paleWater, 0.75 * (1 - l * 0.4));
      }
    }
    for (const cn of poolsData.waterCannons) {
      for (let k = 0; k < 5; k++) {
        const l = ((time * 1.9 + k * 0.2) % 1);
        push(out, cn.pos[0] + cn.vel[0] * l * 0.8, cn.pos[1] + cn.vel[1] * l - 4.9 * l * l * 0.7, cn.pos[2] + cn.vel[2] * l * 0.8, 0.28, brightFoam, 0.88 * (1 - l * 0.6));
      }
    }

    // === 5. Surf Simulator Churning Sheet-Wave Crest Foam ===
    const [scx, scy, scz] = slidesData.surfCenter;
    for (let i = 0; i < 18; i++) {
      const l = ((time * 2.4 + hash2i(i, 11)) % 1);
      const z = scz + (hash2i(13, i) - 0.5) * 10.2;
      const x = scx + 4.8 - l * 2.2;
      const y = scy + 1.0 + l * (1 - l) * 2.6;
      push(out, x, y, z, 0.45 * (1 - l * 0.45), brightFoam, 0.92 * (1 - l * 0.5));
    }

    // === 6. Onsen Massage Bubbles ===
    for (const op of poolsData.onsenPools) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + time * 0.2;
        const l = ((time * 0.85 + hash2i(i, Math.round(op.cx))) % 1);
        const r = op.r * 0.45 * (0.6 + hash2i(Math.round(op.cx), i) * 0.7);
        push(out, op.cx + Math.cos(ang) * r, op.wy + 0.05 + l * 0.8, op.cz + Math.sin(ang) * r, 0.22 * (1 - l * 0.5), brightFoam, 0.65 * (1 - l));
      }
    }

    // === 7. Slide Exit Splash Boils ===
    const splashExits = [
      [-2.5, 2.05, -34], [-14.2, 1.95, -34.5], [-24, 1.95, -35],
      [17.5, 1.95, -36], [66, 1.95, -37], [85, 1.85, 27], [-48, 1.95, -34.5],
      [-98, 1.95, -42], [-66, 1.95, -48],
    ];
    for (let s = 0; s < splashExits.length; s++) {
      const [ex, ey, ez] = splashExits[s];
      for (let k = 0; k < 5; k++) {
        const l = ((time * 2.1 + k * 0.2 + s * 0.17) % 1);
        const ang = hash2i(s, k) * Math.PI * 2;
        push(out, ex + Math.cos(ang) * l * 2.4, ey + l * (1 - l) * 3.8, ez + Math.sin(ang) * l * 2.4, 0.4 * (1 - l * 0.5), brightFoam, 0.85 * (1 - l));
      }
    }

    // === 8. Grid-Aligned Floating Voxel Foam Chips along Shoreline, Beach & Lazy River ===
    // Wave pool shoreline foam squares
    for (let i = 0; i < 42; i++) {
      const t = i / 41;
      const fx = -38 + t * 76;
      const surge = ev.waveActive ? Math.sin(clamp((ev.waveLocalT - 2.0) / 4.5, 0, 1) * Math.PI) * 1.4 : 0;
      const fade = 0.45 + 0.45 * Math.sin(time * 1.6 + i * 0.7);
      const qx = Math.round((fx + Math.sin(time * 0.4 + i) * 0.6) * 4) * 0.25;
      const qz = Math.round((27.2 - surge + Math.cos(time * 0.9 + i) * 0.8) * 4) * 0.25;
      push(out, qx, 1.82 + (ev.waveActive ? 0.14 : 0), qz, 0.48, brightFoam, fade * (ev.waveActive ? 0.95 : 0.65));
    }
    // Drifting white foam blocks along Lazy River currents
    for (let i = 0; i < 36; i++) {
      const u = ((i / 36 + time * 0.0095) % 1);
      const { pos } = poolsData.riverSpline.sampleT(u);
      const edge = (i % 2 === 0 ? 1 : -1) * 3.3;
      const qx = Math.round((pos[0] + edge * (Math.abs(pos[0]) > 110 ? 0.9 : 0.15)) * 4) * 0.25;
      const qz = Math.round((pos[2] + edge * (Math.abs(pos[0]) > 110 ? 0.15 : 0.9)) * 4) * 0.25;
      push(out, qx, 1.81, qz, 0.36, brightFoam, 0.55 + 0.3 * Math.sin(time * 2.0 + i));
    }

    return {
      data: new Float32Array(out),
      count: out.length / 8,
    };
  };
}
