import * as THREE from 'three';
import { WORLD, SATELLITES, RING_SEGMENTS, clockToVec3 } from '../config/layout.js';

/**
 * 56-second, 14-shot cinematic director's reel (`tour`) for videoExport.
 *
 * Cinematography principles (docs/plan.md §14.3):
 * - Starts already in motion; cuts happen mid-motion matching direction & energy.
 * - Each shot has ONE clean primary motion (steady linear pace, with gentle motivated
 *   speed shaping only where content calls for it, and a calm settle on the final shot).
 * - Camera remains strictly level (perspective only, up = (0,1,0)).
 * - Every required architectural zone & occasional event is timed right on cue!
 */
export const TOUR_DURATION = 56.0;

function v(x, y, z) {
  return new THREE.Vector3(x, y, z);
}

// Smooth monotonic easing that starts/ends with non-zero velocity (avoids mechanical stop-start)
function steadyBias(u, startSlow = 0.0, endSlow = 0.0) {
  let x = THREE.MathUtils.clamp(u, 0, 1);
  if (startSlow > 0) {
    x = THREE.MathUtils.lerp(x, x * x * (3 - 2 * x), startSlow);
  }
  if (endSlow > 0) {
    const easeOut = 1 - Math.pow(1 - x, 2.4);
    x = THREE.MathUtils.lerp(x, easeOut, endSlow);
  }
  return x;
}

export function createTourDirector() {
  const airship = SATELLITES.airship.position;
  const monastery = SATELLITES.monastery.position;
  const waterwheel = SATELLITES.waterwheel.position;
  const bell = SATELLITES.belltower.position;
  const ruins = SATELLITES.ruins.position;
  const lighthouse = SATELLITES.lighthouse.position;
  const market = clockToVec3(7.18, 44.5, 4.0);
  const academy = clockToVec3(3.6, 32.0, 9.5);
  const ringMid = RING_SEGMENTS[4].curve.getPointAt(0.5);

  const shots = [
    // Shot 1 (0.0 - 5.0s): Wide Crane Rise out of the Cloud Sea revealing the entire Citadel silhouette
    {
      start: 0.0,
      end: 5.0,
      fov: 44,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.set(
          THREE.MathUtils.lerp(36, 18, s),
          THREE.MathUtils.lerp(-24, 58, s),
          THREE.MathUtils.lerp(245, 224, s)
        );
        target.set(0, THREE.MathUtils.lerp(-6, 16, s), -2);
      },
    },

    // Shot 2 (5.0 - 9.0s): Medium Ascent up Main Island Base — Glowing Crystals -> Anchor Chains & Roots -> Guardian Statue
    {
      start: 5.0,
      end: 9.0,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.25);
        pos.set(
          THREE.MathUtils.lerp(-18, -3, s),
          THREE.MathUtils.lerp(-44, -9, s),
          THREE.MathUtils.lerp(94, 88, s)
        );
        target.set(
          THREE.MathUtils.lerp(-2, 0, s),
          THREE.MathUtils.lerp(-48, -11, s),
          THREE.MathUtils.lerp(16, 46, s)
        );
      },
    },

    // Shot 3 (9.0 - 12.5s): Clean Glide through Open Main City Gate rising smoothly over colorful Market Square & Fountain
    {
      start: 9.0,
      end: 12.5,
      fov: 45,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.35);
        const curve = new THREE.CatmullRomCurve3([
          v(0, 7.0, 70),
          v(-4, 11.5, 55),
          v(-32, 20.5, 54),
        ]);
        curve.getPoint(s, pos);
        target.lerpVectors(v(-8, 5.5, 38), market.clone().add(v(0, 0.5, 0)), s);
      },
    },

    // Shot 4 (12.5 - 16.5s): Lateral Tracking Pass at Airship Port during Crane Hoist Event (10..17s)
    {
      start: 12.5,
      end: 16.5,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.set(
          airship.x + THREE.MathUtils.lerp(-46, -24, s),
          airship.y + 18,
          airship.z + THREE.MathUtils.lerp(36, 52, s)
        );
        target.set(
          airship.x + THREE.MathUtils.lerp(-8, 4, s),
          airship.y + 10,
          airship.z + 8
        );
      },
    },

    // Shot 5 (16.5 - 20.0s): Elevated Lateral Slide looking into Academy Cloister Courtyard (Sundial & Tree) + Clock Tower
    {
      start: 16.5,
      end: 20.0,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.set(
          academy.x + THREE.MathUtils.lerp(24, 34, s),
          31.5,
          academy.z + THREE.MathUtils.lerp(28, 2, s)
        );
        target.set(
          academy.x - 1,
          THREE.MathUtils.lerp(8.5, 14.5, s),
          academy.z + THREE.MathUtils.lerp(1, -10, s)
        );
      },
    },

    // Shot 6 (20.0 - 24.5s): Continuous Water System Follow — Waterwheel -> Aqueduct -> Upper Reservoir -> Cascades
    {
      start: 20.0,
      end: 24.5,
      fov: 44,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        const path = new THREE.CatmullRomCurve3([
          waterwheel.clone().add(v(24, 15, 12)),
          waterwheel.clone().add(v(28, 13, 46)),
          v(-42, 24, -42),
          v(-54, 12, -18),
        ]);
        const lookPath = new THREE.CatmullRomCurve3([
          waterwheel.clone().add(v(0, 6, 4)),
          v(-12, 22, -62),
          WORLD.main.reservoirCenter.clone(),
          v(-36, 4, -8),
        ]);
        path.getPoint(s, pos);
        lookPath.getPoint(s, target);
      },
    },

    // Shot 7 (24.5 - 28.0s): Sweeping Glide over Monastery Cloister & Terraced Vineyards during Wind Gust (21..27s)
    {
      start: 24.5,
      end: 28.0,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.set(
          monastery.x + THREE.MathUtils.lerp(-34, -8, s),
          monastery.y + 19,
          monastery.z + THREE.MathUtils.lerp(28, 42, s)
        );
        target.set(
          monastery.x + THREE.MathUtils.lerp(-2, 12, s),
          monastery.y + 2.5,
          monastery.z + 2
        );
      },
    },

    // Shot 8 (28.0 - 32.0s): Majestic Ascent up the Grand Staircase past Statues toward Cathedral Rose Window & Glowing Portal
    {
      start: 28.0,
      end: 32.0,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.15);
        pos.set(
          THREE.MathUtils.lerp(3.5, 0.0, s),
          THREE.MathUtils.lerp(10.5, 25.5, s),
          THREE.MathUtils.lerp(42.0, 19.5, s)
        );
        target.set(
          0,
          THREE.MathUtils.lerp(21.0, 29.0, s),
          THREE.MathUtils.lerp(6.0, 4.0, s)
        );
      },
    },

    // Shot 9 (32.0 - 36.0s): Push along Steel Suspension Bridge toward Bell Tower during Bell Toll & Bird Burst (33..39s)!
    {
      start: 32.0,
      end: 36.0,
      fov: 43,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        const bridgeStart = clockToVec3(1.95, 58, 9.5);
        const nearBell = bell.clone().add(v(-24, 15, 26));
        pos.lerpVectors(bridgeStart.add(v(10, 8, 16)), nearBell, s);
        target.set(
          bell.x,
          bell.y + THREE.MathUtils.lerp(12, 22, s),
          bell.z
        );
      },
    },

    // Shot 10 (36.0 - 39.5s): Lateral Glide across Broken Ancient Stone Bridge & Half-Collapsed Ruins Temple
    {
      start: 36.0,
      end: 39.5,
      fov: 42,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.set(
          ruins.x + THREE.MathUtils.lerp(-24, 18, s),
          ruins.y + 15,
          ruins.z + THREE.MathUtils.lerp(34, 30, s)
        );
        target.set(
          ruins.x + THREE.MathUtils.lerp(-18, 2, s),
          ruins.y + 3.5,
          ruins.z - 2
        );
      },
    },

    // Shot 11 (39.5 - 43.0s): Wide Sweeping Arc along Outer Ring Road to Striped Lighthouse, Cottage & Sweeping Beam
    {
      start: 39.5,
      end: 43.0,
      fov: 44,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        pos.lerpVectors(
          ringMid.clone().add(v(36, 24, 34)),
          lighthouse.clone().add(v(24, 24, 52)),
          s
        );
        target.lerpVectors(
          ringMid.clone().add(v(-4, 2, 0)),
          lighthouse.clone().add(v(-2, 12, 1)),
          s
        );
      },
    },

    // Shot 12 (43.0 - 47.5s): CLIMAX CLOSE-UP — Main Dome Gold Ribs -> Spire -> Floating Crystal Orb & Interlocking Chain Rings!
    {
      start: 43.0,
      end: 47.5,
      fov: 38,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.2);
        const angle = THREE.MathUtils.lerp(0.55, -0.45, s);
        const rad = THREE.MathUtils.lerp(28, 17.5, s);
        const orb = WORLD.main.crystalOrbCenter;
        pos.set(
          orb.x + Math.sin(angle) * rad,
          THREE.MathUtils.lerp(48, 72.5, s),
          orb.z + Math.cos(angle) * rad
        );
        target.set(
          orb.x,
          THREE.MathUtils.lerp(46, orb.y, s),
          orb.z
        );
      },
    },

    // Shot 13 (47.5 - 51.5s): Atmosphere Moment — High Tracking Arc watching Cloud Shadow Sweep across Citadel (44..52s)
    {
      start: 47.5,
      end: 51.5,
      fov: 44,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.0);
        const a = THREE.MathUtils.lerp(-0.55, 0.25, s);
        const rad = 165;
        pos.set(Math.sin(a) * rad, 92, Math.cos(a) * rad);
        target.set(0, 18, -4);
      },
    },

    // Shot 14 (51.5 - 56.0s): Grand Half-Orbit Finale Pull-Back settling calmly on Full Iconic Heroic Panorama!
    {
      start: 51.5,
      end: 56.0,
      fov: 44,
      eval(u, pos, target) {
        const s = steadyBias(u, 0.0, 0.65);
        const a = THREE.MathUtils.lerp(0.68, 0.09, s);
        const rad = THREE.MathUtils.lerp(225, 275, s);
        pos.set(
          Math.sin(a) * rad,
          THREE.MathUtils.lerp(88, 80, s),
          Math.cos(a) * rad
        );
        target.set(0, THREE.MathUtils.lerp(16, 10, s), 6);
      },
    },
  ];

  const tmpPos = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  function apply(t, camera) {
    const clampedT = THREE.MathUtils.clamp(t, 0, TOUR_DURATION);
    let activeShot = shots[shots.length - 1];
    for (let i = 0; i < shots.length; i++) {
      if (clampedT <= shots[i].end || i === shots.length - 1) {
        activeShot = shots[i];
        break;
      }
    }
    const u = (clampedT - activeShot.start) / Math.max(0.0001, activeShot.end - activeShot.start);
    activeShot.eval(u, tmpPos, tmpTarget);

    camera.fov = activeShot.fov;
    camera.up.set(0, 1, 0);
    camera.position.copy(tmpPos);
    camera.lookAt(tmpTarget);
    camera.updateProjectionMatrix();
  }

  return {
    duration: TOUR_DURATION,
    shotsCount: shots.length,
    apply,
  };
}
