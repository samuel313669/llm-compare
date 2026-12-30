import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { DIORAMA, clamp, lerp } from '../config.js';

function easeInOutSine(u) {
  return -(Math.cos(Math.PI * clamp(u, 0, 1)) - 1) * 0.5;
}

/**
 * 12-Shot, 60-Second Cinematic Anime Diorama Tour (`tour`).
 * Carefully choreographed to showcase every zone, interior, cutaway, weather shift,
 * wildlife reaction, and the departing white fishing boat with crisp editorial pacing.
 */
const TOUR_SHOTS = [
  {
    name: '01_wide_establishing',
    start: 0.0,
    end: 6.5,
    fovStart: 38,
    fovEnd: 37,
    posStart: [25.0, 15.8, 24.8],
    posEnd: [19.4, 11.4, 19.6],
    lookStart: [-0.8, 1.15, -0.6],
    lookEnd: [-0.4, 1.25, -0.4],
  },
  {
    name: '02_quay_boats_glide',
    start: 6.5,
    end: 12.0,
    fovStart: 36,
    fovEnd: 36,
    posStart: [10.4, 4.35, 10.2],
    posEnd: [6.2, 3.55, 0.8],
    lookStart: [1.3, 1.15, 3.8],
    lookEnd: [-0.9, 1.15, -0.8],
  },
  {
    name: '03_bollard_gull_takeoff',
    start: 12.0,
    end: 16.5,
    fovStart: 34,
    fovEnd: 35,
    // Starts outside 4.9u trigger distance (5.6u), eases closer -> gull launches into flight!
    posStart: [8.05, 3.08, 9.45],
    posEnd: [5.75, 2.52, 7.35],
    lookStart: [3.85, 1.90, 5.72],
    lookEnd: [4.85, 2.95, 3.45],
  },
  {
    name: '04_cases_umbrella_puddle',
    start: 16.5,
    end: 21.5,
    fovStart: 35,
    fovEnd: 34,
    // Low angle across live-reflecting foreground puddle toward silver cases & clear vinyl umbrella
    posStart: [4.55, 2.68, 9.55],
    posEnd: [3.25, 2.34, 8.85],
    lookStart: [2.25, 1.56, 6.45],
    lookEnd: [2.02, 1.62, 6.25],
  },
  {
    name: '05_cat_under_skiff',
    start: 21.5,
    end: 26.0,
    fovStart: 32,
    fovEnd: 30,
    // Low intimate view right up the wet slipway looking under the tilted wooden skiff at the calico cat!
    posStart: [-0.25, 1.08, -2.95],
    posEnd: [-1.72, 0.88, -3.52],
    lookStart: [-3.52, 0.74, -4.28],
    lookEnd: [-3.52, 0.72, -4.26],
  },
  {
    name: '06_sea_gust_sequence',
    start: 26.0,
    end: 31.5,
    fovStart: 38,
    fovEnd: 38,
    // Frames incoming sea gust ripples -> breakwater flag -> windsock -> float strings -> drying net -> hillside trees!
    posStart: [4.35, 3.85, 2.25],
    posEnd: [1.55, 3.28, -0.55],
    lookStart: [-2.35, 2.45, -3.85],
    lookEnd: [-3.75, 2.32, -2.55],
  },
  {
    name: '07_cockpit_interior_closeup',
    start: 31.5,
    end: 36.5,
    fovStart: 32,
    fovEnd: 30,
    // Smooth push toward Boat 1 open aft door & cockpit glass -> glowing radar, fishfinder, chart, thermos, yellow raincoat!
    posStart: [1.72, 1.42, 2.75],
    posEnd: [2.48, 1.16, 3.42],
    lookStart: [4.10, 0.88, 4.30],
    lookEnd: [4.18, 0.86, 4.32],
  },
  {
    name: '08_alley_coop_warehouse',
    start: 36.5,
    end: 41.5,
    fovStart: 36,
    fovEnd: 35,
    // Glides past glowing vending machine & half-raised roller shutter -> golden sunbeams & stacked fish crates!
    posStart: [-3.35, 2.68, 3.05],
    posEnd: [-3.68, 2.52, 0.25],
    lookStart: [-6.85, 2.32, 1.35],
    lookEnd: [-8.45, 2.45, -0.55],
  },
  {
    name: '09_waiting_room_glass_pan',
    start: 41.5,
    end: 46.0,
    fovStart: 36,
    fovEnd: 35,
    // Smooth pan across floor-to-ceiling Waiting Room glass -> wooden benches, timetable, radio, pothos & crooked clock!
    posStart: [-3.65, 2.75, 7.65],
    posEnd: [-7.35, 2.72, 9.65],
    lookStart: [-8.35, 2.52, 4.55],
    lookEnd: [-8.45, 2.56, 4.45],
  },
  {
    name: '10_cutaway_underwater_descent',
    start: 46.0,
    end: 50.5,
    fovStart: 38,
    fovEnd: 38,
    // Sinks along exposed diorama wall -> masonry, ladder, translucent teal water, seabed tires, anchor chain & scattering fish!
    posStart: [15.1, 2.55, 16.0],
    posEnd: [13.0, -1.15, 13.1],
    lookStart: [7.8, -0.45, 9.1],
    lookEnd: [8.6, -1.35, 8.2],
  },
  {
    name: '11_lighthouse_tetrapods_rainbow',
    start: 50.5,
    end: 55.0,
    fovStart: 36,
    fovEnd: 37,
    // Breakwater tip red-white lighthouse (daytime flash during cloud dip!), surging tetrapod foam & emerging rainbow!
    posStart: [13.6, 4.25, -0.95],
    posEnd: [11.6, 3.85, -2.15],
    lookStart: [5.85, 2.65, -6.65],
    lookEnd: [5.45, 2.85, -6.85],
  },
  {
    name: '12_departing_boat_wide_finale',
    start: 55.0,
    end: 60.0,
    fovStart: 38,
    fovEnd: 39,
    // Follows departing white cabin fishing boat lifting upward with its white V-wake & full sunlit harbor diorama!
    posStart: [13.2, 5.4, 3.8],
    posEnd: [22.2, 14.2, 21.4],
    lookStart: [6.4, 0.85, -4.4],
    lookEnd: [0.3, 1.25, -0.7],
  },
];

/**
 * Configures PC mouse OrbitControls, the 60s `tour` camera director, and `window.videoExport`.
 */
export function setupCameraAndExport(camera, canvas, hooks) {
  // Establishing default miniature diorama 3/4 view
  const homePos = new THREE.Vector3(21.2, 13.2, 21.2);
  const homeTarget = new THREE.Vector3(-0.6, 1.15, -0.5);
  camera.position.copy(homePos);
  camera.fov = 38;
  camera.updateProjectionMatrix();

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(homeTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.72;
  controls.panSpeed = 0.75;
  controls.zoomSpeed = 0.88;
  controls.minDistance = 2.2;
  controls.maxDistance = 46.0;
  // Allow dipping cleanly below water level to inspect the translucent cutaway seabed & fish!
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.update();

  // Clamp pan target softly within the diorama neighborhood so user never loses the model
  const clampTarget = () => {
    controls.target.x = clamp(controls.target.x, -12.5, 12.5);
    controls.target.y = clamp(controls.target.y, -2.6, 7.5);
    controls.target.z = clamp(controls.target.z, -12.5, 12.5);
  };

  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  const lA = new THREE.Vector3();
  const lB = new THREE.Vector3();

  function applyTourCamera(t) {
    const clampedT = clamp(t, 0, DIORAMA.TOUR_DURATION);
    let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
    for (let i = 0; i < TOUR_SHOTS.length; i++) {
      if (clampedT < TOUR_SHOTS[i].end || i === TOUR_SHOTS.length - 1) {
        shot = TOUR_SHOTS[i];
        break;
      }
    }
    const rawU = (clampedT - shot.start) / Math.max(0.001, shot.end - shot.start);
    const u = easeInOutSine(rawU);

    pA.set(...shot.posStart);
    pB.set(...shot.posEnd);
    lA.set(...shot.lookStart);
    lB.set(...shot.lookEnd);

    camera.position.lerpVectors(pA, pB, u);
    const look = lA.lerp(lB, u);
    camera.fov = lerp(shot.fovStart, shot.fovEnd, u);
    camera.updateProjectionMatrix();
    camera.lookAt(look);
    camera.updateMatrixWorld(true);
  }

  let exportState = {
    active: false,
    runId: 'tour',
    fps: 60,
    totalFrames: 3600,
    savedPos: new THREE.Vector3(),
    savedTarget: new THREE.Vector3(),
    savedFov: 38,
  };

  const waitOnePaint = () =>
    new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });

  // Expose fixed videoExport interface required by Section 10.7
  const videoExport = {
    runs: ['tour'],

    async begin(runId = 'tour', options = {}) {
      if (runId !== 'tour') {
        throw new Error(`Unknown videoExport runId: ${runId}`);
      }
      const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;

      if (!exportState.active) {
        exportState.savedPos.copy(camera.position);
        exportState.savedTarget.copy(controls.target);
        exportState.savedFov = camera.fov;
      }

      exportState.active = true;
      exportState.runId = runId;
      exportState.fps = fps;
      exportState.totalFrames = Math.round(DIORAMA.TOUR_DURATION * fps);
      controls.enabled = false;

      hooks.setExportMode(true);
      hooks.resetSimulation();
      // Prepare exact initial t = 0 frame immediately so canvas is ready at begin()
      applyTourCamera(0);
      hooks.updateAndRender(0);
      await waitOnePaint();

      return { frames: exportState.totalFrames };
    },

    async frame(i) {
      if (!exportState.active) {
        throw new Error('videoExport.frame(i) called before videoExport.begin()');
      }
      const idx = Math.max(0, Number(i) || 0);
      const t = idx / exportState.fps;
      applyTourCamera(t);
      hooks.updateAndRender(t);
      // Ensure compositor has flushed the rendered frame before caller captures screenshot
      await waitOnePaint();
    },

    end() {
      if (!exportState.active) return;
      exportState.active = false;
      camera.position.copy(exportState.savedPos);
      camera.fov = exportState.savedFov;
      camera.updateProjectionMatrix();
      controls.target.copy(exportState.savedTarget);
      controls.enabled = true;
      controls.update();
      hooks.setExportMode(false);
    },
  };

  window.videoExport = videoExport;

  return {
    controls,
    clampTarget,
    applyTourCamera,
    videoExport,
    isExporting: () => exportState.active,
  };
}
