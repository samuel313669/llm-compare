import * as THREE from 'three';

/**
 * 90-second, 14-shot choreographed cinematic `tour` + deterministic `window.videoExport` API (Section 13.8).
 *
 * Motion craft principles enforced across every shot:
 * - Opening shot starts ALREADY in motion at full-diorama establishing framing (never zooming from void)
 * - Every shot carries ONE clean primary camera motion at steady speed (no artificial ease-in/ease-out stops)
 * - Cuts occur cleanly mid-motion with matching directional flow across shots
 * - Only the closing panorama finale settles gracefully to rest at t = 90.0s
 * - Covers every required scene group: Panorama, Torii/Sando/Shrine, Chozuya/Ema/Inari, Sacred Ginkgo,
 *   Stream/Shishi-odoshi/Bridges, Karesansui/Red Bench, Gate/Bicycle/Well/Bonsai/Chrysanthemums,
 *   Fruit Tart Pond + Koi/Dragonfly/Cake Server, Front Cutaway, Atelier Roof/Engawa/Flower Stall,
 *   Atelier Interior + Easel + Orrery Alignment Flash + Cloud-Shadow Ceiling Constellations,
 *   Tea/Tart/Cat & Doorway Vista, and Rear Mist Half-Orbit Finale!
 */

export const TOUR_DURATION = 90.0;

const SHOTS = [
  // Shot 1 (0.0 – 7.5s): Wide Opening Push-in (starts right at full-diorama establishing distance, already moving!)
  {
    start: 0.0,
    end: 7.5,
    fov: 42,
    pos0: [1.6, 17.8, 30.2],
    pos1: [5.4, 13.2, 23.8],
    tgt0: [0.0, 2.2, 0.2],
    tgt1: [2.4, 2.4, 1.8],
  },
  // Shot 2 (7.5 – 15.5s): Medium Sando Ascent — glides straight through Torii & up stone stairs to Shrine Hall!
  // (Catches the t=8s wind gust sweeping paper lanterns & shide!)
  {
    start: 7.5,
    end: 15.5,
    fov: 44,
    pos0: [7.8, 2.25, 13.4],
    pos1: [7.8, 5.15, -3.2],
    tgt0: [7.8, 2.55, 2.5],
    tgt1: [7.8, 4.45, -8.5],
  },
  // Shot 3 (15.5 – 21.5s): Medium High-Terrace Lateral Pan — Chozuya, Ema, Omikuji, Sake Barrels -> Inari mini-torii & White Fox!
  {
    start: 15.5,
    end: 21.5,
    fov: 41,
    pos0: [2.2, 5.15, -1.9],
    pos1: [8.4, 4.95, -5.2],
    tgt0: [4.2, 4.15, -5.6],
    tgt1: [10.4, 4.05, -9.8],
  },
  // Shot 4 (21.5 – 27.0s): Medium Vertical Crane up Sacred Ginkgo — from stone-wall roots & shimenawa up to golden crown!
  {
    start: 21.5,
    end: 27.0,
    fov: 43,
    pos0: [-3.4, 2.4, -0.4],
    pos1: [-4.2, 9.2, 1.4],
    tgt0: [-0.8, 2.5, -4.7],
    tgt1: [-0.6, 8.8, -5.6],
  },
  // Shot 5 (27.0 – 33.5s): Medium Stream & Leaf-Follow — down past Shishi-odoshi, Vermilion Arched Bridge & Zigzag Bridge to Pond!
  {
    start: 27.0,
    end: 33.5,
    fov: 42,
    pos0: [3.2, 2.55, -2.8],
    pos1: [2.1, 2.65, 5.2],
    tgt0: [1.35, 0.35, -1.6],
    tgt1: [0.2, 0.15, 6.8],
  },
  // Shot 6 (33.5 – 39.5s): Medium Karesansui & Red-Felt Bench — concentric raked sand, maple leaf -> crimson parasol & roasting leaf pile!
  {
    start: 33.5,
    end: 39.5,
    fov: 41,
    pos0: [-5.8, 3.3, 11.4],
    pos1: [-2.4, 3.1, 2.2],
    tgt0: [-4.9, 0.25, 7.2],
    tgt1: [-1.1, 0.9, -2.0],
  },
  // Shot 7 (39.5 – 45.5s): Medium Garden Gate Entrance — Postbox, Bicycle, Stone Well -> Bonsai Rack & Chrysanthemums (catches t=41s wind gust!)
  {
    start: 39.5,
    end: 45.5,
    fov: 43,
    pos0: [-8.6, 2.35, 14.5],
    pos1: [-7.2, 2.95, 6.2],
    tgt0: [-8.6, 1.0, 9.4],
    tgt1: [-7.5, 1.1, 2.6],
  },
  // Shot 8 (45.5 – 51.5s): Medium-Wide Dessert Pond Arc — golden scalloped tart crust, lime stepping stones & overhanging pine!
  {
    start: 45.5,
    end: 51.5,
    fov: 42,
    pos0: [-4.6, 5.2, 13.8],
    pos1: [4.2, 5.1, 14.2],
    tgt0: [-0.35, 0.1, 8.6],
    tgt1: [-0.15, 0.15, 8.65],
  },
  // Shot 9 (51.5 – 57.0s): Close-Up Pond Life & Cake Server — Koi beneath lime slices, red dragonfly & silver cake server lifting the wedge!
  {
    start: 51.5,
    end: 57.0,
    fov: 38,
    pos0: [1.5, 2.15, 12.1],
    pos1: [5.4, 1.95, 10.6],
    tgt0: [-0.2, 0.02, 8.8],
    tgt1: [2.6, 0.22, 8.95],
  },
  // Shot 10 (57.0 – 62.5s): Medium Front Cutaway Descent — pond water cross-section, suspended fruit, Koi, tart crust bottom, soil strata & buried relics!
  {
    start: 57.0,
    end: 62.5,
    fov: 40,
    pos0: [2.4, 1.35, 17.6],
    pos1: [-4.2, -0.55, 17.8],
    tgt0: [0.0, -0.55, 11.6],
    tgt1: [-2.6, -1.05, 11.7],
  },
  // Shot 11 (62.5 – 68.5s): Medium Atelier Roof Skylight -> Engawa & Flower Stall — glides cleanly outside eave over skylight then swoops along persimmons, telescope & flowers!
  {
    start: 62.5,
    end: 68.5,
    fov: 42,
    pos0: [-10.2, 7.6, 3.8],
    pos1: [-3.2, 2.95, 3.4],
    tgt0: [-7.5, 4.5, -4.6],
    tgt1: [-5.5, 2.15, -0.75],
  },
  // Shot 12 (68.5 – 75.5s): Centerpiece Climax — Gliding into Atelier past Easel Painting into Glowing Orrery during Cloud Shadow Constellation Reveal & t=73.5s Alignment Flash!
  {
    start: 68.5,
    end: 75.5,
    fov: 40,
    pos0: [-10.8, 3.35, 0.2],
    pos1: [-9.85, 3.25, -2.55],
    tgt0: [-8.3, 2.35, -3.1],
    tgt1: [-7.55, 3.05, -4.65],
  },
  // Shot 13 (75.5 – 81.0s): Close-Up Tea Seat & Cat -> Doorway Vista centered cleanly through open sliding doors framing Fruit Tart Pond & Distant Vermilion Torii!
  {
    start: 75.5,
    end: 81.0,
    fov: 45,
    pos0: [-8.0, 2.6, -2.4],
    pos1: [-7.85, 2.55, -2.25],
    tgt0: [-5.8, 1.9, -2.7],
    tgt1: [0.6, 1.25, 8.8],
  },
  // Shot 14 (81.0 – 90.0s): Wide Grand Half-Orbit Finale — Torii back-view looking across pond to glowing Orrery, sweeping smoothly around rear cedar/bamboo mist & settling gently to a complete diorama panorama!
  {
    start: 81.0,
    end: 90.0,
    fov: 42,
    orbit: true,
    radius0: 25.5,
    radius1: 31.8,
    angle0: 0.42,     // Front-right Torii back-view looking across pond into Atelier
    angle1: 0.03,     // Sweeps gently into serene classic front-center establishing vista
    y0: 10.5,
    y1: 17.6,
    tgt0: [-1.4, 2.1, 1.2],
    tgt1: [0.0, 2.2, 0.2],
    easeOutEnd: true, // Only the final closing shot settles smoothly to rest!
  },
];

function sampleShot(t, outPos, outTarget) {
  const clampedT = THREE.MathUtils.clamp(t, 0, TOUR_DURATION);
  let shot = SHOTS[SHOTS.length - 1];
  for (let i = 0; i < SHOTS.length; i++) {
    if (clampedT >= SHOTS[i].start && clampedT <= SHOTS[i].end) {
      shot = SHOTS[i];
      break;
    }
  }
  const dur = Math.max(0.001, shot.end - shot.start);
  let u = THREE.MathUtils.clamp((clampedT - shot.start) / dur, 0, 1);

  if (shot.easeOutEnd) {
    // Gentle deceleration only on the very last third of the closing shot
    const tail = THREE.MathUtils.smoothstep(u, 0.55, 1.0);
    const smoothU = 1 - Math.pow(1 - u, 1.65);
    u = THREE.MathUtils.lerp(u, smoothU, tail);
  }

  if (shot.orbit) {
    const r = THREE.MathUtils.lerp(shot.radius0, shot.radius1, u);
    const ang = THREE.MathUtils.lerp(shot.angle0, shot.angle1, u);
    const y = THREE.MathUtils.lerp(shot.y0, shot.y1, u);
    outPos.set(Math.sin(ang) * r, y, Math.cos(ang) * r);
  } else {
    outPos.set(
      THREE.MathUtils.lerp(shot.pos0[0], shot.pos1[0], u),
      THREE.MathUtils.lerp(shot.pos0[1], shot.pos1[1], u),
      THREE.MathUtils.lerp(shot.pos0[2], shot.pos1[2], u)
    );
  }

  outTarget.set(
    THREE.MathUtils.lerp(shot.tgt0[0], shot.tgt1[0], u),
    THREE.MathUtils.lerp(shot.tgt0[1], shot.tgt1[1], u),
    THREE.MathUtils.lerp(shot.tgt0[2], shot.tgt1[2], u)
  );

  return shot.fov;
}

export function attachVideoExport({
  camera,
  controls,
  renderer,
  scene,
  animationEngine,
  viewpointCtrl,
  onModeChange,
}) {
  let active = false;
  let exportFps = 60;
  let totalFrames = Math.round(TOUR_DURATION * 60);
  const camPos = new THREE.Vector3();
  const camTgt = new THREE.Vector3();

  const api = {
    runs: ['tour'],

    async begin(runName = 'tour', options = {}) {
      if (runName !== 'tour') {
        throw new Error(`Unknown videoExport run: ${runName}`);
      }
      exportFps = Number(options.fps) > 0 ? Number(options.fps) : 60;
      totalFrames = Math.max(1, Math.round(TOUR_DURATION * exportFps));
      active = true;

      // Hide viewpoint switcher UI completely during export
      document.body.classList.add('export-mode');
      const panel = document.getElementById('vp-panel');
      if (panel && typeof panel.hidePopover === 'function') {
        try {
          if (panel.matches(':popover-open')) panel.hidePopover();
        } catch {
          // Ignore if popover wasn't open
        }
      }

      controls.enabled = false;
      viewpointCtrl.cancelTransition();
      onModeChange(true);

      // Position cleanly at frame 0 immediately
      await api.frame(0);
      return { frames: totalFrames };
    },

    async frame(i) {
      if (!active) {
        await api.begin('tour', { fps: exportFps });
      }
      const frameIdx = THREE.MathUtils.clamp(Number(i) || 0, 0, totalFrames);
      const t = frameIdx / exportFps;

      // Ensure renderer matches current viewport size (up to 3840x2160)
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio()) ||
          renderer.domElement.height !== Math.round(h * renderer.getPixelRatio())) {
        camera.aspect = w / h;
        renderer.setSize(w, h, false);
      }

      const fov = sampleShot(t, camPos, camTgt);
      camera.position.copy(camPos);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(camTgt);
      controls.target.copy(camTgt);

      // Advance deterministic simulation to exact timestamp `t`
      animationEngine.update(t, camera.position);
      renderer.render(scene, camera);

      // Yield one paint micro-turn so WebGL framebuffer is guaranteed presented
      await new Promise((resolve) => requestAnimationFrame(() => resolve()));
    },

    end() {
      active = false;
      document.body.classList.remove('export-mode');
      controls.enabled = true;
      viewpointCtrl.goTo(0, true);
      onModeChange(false);
    },
  };

  window.videoExport = api;
  return api;
}
