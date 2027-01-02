/**
 * 相机控制器、平滑飞跃聚焦、持续轨道追踪与 Raycaster 拾取模块。
 * 注意：不依赖顶层模块导入或默认导出，由 build.py 拼接至单文件脚本。
 */

const CTRL_CLICK_THRESHOLD_PX = 6;
const CTRL_DRAG_CANCEL_PX = 3;
const CTRL_FOCUS_DURATION = 1.15;
const CTRL_OVERVIEW_DURATION = 1.05;
const CTRL_SUN_OFFSET_AZIMUTH_DEG = 24;
const CTRL_SUN_DEFAULT_AZIMUTH_DEG = 28;
const CTRL_HOVER_THROTTLE_MS = 16;
const CTRL_MIN_FOCUS_DISTANCE_FLOOR = 1.2;
const CTRL_TRANSITION_MIN_DIST_FLOOR = 0.5;

function ctrlDegToRad(deg) {
  return (deg * Math.PI) / 180;
}

function ctrlEaseOutCubic(t) {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - Math.pow(1 - clamped, 3);
}

function ctrlResolveBodyId(object) {
  let node = object;
  while (node) {
    if (node.userData && typeof node.userData.bodyId === 'string') {
      return node.userData.bodyId;
    }
    node = node.parent;
  }
  return null;
}

function ctrlComputeFocusOffset(bodyId, bodyMeta, planetPos, radius, outVec) {
  const visual = (bodyMeta && bodyMeta.visual) || {};
  const distMultiplier =
    typeof visual.focusDistanceMultiplier === 'number' &&
    visual.focusDistanceMultiplier > 0
      ? visual.focusDistanceMultiplier
      : 4.4;
  const elevDeg =
    typeof visual.focusElevationDeg === 'number'
      ? visual.focusElevationDeg
      : 20;

  const dist = Math.max(0.5, radius) * distMultiplier;
  const elevRad = ctrlDegToRad(elevDeg);
  const cosElev = Math.cos(elevRad);
  const sinElev = Math.sin(elevRad);

  let dirX = 0;
  let dirZ = 1;

  if (bodyId === 'sun') {
    const defaultAz = ctrlDegToRad(CTRL_SUN_DEFAULT_AZIMUTH_DEG);
    dirX = Math.sin(defaultAz);
    dirZ = Math.cos(defaultAz);
  } else {
    const toSunX = -planetPos.x;
    const toSunZ = -planetPos.z;
    const horizLen = Math.hypot(toSunX, toSunZ);
    if (horizLen > 1e-4) {
      const nx = toSunX / horizLen;
      const nz = toSunZ / horizLen;
      const az = ctrlDegToRad(CTRL_SUN_OFFSET_AZIMUTH_DEG);
      const cosA = Math.cos(az);
      const sinA = Math.sin(az);
      // 绕 Y 轴旋转约 38°，兼顾受光面与明暗晨昏线层次
      dirX = nx * cosA + nz * sinA;
      dirZ = -nx * sinA + nz * cosA;
    } else {
      const fallbackAz = ctrlDegToRad(CTRL_SUN_DEFAULT_AZIMUTH_DEG);
      dirX = Math.sin(fallbackAz);
      dirZ = Math.cos(fallbackAz);
    }
  }

  outVec.set(dirX * cosElev * dist, sinElev * dist, dirZ * cosElev * dist);
  return outVec;
}

export function createCameraController(THREE, OrbitControlsCtor, options = {}) {
  const {
    camera,
    domElement,
    containerElement = null,
    config = {},
    solarSystem,
    onSelectBody = null,
    onHoverBody = null,
    onFirstInteract = null,
  } = options;

  if (!camera || !domElement || !OrbitControlsCtor) {
    throw new Error('createCameraController requires camera, domElement, and OrbitControlsCtor');
  }

  const overviewPos = (config.overviewCamera && config.overviewCamera.position) || {
    x: 0,
    y: 58,
    z: 122,
  };
  const overviewTarget = (config.overviewCamera && config.overviewCamera.target) || {
    x: 0,
    y: 0,
    z: 0,
  };
  const controlsCfg = config.controls || {};
  const baseMinDistance =
    typeof controlsCfg.minDistance === 'number' ? controlsCfg.minDistance : 2.2;
  const baseMaxDistance =
    typeof controlsCfg.maxDistance === 'number' ? controlsCfg.maxDistance : 280;
  const dampingFactor =
    typeof controlsCfg.dampingFactor === 'number' ? controlsCfg.dampingFactor : 0.065;

  camera.position.set(overviewPos.x, overviewPos.y, overviewPos.z);

  const controls = new OrbitControlsCtor(camera, domElement);
  controls.enableDamping = true;
  controls.dampingFactor = dampingFactor;
  controls.minDistance = baseMinDistance;
  controls.maxDistance = baseMaxDistance;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.target.set(overviewTarget.x, overviewTarget.y, overviewTarget.z);
  controls.update();

  // Raycaster 与复用向量（避免每帧分配）
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const tempCurPos = new THREE.Vector3();
  const tempDelta = new THREE.Vector3();
  const tempDesiredCamPos = new THREE.Vector3();
  const prevBodyPos = new THREE.Vector3();

  // 过渡动画状态
  const startCamPos = new THREE.Vector3();
  const startTarget = new THREE.Vector3();
  const targetOffset = new THREE.Vector3();
  const endCamPos = new THREE.Vector3();
  const endTarget = new THREE.Vector3();

  let transitionActive = false;
  let transitionMode = null; // 'focus' | 'overview' | null
  let transitionElapsed = 0;
  let transitionDuration = CTRL_FOCUS_DURATION;

  let focusedBodyId = null;
  let focusMinDistance = baseMinDistance;
  let hasPrevBodyPos = false;

  let hoveredBodyId = null;
  let lastHighlightedId = null;
  let lastHoverCheckMs = 0;
  let hasInteracted = false;

  // 指针交互与点击/拖拽判定
  const activePointers = new Map();
  let isPrimaryDown = false;
  let isOtherButtonDown = false;
  let primaryPointerId = null;
  let downX = 0;
  let downY = 0;
  let didDrag = false;
  let didCancelOnDrag = false;
  let isDisposed = false;

  function setContainerClass(className, enabled) {
    if (!containerElement || !containerElement.classList) return;
    containerElement.classList.toggle(className, Boolean(enabled));
  }

  function fireFirstInteract() {
    if (hasInteracted) return;
    hasInteracted = true;
    if (typeof onFirstInteract === 'function') {
      onFirstInteract();
    }
  }

  function syncOrbitHighlight() {
    if (!solarSystem || typeof solarSystem.setHighlightedBody !== 'function') return;
    const nextHighlight = focusedBodyId || hoveredBodyId || null;
    if (nextHighlight !== lastHighlightedId) {
      lastHighlightedId = nextHighlight;
      solarSystem.setHighlightedBody(nextHighlight);
    }
  }

  function setHoveredBody(bodyId, clientX, clientY, forceEmitPos = false) {
    const nextId = bodyId || null;
    const changed = nextId !== hoveredBodyId;

    if (changed) {
      hoveredBodyId = nextId;
      syncOrbitHighlight();
    }

    const showHoverCursor =
      hoveredBodyId !== null && !isPrimaryDown && !isOtherButtonDown && activePointers.size === 0;
    setContainerClass('is-hovering-body', showHoverCursor);

    if ((changed || (forceEmitPos && nextId !== null)) && typeof onHoverBody === 'function') {
      onHoverBody(hoveredBodyId, clientX, clientY);
    }
  }

  function pickBodyAt(clientX, clientY) {
    const pickables = solarSystem && solarSystem.pickableMeshes;
    if (!pickables || pickables.length === 0) return null;

    const rect = domElement.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;

    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    for (let i = 0; i < hits.length; i += 1) {
      const hitBodyId = ctrlResolveBodyId(hits[i].object);
      if (hitBodyId) return hitBodyId;
    }
    return null;
  }

  function finishTransition() {
    transitionActive = false;
    transitionMode = null;
    controls.enableDamping = true;
    controls.minDistance = focusedBodyId ? focusMinDistance : baseMinDistance;
  }

  function cancelTransition() {
    if (!transitionActive) return;
    finishTransition();
  }

  function focusBody(bodyId, bodyMeta = null) {
    if (!solarSystem || typeof solarSystem.getBodyWorldPosition !== 'function') {
      return false;
    }
    const curPos = solarSystem.getBodyWorldPosition(bodyId, tempCurPos);
    if (!curPos) return false;

    const fallbackEntry = solarSystem.entries && solarSystem.entries.get(bodyId);
    const resolvedMeta = bodyMeta || (fallbackEntry && fallbackEntry.body) || null;
    const radius =
      typeof solarSystem.getBodyRadius === 'function'
        ? solarSystem.getBodyRadius(bodyId)
        : 1;

    focusedBodyId = bodyId;
    focusMinDistance = Math.max(CTRL_MIN_FOCUS_DISTANCE_FLOOR, radius * 1.45);
    prevBodyPos.copy(curPos);
    hasPrevBodyPos = true;

    ctrlComputeFocusOffset(bodyId, resolvedMeta, curPos, radius, targetOffset);

    startCamPos.copy(camera.position);
    startTarget.copy(controls.target);
    endTarget.copy(curPos);
    endCamPos.copy(curPos).add(targetOffset);

    transitionActive = true;
    transitionMode = 'focus';
    transitionElapsed = 0;
    transitionDuration = CTRL_FOCUS_DURATION;

    // 飞跃过程中暂时关闭阻尼并避免跨星体聚焦时因 minDistance 突增产生首帧跳变
    controls.enableDamping = false;
    controls.enablePan = false;
    controls.minDistance = Math.min(
      focusMinDistance,
      Math.max(CTRL_TRANSITION_MIN_DIST_FLOOR, camera.position.distanceTo(controls.target))
    );

    syncOrbitHighlight();
    return true;
  }

  function resetOverview() {
    focusedBodyId = null;
    hasPrevBodyPos = false;
    focusMinDistance = baseMinDistance;

    startCamPos.copy(camera.position);
    startTarget.copy(controls.target);
    endCamPos.set(overviewPos.x, overviewPos.y, overviewPos.z);
    endTarget.set(overviewTarget.x, overviewTarget.y, overviewTarget.z);

    transitionActive = true;
    transitionMode = 'overview';
    transitionElapsed = 0;
    transitionDuration = CTRL_OVERVIEW_DURATION;

    controls.enableDamping = false;
    controls.enablePan = true;
    controls.minDistance = Math.min(
      baseMinDistance,
      Math.max(CTRL_TRANSITION_MIN_DIST_FLOOR, camera.position.distanceTo(controls.target))
    );

    syncOrbitHighlight();
  }

  function update(dt = 0) {
    if (isDisposed) return;

    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);

    if (focusedBodyId && solarSystem && typeof solarSystem.getBodyWorldPosition === 'function') {
      const curPos = solarSystem.getBodyWorldPosition(focusedBodyId, tempCurPos);
      if (curPos) {
        if (hasPrevBodyPos) {
          tempDelta.subVectors(curPos, prevBodyPos);
        } else {
          tempDelta.set(0, 0, 0);
        }

        if (transitionActive && transitionMode === 'focus') {
          transitionElapsed += safeDt;
          const rawT = transitionDuration > 0 ? Math.min(1, transitionElapsed / transitionDuration) : 1;
          const eased = ctrlEaseOutCubic(rawT);

          // 每帧根据天体实时世界坐标重算目标点，保证高速公转时也能精准落位
          tempDesiredCamPos.copy(curPos).add(targetOffset);

          if (rawT >= 1) {
            controls.target.copy(curPos);
            camera.position.copy(tempDesiredCamPos);
            finishTransition();
          } else {
            controls.target.lerpVectors(startTarget, curPos, eased);
            camera.position.lerpVectors(startCamPos, tempDesiredCamPos, eased);
            const curDist = camera.position.distanceTo(controls.target);
            controls.minDistance = Math.min(
              focusMinDistance,
              Math.max(CTRL_TRANSITION_MIN_DIST_FLOOR, curDist)
            );
          }
        } else {
          // 已到位（或用户主动拖动中断过渡）：同步叠加天体本帧位移，实现无缝伴飞
          camera.position.add(tempDelta);
          controls.target.add(tempDelta);
        }

        prevBodyPos.copy(curPos);
        hasPrevBodyPos = true;
      }
    } else if (transitionActive && transitionMode === 'overview') {
      transitionElapsed += safeDt;
      const rawT = transitionDuration > 0 ? Math.min(1, transitionElapsed / transitionDuration) : 1;
      const eased = ctrlEaseOutCubic(rawT);

      if (rawT >= 1) {
        camera.position.copy(endCamPos);
        controls.target.copy(endTarget);
        finishTransition();
      } else {
        camera.position.lerpVectors(startCamPos, endCamPos, eased);
        controls.target.lerpVectors(startTarget, endTarget, eased);
        const curDist = camera.position.distanceTo(controls.target);
        controls.minDistance = Math.min(
          baseMinDistance,
          Math.max(CTRL_TRANSITION_MIN_DIST_FLOOR, curDist)
        );
      }
    }

    // 保留 OrbitControls 每帧更新（阻尼、视角限位与朝向）
    controls.update();
  }

  function handlePointerDown(event) {
    activePointers.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      button: event.button,
    });

    if (activePointers.size >= 2) {
      didDrag = true;
      cancelTransition();
      fireFirstInteract();
      setHoveredBody(null, event.clientX, event.clientY);
      setContainerClass('is-grabbing', true);
      return;
    }

    if (event.button === 0) {
      isPrimaryDown = true;
      primaryPointerId = event.pointerId;
      downX = event.clientX;
      downY = event.clientY;
      didDrag = false;
      didCancelOnDrag = false;
    } else {
      isOtherButtonDown = true;
      cancelTransition();
      fireFirstInteract();
      setHoveredBody(null, event.clientX, event.clientY);
      setContainerClass('is-grabbing', true);
    }
  }

  function handlePointerMove(event) {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
        button: event.button,
      });
    }

    if (isPrimaryDown && event.pointerId === primaryPointerId) {
      const travel = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (travel >= CTRL_DRAG_CANCEL_PX && !didCancelOnDrag) {
        didCancelOnDrag = true;
        cancelTransition();
        fireFirstInteract();
        setHoveredBody(null, event.clientX, event.clientY);
        setContainerClass('is-grabbing', true);
      }
      if (travel >= CTRL_CLICK_THRESHOLD_PX) {
        didDrag = true;
      }
      return;
    }

    if (isOtherButtonDown || activePointers.size > 0) {
      return;
    }

    if (event.pointerType === 'touch') {
      return;
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastHoverCheckMs < CTRL_HOVER_THROTTLE_MS) {
      return;
    }
    lastHoverCheckMs = now;

    const hitId = pickBodyAt(event.clientX, event.clientY);
    setHoveredBody(hitId, event.clientX, event.clientY, true);
  }

  function handlePointerUp(event) {
    const wasPrimary = isPrimaryDown && event.pointerId === primaryPointerId;
    const travel = wasPrimary ? Math.hypot(event.clientX - downX, event.clientY - downY) : Infinity;
    const isClick =
      wasPrimary &&
      event.button === 0 &&
      !didDrag &&
      activePointers.size <= 1 &&
      travel < CTRL_CLICK_THRESHOLD_PX &&
      event.target === domElement;

    activePointers.delete(event.pointerId);

    if (wasPrimary) {
      isPrimaryDown = false;
      primaryPointerId = null;
      didDrag = false;
      didCancelOnDrag = false;
    }

    if (activePointers.size === 0) {
      isOtherButtonDown = false;
      setContainerClass('is-grabbing', false);
      if (hoveredBodyId !== null) {
        setContainerClass('is-hovering-body', true);
      }
    }

    if (isClick) {
      fireFirstInteract();
      const hitId = pickBodyAt(event.clientX, event.clientY);
      if (hitId && typeof onSelectBody === 'function') {
        onSelectBody(hitId);
      }
    }
  }

  function resetPointerState(event) {
    activePointers.clear();
    isPrimaryDown = false;
    isOtherButtonDown = false;
    primaryPointerId = null;
    didDrag = false;
    didCancelOnDrag = false;
    setContainerClass('is-grabbing', false);
    const clientX = event && typeof event.clientX === 'number' ? event.clientX : 0;
    const clientY = event && typeof event.clientY === 'number' ? event.clientY : 0;
    setHoveredBody(null, clientX, clientY);
  }

  function handlePointerLeave(event) {
    if (!isPrimaryDown && !isOtherButtonDown && activePointers.size === 0) {
      setHoveredBody(null, event.clientX, event.clientY);
    }
  }

  function handleWheel() {
    cancelTransition();
    fireFirstInteract();
  }

  domElement.addEventListener('pointerdown', handlePointerDown);
  domElement.addEventListener('pointermove', handlePointerMove);
  domElement.addEventListener('pointerleave', handlePointerLeave);
  domElement.addEventListener('wheel', handleWheel, { passive: true });
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', resetPointerState);
  window.addEventListener('blur', resetPointerState);

  function dispose() {
    if (isDisposed) return;
    isDisposed = true;

    domElement.removeEventListener('pointerdown', handlePointerDown);
    domElement.removeEventListener('pointermove', handlePointerMove);
    domElement.removeEventListener('pointerleave', handlePointerLeave);
    domElement.removeEventListener('wheel', handleWheel);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', resetPointerState);
    window.removeEventListener('blur', resetPointerState);

    activePointers.clear();
    setContainerClass('is-grabbing', false);
    setContainerClass('is-hovering-body', false);
    controls.dispose();
  }

  return {
    controls,
    update,
    focusBody,
    resetOverview,
    getFocusedBodyId: () => focusedBodyId,
    getHoveredBodyId: () => hoveredBodyId,
    isTransitioning: () => transitionActive,
    cancelTransition,
    dispose,
  };
}
