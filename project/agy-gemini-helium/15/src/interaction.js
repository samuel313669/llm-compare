// Block interaction: 3D DDA voxel raycast, highlight wireframe, break debris particles,
// optional subtle Web Audio feedback, block break/place, and hotbar selection.

function createInteraction({ THREE, scene, camera, world, physics, onHotbarChange, onBlockAction, onToast }) {
  const MAX_PARTICLES = 192;
  const PARTICLES_PER_BREAK = 16;
  const PARTICLE_GRAVITY = 22.0;

  let highlightEnabled = true;
  let currentTarget = null;
  let selectedIndex = 0;
  let disposed = false;

  // Reusable math temporaries for zero-allocation raycasts
  const rayDir = new THREE.Vector3();

  // --- Highlight wireframe + subtle dark tint box ---
  const highlightGroup = new THREE.Group();
  highlightGroup.name = 'blockHighlight';
  highlightGroup.visible = false;

  const tintGeo = new THREE.BoxGeometry(1.005, 1.005, 1.005);
  const tintMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const tintMesh = new THREE.Mesh(tintGeo, tintMat);
  tintMesh.renderOrder = 9;
  highlightGroup.add(tintMesh);

  const wireSourceGeo = new THREE.BoxGeometry(1.008, 1.008, 1.008);
  const wireEdgesGeo = new THREE.EdgesGeometry(wireSourceGeo);
  wireSourceGeo.dispose();

  const wireMat = new THREE.LineBasicMaterial({
    color: 0x111111,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const wireMesh = new THREE.LineSegments(wireEdgesGeo, wireMat);
  wireMesh.renderOrder = 10;
  highlightGroup.add(wireMesh);

  // Thin outer secondary edge so the outline reads crisply on bright & dark blocks alike
  const outerWireMat = new THREE.LineBasicMaterial({
    color: 0x111111,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const outerWireMesh = new THREE.LineSegments(wireEdgesGeo, outerWireMat);
  outerWireMesh.scale.setScalar(1.002);
  outerWireMesh.renderOrder = 10;
  highlightGroup.add(outerWireMesh);

  scene.add(highlightGroup);

  // --- Break debris particle burst pool ---
  const particleGroup = new THREE.Group();
  particleGroup.name = 'breakParticles';
  scene.add(particleGroup);

  const particleGeo = new THREE.BoxGeometry(1, 1, 1);
  const particleMaterials = new Map();
  const particles = [];

  function getParticleMaterial(hex) {
    const key = typeof hex === 'string' && hex ? hex : '#aaaaaa';
    let mat = particleMaterials.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: key });
      particleMaterials.set(key, mat);
    }
    return mat;
  }

  function spawnBreakParticles(x, y, z, blockId) {
    if (disposed) return;
    const def = BLOCK_DEFS[blockId];
    const palette = def && def.particleColors && def.particleColors.length > 0
      ? def.particleColors
      : ['#aaaaaa'];
    const cx = x + 0.5;
    const cy = y + 0.5;
    const cz = z + 0.5;

    for (let i = 0; i < PARTICLES_PER_BREAK; i++) {
      const hex = palette[Math.floor(Math.random() * palette.length)];
      const mat = getParticleMaterial(hex);

      let entry;
      if (particles.length >= MAX_PARTICLES) {
        entry = particles.shift();
        entry.mesh.material = mat;
        particleGroup.remove(entry.mesh);
      } else {
        entry = {
          mesh: new THREE.Mesh(particleGeo, mat),
          vx: 0,
          vy: 0,
          vz: 0,
          rx: 0,
          ry: 0,
          rz: 0,
          age: 0,
          maxLife: 0.6,
          baseScale: 0.11,
        };
      }

      const px = x + 0.15 + Math.random() * 0.7;
      const py = y + 0.15 + Math.random() * 0.7;
      const pz = z + 0.15 + Math.random() * 0.7;

      const ox = px - cx;
      const oz = pz - cz;
      const horizLen = Math.hypot(ox, oz) || 1;
      const spread = 1.0 + Math.random() * 2.1;

      entry.vx = (ox / horizLen) * spread * 0.75 + (Math.random() - 0.5) * 2.0;
      entry.vy = 1.8 + Math.random() * 2.4 + (py - cy) * 1.1;
      entry.vz = (oz / horizLen) * spread * 0.75 + (Math.random() - 0.5) * 2.0;
      entry.rx = (Math.random() - 0.5) * 12;
      entry.ry = (Math.random() - 0.5) * 12;
      entry.rz = (Math.random() - 0.5) * 12;
      entry.age = 0;
      entry.maxLife = 0.45 + Math.random() * 0.30;
      entry.baseScale = 0.09 + Math.random() * 0.05;

      entry.mesh.position.set(px, py, pz);
      entry.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      entry.mesh.scale.setScalar(entry.baseScale);

      particleGroup.add(entry.mesh);
      particles.push(entry);
    }
  }

  function updateParticles(clampedDt) {
    if (clampedDt <= 0 || particles.length === 0) return;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += clampedDt;
      if (p.age >= p.maxLife) {
        particleGroup.remove(p.mesh);
        particles.splice(i, 1);
        continue;
      }

      p.vy -= PARTICLE_GRAVITY * clampedDt;

      const nx = p.mesh.position.x + p.vx * clampedDt;
      let ny = p.mesh.position.y + p.vy * clampedDt;
      const nz = p.mesh.position.z + p.vz * clampedDt;

      const lifeFrac = p.age / p.maxLife;
      const scale = lifeFrac > 0.65
        ? p.baseScale * Math.max(0, (1 - lifeFrac) / 0.35)
        : p.baseScale;
      const half = scale * 0.5;

      const bx = Math.floor(nx);
      const by = Math.floor(ny - half);
      const bz = Math.floor(nz);

      if (p.vy < 0 && world.inBounds(bx, by, bz) && isSolidBlock(world.getBlock(bx, by, bz))) {
        ny = by + 1 + half;
        p.vy = -p.vy * 0.32;
        if (Math.abs(p.vy) < 0.35) p.vy = 0;
        p.vx *= 0.65;
        p.vz *= 0.65;
        p.rx *= 0.6;
        p.ry *= 0.6;
        p.rz *= 0.6;
      } else if (ny - half < 0) {
        ny = half;
        p.vy = -p.vy * 0.3;
        if (Math.abs(p.vy) < 0.35) p.vy = 0;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }

      p.mesh.position.set(nx, ny, nz);
      p.mesh.rotation.x += p.rx * clampedDt;
      p.mesh.rotation.y += p.ry * clampedDt;
      p.mesh.rotation.z += p.rz * clampedDt;
      p.mesh.scale.setScalar(scale);
    }
  }

  function clearParticles() {
    for (let i = 0; i < particles.length; i++) {
      particleGroup.remove(particles[i].mesh);
    }
    particles.length = 0;
  }

  // --- Subtle procedural Web Audio feedback (silent/error-free in headless envs) ---
  let audioCtx = null;
  let audioUnavailable = false;
  let noiseBuffer = null;

  function getAudioContext() {
    if (disposed || audioUnavailable) return null;
    try {
      if (!audioCtx) {
        const Ctx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
        if (!Ctx) {
          audioUnavailable = true;
          return null;
        }
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        const res = audioCtx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
      return audioCtx;
    } catch (_) {
      audioUnavailable = true;
      return null;
    }
  }

  function playBreakSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const duration = 0.085;

      // Crisp filtered noise pop
      if (!noiseBuffer) {
        const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.1));
        noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < sampleCount; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900 + Math.random() * 260, now);
      filter.Q.setValueAtTime(1.1, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.085, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + duration);

      // Soft low pop underneath
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.065);
      oscGain.gain.setValueAtTime(0.065, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch (_) {
      // Ignore audio failures silently in restricted/headless environments
    }
  }

  function playPlaceSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(215 + Math.random() * 30, now);
      osc.frequency.exponentialRampToValueAtTime(118, now + 0.058);

      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } catch (_) {
      // Ignore audio failures silently in restricted/headless environments
    }
  }

  // --- 3D DDA Voxel Raycast (Amanatides & Woo) ---
  function raycast(maxDist = MAX_REACH) {
    if (!Number.isFinite(maxDist) || maxDist <= 0) return null;

    const ox = camera.position.x;
    const oy = camera.position.y;
    const oz = camera.position.z;

    camera.getWorldDirection(rayDir);
    const lenSq = rayDir.lengthSq();
    if (!Number.isFinite(lenSq) || lenSq <= 0) return null;
    if (Math.abs(lenSq - 1) > 1e-6) {
      rayDir.multiplyScalar(1 / Math.sqrt(lenSq));
    }

    const dx = rayDir.x;
    const dy = rayDir.y;
    const dz = rayDir.z;

    let vx = Math.floor(ox);
    let vy = Math.floor(oy);
    let vz = Math.floor(oz);

    const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
    const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
    const stepZ = dz > 0 ? 1 : dz < 0 ? -1 : 0;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

    let tMaxX = dx > 0 ? (vx + 1 - ox) / dx : dx < 0 ? (ox - vx) / -dx : Infinity;
    let tMaxY = dy > 0 ? (vy + 1 - oy) / dy : dy < 0 ? (oy - vy) / -dy : Infinity;
    let tMaxZ = dz > 0 ? (vz + 1 - oz) / dz : dz < 0 ? (oz - vz) / -dz : Infinity;

    let enteredBounds = world.inBounds(vx, vy, vz);
    let nx = 0;
    let ny = 0;
    let nz = 0;
    let t = 0;

    const maxSteps = Math.ceil(maxDist * 3) + 16;

    // Step first so the camera's starting voxel is always skipped
    for (let step = 0; step < maxSteps; step++) {
      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          t = tMaxX;
          if (t > maxDist) break;
          vx += stepX;
          tMaxX += tDeltaX;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else {
          t = tMaxZ;
          if (t > maxDist) break;
          vz += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      } else if (tMaxY < tMaxZ) {
        t = tMaxY;
        if (t > maxDist) break;
        vy += stepY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        t = tMaxZ;
        if (t > maxDist) break;
        vz += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }

      if (world.inBounds(vx, vy, vz)) {
        enteredBounds = true;
        const id = world.getBlock(vx, vy, vz);
        if (isTargetableBlock(id)) {
          return {
            x: vx,
            y: vy,
            z: vz,
            nx,
            ny,
            nz,
            blockId: id,
            distance: t,
          };
        }
      } else if (enteredBounds) {
        // World bounds form a convex AABB; once exited, a straight ray cannot re-enter
        break;
      }
    }

    return null;
  }

  function updateHighlightVisual() {
    if (highlightEnabled && currentTarget) {
      highlightGroup.position.set(
        currentTarget.x + 0.5,
        currentTarget.y + 0.5,
        currentTarget.z + 0.5
      );
      highlightGroup.visible = true;
    } else {
      highlightGroup.visible = false;
    }
  }

  function refreshHighlight() {
    currentTarget = raycast(MAX_REACH);
    updateHighlightVisual();
    return currentTarget;
  }

  // --- Break & Place ---
  function breakBlock() {
    const hit = raycast(MAX_REACH);
    currentTarget = hit;
    if (!hit) {
      updateHighlightVisual();
      return { ok: false, reason: 'no-target' };
    }

    const def = BLOCK_DEFS[hit.blockId];
    if (hit.y <= 0 || !def || !def.breakable) {
      if (typeof onToast === 'function') onToast('无法破坏基岩底层');
      updateHighlightVisual();
      return { ok: false, reason: 'unbreakable' };
    }

    world.setBlock(hit.x, hit.y, hit.z, BLOCK.AIR);
    if (typeof world.rebuildDirtyChunks === 'function') {
      world.rebuildDirtyChunks();
    }
    spawnBreakParticles(hit.x, hit.y, hit.z, hit.blockId);
    playBreakSound();
    if (typeof onBlockAction === 'function') {
      onBlockAction('break', hit.blockId, hit.x, hit.y, hit.z);
    }
    refreshHighlight();
    return { ok: true, x: hit.x, y: hit.y, z: hit.z, blockId: hit.blockId };
  }

  function placeBlock(explicitBlockId) {
    const hit = raycast(MAX_REACH);
    currentTarget = hit;
    if (!hit) {
      updateHighlightVisual();
      return { ok: false, reason: 'no-target' };
    }

    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;

    if (!world.inBounds(tx, ty, tz)) {
      updateHighlightVisual();
      return { ok: false, reason: 'out-of-bounds' };
    }

    const existing = world.getBlock(tx, ty, tz);
    if (existing !== BLOCK.AIR && existing !== BLOCK.WATER) {
      updateHighlightVisual();
      return { ok: false, reason: 'occupied' };
    }

    if (physics && typeof physics.intersectsBlock === 'function' && physics.intersectsBlock(tx, ty, tz)) {
      updateHighlightVisual();
      return { ok: false, reason: 'blocked-by-player' };
    }

    const blockId = typeof explicitBlockId === 'number' ? explicitBlockId : getSelectedBlock();
    world.setBlock(tx, ty, tz, blockId);
    if (typeof world.rebuildDirtyChunks === 'function') {
      world.rebuildDirtyChunks();
    }
    playPlaceSound();
    if (typeof onBlockAction === 'function') {
      onBlockAction('place', blockId, tx, ty, tz);
    }
    refreshHighlight();
    return { ok: true, x: tx, y: ty, z: tz, blockId };
  }

  // --- Hotbar selection ---
  function selectSlot(idx) {
    const len = HOTBAR_BLOCKS.length;
    if (len === 0 || typeof idx !== 'number' || !Number.isFinite(idx)) {
      return selectedIndex;
    }
    const next = Math.max(0, Math.min(len - 1, Math.floor(idx)));
    selectedIndex = next;
    if (typeof onHotbarChange === 'function') {
      onHotbarChange(selectedIndex, HOTBAR_BLOCKS[selectedIndex]);
    }
    return selectedIndex;
  }

  function cycleSlot(delta) {
    const len = HOTBAR_BLOCKS.length;
    if (len === 0 || typeof delta !== 'number' || !Number.isFinite(delta)) {
      return selectedIndex;
    }
    const next = ((selectedIndex + Math.trunc(delta)) % len + len) % len;
    selectedIndex = next;
    if (typeof onHotbarChange === 'function') {
      onHotbarChange(selectedIndex, HOTBAR_BLOCKS[selectedIndex]);
    }
    return selectedIndex;
  }

  function getSelectedIndex() {
    return selectedIndex;
  }

  function getSelectedBlock() {
    return HOTBAR_BLOCKS[selectedIndex];
  }

  function handleKeyDown(e) {
    if (!e || typeof e.code !== 'string') return false;
    if (e.code === 'Digit0') {
      selectSlot(9);
      return true;
    }
    if (e.code.length === 6 && e.code.startsWith('Digit')) {
      const n = e.code.charCodeAt(5) - 48; // '1'..'9'
      if (n >= 1 && n <= 9) {
        selectSlot(n - 1);
        return true;
      }
    }
    return false;
  }

  function handleWheel(e) {
    if (!e || !e.deltaY) return false;
    cycleSlot(e.deltaY > 0 ? 1 : -1);
    return true;
  }

  function handleMouseDown(e) {
    if (!e) return null;
    if (e.button === 0) return breakBlock();
    if (e.button === 2) return placeBlock();
    return null;
  }

  // --- Frame update & lifecycle ---
  function update(dt) {
    const clampedDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
    refreshHighlight();
    updateParticles(clampedDt);
  }

  function getTarget() {
    return currentTarget ? {
      x: currentTarget.x,
      y: currentTarget.y,
      z: currentTarget.z,
      nx: currentTarget.nx,
      ny: currentTarget.ny,
      nz: currentTarget.nz,
      blockId: currentTarget.blockId,
      distance: currentTarget.distance,
    } : null;
  }

  function setHighlightEnabled(enabled) {
    highlightEnabled = Boolean(enabled);
    updateHighlightVisual();
  }

  function getParticleCount() {
    return particles.length;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    clearParticles();
    scene.remove(highlightGroup);
    scene.remove(particleGroup);

    tintGeo.dispose();
    tintMat.dispose();
    wireEdgesGeo.dispose();
    wireMat.dispose();
    outerWireMat.dispose();

    particleGeo.dispose();
    for (const mat of particleMaterials.values()) {
      mat.dispose();
    }
    particleMaterials.clear();

    if (audioCtx) {
      try {
        const res = audioCtx.close();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {
        // Ignore close failures
      }
      audioCtx = null;
    }
    noiseBuffer = null;
  }

  return {
    raycast,
    update,
    breakBlock,
    placeBlock,
    getTarget,
    getParticleCount,
    setHighlightEnabled,
    clearParticles,
    selectSlot,
    cycleSlot,
    getSelectedIndex,
    getSelectedBlock,
    handleKeyDown,
    handleWheel,
    handleMouseDown,
    dispose,
  };
}
