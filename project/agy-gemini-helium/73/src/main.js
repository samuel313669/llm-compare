// Application entry point: initializes WebGL2 engine, diorama scene, real-time loop, hidden keyboard shortcuts, and window.videoExport API.

import { createTextureBank } from './textures.js';
import { RenderEngine } from './engine.js';
import { buildWorld } from './props_world.js';
import { buildBuildingsAndProps } from './props_buildings.js';
import { buildBoatsAndCreatures } from './props_boats.js';
import { updateSimulation, emitWeatherFX, TOUR_DURATION } from './dynamics.js';
import { OrbitCamera, PRESET_VIEWS, sampleTourCamera } from './camera.js';
import { hexToRgb, v3 } from './math.js';

function createScene(gl) {
  return {
    textures: createTextureBank(gl),
    opaqueItems: [],
    glassItems: [],
    waters: [],
    waterSides: [],
    puddles: [],
    godRays: [],
    dripPoints: [],
    swayProps: [],
    treeCanopies: [],
    seaweeds: [],
    fish: [],
    buoys: [],
    boats: [],
    seagulls: [],
    cat: null,
    distantBoat: null,
    dynamicRope: null,
    lighthouseLantern: null,
    lighthouseBeam: null,
  };
}

function createEnv() {
  return {
    time: 0,
    sunDir: v3.normalize([-0.55, 0.72, 0.42]),
    sunColor: hexToRgb('#fff3d4'),
    skyColor: hexToRgb('#c8eef2'),
    shadowTint: hexToRgb('#4b7991'),
    outlineColor: hexToRgb('#284355'),
    fogColor: hexToRgb('#e8f6f6'),
    fogStart: 26.0,
    fogEnd: 92.0,
    windStrength: 0,
    windDir: [-0.71, -0.71],
    gustPos: 16.0,
    cloudCenter: [10, 8],
    cloudStrength: 0,
    cloudDim: 0,
    rainStrength: 0.65,
    rainbow: 0.0,
    godRayFactor: 1.0,
    lighthouseBeam: 0.0,
    wakeBoat: [0, 0, 0],
    wakeYaw: 0,
    ripplesFlat: new Float32Array(24),
    boatFootFlat: new Float32Array(16),
  };
}

function bootstrap() {
  const canvas = document.getElementById('scene-canvas');
  let engine;
  try {
    engine = new RenderEngine(canvas);
  } catch (err) {
    const fb = document.createElement('div');
    fb.className = 'webgl-fallback';
    fb.textContent = '无法初始化 WebGL2 三维渲染上下文，请使用支持 WebGL2 的现代浏览器打开。';
    document.body.appendChild(fb);
    console.error(err);
    return;
  }

  const gl = engine.gl;
  const scene = createScene(gl);
  buildWorld(gl, scene);
  buildBuildingsAndProps(gl, scene);
  buildBoatsAndCreatures(gl, scene);

  const orbit = new OrbitCamera(canvas);
  const env = createEnv();

  let exportMode = false;
  let exportFps = 60;
  let simTime = 0;
  let lastWall = performance.now();
  let manualGustStart = -999;
  let previewTour = false;
  let previewTourStart = 0;

  const renderAt = (t, camState, gustOff = -999) => {
    updateSimulation(scene, t, camState.eye, env, gustOff);
    engine.renderFrame(scene, camState, env, (fxA, fxAdd, eye, right, up, curEnv) => {
      emitWeatherFX(fxA, fxAdd, eye, right, up, curEnv, scene);
    });
  };

  // Hidden keyboard shortcuts (ZERO visible UI per prompt Section 11!)
  window.addEventListener('keydown', (e) => {
    if (exportMode) return;
    if (e.key >= '1' && e.key <= '6') {
      previewTour = false;
      orbit.setView(PRESET_VIEWS[parseInt(e.key, 10) - 1]);
    } else if (e.key === 'r' || e.key === 'R') {
      previewTour = false;
      orbit.setView(PRESET_VIEWS[0]);
    } else if (e.key === 'g' || e.key === 'G') {
      manualGustStart = simTime;
    } else if (e.key === ' ') {
      e.preventDefault();
      previewTour = !previewTour;
      previewTourStart = simTime;
    }
  });

  // Pause preview tour gently if user grabs the mouse to inspect
  canvas.addEventListener('pointerdown', () => { previewTour = false; });

  // Fixed deterministic video export interface (docs/plan.md Section 10.7!)
  window.videoExport = {
    runs: ['tour'],
    async begin(runId, opts = {}) {
      if (runId !== 'tour') throw new Error(`Unknown export run: ${runId}`);
      exportMode = true;
      previewTour = false;
      exportFps = Math.max(1, Number(opts.fps) || 60);
      simTime = 0;
      const frames = Math.round(TOUR_DURATION * exportFps);
      const cam0 = sampleTourCamera(0);
      renderAt(0, cam0);
      gl.finish();
      return { frames };
    },
    async frame(i) {
      if (!exportMode) return;
      simTime = i / exportFps;
      const cam = sampleTourCamera(simTime);
      renderAt(simTime, cam);
      gl.finish();
    },
    end() {
      exportMode = false;
      lastWall = performance.now();
      orbit.snapToView(PRESET_VIEWS[0]);
    },
  };

  function loop(now) {
    requestAnimationFrame(loop);
    if (exportMode) return;
    const dt = Math.min((now - lastWall) * 0.001, 0.08);
    lastWall = now;
    simTime += dt;

    let camState;
    if (previewTour) {
      camState = sampleTourCamera((simTime - previewTourStart) % TOUR_DURATION);
    } else {
      orbit.update(dt);
      camState = orbit.getState();
    }
    const gustOff = manualGustStart >= 0 ? simTime - manualGustStart : -999;
    renderAt(simTime, camState, gustOff);
  }

  // Render crisp initial frame synchronously before rAF starts
  renderAt(0, orbit.getState());
  requestAnimationFrame(loop);
}

bootstrap();
