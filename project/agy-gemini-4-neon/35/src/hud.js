/**
 * PolyDrive City — Translucent HUD Controller & Real-Time Rotating 2D City Minimap
 *
 * Exports:
 *   createHud(minimapData, callbacks = {}) => {
 *     update, setNightModeUI, setCameraModeUI, setSoundMutedUI,
 *     showToast, getMinimapCanvas, getLastRenderHeading
 *   }
 */

import { CITY_CONFIG, CAR_CONFIG, SPAWN_CONFIG, CAMERA_MODES, clamp, lerp } from './config.js';

const _HUD_MINIMAP_SIZE = 176;
const _HUD_MINIMAP_SCALE = 0.72; // px per world meter (~244m diameter visible)
const _HUD_MAX_SPEEDO_KMH = Math.max(155, Math.round(CAR_CONFIG.MAX_FORWARD_SPEED * 3.6));

function _hudMixColor(a, b, t, alpha = 1) {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  if (alpha >= 0.999) {
    return `rgb(${r},${g},${bl})`;
  }
  return `rgba(${r},${g},${bl},${alpha.toFixed(3)})`;
}

function _hudResolveCameraLabel(mode) {
  if (!mode) return '';
  if (typeof mode === 'object' && typeof mode.label === 'string') {
    return mode.label;
  }
  if (typeof mode === 'string') {
    for (let i = 0; i < CAMERA_MODES.length; i++) {
      if (CAMERA_MODES[i].id === mode || CAMERA_MODES[i].label === mode) {
        return CAMERA_MODES[i].label;
      }
    }
    return mode;
  }
  return '';
}

function _hudFormatDriftScore(value) {
  const rounded = Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  return rounded.toLocaleString();
}

export function createHud(minimapData, callbacks = {}) {
  const cbs = callbacks || {};

  // -------------------- Cache DOM References --------------------
  const btnDayNight = document.getElementById('btn-day-night');
  const dayNightIcon = document.getElementById('day-night-icon');
  const dayNightLabel = document.getElementById('day-night-label');

  const btnCamera = document.getElementById('btn-camera');
  const cameraLabel = document.getElementById('camera-label');

  const btnSound = document.getElementById('btn-sound');
  const soundIcon = document.getElementById('sound-icon');
  const soundLabel = document.getElementById('sound-label');

  const btnReset = document.getElementById('btn-reset');

  const driftBanner = document.getElementById('drift-banner');
  const driftLivePoints = document.getElementById('drift-live-points');
  const driftComboSub = document.getElementById('drift-combo-sub');
  const hudToast = document.getElementById('hud-toast');

  const statCoins = document.getElementById('stat-coins');
  const statDriftScore = document.getElementById('stat-drift-score');
  const statCones = document.getElementById('stat-cones');

  const speedValue = document.getElementById('speed-value');
  const gearBadge = document.getElementById('gear-badge');
  const speedoBarFill = document.getElementById('speedo-bar-fill');

  const pillDrift = document.getElementById('pill-drift');
  const pillBrake = document.getElementById('pill-brake');
  const pillLights = document.getElementById('pill-lights');

  const minimapCoords = document.getElementById('minimap-coords');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

  // -------------------- HiDPI Canvas Setup --------------------
  let currentDpr = 1;
  function _syncMinimapResolution() {
    if (!minimapCanvas || !minimapCtx) return;
    const targetDpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPx = Math.round(_HUD_MINIMAP_SIZE * targetDpr);
    if (
      targetDpr !== currentDpr ||
      minimapCanvas.width !== targetPx ||
      minimapCanvas.height !== targetPx
    ) {
      currentDpr = targetDpr;
      minimapCanvas.width = targetPx;
      minimapCanvas.height = targetPx;
    }
    minimapCtx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
  }
  _syncMinimapResolution();

  // -------------------- Button Wiring --------------------
  if (btnDayNight) {
    btnDayNight.addEventListener('click', () => {
      btnDayNight.blur();
      if (typeof cbs.onToggleDayNight === 'function') {
        cbs.onToggleDayNight();
      }
    });
  }

  if (btnCamera) {
    btnCamera.addEventListener('click', () => {
      btnCamera.blur();
      if (typeof cbs.onCycleCamera === 'function') {
        cbs.onCycleCamera();
      }
    });
  }

  if (btnSound) {
    btnSound.addEventListener('click', () => {
      btnSound.blur();
      if (typeof cbs.onToggleSound === 'function') {
        cbs.onToggleSound();
      }
    });
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => {
      btnReset.blur();
      if (typeof cbs.onReset === 'function') {
        cbs.onReset();
      }
    });
  }

  // -------------------- UI State & Diff Cache --------------------
  let isNightUI = false;
  let toastTimer = 0;
  let hudElapsed = 0;
  let lastMinimapHeading = SPAWN_CONFIG.heading;

  const cache = {
    speedText: '',
    gearText: '',
    barWidth: '',
    driftOn: null,
    brakeOn: null,
    lightsOn: null,
    driftBannerVisible: null,
    driftPointsText: '',
    driftSubText: '',
    coinsText: '',
    driftTotalText: '',
    conesText: '',
    coordsText: '',
    cameraLabelText: '',
  };

  function setNightModeUI(isNight) {
    const night = Boolean(isNight);
    isNightUI = night;
    if (dayNightIcon) dayNightIcon.textContent = night ? '🌙' : '☀️';
    if (dayNightLabel) dayNightLabel.textContent = night ? '赛博夜景' : '阳光晴日';
    if (btnDayNight) {
      btnDayNight.classList.toggle('active-night', night);
      btnDayNight.classList.toggle('active-day', !night);
    }
    if (document.body) {
      document.body.classList.toggle('night-mode', night);
    }
  }

  function setCameraModeUI(mode) {
    const label = _hudResolveCameraLabel(mode);
    if (!label || label === cache.cameraLabelText) return;
    cache.cameraLabelText = label;
    if (cameraLabel) {
      cameraLabel.textContent = label;
    }
  }

  function setSoundMutedUI(muted) {
    const isMuted = Boolean(muted);
    if (soundIcon) soundIcon.textContent = isMuted ? '🔇' : '🔊';
    if (soundLabel) soundLabel.textContent = isMuted ? '静音' : '音效';
  }

  function showToast(message, duration = 2.0) {
    if (!hudToast) return;
    hudToast.textContent = String(message || '');
    hudToast.classList.add('visible');
    toastTimer = Math.max(0.25, Number.isFinite(duration) ? duration : 2.0);
  }

  // -------------------- Minimap Data Prep --------------------
  const mapHalfCity =
    minimapData && Number.isFinite(minimapData.halfCity)
      ? minimapData.halfCity
      : CITY_CONFIG.HALF_CITY;
  const mapRoadWidth =
    minimapData && Number.isFinite(minimapData.roadWidth)
      ? minimapData.roadWidth
      : CITY_CONFIG.ROAD_WIDTH;
  const mapRoads =
    minimapData && Array.isArray(minimapData.roads) ? minimapData.roads : [];
  const mapBlocks =
    minimapData && Array.isArray(minimapData.blocks) ? minimapData.blocks : [];

  // -------------------- Rotating 2D City Radar Renderer --------------------
  function _renderMinimap(carX, carZ, heading, nightFactor, coinsList) {
    if (!minimapCtx || !minimapCanvas) return;

    _syncMinimapResolution();

    const ctx = minimapCtx;
    const size = _HUD_MINIMAP_SIZE;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = size * 0.5 - 4;
    const scale = _HUD_MINIMAP_SCALE;
    const nf = clamp(nightFactor, 0, 1);

    lastMinimapHeading = heading;

    // 1. Background terrain outside the city perimeter
    ctx.fillStyle = _hudMixColor([22, 42, 38], [6, 10, 24], nf);
    ctx.fillRect(0, 0, size, size);

    // 2. Rotated World-Space City Geometry
    // World forward at heading=0 is -Z (UP on canvas). +heading (left turn) rotates world CW so car nose stays UP.
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(heading);
    ctx.scale(scale, scale);
    ctx.translate(-carX, -carZ);

    const citySpan = mapHalfCity * 2;

    // City asphalt base footprint
    ctx.fillStyle = _hudMixColor([38, 46, 62], [16, 22, 40], nf);
    ctx.fillRect(-mapHalfCity, -mapHalfCity, citySpan, citySpan);

    // Crisp road avenue lanes & dashed centerlines
    if (mapRoads.length > 0) {
      ctx.fillStyle = _hudMixColor([48, 58, 76], [22, 31, 56], nf);
      const halfRoad = mapRoadWidth * 0.5;
      for (let i = 0; i < mapRoads.length; i++) {
        const coord = mapRoads[i];
        ctx.fillRect(coord - halfRoad, -mapHalfCity, mapRoadWidth, citySpan);
        ctx.fillRect(-mapHalfCity, coord - halfRoad, citySpan, mapRoadWidth);
      }

      // Subtle dashed white/cyber centerlines along all avenues
      ctx.save();
      ctx.strokeStyle = _hudMixColor([226, 236, 248], [114, 239, 221], nf, lerp(0.28, 0.24, nf));
      ctx.lineWidth = 1.05;
      ctx.setLineDash([4.5, 4.5]);
      ctx.beginPath();
      for (let i = 0; i < mapRoads.length; i++) {
        const coord = mapRoads[i];
        ctx.moveTo(coord, -mapHalfCity);
        ctx.lineTo(coord, mapHalfCity);
        ctx.moveTo(-mapHalfCity, coord);
        ctx.lineTo(mapHalfCity, coord);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Outer city perimeter border
    ctx.strokeStyle = _hudMixColor([203, 213, 225], [0, 210, 255], nf, lerp(0.32, 0.48, nf));
    ctx.lineWidth = 2.0;
    ctx.strokeRect(-mapHalfCity, -mapHalfCity, citySpan, citySpan);

    // 3. Draw all 49 City Blocks (Central Park + Building Footprints)
    const sidewalkColor = _hudMixColor([94, 110, 132], [28, 40, 68], nf);
    const bldgFillColor = _hudMixColor([154, 172, 194], [30, 38, 86], nf);
    const bldgStrokeColor = _hudMixColor([216, 226, 238], [0, 210, 255], nf, lerp(0.55, 0.68, nf));
    const cullRange = 205;

    for (let i = 0; i < mapBlocks.length; i++) {
      const block = mapBlocks[i];
      if (Math.abs(block.x - carX) > cullRange || Math.abs(block.z - carZ) > cullRange) {
        continue;
      }

      const bSize = block.size || CITY_CONFIG.BLOCK_SIZE;
      const halfB = bSize * 0.5;
      const bx = block.x - halfB;
      const bz = block.z - halfB;

      if (block.isPark) {
        // Outer park curb sidewalk
        ctx.fillStyle = _hudMixColor([124, 138, 156], [34, 50, 74], nf);
        ctx.fillRect(bx, bz, bSize, bSize);

        // Lush emerald lawn (#22c55e in day, deep emerald glow at night)
        const inset = 2.4;
        ctx.fillStyle = _hudMixColor([34, 197, 94], [20, 138, 72], nf);
        ctx.fillRect(bx + inset, bz + inset, bSize - inset * 2, bSize - inset * 2);

        // Crisp cross stone paths + central plaza ring
        ctx.fillStyle = _hudMixColor([206, 218, 228], [76, 98, 128], nf);
        const pathW = 3.2;
        ctx.fillRect(block.x - pathW * 0.5, bz + inset, pathW, bSize - inset * 2);
        ctx.fillRect(bx + inset, block.z - pathW * 0.5, bSize - inset * 2, pathW);

        ctx.beginPath();
        ctx.arc(block.x, block.z, 6.4, 0, Math.PI * 2);
        ctx.fill();

        // Bright cyan Central Park fountain circle
        ctx.fillStyle = _hudMixColor([0, 224, 255], [56, 242, 255], nf);
        ctx.beginPath();
        ctx.arc(block.x, block.z, 4.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(235, 252, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(block.x, block.z, 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Raised sidewalk slab base
        ctx.fillStyle = sidewalkColor;
        ctx.fillRect(bx, bz, bSize, bSize);

        // Individual building footprints
        const buildings = block.buildings;
        if (buildings && buildings.length > 0) {
          ctx.fillStyle = bldgFillColor;
          ctx.strokeStyle = bldgStrokeColor;
          ctx.lineWidth = nf > 0.35 ? 1.15 : 0.9;
          for (let j = 0; j < buildings.length; j++) {
            const b = buildings[j];
            const rx = b.x - b.w * 0.5;
            const rz = b.z - b.d * 0.5;
            ctx.fillRect(rx, rz, b.w, b.d);
            ctx.strokeRect(rx, rz, b.w, b.d);
          }
        }
      }
    }

    // 4. Uncollected Golden Coins
    if (Array.isArray(coinsList) && coinsList.length > 0) {
      const coinPulse = 0.88 + 0.16 * Math.sin(hudElapsed * 5.2);
      for (let i = 0; i < coinsList.length; i++) {
        const coin = coinsList[i];
        if (!coin || coin.collected) continue;
        if (Math.abs(coin.x - carX) > cullRange || Math.abs(coin.z - carZ) > cullRange) {
          continue;
        }
        // Soft gold halo
        ctx.fillStyle = 'rgba(255, 209, 102, 0.34)';
        ctx.beginPath();
        ctx.arc(coin.x, coin.z, 3.6 * coinPulse, 0, Math.PI * 2);
        ctx.fill();

        // Crisp golden coin dot
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(coin.x, coin.z, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // 5. Screen-Fixed Radar Overlays (CSS 176x176 space)
    // Subtle forward headlight / heading radar wedge pointing UP
    ctx.save();
    const wedgeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 48);
    if (nf > 0.35) {
      wedgeGrad.addColorStop(0, 'rgba(114, 239, 221, 0.24)');
      wedgeGrad.addColorStop(1, 'rgba(114, 239, 221, 0.0)');
    } else {
      wedgeGrad.addColorStop(0, 'rgba(255, 59, 71, 0.18)');
      wedgeGrad.addColorStop(1, 'rgba(255, 59, 71, 0.0)');
    }
    ctx.fillStyle = wedgeGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 48, -Math.PI * 0.5 - 0.38, -Math.PI * 0.5 + 0.38);
    ctx.closePath();
    ctx.fill();

    // Subtle outer compass ring
    ctx.strokeStyle = _hudMixColor([255, 255, 255], [0, 210, 255], nf, lerp(0.18, 0.28, nf));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 4, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating North ("N") compass badge
    const northDist = radius - 10;
    const northX = cx + Math.sin(heading) * northDist;
    const northY = cy - Math.cos(heading) * northDist;

    ctx.fillStyle = 'rgba(10, 15, 28, 0.9)';
    ctx.strokeStyle = 'rgba(255, 90, 95, 0.85)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(northX, northY, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ff6b6b';
    ctx.font = '800 9px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', northX, northY + 0.4);

    // 6. Unmistakable Bright RED Car Position & Forward Heading Marker at (cx, cy)
    const haloRadius = 11.5 + Math.sin(hudElapsed * 5.4) * 1.4;
    ctx.fillStyle = 'rgba(255, 59, 71, 0.32)';
    ctx.beginPath();
    ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // Directional bright RED chevron/arrow pointing straight UP (current car heading)
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9.5);      // Front nose tip
    ctx.lineTo(cx + 6.8, cy + 6.6); // Right tail wing
    ctx.lineTo(cx, cy + 3.4);      // Rear center notch
    ctx.lineTo(cx - 6.8, cy + 6.6); // Left tail wing
    ctx.closePath();
    ctx.fillStyle = '#ff2e43';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Crisp pure-RED core dot at exact (cx, cy)
    ctx.fillStyle = '#ff2e43';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // -------------------- Per-Frame HUD Update --------------------
  function update(dt, carState, propStats, lightingDiag, cameraMode, minimapCoins) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    hudElapsed += safeDt;

    // 1. Toast auto-fade timer
    if (toastTimer > 0) {
      toastTimer -= safeDt;
      if (toastTimer <= 0) {
        toastTimer = 0;
        if (hudToast) hudToast.classList.remove('visible');
      }
    }

    // 2. Extract safe telemetry values
    const car = carState || {};
    const stats = propStats || {};
    const speedKmh = Number.isFinite(car.speedKmh) ? Math.max(0, car.speedKmh) : 0;
    const gear = typeof car.gear === 'string' && car.gear ? car.gear : 'N';
    const isDrifting = Boolean(car.isDrifting);
    const isBraking = Boolean(car.isBraking || car.isReversing);
    const currentDrift = Number.isFinite(car.currentDriftScore) ? car.currentDriftScore : 0;
    const driftMult = Number.isFinite(car.driftMultiplier) ? car.driftMultiplier : 1;
    const totalDrift = Number.isFinite(car.totalDriftScore) ? car.totalDriftScore : 0;
    const carX = Number.isFinite(car.x) ? car.x : SPAWN_CONFIG.x;
    const carZ = Number.isFinite(car.z) ? car.z : SPAWN_CONFIG.z;
    const heading = Number.isFinite(car.heading) ? car.heading : SPAWN_CONFIG.heading;

    const nightFactor =
      lightingDiag && Number.isFinite(lightingDiag.nightFactor)
        ? clamp(lightingDiag.nightFactor, 0, 1)
        : typeof lightingDiag === 'number' && Number.isFinite(lightingDiag)
          ? clamp(lightingDiag, 0, 1)
          : isNightUI
            ? 1
            : 0;

    // 3. Speedometer & Gear
    const speedStr = String(Math.round(speedKmh));
    if (speedStr !== cache.speedText) {
      cache.speedText = speedStr;
      if (speedValue) speedValue.textContent = speedStr;
    }

    if (gear !== cache.gearText) {
      cache.gearText = gear;
      if (gearBadge) gearBadge.textContent = gear;
    }

    const barPct = clamp((speedKmh / _HUD_MAX_SPEEDO_KMH) * 100, 0, 100);
    const barStr = `${barPct.toFixed(1)}%`;
    if (barStr !== cache.barWidth) {
      cache.barWidth = barStr;
      if (speedoBarFill) speedoBarFill.style.width = barStr;
    }

    // 4. Status Pills (DRIFT / BRAKE / LIGHTS)
    if (isDrifting !== cache.driftOn) {
      cache.driftOn = isDrifting;
      if (pillDrift) pillDrift.classList.toggle('drift-on', isDrifting);
    }

    if (isBraking !== cache.brakeOn) {
      cache.brakeOn = isBraking;
      if (pillBrake) pillBrake.classList.toggle('brake-on', isBraking);
    }

    const lightsOn = nightFactor > 0.35;
    if (lightsOn !== cache.lightsOn) {
      cache.lightsOn = lightsOn;
      if (pillLights) pillLights.classList.toggle('lights-on', lightsOn);
    }

    // 5. Drift Combo Banner
    const showDrift = currentDrift >= 5;
    if (showDrift !== cache.driftBannerVisible) {
      cache.driftBannerVisible = showDrift;
      if (driftBanner) driftBanner.classList.toggle('visible', showDrift);
    }
    if (showDrift) {
      const ptsStr = `+${Math.round(currentDrift)}`;
      if (ptsStr !== cache.driftPointsText) {
        cache.driftPointsText = ptsStr;
        if (driftLivePoints) driftLivePoints.textContent = ptsStr;
      }
      const subStr = `${driftMult}x 连续漂移加成`;
      if (subStr !== cache.driftSubText) {
        cache.driftSubText = subStr;
        if (driftComboSub) driftComboSub.textContent = subStr;
      }
    }

    // 6. Top-Right Stat Cards
    const coinsCollected = Number.isFinite(stats.coinsCollected) ? stats.coinsCollected : 0;
    const totalCoins = Number.isFinite(stats.totalCoins) ? stats.totalCoins : 0;
    const coinsStr = `${coinsCollected} / ${totalCoins}`;
    if (coinsStr !== cache.coinsText) {
      cache.coinsText = coinsStr;
      if (statCoins) statCoins.textContent = coinsStr;
    }

    const totalDriftStr = _hudFormatDriftScore(totalDrift);
    if (totalDriftStr !== cache.driftTotalText) {
      cache.driftTotalText = totalDriftStr;
      if (statDriftScore) statDriftScore.textContent = totalDriftStr;
    }

    const conesKnocked = Number.isFinite(stats.conesKnocked) ? stats.conesKnocked : 0;
    const conesStr = String(conesKnocked);
    if (conesStr !== cache.conesText) {
      cache.conesText = conesStr;
      if (statCones) statCones.textContent = conesStr;
    }

    // 7. Coordinates & Camera Label Sync
    const coordsStr = `${Math.round(carX)}, ${Math.round(carZ)}`;
    if (coordsStr !== cache.coordsText) {
      cache.coordsText = coordsStr;
      if (minimapCoords) minimapCoords.textContent = coordsStr;
    }

    if (cameraMode) {
      setCameraModeUI(cameraMode);
    }

    // 8. Real-Time Rotating 2D City Minimap
    const activeCoins = Array.isArray(minimapCoins)
      ? minimapCoins
      : Array.isArray(stats.minimapCoins)
        ? stats.minimapCoins
        : null;
    _renderMinimap(carX, carZ, heading, nightFactor, activeCoins);
  }

  // Initial crisp minimap frame at spawn pose so radar is populated immediately
  _renderMinimap(SPAWN_CONFIG.x, SPAWN_CONFIG.z, SPAWN_CONFIG.heading, 0, null);

  return {
    update,
    setNightModeUI,
    setCameraModeUI,
    setSoundMutedUI,
    showToast,
    getMinimapCanvas: () => minimapCanvas,
    getLastRenderHeading: () => lastMinimapHeading,
  };
}
