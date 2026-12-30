/**
 * 3D 太阳系全景交互探索器 · 主入口编排
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  SOLAR_SYSTEM_CONFIG,
  CELESTIAL_BODIES,
  getBodyById,
  getBodiesByNavOrder,
  computeOrbitPoint,
} from './data.js';
import { generateAllTextures } from './textures.js';
import {
  createNebulaBackdrop,
  createStarfield,
  createAsteroidBelt,
} from './environment.js';
import { createSolarSystem } from './solar-system.js';
import { createCameraController } from './controls.js';
import { createHUD } from './hud.js';

function mainClamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function mainBoostAnisotropy(renderer, textures) {
  if (!renderer || !renderer.capabilities || !textures) return;
  const maxAniso =
    typeof renderer.capabilities.getMaxAnisotropy === 'function'
      ? renderer.capabilities.getMaxAnisotropy()
      : 1;
  const targetAniso = Math.min(8, Math.max(1, maxAniso));
  Object.keys(textures).forEach((key) => {
    const tex = textures[key];
    if (tex && tex.isTexture) {
      tex.anisotropy = targetAniso;
      tex.needsUpdate = true;
    }
  });
}

function mainBootstrap() {
  const orderedBodies = getBodiesByNavOrder();
  const container = document.getElementById('scene-container');

  const state = {
    isPaused: false,
    timeSpeed: SOLAR_SYSTEM_CONFIG.defaultTimeSpeed,
    orbitsVisible: true,
    labelsVisible: true,
    focusedBodyId: null,
  };

  let hud = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let textures = null;
  let nebula = null;
  let starfield = null;
  let asteroidBelt = null;
  let solarSystem = null;
  let cameraCtrl = null;
  let rafId = null;
  let disposed = false;
  let lastSimDate = '';
  let viewWidth = window.innerWidth || 1280;
  let viewHeight = window.innerHeight || 720;

  function syncHudPlayback(simDate) {
    if (!hud) return;
    hud.syncPlaybackState({
      isPaused: state.isPaused,
      timeSpeed: state.timeSpeed,
      simDate: simDate || lastSimDate,
    });
  }

  function selectBody(bodyId) {
    const body = getBodyById(bodyId);
    if (!body || !cameraCtrl || !hud) return false;
    state.focusedBodyId = body.id;
    hud.hideHint();
    hud.setHoverBody(null);
    hud.setActiveBody(body.id);
    hud.showBodyCard(body);
    cameraCtrl.focusBody(body.id, body);
    return true;
  }

  function returnOverview() {
    if (!cameraCtrl || !hud) return;
    state.focusedBodyId = null;
    hud.setHoverBody(null);
    hud.hideBodyCard();
    hud.setActiveBody(null);
    cameraCtrl.resetOverview();
  }

  function togglePlay() {
    state.isPaused = !state.isPaused;
    syncHudPlayback();
  }

  function setSpeed(rawSpeed) {
    const num = Number(rawSpeed);
    if (!Number.isFinite(num)) return;
    const clamped = mainClamp(
      num,
      SOLAR_SYSTEM_CONFIG.minTimeSpeed,
      SOLAR_SYSTEM_CONFIG.maxTimeSpeed
    );
    state.timeSpeed = Math.round(clamped * 10) / 10;
    if (Object.is(state.timeSpeed, -0)) state.timeSpeed = 0;
    syncHudPlayback();
  }

  function toggleOrbits(nextVal) {
    state.orbitsVisible =
      typeof nextVal === 'boolean' ? nextVal : !state.orbitsVisible;
    if (solarSystem) {
      solarSystem.setOrbitsVisible(state.orbitsVisible);
    }
    if (hud) {
      hud.syncDisplayToggles({
        orbitsVisible: state.orbitsVisible,
        labelsVisible: state.labelsVisible,
      });
    }
  }

  function toggleLabels(nextVal) {
    state.labelsVisible =
      typeof nextVal === 'boolean' ? nextVal : !state.labelsVisible;
    if (hud) {
      hud.syncDisplayToggles({
        orbitsVisible: state.orbitsVisible,
        labelsVisible: state.labelsVisible,
      });
    }
  }

  hud = createHUD(THREE, {
    bodies: orderedBodies,
    config: SOLAR_SYSTEM_CONFIG,
    onSelectBody: selectBody,
    onReturnOverview: returnOverview,
    onTogglePlay: togglePlay,
    onSpeedChange: setSpeed,
    onToggleOrbits: toggleOrbits,
    onToggleLabels: toggleLabels,
  });

  if (!container) {
    hud.setLoadingStatus('初始化失败：未找到画布容器 #scene-container。', true);
    return;
  }

  hud.setLoadingStatus('正在初始化 WebGL 渲染引擎…');

  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(viewWidth, viewHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    if (THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    renderer.setClearColor(0x02040a, 1);

    container.textContent = '';
    container.appendChild(renderer.domElement);
  } catch (err) {
    hud.setLoadingStatus(
      `无法创建 WebGL 渲染上下文，请确认浏览器已启用硬件加速或 WebGL（${err.message || err}）。`,
      true
    );
    return;
  }

  // 等待一帧让加载文案绘制出来，再执行程序化高清贴图合成
  requestAnimationFrame(() => {
    try {
      hud.setLoadingStatus('正在动态生成高清行星纹理、光环与星云…');

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(46, viewWidth / viewHeight, 0.1, 1400);

      textures = generateAllTextures(THREE);
      mainBoostAnisotropy(renderer, textures);

      nebula = createNebulaBackdrop(THREE);
      scene.add(nebula.mesh);

      starfield = createStarfield(
        THREE,
        SOLAR_SYSTEM_CONFIG.starfield,
        textures.starSprite
      );
      scene.add(starfield.group);

      asteroidBelt = createAsteroidBelt(THREE, SOLAR_SYSTEM_CONFIG.asteroidBelt);
      scene.add(asteroidBelt.group);

      solarSystem = createSolarSystem(THREE, {
        bodies: CELESTIAL_BODIES,
        config: SOLAR_SYSTEM_CONFIG,
        textures,
        orbitPointFn: computeOrbitPoint,
      });
      scene.add(solarSystem.rootGroup);

      cameraCtrl = createCameraController(THREE, OrbitControls, {
        camera,
        domElement: renderer.domElement,
        containerElement: container,
        config: SOLAR_SYSTEM_CONFIG,
        solarSystem,
        onSelectBody: selectBody,
        onHoverBody: (bodyId, clientX, clientY) => {
          hud.setHoverBody(bodyId ? getBodyById(bodyId) : null, clientX, clientY);
        },
        onFirstInteract: () => {
          hud.hideHint();
        },
      });

      const initialDate = solarSystem.getFormattedDate();
      lastSimDate = initialDate;
      hud.syncPlaybackState({
        isPaused: state.isPaused,
        timeSpeed: state.timeSpeed,
        simDate: initialDate,
      });
      hud.syncDisplayToggles({
        orbitsVisible: state.orbitsVisible,
        labelsVisible: state.labelsVisible,
      });

      const getLabelWorldPos = (body, out) =>
        solarSystem.getLabelWorldPosition(body.id, out);

      const handleResize = () => {
        if (disposed || !renderer || !camera) return;
        viewWidth = window.innerWidth || 1280;
        viewHeight = window.innerHeight || 720;
        camera.aspect = viewWidth / viewHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(viewWidth, viewHeight);
      };

      const handleContextLost = (event) => {
        event.preventDefault();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        hud.setLoadingStatus('WebGL 上下文已丢失，请刷新页面以恢复渲染。', true);
      };

      const handleContextRestored = () => {
        hud.hideLoadingOverlay();
        lastTime = performance.now();
        animate(lastTime);
      };

      const cleanup = () => {
        if (disposed) return;
        disposed = true;
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('beforeunload', cleanup);
        if (renderer && renderer.domElement) {
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
          renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        }
        if (cameraCtrl) cameraCtrl.dispose();
        if (solarSystem) solarSystem.dispose();
        if (asteroidBelt) asteroidBelt.dispose();
        if (starfield) starfield.dispose();
        if (nebula) nebula.dispose();
        if (textures && typeof textures.dispose === 'function') textures.dispose();
        if (hud) hud.dispose();
        if (renderer) renderer.dispose();
      };

      window.addEventListener('resize', handleResize);
      window.addEventListener('beforeunload', cleanup);
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

      let lastTime = performance.now();
      let elapsed = 0;
      let firstFrameDone = false;

      // 提供只读与轻量化调试/测试接口
      const screenProjTemp = new THREE.Vector3();
      window.solarExplorer = {
        getState: () => ({
          ...state,
          simDays: solarSystem.getSimDays(),
          simDate: lastSimDate,
          cameraPos: {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z,
          },
          targetPos: {
            x: cameraCtrl.controls.target.x,
            y: cameraCtrl.controls.target.y,
            z: cameraCtrl.controls.target.z,
          },
          isTransitioning: cameraCtrl.isTransitioning(),
          bodyAngles: Object.fromEntries(
            CELESTIAL_BODIES.map((b) => [b.id, solarSystem.getBodyAngle(b.id)])
          ),
        }),
        getMetrics: () => ({
          bodyCount: solarSystem.entries.size,
          orbitLineCount: solarSystem.orbitLines.length,
          starCount: starfield.count,
          asteroidCount: asteroidBelt.count,
          pickableCount: solarSystem.pickableMeshes.length,
        }),
        getBodyScreenPos: (bodyId) => {
          const p = solarSystem.getBodyWorldPosition(bodyId, screenProjTemp);
          if (!p) return null;
          p.project(camera);
          return {
            x: (p.x * 0.5 + 0.5) * viewWidth,
            y: (-p.y * 0.5 + 0.5) * viewHeight,
            z: p.z,
          };
        },
        focusBody: selectBody,
        resetOverview: returnOverview,
        setSpeed,
        togglePlay,
        toggleOrbits,
        toggleLabels,
        advanceFrames: (count, dt = 0.05) => {
          for (let i = 0; i < count; i += 1) {
            elapsed += dt;
            nebula.update(elapsed);
            starfield.update(dt, elapsed, state.isPaused);
            asteroidBelt.update(dt, state.timeSpeed, state.isPaused);
            const info = solarSystem.update(dt, state.timeSpeed, state.isPaused, elapsed);
            cameraCtrl.update(dt);
            if (info.simDate !== lastSimDate) {
              lastSimDate = info.simDate;
              syncHudPlayback(lastSimDate);
            }
          }
          hud.updateLabels(camera, viewWidth, viewHeight, getLabelWorldPos);
          renderer.render(scene, camera);
        },
      };

      function animate(now) {
        if (disposed) return;
        rafId = requestAnimationFrame(animate);

        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
        lastTime = now;
        elapsed += dt;

        nebula.update(elapsed);
        starfield.update(dt, elapsed, state.isPaused);
        asteroidBelt.update(dt, state.timeSpeed, state.isPaused);

        const info = solarSystem.update(dt, state.timeSpeed, state.isPaused, elapsed);
        if (info.simDate !== lastSimDate) {
          lastSimDate = info.simDate;
          syncHudPlayback(lastSimDate);
        }

        cameraCtrl.update(dt);
        hud.updateLabels(camera, viewWidth, viewHeight, getLabelWorldPos);
        renderer.render(scene, camera);

        if (!firstFrameDone) {
          firstFrameDone = true;
          window.__SOLAR_READY__ = true;
          hud.hideLoadingOverlay();
        }
      }

      animate(lastTime);
    } catch (err) {
      window.__SOLAR_INIT_ERROR__ = String(err && err.message ? err.message : err);
      hud.setLoadingStatus(
        `初始化 3D 太阳系时发生错误：${window.__SOLAR_INIT_ERROR__}`,
        true
      );
    }
  });
}

mainBootstrap();
