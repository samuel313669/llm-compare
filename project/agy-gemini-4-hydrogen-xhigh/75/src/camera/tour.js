import * as THREE from 'three';

export const TOUR_DURATION = 90.0;

const SHOTS = [
  // 1. Opening Overview Push-In (0 - 7.5s)
  {
    t0: 0.0, t1: 7.5,
    p0: [3.2, 17.6, 29.8], p1: [0.8, 13.4, 21.8],
    l0: [0.0, 2.2, 0.0], l1: [-0.2, 1.6, 0.3],
    easeOutEnd: false,
  },
  // 2. Back Half-Orbit: Cedar, Bamboo & Mist (7.5 - 14.0s)
  {
    t0: 7.5, t1: 14.0,
    orbit: { center: [0, 2.0, -1.2], r0: 22.8, r1: 21.6, y0: 10.6, y1: 9.8, a0: 0.58, a1: 2.75 },
    l0: [0.5, 2.6, -2.5], l1: [-1.5, 2.6, -3.5],
  },
  // 3. Through Vermilion Torii Up Stone Steps to Shrine Hall (14.0 - 20.5s)
  {
    t0: 14.0, t1: 20.5,
    p0: [8.0, 2.15, 14.8], p1: [7.6, 5.1, -2.8],
    l0: [8.0, 2.35, 3.0], l1: [6.8, 4.4, -8.5],
  },
  // 4. Chozuya, Ema, Omikuji, Sake Barrels & Inari Mini-Shrine (20.5 - 26.0s)
  {
    t0: 20.5, t1: 26.0,
    p0: [0.8, 5.3, -2.4], p1: [7.8, 4.9, -6.3],
    l0: [2.2, 3.9, -5.2], l1: [10.4, 3.7, -10.2],
  },
  // 5. Sacred Ginkgo Roots Up Trunk to Golden Crown + Wind Gust Leaf Shower (26.0 - 31.5s)
  {
    t0: 26.0, t1: 31.5,
    p0: [-4.5, 1.5, -1.0], p1: [-4.8, 9.4, -0.4],
    l0: [-2.1, 1.8, -4.3], l1: [-2.0, 9.6, -4.6],
  },
  // 6. Stream, Shishi-Odoshi, Red-Felt Bench & Vermilion Arch Bridge (31.5 - 37.5s)
  {
    t0: 31.5, t1: 37.5,
    p0: [2.0, 2.75, -3.4], p1: [-0.9, 2.05, 5.1],
    l0: [0.6, 0.55, -1.4], l1: [-0.4, 0.25, 7.6],
  },
  // 7. Garden Gate, Postbox, Bicycle, Well, Karesansui & Bonsai/Chrysanthemums (37.5 - 43.0s)
  {
    t0: 37.5, t1: 43.0,
    p0: [-8.8, 2.65, 15.2], p1: [-7.6, 2.35, 2.6],
    l0: [-8.8, 0.85, 8.8], l1: [-8.4, 0.75, 0.0],
  },
  // 8. Dessert Tart Pond Overview & Leaning Pine (43.0 - 48.5s)
  {
    t0: 43.0, t1: 48.5,
    p0: [-4.6, 3.6, 13.6], p1: [3.8, 3.9, 12.6],
    l0: [-0.3, 0.1, 8.9], l1: [-0.3, 0.1, 8.9],
  },
  // 9. Koi, Perching Red Dragonfly & Silver Cake Server Slice Close-Up (48.5 - 54.0s)
  {
    t0: 48.5, t1: 54.0,
    p0: [1.8, 1.25, 11.1], p1: [4.75, 1.55, 10.6],
    l0: [0.1, -0.05, 8.6], l1: [3.3, 0.25, 9.7],
  },
  // 10. Base Front Cutaway: Pond Jelly Cross-Section, Soil Strata & Roots (54.0 - 59.5s)
  {
    t0: 54.0, t1: 59.5,
    p0: [-4.6, -0.4, 16.4], p1: [2.8, -0.5, 16.0],
    l0: [-2.0, -0.9, 11.8], l1: [1.3, -0.9, 11.8],
  },
  // 11. Cutaway Roof Skylight Sweeping Down to Veranda Flower Stall (59.5 - 65.5s)
  {
    t0: 59.5, t1: 65.5,
    p0: [-12.2, 7.6, -5.2], p1: [-10.3, 3.05, 1.3],
    l0: [-7.6, 4.7, -7.2], l1: [-9.9, 1.85, -2.0],
  },
  // 12. Entering Atelier Through Open Shoji: Easel & Gust-Lifted Drafts (65.5 - 72.0s)
  {
    t0: 65.5, t1: 72.0,
    p0: [-7.7, 2.55, 0.4], p1: [-10.5, 2.55, -3.5],
    l0: [-8.8, 1.9, -4.4], l1: [-9.5, 1.9, -5.3],
  },
  // 13. Orrery Coplanar Alignment Pulse & Cloud Shadow Constellation Glow (72.0 - 79.5s)
  {
    t0: 72.0, t1: 79.5,
    orbit: { center: [-8.0, 2.75, -6.9], r0: 2.85, r1: 2.65, y0: 3.45, y1: 3.55, a0: -2.25, a1: -0.78 },
    l0: [-8.0, 2.75, -6.9], l1: [-8.0, 2.85, -6.9],
  },
  // 14. Tea Table, Sliced Tart, Cat Looking Up & Study Desk (79.5 - 84.5s)
  {
    t0: 79.5, t1: 84.5,
    p0: [-8.35, 2.2, -2.45], p1: [-6.75, 2.35, -4.4],
    l0: [-6.35, 1.38, -4.15], l1: [-5.65, 1.65, -7.8],
  },
  // 15. Looking Out Through Sliding Doors Over Pond & Torii, Rising to Finale (84.5 - 90.0s)
  {
    t0: 84.5, t1: 90.0,
    p0: [-7.9, 2.52, -3.6], p1: [-2.8, 13.5, 21.5],
    l0: [-0.2, 1.1, 8.2], l1: [0.0, 1.4, 0.2],
    easeOutEnd: true,
  },
];

function evalShotPose(shot, localU, outPos, outTarget) {
  // Smooth continuous motion; only finale shot decelerates gently at the very end
  const u = shot.easeOutEnd ? 1 - Math.pow(1 - localU, 2.4) : localU;
  if (shot.orbit) {
    const o = shot.orbit;
    const a = THREE.MathUtils.lerp(o.a0, o.a1, u);
    const r = THREE.MathUtils.lerp(o.r0, o.r1, u);
    const y = THREE.MathUtils.lerp(o.y0, o.y1, u);
    outPos.set(o.center[0] + Math.sin(a) * r, y, o.center[2] + Math.cos(a) * r);
  } else {
    outPos.set(
      THREE.MathUtils.lerp(shot.p0[0], shot.p1[0], u),
      THREE.MathUtils.lerp(shot.p0[1], shot.p1[1], u),
      THREE.MathUtils.lerp(shot.p0[2], shot.p1[2], u)
    );
  }
  outTarget.set(
    THREE.MathUtils.lerp(shot.l0[0], shot.l1[0], u),
    THREE.MathUtils.lerp(shot.l0[1], shot.l1[1], u),
    THREE.MathUtils.lerp(shot.l0[2], shot.l1[2], u)
  );
}

export function setupVideoExport({
  camera,
  controls,
  viewpoints,
  renderer,
  evaluateScene,
  renderFrame,
  setPausedLoop,
}) {
  let activeRun = null;
  let exportFps = 60;
  let totalFrames = Math.round(TOUR_DURATION * exportFps);
  const _pos = new THREE.Vector3();
  const _target = new THREE.Vector3();

  function applyTourCamera(t) {
    const clampedT = THREE.MathUtils.clamp(t, 0, TOUR_DURATION);
    let shot = SHOTS[SHOTS.length - 1];
    for (const s of SHOTS) {
      if (clampedT <= s.t1) {
        shot = s;
        break;
      }
    }
    const span = Math.max(0.0001, shot.t1 - shot.t0);
    const u = THREE.MathUtils.clamp((clampedT - shot.t0) / span, 0, 1);
    evalShotPose(shot, u, _pos, _target);
    camera.position.copy(_pos);
    camera.lookAt(_target);
    camera.updateMatrixWorld(true);
    controls.target.copy(_target);
  }

  const videoExport = {
    runs: ['tour'],

    async begin(runName = 'tour', opts = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unknown videoExport run: ${runName}`);
      }
      activeRun = runName;
      exportFps = Number(opts.fps) > 0 ? Number(opts.fps) : 60;
      totalFrames = Math.max(1, Math.round(TOUR_DURATION * exportFps));

      setPausedLoop(true);
      viewpoints.setExportMode(true);

      applyTourCamera(0);
      evaluateScene(0, true);
      await new Promise((resolve) => {
        let done = false;
        const run = () => {
          if (done) return;
          done = true;
          resolve();
        };
        requestAnimationFrame(run);
        setTimeout(run, 4000);
      });

      return { frames: totalFrames, duration: TOUR_DURATION, fps: exportFps };
    },

    async frame(i) {
      if (!activeRun) {
        throw new Error('videoExport.frame() called before begin()');
      }
      const idx = THREE.MathUtils.clamp(Math.floor(i), 0, totalFrames - 1);
      const t = idx / exportFps;

      applyTourCamera(t);
      evaluateScene(t, true);

      await new Promise((resolve) => {
        let done = false;
        const run = () => {
          if (done) return;
          done = true;
          renderFrame();
          resolve();
        };
        requestAnimationFrame(run);
        setTimeout(run, 4000);
      });
    },

    end() {
      activeRun = null;
      viewpoints.setExportMode(false);
      // Restore current interactive viewpoint cleanly
      viewpoints.selectViewpoint(viewpoints.getCurrentIndex(), false);
      setPausedLoop(false);
    },
  };

  window.videoExport = videoExport;
  return videoExport;
}
