export function createAnimationController({
  env,
  mainIsland,
  cityWalls,
  lowerCity,
  sanctuary,
  waterSystem,
  satelliteIslands,
}) {
  const allFlags = [...(cityWalls.flags || [])];

  function smoothWindow(tMod, start, end) {
    if (tMod < start || tMod > end) return 0;
    const u = (tMod - start) / (end - start);
    return Math.sin(u * Math.PI);
  }

  /**
   * Pure deterministic evaluation at simulation time t (seconds).
   * Guarantees identical frame output regardless of fps (3 vs 60) or render speed.
   */
  function evaluateAtTime(t, camera) {
    const tMod = ((t % 60.0) + 60.0) % 60.0;

    // Non-overlapping occasional events (at most one noticeable event active at any tMod):
    // 1. Airship Port Crane cargo cycle: [4..12] and [32..39]
    const craneDrop = Math.max(
      smoothWindow(tMod, 4.0, 12.0),
      smoothWindow(tMod, 32.0, 39.0)
    );

    // 2. Sequential wind gust sweeping city banners: [13.5..20.5] and [45.5..51.0]
    const gustEnv = Math.max(
      smoothWindow(tMod, 13.5, 20.5),
      smoothWindow(tMod, 45.5, 51.0)
    );

    // 3. Bell Tower Island bell chime + startled flock: [23..29] and [39.5..45.0]
    const bellEnv = Math.max(
      smoothWindow(tMod, 23.0, 29.0),
      smoothWindow(tMod, 39.5, 45.0)
    );

    // Animate city banners with directional sequential wind wave propagation
    for (const f of allFlags) {
      const geo = f.mesh.geometry;
      const pos = geo.attributes.position;
      const base = f.mesh.userData.basePositions;
      const spatialDelay = (f.worldX * 0.03 + f.worldZ * 0.025);
      const localGust = Math.max(
        smoothWindow(tMod - spatialDelay * 0.6, 13.5, 20.5),
        smoothWindow(tMod - spatialDelay * 0.6, 45.5, 51.0)
      );

      // Uniformly lift/orient banner toward +X/+Z during wind gust
      f.mesh.rotation.y = Math.sin(t * 0.8 + f.phase) * 0.18 + localGust * 0.52;
      const amp = 0.14 + localGust * 0.24;
      const freq = 4.2 + localGust * 3.5;

      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const bz = base[i * 3 + 2];
        const tipWeight = Math.min(1, bx / 2.4);
        const wave = Math.sin(t * freq - bx * 2.4 + f.phase) * amp * tipWeight;
        const lift = localGust * 0.35 * tipWeight;
        pos.setXYZ(i, bx, by + lift, bz + wave);
      }
      pos.needsUpdate = true;
    }

    env.update(t, camera, bellEnv);
    mainIsland.update(t);
    lowerCity.update(t, gustEnv);
    sanctuary.update(t);
    waterSystem.update(t, camera);
    satelliteIslands.update(t, {
      bellSwing: bellEnv,
      craneDrop,
      windWave: gustEnv,
    });
  }

  return { evaluateAtTime };
}
