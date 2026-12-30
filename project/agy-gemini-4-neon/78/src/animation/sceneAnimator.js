import * as THREE from 'three';
import { EVENT_CYCLE, EVENTS } from '../config/layout.js';
import { smoothstep } from '../core/prng.js';

/**
 * 100% deterministic f(t) scene animator.
 * Every continuous dynamic and every non-overlapping occasional event is computed purely
 * from time `t` (seconds), guaranteeing identical frame output at 3 fps or 60 fps during export.
 */
export function createSceneAnimator({
  sharedUniforms,
  atmosphere,
  rockSystem,
  lowerCity,
  cathedral,
  waterSystem,
  satellites,
}) {
  const tmpStart = new THREE.Vector3();
  const tmpEnd = new THREE.Vector3();
  const tmpPt = new THREE.Vector3();

  function eventEnvelope(cycleT, ev, fadeIn = 1.0, fadeOut = 1.2) {
    if (cycleT < ev.start || cycleT > ev.end) return 0;
    const inF = smoothstep(ev.start, ev.start + fadeIn, cycleT);
    const outF = 1.0 - smoothstep(ev.end - fadeOut, ev.end, cycleT);
    return inF * outF;
  }

  function update(t) {
    const cycleT = ((t % EVENT_CYCLE) + EVENT_CYCLE) % EVENT_CYCLE;

    // 1) Shared Shader Uniforms: time, drifting cloud shadows, crystal breathing pulse
    sharedUniforms.uTime.value = t;
    sharedUniforms.uCloudShadowOffset.value.set(t * 0.016, -t * 0.011);
    const crystalPulse = 0.88 + 0.14 * Math.sin(t * 1.15);
    sharedUniforms.uCrystalPulse.value = crystalPulse;

    // 2) Occasional Event #4: Dramatic Cloud Shadow Sweep across City Wall -> Lower City -> Cathedral
    const sweepEnv = eventEnvelope(cycleT, EVENTS.cloudSweep, 1.0, 1.2);
    if (sweepEnv > 0.001) {
      const f = (cycleT - EVENTS.cloudSweep.start) / (EVENTS.cloudSweep.end - EVENTS.cloudSweep.start);
      sharedUniforms.uSweepProgress.value = -0.35 + f * 1.85;
      sharedUniforms.uSweepStrength.value = sweepEnv;
    } else {
      sharedUniforms.uSweepProgress.value = -2.0;
      sharedUniforms.uSweepStrength.value = 0.0;
    }

    // 3) Occasional Event #2: Wind Gust sweeping sequentially across the entire Citadel
    const gustEnv = eventEnvelope(cycleT, EVENTS.windGust, 0.8, 1.0);
    if (gustEnv > 0.001) {
      const f = (cycleT - EVENTS.windGust.start) / (EVENTS.windGust.end - EVENTS.windGust.start);
      sharedUniforms.uWindGustPos.value = -160 + f * 320;
      sharedUniforms.uWindGustAmp.value = gustEnv;
      sharedUniforms.uWindStrength.value = 0.28 + gustEnv * 0.65;
    } else {
      sharedUniforms.uWindGustPos.value = -400;
      sharedUniforms.uWindGustAmp.value = 0.0;
      sharedUniforms.uWindStrength.value = 0.28;
    }

    // 4) Occasional Event #3: Bell Tower Island Toll + Startled Birds Burst
    const bellEnv = eventEnvelope(cycleT, EVENTS.bellToll, 0.4, 1.5);
    let birdBurst = 0;
    if (satellites.bellRig) {
      const { bellPivot, weathervane, chimeRing } = satellites.bellRig;
      if (bellEnv > 0.001) {
        const localT = cycleT - EVENTS.bellToll.start;
        bellPivot.rotation.z = Math.sin(localT * 4.8) * 0.56 * bellEnv;
        // Expanding golden acoustic ripple on peaks
        const ringPhase = (localT * 0.78) % 1.0;
        const sc = 0.8 + ringPhase * 2.6;
        chimeRing.scale.setScalar(sc);
        chimeRing.material.opacity = (1.0 - ringPhase) * 0.52 * bellEnv;
        birdBurst = smoothstep(0.2, 2.2, localT) * (1.0 - smoothstep(4.2, 6.0, localT));
      } else {
        bellPivot.rotation.z = Math.sin(t * 0.5) * 0.03;
        chimeRing.material.opacity = 0;
      }
      weathervane.rotation.y = Math.sin(t * 0.45) * 0.35 + gustEnv * 0.9;
    }

    // 5) Occasional Event #1: Airship Port Crane Hoisting & Lowering Cargo Crate
    if (satellites.craneRig) {
      const { cranePivot, cableMesh, hangingCrate } = satellites.craneRig;
      const craneEnv = eventEnvelope(cycleT, EVENTS.crane, 0.5, 0.5);
      let hoistPhase = 0;
      let swingAngle = 0;
      if (craneEnv > 0.001) {
        const f = (cycleT - EVENTS.crane.start) / (EVENTS.crane.end - EVENTS.crane.start);
        // Smooth lift -> swing -> lower cycle
        hoistPhase = Math.sin(f * Math.PI);
        swingAngle = Math.sin(f * Math.PI * 2) * 0.42;
      }
      cranePivot.rotation.y = 0.35 + swingAngle;
      const boomTipZ = 5.1;
      const boomTipY = 7.35;
      const cableLen = 5.2 - hoistPhase * 2.85;
      cableMesh.scale.set(1, cableLen, 1);
      cableMesh.position.set(0, boomTipY - cableLen * 0.5, boomTipZ);
      hangingCrate.position.set(0, boomTipY - cableLen - 0.65, boomTipZ);
      hangingCrate.rotation.y = Math.sin(t * 1.1) * 0.14;
    }

    // 6) Clouds & Birds
    atmosphere.updateClouds(t);
    atmosphere.updateBirds(t, birdBurst);

    // 7) Cathedral Crystal Orb & 4 Interlocking Golden Chain-Link Rings
    if (cathedral) {
      cathedral.orbAssembly.position.y = 70.0 + Math.sin(t * 0.85) * 0.42;
      if (cathedral.orbHalo) {
        const os = 16.5 + Math.sin(t * 1.35) * 2.4;
        cathedral.orbHalo.scale.set(os, os, 1);
        cathedral.orbHalo.material.opacity = 0.62 + Math.sin(t * 1.35) * 0.14;
      }
      for (const r of cathedral.chainRings) {
        r.pivot.rotation.y = t * r.speedY;
        r.pivot.rotation.x = r.baseTiltX + Math.sin(t * r.speedX) * 0.24;
        r.pivot.rotation.z = r.baseTiltZ + Math.cos(t * r.speedX * 0.85) * 0.18;
      }
    }

    // 8) Main Island Crystal Halo Pulse, Floating Debris Rocks & Hanging Cliff Vines
    if (rockSystem) {
      if (rockSystem.crystalHalo) {
        const cs = 26 + 5 * crystalPulse;
        rockSystem.crystalHalo.scale.set(cs, cs, 1);
        rockSystem.crystalHalo.material.opacity = 0.44 + 0.18 * crystalPulse;
      }
      for (const d of rockSystem.debrisList) {
        const a = d.angle + t * d.orbitSpeed;
        d.mesh.position.set(
          Math.cos(a) * d.radius,
          d.baseY + Math.sin(t * d.bobFreq + d.phase) * d.bobAmp,
          Math.sin(a) * d.radius
        );
        d.mesh.rotation.set(t * d.rotSpeedX + d.phase, t * d.rotSpeedY, d.phase * 0.5);
      }
      for (const v of rockSystem.vines) {
        v.mesh.rotation.z = Math.sin(t * 1.3 + v.phase) * (0.06 + gustEnv * 0.14);
      }
    }

    // 9) Lower City Trees Sway, Blacksmith Chimney Smoke & Market Fountain Spray
    if (lowerCity) {
      const windAmp = 1.0 + gustEnv * 2.2;
      for (const tr of lowerCity.swayTrees) {
        tr.group.rotation.z = Math.sin(t * 1.65 + tr.phase) * tr.amp * windAmp + gustEnv * 0.08;
        tr.group.rotation.x = Math.cos(t * 1.25 + tr.phase) * tr.amp * 0.7;
      }
      for (const sm of lowerCity.smokePuffs) {
        const p = (sm.phase + t * 0.26) % 1.0;
        sm.mesh.position.set(
          sm.origin.x + p * 3.8 + Math.sin(t * 1.2 + sm.phase * 6) * 0.45,
          sm.origin.y + p * 7.5,
          sm.origin.z - p * 1.6
        );
        const s = 0.55 + p * 1.9;
        sm.mesh.scale.setScalar(s);
      }
      for (const fd of lowerCity.fountainDrops) {
        const p = (fd.phase + t * 1.35) % 1.0;
        const r = 0.35 + p * fd.radius;
        const y = 2.65 + Math.sin(p * Math.PI) * 1.35 - p * 1.75;
        fd.mesh.position.set(Math.cos(fd.angle) * r, y, Math.sin(fd.angle) * r);
      }
    }

    // 10) Waterfall Mist Churning Clouds
    if (waterSystem) {
      for (const mp of waterSystem.mistPuffs) {
        const cycle = Math.sin(t * mp.speed + mp.phase);
        mp.sprite.position.set(
          mp.basePos.x + Math.cos(t * mp.speed * 0.7 + mp.phase) * 1.6,
          mp.basePos.y + cycle * 1.8,
          mp.basePos.z + Math.sin(t * mp.speed * 0.8 + mp.phase) * 1.4
        );
        const sc = mp.baseScale * (0.9 + 0.18 * cycle);
        mp.sprite.scale.set(sc, sc * 0.72, 1);
      }
    }

    // 11) Satellite Islands: Airship Gentle Sway & Flexing Mooring Cable, Waterwheel Rotation & Drops,
    //     Lighthouse Sweeping Beam, Vineyard Leaves Sway, and Bobbing Rock Islets
    if (satellites.airshipRig) {
      const { airshipGroup, airshipBasePos, propellers, mooringCableGeo, towerAnchorLocal, cableSegments } =
        satellites.airshipRig;
      const swayX = Math.sin(t * 0.55) * 1.15 + gustEnv * 1.2;
      const swayY = Math.sin(t * 0.78 + 1.1) * 0.65;
      const swayZ = Math.cos(t * 0.48) * 0.85;
      airshipGroup.position.set(
        airshipBasePos.x + swayX,
        airshipBasePos.y + swayY,
        airshipBasePos.z + swayZ
      );
      airshipGroup.rotation.z = Math.sin(t * 0.62) * 0.055 + gustEnv * 0.05;
      airshipGroup.rotation.x = Math.cos(t * 0.52) * 0.035;

      for (const prop of propellers) {
        prop.rotation.z = t * 11.5;
      }

      // Dynamic catenary mooring cable tightening & slackening with airship drift!
      airshipGroup.updateMatrix();
      tmpStart.copy(towerAnchorLocal);
      tmpEnd.set(0, 0, -12.8).applyMatrix4(airshipGroup.matrix);
      const dist = tmpStart.distanceTo(tmpEnd);
      const slack = Math.max(0.15, 2.4 - (dist - 10.5) * 0.55);

      const posAttr = mooringCableGeo.attributes.position;
      for (let i = 0; i <= cableSegments; i++) {
        const f = i / cableSegments;
        tmpPt.lerpVectors(tmpStart, tmpEnd, f);
        tmpPt.y -= Math.sin(f * Math.PI) * slack;
        posAttr.setXYZ(i, tmpPt.x, tmpPt.y, tmpPt.z);
      }
      posAttr.needsUpdate = true;
    }

    if (satellites.waterwheelRig) {
      const { wheelPivot, wheelR, wheelDrops, wheelCenter } = satellites.waterwheelRig;
      const angle = t * 0.52;
      wheelPivot.rotation.x = -angle;

      // Deterministic cascading water droplets falling from the ascending & cresting wheel buckets!
      for (const wd of wheelDrops) {
        const p = (wd.fallPhase + t * 0.75) % 1.0;
        const paddleA = 0.5 + (wd.slot % 5) * 0.34;
        const startY = wheelCenter.y + Math.sin(paddleA) * wheelR;
        const startZ = wheelCenter.z + Math.cos(paddleA) * wheelR;
        wd.mesh.position.set(
          wheelCenter.x + wd.xOff,
          startY - p * p * 7.8,
          startZ + p * 1.4
        );
        const s = 0.7 + Math.sin(p * Math.PI) * 0.55;
        wd.mesh.scale.setScalar(s);
      }
    }

    if (satellites.lighthouseRig) {
      satellites.lighthouseRig.beamPivot.rotation.y = t * 0.42;
    }

    if (satellites.swayVines) {
      for (const v of satellites.swayVines) {
        v.group.rotation.z = Math.sin(t * 2.1 + v.phase) * (0.04 + gustEnv * 0.14);
      }
    }

    if (satellites.islets) {
      for (const is of satellites.islets) {
        is.mesh.position.y = is.baseY + Math.sin(t * 0.45 + is.phase) * is.bobAmp;
        is.mesh.rotation.y = t * is.rotSpeed;
      }
    }
  }

  return { update };
}
