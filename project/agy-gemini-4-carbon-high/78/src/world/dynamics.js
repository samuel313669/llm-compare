import * as THREE from 'three';
import { WORLD, SATELLITE_MAP } from './constants.js';
import { clamp, lerp, smoothstep, mulberry32 } from '../utils/math.js';
import { composeMatrix } from '../utils/geometry.js';

export const MASTER_CYCLE_SECONDS = 54.0;

export function createDynamicsSystem(
  scene,
  materials,
  sharedUniforms,
  flagAnchors,
  envRefs,
  rockRefs,
  lowerCityRefs,
  sanctuaryRefs,
  satRefs,
  waterRefs
) {
  const group = new THREE.Group();
  group.name = 'dynamics';
  const rng = mulberry32(1402);

  // 1. Build All City Banner Flags with Custom Wind + Travelling Gust Shader
  // Add a couple extra flags at Airship Port & Bell Tower Gatehouse
  const airIsl = SATELLITE_MAP.airship;
  flagAnchors.push({
    x: airIsl.center.x + airIsl.ux * 7.5 + Math.cos(airIsl.theta) * 8.5,
    y: airIsl.yTop + 26.2,
    z: airIsl.center.z + airIsl.uz * 7.5 + Math.sin(airIsl.theta) * 8.5,
    width: 3.4,
    height: 1.4,
    color: 0xc84638,
  });

  const flagGeo = new THREE.PlaneGeometry(1, 1, 10, 3);
  // Shift plane so X goes from 0 (pole attachment) to +1 (free fluttering tip)
  flagGeo.translate(0.5, 0, 0);

  const flagShaderMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uGustActive: { value: 0 },
      uGustFront: { value: -400 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 instanceColorAttr;
      attribute float aPhase;
      uniform float uTime;
      uniform float uGustActive;
      uniform float uGustFront;
      varying vec3 vColor;
      varying float vShade;

      void main() {
        vColor = instanceColorAttr;
        vec3 pos = position; // pos.x in [0, 1] along flag length

        // Extract world anchor position from instanceMatrix column 3
        vec3 worldOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        float proj = worldOrigin.x * 0.82 - worldOrigin.z * 0.57;
        float distToFront = proj - uGustFront;
        // Travelling gust envelope passing across the city sequentially
        float localGust = uGustActive * smoothstep(-95.0, -15.0, distToFront) * (1.0 - smoothstep(35.0, 125.0, distToFront));

        float freq = mix(4.2, 8.5, localGust);
        float amp = mix(0.14, 0.34, localGust) * pos.x;
        float wave = sin(pos.x * 5.2 - uTime * freq + aPhase) * amp;
        pos.z += wave;
        // Lift banner upward during wind gust, slight droop at rest
        pos.y += mix(-0.14, 0.28, localGust) * pos.x * pos.x + cos(pos.x * 3.5 - uTime * freq * 0.8 + aPhase) * 0.05 * pos.x;

        vShade = 0.82 + 0.24 * sin(pos.x * 5.2 - uTime * freq + aPhase);
        vec4 wp = instanceMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vShade;
      void main() {
        gl_FragColor = vec4(vColor * vShade, 1.0);
      }
    `,
  });

  const flagCount = flagAnchors.length;
  const flagsMesh = new THREE.InstancedMesh(flagGeo, flagShaderMat, flagCount);
  const flagColors = new Float32Array(flagCount * 3);
  const flagPhases = new Float32Array(flagCount);
  const flagMeta = [];
  const tmpColor = new THREE.Color();

  flagAnchors.forEach((fa, i) => {
    tmpColor.setHex(fa.color || 0xc84638);
    flagColors[i * 3] = tmpColor.r;
    flagColors[i * 3 + 1] = tmpColor.g;
    flagColors[i * 3 + 2] = tmpColor.b;
    const baseYaw = (rng() - 0.5) * 0.75 + 0.35;
    const phase = rng() * Math.PI * 2;
    flagPhases[i] = phase;
    flagMeta.push({ ...fa, baseYaw, phase });
    flagsMesh.setMatrixAt(i, composeMatrix(fa.x, fa.y, fa.z, 0, baseYaw, 0, fa.width, fa.height, 1));
  });
  flagGeo.setAttribute('instanceColorAttr', new THREE.InstancedBufferAttribute(flagColors, 3));
  flagGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(flagPhases, 1));
  flagsMesh.instanceMatrix.needsUpdate = true;
  flagsMesh.frustumCulled = false;
  group.add(flagsMesh);

  // 2. Circling Bird Flocks around Cathedral, Lower Bell Tower & Bell Tower Island (14.1 & 14.2)
  // Simple V-wing bird geometry
  const birdPositions = new Float32Array([
    // Left wing
    0, 0, 0.45,  0, 0, -0.35,  -0.95, 0.18, -0.15,
    // Right wing
    0, 0, 0.45,  0.95, 0.18, -0.15,  0, 0, -0.35,
  ]);
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.BufferAttribute(birdPositions, 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshLambertMaterial({
    color: 0xf7f2e8,
    emissive: 0x5c5346,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const birdSpecs = [];
  // Flock A: 16 birds circling Grand Cathedral Domes & Spire
  for (let i = 0; i < 16; i++) {
    birdSpecs.push({
      flock: 'cathedral',
      cx: 0,
      cy: lerp(68, 96, rng()),
      cz: WORLD.CATHEDRAL_CENTER.z,
      radius: lerp(18, 32, rng()),
      speed: lerp(0.32, 0.52, rng()) * (i % 2 === 0 ? 1 : -1),
      phase: rng() * Math.PI * 2,
      flapPhase: rng() * Math.PI * 2,
      scale: lerp(0.85, 1.2, rng()),
    });
  }
  // Flock B: 10 birds circling Lower City Bell Tower
  for (let i = 0; i < 10; i++) {
    birdSpecs.push({
      flock: 'lowerBell',
      cx: 46.5,
      cy: lerp(42, 56, rng()),
      cz: 7.5,
      radius: lerp(9, 17, rng()),
      speed: lerp(0.45, 0.68, rng()),
      phase: rng() * Math.PI * 2,
      flapPhase: rng() * Math.PI * 2,
      scale: lerp(0.75, 1.05, rng()),
    });
  }
  // Flock C: 16 birds near Bell Tower Island (startle & fly up when Great Bell tolls!)
  const btIsl = SATELLITE_MAP.belltower;
  for (let i = 0; i < 16; i++) {
    birdSpecs.push({
      flock: 'bellIsland',
      cx: btIsl.center.x,
      cy: btIsl.yTop + lerp(21, 29, rng()),
      cz: btIsl.center.z,
      radius: lerp(5.5, 11.5, rng()),
      speed: lerp(0.42, 0.65, rng()),
      phase: (i / 16) * Math.PI * 2 + rng() * 0.3,
      flapPhase: rng() * Math.PI * 2,
      scale: lerp(0.85, 1.15, rng()),
    });
  }

  const birdsMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdSpecs.length);
  birdsMesh.frustumCulled = false;
  group.add(birdsMesh);

  // Subtle golden acoustic sound-wave ring expanding from Bell Tower Island belfry when bell tolls!
  const soundRingGeo = new THREE.RingGeometry(0.85, 1.0, 32);
  soundRingGeo.rotateX(-Math.PI * 0.5);
  const soundRingMat = new THREE.MeshBasicMaterial({
    color: 0xffe29a,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const soundRingMesh = new THREE.Mesh(soundRingGeo, soundRingMat);
  soundRingMesh.position.copy(satRefs.bellIslandWorldPos);
  group.add(soundRingMesh);

  scene.add(group);

  // Scratch vectors to avoid GC churn per frame
  const _noseWorld = new THREE.Vector3();
  const _cablePt = new THREE.Vector3();

  /**
   * Pure deterministic world simulation at exact timestamp `t` (seconds).
   * Safe for arbitrary non-monotonic `videoExport.frame(i)` calls at any fps.
   */
  function update(t) {
    sharedUniforms.uTime.value = t;

    const tCycle = ((t % MASTER_CYCLE_SECONDS) + MASTER_CYCLE_SECONDS) % MASTER_CYCLE_SECONDS;

    // -----------------------------------------------------------------------
    // OCCASIONAL EVENTS (14.2: Strictly non-overlapping time windows!)
    //   Window 1 [7.5s .. 14.5s]:  Port Derrick Crane hoists & lowers cargo crate
    //   Window 2 [22.0s .. 29.0s]: Wind Gust sweeps across city (flags surge sequentially) + Cloud Shadow sun-reveal
    //   Window 3 [37.0s .. 44.5s]: Bell Tower Island bell tolls, hammer swings & birds startle upward
    // -----------------------------------------------------------------------

    // Window 2: Wind Gust & Sunlight Cloud-Shadow Sweep
    let gustActive = 0;
    let gustFront = -400;
    if (tCycle >= 21.5 && tCycle <= 29.5) {
      const u = (tCycle - 21.5) / 8.0;
      gustActive = smoothstep(0.0, 0.14, u) * (1 - smoothstep(0.82, 1.0, u));
      gustFront = lerp(-260, 320, u);
      sharedUniforms.uCloudSweep.value = lerp(-1.1, 1.25, u);
    } else {
      sharedUniforms.uCloudSweep.value = 3.5; // Far outside main island between sweeps
    }
    flagShaderMat.uniforms.uGustActive.value = gustActive;
    flagShaderMat.uniforms.uGustFront.value = gustFront;

    // Rotate each flag smoothly toward the unified wind direction (+0.58 rad) as the gust front reaches it!
    const gustYaw = 0.58;
    for (let i = 0; i < flagCount; i++) {
      const fm = flagMeta[i];
      const proj = fm.x * 0.82 - fm.z * 0.57;
      const dist = proj - gustFront;
      const localG =
        gustActive *
        smoothstep(-95, -15, dist) *
        (1 - smoothstep(35, 125, dist));
      const idleSway = Math.sin(t * 0.65 + fm.phase) * 0.12;
      const yaw = lerp(fm.baseYaw + idleSway, gustYaw, localG);
      flagsMesh.setMatrixAt(
        i,
        composeMatrix(fm.x, fm.y, fm.z, 0, yaw, 0, fm.width, fm.height, 1)
      );
    }
    flagsMesh.instanceMatrix.needsUpdate = true;

    // Window 1: Port Derrick Crane Hoist & Lower Cycle [7.5s .. 14.5s]
    if (satRefs.craneBoomPivot && satRefs.craneCrate && satRefs.craneHookCable) {
      const outYaw = Math.atan2(airIsl.ux, airIsl.uz);
      let lift = 0;
      let slew = 0;
      if (tCycle >= 7.5 && tCycle <= 14.5) {
        const u = (tCycle - 7.5) / 7.0;
        // Smooth hoist up (0..0.35), slew across pier (0.25..0.75), lower down (0.65..1.0)
        lift = smoothstep(0.0, 0.34, u) * (1 - smoothstep(0.68, 1.0, u));
        slew = Math.sin(smoothstep(0.15, 0.85, u) * Math.PI) * 0.42;
      }
      satRefs.craneBoomPivot.rotation.y = outYaw + 0.35 + slew;
      const crateY = 3.2 + lift * 3.8;
      const boomTipY = 9.35;
      satRefs.craneCrate.position.set(0, crateY, 7.5);
      satRefs.craneCrate.rotation.y = Math.sin(t * 1.4) * 0.08 * (0.3 + lift);
      const cableLen = Math.max(0.5, boomTipY - (crateY + 0.72));
      satRefs.craneHookCable.scale.set(1, cableLen, 1);
      satRefs.craneHookCable.position.set(0, crateY + 0.72 + cableLen * 0.5, 7.5);
    }

    // Window 3: Bell Tower Island Great Bell Toll & Startled Bird Flock [37.0s .. 44.5s]
    let bellStartle = 0;
    let bellStartleProgress = 0;
    if (tCycle >= 37.0 && tCycle <= 44.5) {
      const dt = tCycle - 37.0;
      bellStartleProgress = dt / 7.5;
      const env = smoothstep(0.0, 0.12, bellStartleProgress) * (1 - smoothstep(0.65, 1.0, bellStartleProgress));
      // 3 resonant swings of the Great Bronze Bell & Clapper Hammer
      const swing = Math.sin(dt * 3.6) * 0.42 * env;
      if (satRefs.bellPivot) satRefs.bellPivot.rotation.z = swing;
      if (satRefs.bellHammerPivot) {
        satRefs.bellHammerPivot.rotation.z = Math.sin(dt * 3.6 - 0.55) * 0.38 * env;
      }
      bellStartle = smoothstep(0.02, 0.26, bellStartleProgress) * (1 - smoothstep(0.68, 1.0, bellStartleProgress));

      // Expanding acoustic golden ripple on each toll strike
      const strikePhase = (dt * 3.6 / Math.PI) % 1;
      soundRingMesh.scale.setScalar(2.5 + strikePhase * 34.0);
      soundRingMat.opacity = (1 - strikePhase) * 0.34 * env;
    } else {
      if (satRefs.bellPivot) satRefs.bellPivot.rotation.z = 0;
      if (satRefs.bellHammerPivot) satRefs.bellHammerPivot.rotation.z = 0;
      soundRingMat.opacity = 0;
    }

    // Update all Circling & Startled Bird Flocks
    for (let i = 0; i < birdSpecs.length; i++) {
      const b = birdSpecs[i];
      let rad = b.radius;
      let yExtra = Math.sin(t * 0.9 + b.phase) * 1.4;
      let speedMult = 1.0;
      let flapFreq = 7.5;

      if (b.flock === 'bellIsland' && bellStartle > 0.001) {
        // Birds burst outward and climb skyward when the bell rings!
        rad += bellStartle * (18.0 + (i % 4) * 3.5);
        yExtra += bellStartle * (15.5 + (i % 3) * 3.2);
        speedMult = 1.0 + bellStartle * 1.35;
        flapFreq = 14.0;
      }

      const ang = b.phase + t * b.speed * speedMult;
      const bx = b.cx + Math.cos(ang) * rad;
      const bz = b.cz + Math.sin(ang) * rad;
      const by = b.cy + yExtra;
      const heading = Math.atan2(-Math.sin(ang) * b.speed, Math.cos(ang) * b.speed);
      const wingFlap = 0.72 + Math.sin(t * flapFreq + b.flapPhase) * 0.38;
      const bank = -Math.sign(b.speed) * 0.24;

      birdsMesh.setMatrixAt(
        i,
        composeMatrix(bx, by, bz, 0, heading, bank, b.scale * wingFlap, b.scale, b.scale)
      );
    }
    birdsMesh.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // CONTINUOUS MOTIONS (14.1)
    // -----------------------------------------------------------------------

    // 1. Cathedral Floating Crystal Orb & 4 Interlocking Golden Chain Rings + Bottom Crystal Clusters
    if (sanctuaryRefs.orbGroup) {
      const orbPulse = 0.5 + 0.5 * Math.sin(t * 1.15);
      sanctuaryRefs.orbGroup.position.y = WORLD.ORB_CENTER.y + Math.sin(t * 0.75) * 0.45;
      sanctuaryRefs.orbLight.intensity = 3.1 + orbPulse * 1.25;
      materials.crystalOrbOuter.emissiveIntensity = 0.52 + orbPulse * 0.38;
      const coreScale = 0.94 + orbPulse * 0.14;
      sanctuaryRefs.orbCore.scale.setScalar(coreScale);

      for (const cr of sanctuaryRefs.chainRings) {
        cr.mesh.rotation.y = t * cr.speed;
        cr.pivot.rotation.x = cr.tiltX + Math.sin(t * 0.22 + cr.speed * 4) * 0.08;
        cr.pivot.rotation.z = cr.tiltZ + Math.cos(t * 0.19 + cr.speed * 3) * 0.08;
      }
    }

    // Independent slower breathing for bottom pale-blue Crystal Clusters
    const bottomPulse = 0.5 + 0.5 * Math.sin(t * 0.62 + 1.4);
    materials.crystalBlue.emissiveIntensity = 1.05 + bottomPulse * 0.65;
    if (rockRefs.crystalLight) {
      rockRefs.crystalLight.intensity = 2.6 + bottomPulse * 1.3;
    }

    // 2. Giant Waterwheel Rotation & Spilling Bucket Water Droplets
    if (satRefs.waterwheelPivot) {
      const wheelAngle = t * 0.52;
      satRefs.waterwheelPivot.rotation.x = wheelAngle;

      if (satRefs.waterwheelDrops) {
        const wc = satRefs.waterwheelWorldCenter;
        const wheelR = 11.4;
        const drops = satRefs.waterwheelDropData;
        for (let i = 0; i < drops.length; i++) {
          const d = drops[i];
          const fallU = (t * 0.85 + d.seedPhase) % 1;
          const spawnA = d.angSpawn;
          const sy = wc.y + Math.cos(spawnA) * wheelR - fallU * fallU * 14.5;
          const sz = wc.z + Math.sin(spawnA) * wheelR + fallU * 2.2;
          const sx = wc.x + d.xOff;
          const stretch = 0.6 + fallU * 1.9;
          satRefs.waterwheelDrops.setMatrixAt(
            i,
            composeMatrix(sx, sy, sz, 0, 0, 0, 0.55, stretch, 0.55)
          );
        }
        satRefs.waterwheelDrops.instanceMatrix.needsUpdate = true;
      }
    }

    // 3. Moored Airship Gentle Wind Sway, Propellers & Dynamic Taut/Slack Mooring Cable
    if (satRefs.airshipGroup) {
      const ag = satRefs.airshipGroup;
      const base = satRefs.airshipBasePos;
      const gustPush = gustActive * 1.8;
      const dx = Math.sin(t * 0.36) * 1.65 + gustPush * 0.8;
      const dy = Math.sin(t * 0.52 + 0.9) * 0.95;
      const dz = Math.cos(t * 0.29) * 1.45 - gustPush * 0.5;
      ag.position.set(base.x + dx, base.y + dy, base.z + dz);
      ag.rotation.z = Math.sin(t * 0.44) * 0.045 + gustActive * 0.04;
      ag.rotation.x = Math.cos(t * 0.38) * 0.03;

      for (const prop of satRefs.propellers) {
        prop.rotation.z = t * 5.2;
      }

      // Update Mooring Cable catenary sag between Mooring Ring & Airship Nose Cone!
      if (satRefs.mooringLine) {
        ag.updateMatrixWorld();
        _noseWorld.set(0, 0, -16.1).applyMatrix4(ag.matrixWorld);
        const ringPos = satRefs.mooringRingWorld;
        const dist = ringPos.distanceTo(_noseWorld);
        // Tightens (small sag) when airship drifts far (>21.5m), slackens (deeper sag) when closer!
        const slack = clamp((22.2 - dist) * 0.65, 0.14, 2.45);
        const posAttr = satRefs.mooringLine.geometry.attributes.position;
        const nPts = posAttr.count;
        for (let k = 0; k < nPts; k++) {
          const u = k / (nPts - 1);
          _cablePt.lerpVectors(ringPos, _noseWorld, u);
          _cablePt.y -= Math.sin(u * Math.PI) * slack;
          posAttr.setXYZ(k, _cablePt.x, _cablePt.y, _cablePt.z);
        }
        posAttr.needsUpdate = true;
      }
    }

    // 4. Lighthouse Sweeping Light Beam across the Cloud Sea
    if (satRefs.lighthouseBeamPivot) {
      satRefs.lighthouseBeamPivot.rotation.y = t * 0.32 + 0.6;
    }

    // 5. Floating Debris Rocks & Scattered Small Rocky Islets
    if (rockRefs.floatingDebris) {
      const dd = rockRefs.debrisData;
      for (let i = 0; i < dd.length; i++) {
        const d = dd[i];
        const curAng = d.ang + t * 0.018 * (i % 2 === 0 ? 1 : -1);
        const bobY = d.y + Math.sin(t * 0.55 + d.phase) * 1.45;
        rockRefs.floatingDebris.setMatrixAt(
          i,
          composeMatrix(
            Math.sin(curAng) * d.dist,
            bobY,
            Math.cos(curAng) * d.dist,
            d.phase + t * d.rotSpeed,
            d.phase * 0.7 + t * d.rotSpeed * 0.8,
            0,
            d.sx,
            d.sy,
            d.sz
          )
        );
      }
      rockRefs.floatingDebris.instanceMatrix.needsUpdate = true;
    }

    for (const isl of satRefs.isletGroups) {
      isl.group.position.y = isl.baseY + Math.sin(t * 0.42 + isl.phase) * 1.35;
      isl.group.rotation.y = Math.sin(t * 0.12 + isl.phase) * 0.09;
    }

    // 6. Swaying Cliff Vines, Monastery Vineyard Leaves & Lighthouse Keeper's Laundry
    if (rockRefs.hangingVines) {
      const vd = rockRefs.vineData;
      const windExtra = gustActive * 0.18;
      for (let i = 0; i < vd.length; i++) {
        const v = vd[i];
        const sway = Math.sin(t * 1.25 + v.phase) * 0.08 + windExtra;
        rockRefs.hangingVines.setMatrixAt(
          i,
          composeMatrix(v.x, v.y, v.z, sway, v.ang, sway * 0.6, 1, v.len, 1)
        );
      }
      rockRefs.hangingVines.instanceMatrix.needsUpdate = true;
    }

    if (satRefs.vineyardFoliage) {
      const vb = satRefs.vineyardBaseData;
      for (let i = 0; i < vb.length; i++) {
        const v = vb[i];
        const rustle = Math.sin(t * 1.8 + v.phase) * (0.06 + gustActive * 0.1);
        satRefs.vineyardFoliage.setMatrixAt(
          i,
          composeMatrix(v.x, v.y, v.z, rustle, v.a + rustle, 0, 1.45, 0.75, 0.65)
        );
      }
      satRefs.vineyardFoliage.instanceMatrix.needsUpdate = true;
    }

    for (const item of satRefs.laundryItems) {
      item.mesh.rotation.x = Math.sin(t * 1.9 + item.phase) * (0.16 + gustActive * 0.28);
    }

    // 7. Blacksmith Chimney Rising Smoke, Waterfall Mist Plumes & Sculpted Cloud Puffs
    if (lowerCityRefs.forgeSmoke) {
      const cp = lowerCityRefs.forgeChimneyPos;
      const count = lowerCityRefs.forgeSmoke.count;
      for (let i = 0; i < count; i++) {
        const u = ((t * 0.32 + i / count) % 1);
        const sx = cp.x + u * (3.2 + gustActive * 4.5) + Math.sin(t * 1.2 + i) * 0.35;
        const sy = cp.y + u * 9.5;
        const sz = cp.z - u * 1.4;
        const r = (0.45 + u * 1.55) * (1 - u * 0.55);
        lowerCityRefs.forgeSmoke.setMatrixAt(i, composeMatrix(sx, sy, sz, 0, u * 2, 0, r, r * 0.85, r));
      }
      lowerCityRefs.forgeSmoke.instanceMatrix.needsUpdate = true;
    }

    if (waterRefs.mistMesh) {
      const md = waterRefs.mistData;
      for (let i = 0; i < md.length; i++) {
        const m = md[i];
        const breathe = 1 + Math.sin(t * 0.95 + m.phase) * 0.16;
        const yOff = Math.cos(t * 0.7 + m.phase) * 1.2;
        waterRefs.mistMesh.setMatrixAt(
          i,
          composeMatrix(m.x, m.y + yOff, m.z, 0, m.phase + t * 0.08, 0, m.r * breathe, m.r * 0.68 * breathe, m.r * breathe)
        );
      }
      waterRefs.mistMesh.instanceMatrix.needsUpdate = true;
    }

    if (waterRefs.fountainJet) {
      const fScale = 0.92 + Math.sin(t * 4.5) * 0.1;
      waterRefs.fountainJet.scale.set(1, fScale, 1);
      waterRefs.fountainJet.rotation.y = t * 1.1;
    }

    if (envRefs.cloudPuffs) {
      const pd = envRefs.puffData;
      for (let i = 0; i < pd.length; i++) {
        const p = pd[i];
        const driftX = Math.sin(t * 0.08 * p.speed + p.phase) * 6.5;
        const driftY = Math.cos(t * 0.14 * p.speed + p.phase) * 1.8;
        envRefs.cloudPuffs.setMatrixAt(
          i,
          composeMatrix(p.x + driftX, p.y + driftY, p.z, 0, p.phase, 0, p.sx, p.sy, p.sz)
        );
      }
      envRefs.cloudPuffs.instanceMatrix.needsUpdate = true;
    }
  }

  return { group, update };
}
