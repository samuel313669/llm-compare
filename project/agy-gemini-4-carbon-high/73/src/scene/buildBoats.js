import * as THREE from '../vendor/three.module.min.js';
import {
  createToonMaterial,
  createClearGlassMaterial,
} from '../materials/toonMaterials.js';
import {
  createBoatHullTexture,
  createWheelhouseScreenTextures,
  createChartAndTideTextures,
  createTalismanAndPhotoTextures,
} from '../textures/proceduralTextures.js';
import { createSunbeamMaterial } from '../shaders/waterShader.js';

/**
 * Creates a tapered, flared Japanese fishing boat hull geometry along local X (bow at +X, stern at -X).
 */
function createJapaneseHullGeometry(length = 5.0, halfBeam = 1.0, depth = 0.85) {
  const segX = 18;
  const segY = 6;
  const geom = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];

  const profileAt = (u, v) => {
    // u in [0, 1] from stern (-L/2) to bow (+L/2)
    // v in [0, 1] from keel (-depth*0.52) to sheer gunwale (+depth*0.48 + sheerRise)
    const x = (u - 0.5) * length;
    // Beam envelope: wide flat stern, full midship, sharp pointed bow
    let beamFactor;
    if (u < 0.55) {
      beamFactor = 0.84 + 0.16 * Math.sin((u / 0.55) * Math.PI * 0.5);
    } else {
      const bu = (u - 0.55) / 0.45;
      beamFactor = Math.pow(Math.max(0.02, 1.0 - bu * bu), 0.78);
    }
    // Flare from narrow keel to wider flared gunwale
    const flare = 0.42 + 0.58 * Math.pow(v, 0.65);
    const z = halfBeam * beamFactor * flare;

    // Sheer rise toward pointed Japanese fishing bow
    const sheer = Math.pow(u, 2.3) * 0.34 + Math.pow(1.0 - u, 2.5) * 0.06;
    const keelRise = u > 0.72 ? Math.pow((u - 0.72) / 0.28, 1.8) * 0.28 : 0.0;
    const y = -depth * 0.50 + keelRise + v * (depth * 0.96 - keelRise + sheer);
    return { x, y, z };
  };

  // Starboard (+z) and Port (-z) hull skins
  for (const side of [1, -1]) {
    for (let ix = 0; ix < segX; ix++) {
      const u0 = ix / segX;
      const u1 = (ix + 1) / segX;
      for (let iy = 0; iy < segY; iy++) {
        const v0 = iy / segY;
        const v1 = (iy + 1) / segY;
        const p00 = profileAt(u0, v0);
        const p10 = profileAt(u1, v0);
        const p11 = profileAt(u1, v1);
        const p01 = profileAt(u0, v1);

        if (side === 1) {
          positions.push(
            p00.x, p00.y, p00.z,
            p10.x, p10.y, p10.z,
            p11.x, p11.y, p11.z,
            p00.x, p00.y, p00.z,
            p11.x, p11.y, p11.z,
            p01.x, p01.y, p01.z
          );
        } else {
          positions.push(
            p00.x, p00.y, -p00.z,
            p11.x, p11.y, -p11.z,
            p10.x, p10.y, -p10.z,
            p00.x, p00.y, -p00.z,
            p01.x, p01.y, -p01.z,
            p11.x, p11.y, -p11.z
          );
        }
        uvs.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      }
    }
  }

  // Stern transom cap at u = 0
  for (let iy = 0; iy < segY; iy++) {
    const v0 = iy / segY;
    const v1 = (iy + 1) / segY;
    const b0 = profileAt(0, v0);
    const b1 = profileAt(0, v1);
    positions.push(
      b0.x, b0.y, -b0.z,
      b0.x, b0.y, b0.z,
      b1.x, b1.y, b1.z,
      b0.x, b0.y, -b0.z,
      b1.x, b1.y, b1.z,
      b1.x, b1.y, -b1.z
    );
    uvs.push(0, v0, 0.2, v0, 0.2, v1, 0, v0, 0.2, v1, 0, v1);
  }

  // Flush working deck at v = 0.76
  for (let ix = 0; ix < segX; ix++) {
    const u0 = ix / segX;
    const u1 = (ix + 1) / segX;
    const d0 = profileAt(u0, 0.76);
    const d1 = profileAt(u1, 0.76);
    positions.push(
      d0.x, d0.y, -d0.z,
      d0.x, d0.y, d0.z,
      d1.x, d1.y, d1.z,
      d0.x, d0.y, -d0.z,
      d1.x, d1.y, d1.z,
      d1.x, d1.y, -d1.z
    );
    uvs.push(u0, 0.78, u0, 0.92, u1, 0.92, u0, 0.78, u1, 0.92, u1, 0.78);
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an orange-and-white lifebuoy ring (橙白色救生圈).
 */
function createLifebuoyMesh(matOrange, matWhite) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 16), matOrange);
  g.add(ring);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.125, 0.125), matWhite);
    const a = (i / 4) * Math.PI * 2;
    band.position.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0);
    band.rotation.z = a;
    g.add(band);
  }
  return g;
}

/**
 * Builds all harbor boats (1 open white skiff + 3 full-interior wheelhouse boats),
 * the overturned wooden sampan on the slipway, and the distant outer-breakwater fishing boat.
 */
export function buildBoats(scene) {
  const root = new THREE.Group();
  root.name = 'HarborBoats';

  const hullTex = createBoatHullTexture();
  const screens = createWheelhouseScreenTextures();
  const charts = createChartAndTideTextures();
  const keepsakes = createTalismanAndPhotoTextures();

  const matHull = createToonMaterial({
    color: 0xffffff,
    map: hullTex,
    side: THREE.DoubleSide,
    wetness: 0.45,
    warmRim: 0.22,
  });
  const matCabinWhite = createToonMaterial({
    color: 0xf4f8f8,
    wetness: 0.35,
    warmRim: 0.20,
  });
  const matCabinTrim = createToonMaterial({
    color: 0x3b7d94,
    wetness: 0.35,
    warmRim: 0.18,
  });
  const matCabinInterior = createToonMaterial({
    color: 0xdfe9e8,
    caustics: 0.75, // Water reflections dancing on cabin ceiling!
    warmRim: 0.08,
  });
  const matAwningCloth = createToonMaterial({
    color: 0xe9f1f2,
    side: THREE.DoubleSide,
    caustics: 0.90, // Shimmering water reflections on boat awning underside!
    warmRim: 0.18,
  });
  const matAwningPipe = createToonMaterial({ color: 0x7c9096, warmRim: 0.2 });
  const matTire = createToonMaterial({ color: 0x263136, wetness: 0.4 });
  const matLifebuoyOrange = createToonMaterial({ color: 0xe86235, warmRim: 0.22 });
  const matWood = createToonMaterial({ color: 0x916744, warmRim: 0.15 });
  const matDarkMetal = createToonMaterial({ color: 0x32464f, warmRim: 0.16 });
  const matYellowRaincoat = createToonMaterial({ color: 0xf0c232, wetness: 0.3, warmRim: 0.24 });
  const matThermos = createToonMaterial({ color: 0xc2493a, warmRim: 0.25 });
  const matEnamelMug = createToonMaterial({ color: 0xf6f8f6, warmRim: 0.2 });
  const matCabinGlass = createClearGlassMaterial({ tint: 0xe0f5f8, opacity: 0.16, rainBeads: true });

  const matRadarScreen = new THREE.MeshBasicMaterial({ map: screens.radar });
  const matSonarScreen = new THREE.MeshBasicMaterial({ map: screens.fishfinder });
  const matChart = createToonMaterial({ map: charts.chart, warmRim: 0.04 });
  const matTide = createToonMaterial({ map: charts.tide, warmRim: 0.04 });
  const matTalisman = createToonMaterial({ map: keepsakes.talisman, side: THREE.DoubleSide, warmRim: 0.1 });
  const matPhoto = createToonMaterial({ map: keepsakes.photo, side: THREE.DoubleSide, warmRim: 0.06 });
  const cabinSunbeamMat = createSunbeamMaterial(0.16);

  /**
   * Builds a complete, richly furnished wheelhouse interior & glass cabin shell (Section 5.2):
   * - Open cabin door (敞开的舱门) + crystal-clear panoramic glass windows
   * - Ship's spoked helm wheel (船舵)
   * - Glowing radar screen & sonar fishfinder (发着微光的雷达屏和鱼探仪)
   * - Clipped nautical chart & tide table (夹在板上的海图与潮汐表)
   * - Thermos bottle & enamel mug (保温壶与搪瓷杯)
   * - Yellow raincoat hanging on wall hook (挂在钩上的黄色雨衣)
   * - Sea-safety talisman & catch photo stuck beside the window (贴在窗边的护身符与渔获照片)
   */
  const buildWheelhouse = ({ cw = 1.75, ch = 1.48, cd = 1.38, accentTrim = false, addSunbeam = false }) => {
    const cabin = new THREE.Group();

    // Lower waist panels (front, port, starboard, partial aft leaving a wide OPEN DOORWAY on aft/port!)
    const waistH = 0.56;
    const frontWaist = new THREE.Mesh(new THREE.BoxGeometry(0.08, waistH, cd), matCabinWhite);
    frontWaist.position.set(cw * 0.5 - 0.04, waistH * 0.5, 0);
    frontWaist.castShadow = true;
    cabin.add(frontWaist);

    if (accentTrim) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.04, 0.10, cd + 0.04), matCabinTrim);
      stripe.position.set(0, waistH - 0.06, 0);
      cabin.add(stripe);
    }

    for (const sz of [-1, 1]) {
      // Starboard (+z) full waist; Port (-z, quay/viewer side!) has an open doorway gap on aft half!
      const len = sz === -1 ? cw * 0.52 : cw;
      const offsetX = sz === -1 ? cw * 0.24 : 0;
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(len, waistH, 0.08), matCabinWhite);
      sideW.position.set(offsetX, waistH * 0.5, sz * (cd * 0.5 - 0.04));
      sideW.castShadow = true;
      cabin.add(sideW);
    }

    // Aft bulkhead with wide open cabin door (敞开的舱门) on port-aft side + swung-open door leaf!
    const aftHalf = new THREE.Mesh(new THREE.BoxGeometry(0.08, ch, cd * 0.46), matCabinInterior);
    aftHalf.position.set(-cw * 0.5 + 0.04, ch * 0.5, cd * 0.27);
    aftHalf.castShadow = true;
    cabin.add(aftHalf);

    // Open cabin door leaf slid/hinged back so viewer peers directly inside
    const openDoor = new THREE.Group();
    openDoor.position.set(-cw * 0.5 - 0.04, 0, 0.04);
    const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.05, waistH, 0.56), matCabinWhite);
    doorLower.position.set(0, waistH * 0.5, 0.26);
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.46, ch - waistH - 0.18), matCabinGlass);
    doorGlass.rotation.y = Math.PI / 2;
    doorGlass.position.set(0, waistH + (ch - waistH) * 0.48, 0.26);
    openDoor.add(doorLower, doorGlass);
    cabin.add(openDoor);

    // Corner window posts
    for (const [px, pz] of [
      [cw * 0.5 - 0.05, -cd * 0.5 + 0.05],
      [cw * 0.5 - 0.05, cd * 0.5 - 0.05],
      [-cw * 0.5 + 0.05, cd * 0.5 - 0.05],
      [0.02, -cd * 0.5 + 0.05], // Doorway jamb on port side
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, ch - waistH, 0.08), matCabinWhite);
      post.position.set(px, waistH + (ch - waistH) * 0.5, pz);
      cabin.add(post);
    }

    // Cabin Roof (with caustic bounce underside!)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.18, 0.10, cd + 0.16), matCabinInterior);
    roof.position.set(0.03, ch + 0.03, 0);
    roof.castShadow = true;
    cabin.add(roof);

    // Clear Glass Windows (Front windshield, Starboard side, Port forward window)
    const winH = ch - waistH - 0.06;
    const winY = waistH + winH * 0.5;
    const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(cd - 0.14, winH), matCabinGlass);
    frontGlass.rotation.y = Math.PI / 2;
    frontGlass.position.set(cw * 0.5 - 0.03, winY, 0);
    frontGlass.renderOrder = 7;
    cabin.add(frontGlass);

    const stbdGlass = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.14, winH), matCabinGlass);
    stbdGlass.position.set(0, winY, cd * 0.5 - 0.03);
    stbdGlass.renderOrder = 7;
    cabin.add(stbdGlass);

    const portGlass = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.46, winH), matCabinGlass);
    portGlass.position.set(cw * 0.24, winY, -cd * 0.5 + 0.03);
    portGlass.renderOrder = 7;
    cabin.add(portGlass);

    // Soft interior cabin point light so every instrument & prop inside glows warmly
    const cabLight = new THREE.PointLight(0xeefaf8, 0.65, 3.2, 1.5);
    cabLight.position.set(0.1, ch - 0.22, 0);
    cabin.add(cabLight);

    // --- 6 Mandatory Wheelhouse Interior Details (Section 5.2) ---
    // Console desk inside forward wheelhouse
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, cd - 0.20), matDarkMetal);
    consoleBox.position.set(cw * 0.5 - 0.30, 0.27, 0);
    cabin.add(consoleBox);

    // (1) Ship's Helm Wheel (船舵) with wooden spokes & hub
    const helm = new THREE.Group();
    helm.position.set(cw * 0.5 - 0.56, 0.66, 0.18);
    helm.rotation.z = -0.36;
    const helmRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 16), matWood);
    helmRim.rotation.y = Math.PI / 2;
    helm.add(helmRim);
    for (let sp = 0; sp < 6; sp++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6), matWood);
      spoke.rotation.x = (sp / 6) * Math.PI;
      helm.add(spoke);
    }
    const helmColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 8), matDarkMetal);
    helmColumn.rotation.z = Math.PI / 2;
    helmColumn.position.x = 0.07;
    helm.add(helmColumn);
    cabin.add(helm);

    // (2) Softly Glowing Radar Display & Fishfinder (发着微光的雷达屏和鱼探仪)
    const buildMonitor = (mx, my, mz, screenMat, rotY) => {
      const mg = new THREE.Group();
      mg.position.set(mx, my, mz);
      mg.rotation.y = rotY;
      const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.30), matDarkMetal);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.20), screenMat);
      scr.rotation.y = -Math.PI / 2;
      scr.position.x = -0.072;
      mg.add(caseMesh, scr);
      cabin.add(mg);
    };
    buildMonitor(cw * 0.5 - 0.26, 0.69, 0.22, matRadarScreen, 0.12);
    buildMonitor(cw * 0.5 - 0.26, 0.67, -0.14, matSonarScreen, -0.22);

    // (3) Clipboards holding Nautical Chart & Tide Table (夹在板上的海图与潮汐表)
    const chartBoard = new THREE.Group();
    chartBoard.position.set(cw * 0.5 - 0.32, 0.56, -0.42);
    chartBoard.rotation.set(0.12, 0.25, 0.18);
    const cbWood1 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.018, 0.24), matWood);
    const cbSheet1 = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.20), matChart);
    cbSheet1.rotation.x = -Math.PI / 2;
    cbSheet1.position.y = 0.012;
    chartBoard.add(cbWood1, cbSheet1);
    cabin.add(chartBoard);

    // Tide table clipboard hanging on aft interior bulkhead
    const tideBoard = new THREE.Group();
    tideBoard.position.set(-cw * 0.5 + 0.10, 0.88, 0.32);
    const cbWood2 = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.30, 0.22), matWood);
    const cbSheet2 = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.26), matTide);
    cbSheet2.rotation.y = Math.PI / 2;
    cbSheet2.position.x = 0.012;
    tideBoard.add(cbWood2, cbSheet2);
    cabin.add(tideBoard);

    // (4) Thermos Flask & Enamel Mug on dashboard shelf (保温壶与搪瓷杯)
    const thermos = new THREE.Group();
    thermos.position.set(cw * 0.5 - 0.42, 0.54, 0.46);
    const tBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.055, 0.24, 12),
      createToonMaterial({ color: 0xd6dfe0, warmRim: 0.3 })
    );
    tBody.position.y = 0.12;
    const tCap = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.053, 0.065, 12), matThermos);
    tCap.position.y = 0.26;
    thermos.add(tBody, tCap);
    cabin.add(thermos);

    const mug = new THREE.Group();
    mug.position.set(cw * 0.5 - 0.44, 0.54, 0.32);
    const mBody = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.042, 0.09, 12), matEnamelMug);
    mBody.position.y = 0.045;
    const mRim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.006, 6, 12), matCabinTrim);
    mRim.rotation.x = Math.PI / 2;
    mRim.position.y = 0.09;
    const mHandle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 6, 10, Math.PI), matEnamelMug);
    mHandle.rotation.z = -Math.PI / 2;
    mHandle.position.set(-0.044, 0.048, 0);
    mug.add(mBody, mRim, mHandle);
    cabin.add(mug);

    // (5) Yellow Raincoat hanging on a wall hook inside doorway (挂在钩上的黄色雨衣)
    const raincoat = new THREE.Group();
    raincoat.position.set(-cw * 0.5 + 0.14, 1.08, 0.12);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), matDarkMetal);
    hook.position.set(-0.04, 0.12, 0);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 9), matYellowRaincoat);
    hood.position.set(0.02, 0.06, 0);
    const coatBody = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 10), matYellowRaincoat);
    coatBody.scale.set(0.65, 1.0, 1.05);
    coatBody.position.set(0.02, -0.30, 0);
    const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.38, 8), matYellowRaincoat);
    sleeveL.position.set(0.04, -0.18, 0.11);
    sleeveL.rotation.x = 0.22;
    raincoat.add(hook, hood, coatBody, sleeveL);
    cabin.add(raincoat);

    // (6) Sea-Safety Talisman & Catch Photograph stuck beside the window (贴在窗边的护身符与渔获照片)
    const talisman = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.19), matTalisman);
    talisman.position.set(cw * 0.38, 1.15, -cd * 0.5 + 0.06);
    talisman.rotation.z = 0.08;
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.14, 5),
      createToonMaterial({ color: 0xd94432 })
    );
    cord.position.set(cw * 0.38, 1.28, -cd * 0.5 + 0.06);
    cabin.add(talisman, cord);

    const catchPhoto = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.15), matPhoto);
    catchPhoto.position.set(cw * 0.14, 0.74, -cd * 0.5 + 0.06);
    catchPhoto.rotation.z = -0.07;
    cabin.add(catchPhoto);

    // Cabin Roof Equipment: Mast, Whip Antennas, Radar Dome (桅杆、天线、雷达罩)
    const radarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.16, 16), matCabinWhite);
    radarDome.position.set(0.22, ch + 0.16, 0);
    cabin.add(radarDome);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.35, 8), matCabinWhite);
    mast.position.set(-0.12, ch + 0.72, 0);
    const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.75, 6), matCabinWhite);
    crossArm.rotation.x = Math.PI / 2;
    crossArm.position.set(-0.12, ch + 1.05, 0);
    cabin.add(mast, crossArm);

    for (const az of [-0.42, 0.42]) {
      const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.014, 1.55, 6), matAwningPipe);
      whip.position.set(-0.24, ch + 0.80, az);
      whip.rotation.z = -0.14;
      cabin.add(whip);
    }

    if (addSunbeam) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 2.2), cabinSunbeamMat);
      beam.position.set(0.12, 0.88, 0.05);
      beam.rotation.z = 0.48;
      beam.renderOrder = 6;
      cabin.add(beam);
    }

    return cabin;
  };

  /**
   * Adds aft sun-awning steel pipe frame & canopy, lifebuoys, and old tire fenders to a cabin boat.
   */
  const addExteriorRigging = (boatGroup, length, halfBeam, hasAwningCloth = true) => {
    // Tubular steel awning frame over aft deck (遮阳铁架)
    const frameX0 = -length * 0.44;
    const frameX1 = -0.35;
    const frameW = halfBeam * 1.52;
    const frameH = 1.48;
    for (const fx of [frameX0, frameX1]) {
      for (const fz of [-frameW * 0.5, frameW * 0.5]) {
        const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, frameH, 7), matAwningPipe);
        stanchion.position.set(fx, 0.25 + frameH * 0.5, fz);
        boatGroup.add(stanchion);
      }
      const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, frameW, 7), matAwningPipe);
      cross.rotation.x = Math.PI / 2;
      cross.position.set(fx, 0.25 + frameH, 0);
      boatGroup.add(cross);
    }
    for (const fz of [-frameW * 0.5, 0, frameW * 0.5]) {
      const runner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, frameX1 - frameX0 + 0.16, 7),
        matAwningPipe
      );
      runner.rotation.z = Math.PI / 2;
      runner.position.set((frameX0 + frameX1) * 0.5, 0.25 + frameH, fz);
      boatGroup.add(runner);
    }
    if (hasAwningCloth) {
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(frameX1 - frameX0 + 0.14, frameW + 0.10),
        matAwningCloth
      );
      cloth.rotation.x = -Math.PI / 2;
      cloth.position.set((frameX0 + frameX1) * 0.5, 0.27 + frameH, 0);
      cloth.castShadow = true;
      boatGroup.add(cloth);
    }

    // Orange-white lifebuoys mounted on cabin/hull sides (船舷挂有橙白色救生圈)
    for (const sz of [-1, 1]) {
      const lb = createLifebuoyMesh(matLifebuoyOrange, matCabinWhite);
      lb.position.set(0.35, 0.68, sz * (halfBeam * 0.78));
      lb.rotation.x = sz * 0.12;
      boatGroup.add(lb);
    }

    // Old tire fenders hung along gunwales facing the seawall (旧轮胎护舷)
    const fenderTires = [];
    const tireGeom = new THREE.TorusGeometry(0.22, 0.08, 8, 14);
    for (const fx of [-length * 0.26, length * 0.14]) {
      const tire = new THREE.Mesh(tireGeom, matTire);
      tire.position.set(fx, 0.18, -halfBeam * 0.96);
      tire.rotation.x = 0.15;
      boatGroup.add(tire);
      fenderTires.push(tire);
    }
    return fenderTires;
  };

  const boats = [];

  // =========================================================================
  // Boat 1: Small White Open Coastal Skiff at Inner L-Corner Berth (x=-2.2, z=4.4)
  // =========================================================================
  {
    const b1 = new THREE.Group();
    b1.name = 'SkiffBoat1';
    b1.position.set(-2.3, 0.06, 4.4);
    b1.rotation.y = -Math.PI / 2 + 0.06; // Bow pointing north/outward, port side near West Quay

    const hull = new THREE.Mesh(createJapaneseHullGeometry(3.7, 0.78, 0.72), matHull);
    hull.castShadow = true;
    hull.receiveShadow = true;
    b1.add(hull);

    // Wooden thwarts, outboard motor, blue basket, oar & lifebuoy
    for (const tx of [-0.65, 0.35]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 1.24), matWood);
      bench.position.set(tx, 0.26, 0);
      b1.add(bench);
    }
    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.26), matDarkMetal);
    motor.position.set(-1.88, 0.42, 0);
    const propShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 7), matDarkMetal);
    propShaft.position.set(-1.92, 0.02, 0);
    b1.add(motor, propShaft);

    const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 2.2, 7), matWood);
    oar.rotation.z = Math.PI / 2;
    oar.rotation.y = 0.14;
    oar.position.set(-0.1, 0.31, 0.25);
    b1.add(oar);

    const lb1 = createLifebuoyMesh(matLifebuoyOrange, matCabinWhite);
    lb1.rotation.x = Math.PI / 2;
    lb1.position.set(0.88, 0.32, 0);
    b1.add(lb1);

    const tireGeom = new THREE.TorusGeometry(0.20, 0.075, 8, 14);
    for (const fx of [-0.8, 0.6]) {
      const t = new THREE.Mesh(tireGeom, matTire);
      t.position.set(fx, 0.18, -0.78);
      b1.add(t);
    }

    root.add(b1);
    boats.push({
      group: b1,
      baseX: -2.3,
      baseZ: 4.4,
      baseYaw: -Math.PI / 2 + 0.06,
      length: 3.7,
      bowWorldOffset: new THREE.Vector3(0, 0.38, 1.75),
      isCruiser: false,
    });
  }

  // =========================================================================
  // Boat 2: White Cabin Coastal Fishing Boat (x=-2.1, z=0.4)
  // =========================================================================
  {
    const b2 = new THREE.Group();
    b2.name = 'CabinBoat2';
    b2.position.set(-2.1, 0.08, 0.4);
    // Oriented parallel to West Quay (bow pointing South +Z so port/door faces viewer & quay!)
    b2.rotation.y = -Math.PI / 2 - 0.03;

    const hull = new THREE.Mesh(createJapaneseHullGeometry(4.9, 1.02, 0.86), matHull);
    hull.castShadow = true;
    hull.receiveShadow = true;
    b2.add(hull);

    const cabin = buildWheelhouse({ cw: 1.68, ch: 1.46, cd: 1.36, accentTrim: false, addSunbeam: true });
    cabin.position.set(0.32, 0.24, 0);
    b2.add(cabin);

    addExteriorRigging(b2, 4.9, 1.02, true);

    root.add(b2);
    boats.push({
      group: b2,
      baseX: -2.1,
      baseZ: 0.4,
      baseYaw: -Math.PI / 2 - 0.03,
      length: 4.9,
      bowWorldOffset: new THREE.Vector3(0, 0.46, 2.3),
      isCruiser: false,
    });
  }

  // =========================================================================
  // Boat 3: Sport Angling Boat with Wheelhouse & Rod Holders (游钓船, x=-1.9, z=-3.5)
  // =========================================================================
  {
    const b3 = new THREE.Group();
    b3.name = 'AnglingBoat3';
    b3.position.set(-1.9, 0.08, -3.5);
    b3.rotation.y = -Math.PI / 2 + 0.04;

    const hull = new THREE.Mesh(createJapaneseHullGeometry(5.2, 1.08, 0.88), matHull);
    hull.castShadow = true;
    hull.receiveShadow = true;
    b3.add(hull);

    const cabin = buildWheelhouse({ cw: 1.82, ch: 1.50, cd: 1.42, accentTrim: true, addSunbeam: false });
    cabin.position.set(0.28, 0.24, 0);
    b3.add(cabin);

    addExteriorRigging(b3, 5.2, 1.08, false); // Exposed tubular awning iron frame (遮阳铁架)

    // Angling fishing rods in stern holders
    for (const rz of [-0.55, 0.55]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.018, 2.1, 6), matDarkMetal);
      rod.position.set(-2.1, 1.15, rz);
      rod.rotation.z = 0.45;
      rod.rotation.x = rz * 0.25;
      b3.add(rod);
    }

    // Cabin roof handrail (where one of our seagulls perches!)
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.35, 6), matAwningPipe);
    rail.rotation.z = Math.PI / 2;
    rail.position.set(0.32, 1.84, 0.58);
    b3.add(rail);

    root.add(b3);
    boats.push({
      group: b3,
      baseX: -1.9,
      baseZ: -3.5,
      baseYaw: -Math.PI / 2 + 0.04,
      length: 5.2,
      bowWorldOffset: new THREE.Vector3(0, 0.48, 2.45),
      isCruiser: false,
    });
  }

  // =========================================================================
  // Boat 4: Outermost Active White Cabin Fishing Boat (不时解缆出港兜一圈再回原泊位系好, x=-1.6, z=-7.0)
  // =========================================================================
  let wakeTrailMesh = null;
  let wakeTrailMat = null;
  {
    const b4 = new THREE.Group();
    b4.name = 'ActiveFishingBoat4';
    b4.position.set(-1.6, 0.08, -7.0);
    b4.rotation.y = 0.05; // Facing East (+X) ready to depart around the short breakwater!

    const hull = new THREE.Mesh(createJapaneseHullGeometry(5.3, 1.06, 0.88), matHull);
    hull.castShadow = true;
    hull.receiveShadow = true;
    b4.add(hull);

    const cabin = buildWheelhouse({ cw: 1.74, ch: 1.48, cd: 1.40, accentTrim: true, addSunbeam: false });
    cabin.position.set(0.30, 0.24, 0);
    b4.add(cabin);

    addExteriorRigging(b4, 5.3, 1.06, true);

    // Cel-shaded White Stern V-Wake Ribbon attached behind Boat 4 when cruising (船尾拖出白色航迹)
    wakeTrailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          if (uOpacity < 0.01) discard;
          // tx: 0 right at Boat #4 stern (vUv.x == 1), 1 at far trailing end (vUv.x == 0)
          float tx = 1.0 - vUv.x;
          float spread = 0.10 + tx * 0.38;
          float dCenter = abs(vUv.y - 0.5);
          // V-arms + center prop wash
          float arm = smoothstep(0.075, 0.018, abs(dCenter - spread));
          float centerFoam = smoothstep(0.16 * (1.0 - tx * 0.55), 0.018, dCenter);
          float breakup = step(0.26, sin(tx * 24.0 - uTime * 9.0 + cos(vUv.y * 14.0)) * 0.5 + 0.5 + (1.0 - tx) * 0.42);
          float fade = (1.0 - smoothstep(0.18, 1.0, tx)) * uOpacity;
          float a = clamp((arm * 0.85 + centerFoam * 0.9) * breakup * fade, 0.0, 0.88);
          gl_FragColor = vec4(vec3(0.95, 0.99, 0.99), a);
        }
      `,
    });
    const wakeGeom = new THREE.PlaneGeometry(7.2, 4.4, 12, 4);
    wakeGeom.rotateX(-Math.PI / 2);
    wakeTrailMesh = new THREE.Mesh(wakeGeom, wakeTrailMat);
    wakeTrailMesh.position.set(-6.1, -0.02, 0);
    wakeTrailMesh.renderOrder = 5;
    b4.add(wakeTrailMesh);

    root.add(b4);
    boats.push({
      group: b4,
      baseX: -1.6,
      baseZ: -7.0,
      baseYaw: 0.05,
      length: 5.3,
      bowWorldOffset: new THREE.Vector3(-2.4, 0.48, 0),
      isCruiser: true,
      wakeTrailMat,
    });
  }

  // =========================================================================
  // Overturned Wooden Sampan on the Slipway (斜坡式滑道上半拖上岸、倒扣着的小木舢板)
  // Positioned so our harbor cat shelters snugly underneath!
  // =========================================================================
  let sampanGroup = null;
  {
    sampanGroup = new THREE.Group();
    sampanGroup.name = 'OverturnedWoodenSampan';
    sampanGroup.position.set(-8.6, 1.12, 11.8);
    sampanGroup.rotation.z = -Math.atan2(2.45, 8.2) + 0.06;
    sampanGroup.rotation.y = 0.14;
    sampanGroup.rotation.x = Math.PI + 0.14; // Upside down, tilted slightly so open hollow faces viewer!

    const matAgedWood = createToonMaterial({
      color: 0x8b684b,
      side: THREE.DoubleSide,
      wetness: 0.55,
      warmRim: 0.16,
    });
    const sampanHull = new THREE.Mesh(createJapaneseHullGeometry(3.15, 0.68, 0.54), matAgedWood);
    sampanHull.castShadow = true;
    sampanHull.receiveShadow = true;
    sampanGroup.add(sampanHull);

    // Wooden chock blocks propping the overturned sampan off the concrete ramp
    const chock1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 1.35), matWood);
    chock1.position.set(-9.3, 1.05, 11.8);
    const chock2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 1.35), matWood);
    chock2.position.set(-7.8, 0.62, 11.8);
    root.add(chock1, chock2);
    root.add(sampanGroup);
  }

  // =========================================================================
  // Distant Fishing Boat beyond the Outer Breakwater (远处防波堤外也不时有渔船驶过)
  // =========================================================================
  const distantBoat = new THREE.Group();
  distantBoat.name = 'DistantOuterBoat';
  {
    const matMistyHull = createToonMaterial({ color: 0xeaf4f5, warmRim: 0.1 });
    const matMistyAccent = createToonMaterial({ color: 0x6797a6, warmRim: 0.08 });
    const dh = new THREE.Mesh(createJapaneseHullGeometry(2.6, 0.52, 0.44), matMistyHull);
    const dc = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.68), matMistyHull);
    dc.position.set(0.15, 0.42, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.10, 0.96), matMistyAccent);
    stripe.position.y = 0.08;
    const dmast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.75, 6), matMistyHull);
    dmast.position.set(0.1, 0.95, 0);
    distantBoat.add(dh, dc, stripe, dmast);
    distantBoat.position.set(10.0, 0.04, -17.1);
    root.add(distantBoat);
  }

  scene.add(root);

  return {
    root,
    boats,
    sampanPos: new THREE.Vector3(-8.85, 1.02, 11.85),
    distantBoat,
  };
}
