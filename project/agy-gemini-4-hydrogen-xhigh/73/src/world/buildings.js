import * as THREE from 'three';
import { LAYOUT, PALETTE, mulberry32 } from '../scene/constants.js';
import { addOutline, createAnimeMaterial, createSmoothOutline, globalToonUniforms } from '../materials/toonMaterials.js';
import {
  createBlackboardTexture,
  createClockFaceTexture,
  createCorrugatedTexture,
  createRoofTileTexture,
  createScaleDialTexture,
  createTimetableTexture,
  createWoodPlankTexture,
} from '../textures/proceduralTextures.js';

function createCausticsShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uSunStrength: globalToonUniforms.uSunStrength,
      uCloudDim: globalToonUniforms.uCloudDim,
      uOpacityBase: { value: 0.48 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunStrength;
      uniform float uCloudDim;
      uniform float uOpacityBase;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 5.2;
        float c1 = sin(p.x * 2.1 + uTime * 1.4 + cos(p.y * 1.9 - uTime * 1.1));
        float c2 = cos(p.y * 2.6 - uTime * 1.2 + sin(p.x * 2.3 + uTime * 0.9));
        float web = smoothstep(0.35, 0.85, 0.5 + 0.25 * (c1 + c2));
        float edgeFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x)
                       * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = web * edgeFade * uOpacityBase * uSunStrength * (1.0 - uCloudDim * 0.55);
        vec3 col = vec3(0.76, 0.97, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createSunbeamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uSunStrength: globalToonUniforms.uSunStrength,
      uCloudDim: globalToonUniforms.uCloudDim,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSunStrength;
      uniform float uCloudDim;
      varying vec2 vUv;
      void main() {
        // Vertical fade from window top (vUv.y=1) to floor (vUv.y=0) + soft horizontal edges
        float horiz = sin(vUv.x * 3.14159);
        float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float shimmer = 0.86 + 0.14 * sin(vUv.x * 12.0 + uTime * 2.2);
        float alpha = horiz * vert * shimmer * 0.24 * uSunStrength * (1.0 - uCloudDim * 0.6);
        gl_FragColor = vec4(1.0, 0.93, 0.74, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createBuildings(scene) {
  const root = new THREE.Group();
  root.name = 'HarborBuildings';
  scene.add(root);

  const corrTex = createCorrugatedTexture('#dce3e4', '#c5d1d4');
  const roofMetalTex = createCorrugatedTexture('#628492', '#52717e');
  const roofTileTex = createRoofTileTexture('#4e7585');
  const woodTex = createWoodPlankTexture('#bf9468', '#966b43');
  const blackboardTex = createBlackboardTexture();
  const timetableTex = createTimetableTexture();
  const clockTex = createClockFaceTexture();

  const warehouseWallMat = createAnimeMaterial({
    color: 0xffffff,
    map: corrTex,
    wetness: 0.22,
    rimStrength: 0.18,
  });
  const warehouseRoofMat = createAnimeMaterial({
    color: 0xffffff,
    map: roofMetalTex,
    wetness: 0.42,
    rimStrength: 0.22,
  });
  const frameTealMat = createAnimeMaterial({
    color: 0x4b7788,
    wetness: 0.28,
  });
  const woodMat = createAnimeMaterial({
    color: 0xffffff,
    map: woodTex,
    wetness: 0.12,
  });
  const interiorFloorMat = createAnimeMaterial({
    color: 0xaab9be,
    wetness: 0.55,
    rimStrength: 0.08,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: 0xdff5f9,
    transparent: true,
    opacity: 0.18,
    shininess: 95,
    specular: 0xffffff,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // =========================================================================
  // 1. Fishery Co-op Warehouse (渔协仓库, Section 7.1)
  // Footprint: X in [-14.2, -8.4], Z in [-1.8, 5.2], Floor Y = 1.40
  // =========================================================================
  const wh = new THREE.Group();
  wh.name = 'FisheryCoopWarehouse';
  wh.position.set(-11.3, LAYOUT.QUAY_Y, 1.7); // local X in [-2.9, 2.9], Z in [-3.5, 3.5]
  root.add(wh);

  const whW = 5.8;
  const whD = 7.0;
  const whH = 3.45;

  // Interior concrete floor & glossy interior puddles + scattered ice chunks
  const whFloor = new THREE.Mesh(new THREE.BoxGeometry(whW - 0.15, 0.06, whD - 0.15), interiorFloorMat);
  whFloor.position.y = 0.03;
  whFloor.receiveShadow = true;
  wh.add(whFloor);

  const whPuddleMat = createAnimeMaterial({
    color: 0x99cdd6,
    transparent: true,
    opacity: 0.65,
    wetness: 0.85,
  });
  for (const [px, pz, rx, rz] of [
    [0.8, 0.3, 1.2, 1.6],
    [-0.5, -1.1, 0.85, 0.95],
  ]) {
    const pd = new THREE.Mesh(new THREE.CircleGeometry(1, 20), whPuddleMat);
    pd.rotation.x = -Math.PI * 0.5;
    pd.scale.set(rx, rz, 1);
    pd.position.set(px, 0.068, pz);
    wh.add(pd);
  }

  // Scattered crushed ice chunks on warehouse floor
  const iceMat = createAnimeMaterial({
    color: 0xeafbff,
    emissive: 0xc2eff7,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.88,
    wetness: 0.7,
  });
  const iceRng = mulberry32(414);
  const iceGeo = new THREE.OctahedronGeometry(0.065, 0);
  const iceInst = new THREE.InstancedMesh(iceGeo, iceMat, 36);
  const iceDummy = new THREE.Object3D();
  for (let i = 0; i < 36; i++) {
    iceDummy.position.set(
      -1.2 + iceRng() * 3.4,
      0.08,
      -1.8 + iceRng() * 3.6
    );
    iceDummy.rotation.set(iceRng() * 3, iceRng() * 3, iceRng() * 3);
    const s = 0.6 + iceRng() * 0.9;
    iceDummy.scale.set(s, s * 0.6, s);
    iceDummy.updateMatrix();
    iceInst.setMatrixAt(i, iceDummy.matrix);
  }
  wh.add(iceInst);

  // Walls: Back wall (-X), North wall (-Z), South wall (+Z with high clerestory windows!), Front wall (+X with wide rolling shutter)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, whH, whD), warehouseWallMat);
  backWall.position.set(-whW * 0.5 + 0.09, whH * 0.5, 0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  wh.add(backWall);

  const northWall = new THREE.Mesh(new THREE.BoxGeometry(whW, whH, 0.18), warehouseWallMat);
  northWall.position.set(0, whH * 0.5, -whD * 0.5 + 0.09);
  northWall.castShadow = true;
  northWall.receiveShadow = true;
  wh.add(northWall);

  // South wall (+Z) built with two high clerestory window openings (allowing golden sunbeams through!)
  const southLower = new THREE.Mesh(new THREE.BoxGeometry(whW, 2.25, 0.18), warehouseWallMat);
  southLower.position.set(0, 1.125, whD * 0.5 - 0.09);
  southLower.castShadow = true;
  southLower.receiveShadow = true;
  wh.add(southLower);
  const southTop = new THREE.Mesh(new THREE.BoxGeometry(whW, 0.42, 0.18), warehouseWallMat);
  southTop.position.set(0, whH - 0.21, whD * 0.5 - 0.09);
  wh.add(southTop);
  for (const px of [-2.4, 0, 2.4]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.78, 0.18), warehouseWallMat);
    pillar.position.set(px, 2.64, whD * 0.5 - 0.09);
    wh.add(pillar);
  }
  // Clerestory glass panes on South wall
  for (const wx of [-1.2, 1.2]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), glassMat);
    pane.position.set(wx, 2.64, whD * 0.5 - 0.09);
    wh.add(pane);
  }

  // Front wall (+X) with wide open doorway (Z in [-1.8, +1.8]) + half-raised rolling shutter!
  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, whH, 1.7), warehouseWallMat);
  frontLeft.position.set(whW * 0.5 - 0.09, whH * 0.5, -2.65);
  frontLeft.castShadow = true;
  wh.add(frontLeft);

  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(0.18, whH, 1.7), warehouseWallMat);
  frontRight.position.set(whW * 0.5 - 0.09, whH * 0.5, 2.65);
  frontRight.castShadow = true;
  wh.add(frontRight);

  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 3.6), warehouseWallMat);
  frontHeader.position.set(whW * 0.5 - 0.09, whH - 0.325, 0);
  wh.add(frontHeader);

  // Half-raised corrugated rolling shutter (Y = 1.65 to 2.80, leaving bottom 1.65m wide open!)
  const shutterBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 3.72), frameTealMat);
  shutterBox.position.set(whW * 0.5 - 0.02, 2.84, 0);
  createSmoothOutline(shutterBox, 0.012);
  wh.add(shutterBox);

  const shutterMat = createAnimeMaterial({
    color: 0xffffff,
    map: createCorrugatedTexture('#aebec4', '#94a6ad'),
    wetness: 0.3,
  });
  const shutterCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 3.54), shutterMat);
  shutterCurtain.position.set(whW * 0.5 - 0.08, 2.18, 0);
  shutterCurtain.castShadow = true;
  wh.add(shutterCurtain);

  const shutterBottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 3.58), frameTealMat);
  shutterBottomBar.position.set(whW * 0.5 - 0.08, 1.54, 0);
  wh.add(shutterBottomBar);

  // Pitched corrugated steel roof + high side skylight eaves
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, whD + 0.6), warehouseRoofMat);
  roofL.position.set(-1.55, whH + 0.42, 0);
  roofL.rotation.z = 0.28;
  roofL.castShadow = true;
  roofL.receiveShadow = true;
  createSmoothOutline(roofL, 0.016);
  wh.add(roofL);

  const roofR = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, whD + 0.6), warehouseRoofMat);
  roofR.position.set(1.55, whH + 0.42, 0);
  roofR.rotation.z = -0.28;
  roofR.castShadow = true;
  roofR.receiveShadow = true;
  createSmoothOutline(roofR, 0.016);
  wh.add(roofR);

  // Gable triangles
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-whW * 0.5, 0);
  gableShape.lineTo(0, 0.92);
  gableShape.lineTo(whW * 0.5, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.16, bevelEnabled: false });
  for (const gz of [-whD * 0.5, whD * 0.5 - 0.16]) {
    const gb = new THREE.Mesh(gableGeo, warehouseWallMat);
    gb.position.set(0, whH, gz);
    wh.add(gb);
  }

  // Interior Ceiling Water-Reflection Caustics (10.1 & 7.1)
  const whCausticsMat = createCausticsShaderMaterial();
  const whCaustics = new THREE.Mesh(new THREE.PlaneGeometry(whW - 0.8, whD - 0.8), whCausticsMat);
  whCaustics.rotation.x = Math.PI * 0.5;
  whCaustics.position.set(0, whH - 0.08, 0);
  wh.add(whCaustics);

  // Interior Pale Golden Volumetric Sunbeams from South high windows (7.1 & 8.2)
  const sunbeamMat = createSunbeamMaterial();
  for (const sx of [-1.2, 1.2]) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.6), sunbeamMat);
    beam.position.set(sx - 0.35, 1.52, whD * 0.5 - 1.55);
    beam.rotation.x = 0.62;
    beam.rotation.y = 0.35;
    beam.renderOrder = 6;
    wh.add(beam);
  }

  // --- Warehouse Interior Props ---
  // Auction Price Blackboard on back wall facing out the shutter door
  const bbFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 2.04), woodMat);
  bbFrame.position.set(-whW * 0.5 + 0.24, 1.28, 0.1);
  wh.add(bbFrame);
  const bbFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 1.1),
    createAnimeMaterial({ color: 0xffffff, map: blackboardTex, wetness: 0.06 })
  );
  bbFace.rotation.y = Math.PI * 0.5;
  bbFace.position.set(-whW * 0.5 + 0.29, 1.28, 0.1);
  wh.add(bbFace);

  // 2 Chest Ice Freezers (冰柜) along north wall
  const freezerMat = createAnimeMaterial({ color: 0xf2f6f7, wetness: 0.22 });
  for (let i = 0; i < 2; i++) {
    const fz = new THREE.Group();
    fz.position.set(-1.35 + i * 1.65, 0.06, -2.75);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.78, 0.85), freezerMat);
    body.position.y = 0.39;
    createSmoothOutline(body, 0.012);
    fz.add(body);
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(1.46, 0.08, 0.88),
      createAnimeMaterial({ color: 0xdbe6ea, wetness: 0.25 })
    );
    lid.position.y = 0.82;
    fz.add(lid);
    wh.add(fz);
  }

  // Platform / Dial Fish Scale (磅秤) in center-left
  const scaleGroup = new THREE.Group();
  scaleGroup.position.set(-0.35, 0.06, -1.05);
  const scaleMat = createAnimeMaterial({ color: 0x5c7c88, wetness: 0.25 });
  const scaleBase = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.65), scaleMat);
  scaleBase.position.y = 0.07;
  const scalePost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.05, 8), scaleMat);
  scalePost.position.set(-0.22, 0.58, 0);
  const scaleDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16),
    createAnimeMaterial({ color: 0xe6ecee, wetness: 0.1 })
  );
  scaleDial.rotation.z = Math.PI * 0.5;
  scaleDial.position.set(-0.2, 1.18, 0);
  const scaleDialFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 16),
    createAnimeMaterial({ color: 0xffffff, map: createScaleDialTexture() })
  );
  scaleDialFace.rotation.y = Math.PI * 0.5;
  scaleDialFace.position.set(-0.155, 1.18, 0);
  scaleGroup.add(scaleBase, scalePost, scaleDial, scaleDialFace);
  wh.add(scaleGroup);

  // Stacked Plastic Fish Crates inside warehouse (成垛鱼箱)
  const crateWhiteMat = createAnimeMaterial({ color: 0xf1f5f6, wetness: 0.35 });
  const crateBlueMat = createAnimeMaterial({ color: 0x4b93b8, wetness: 0.35 });
  const addCrateStack = (x, z, count, rotY) => {
    for (let k = 0; k < count; k++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.28, 0.48),
        k % 2 === 0 ? crateWhiteMat : crateBlueMat
      );
      m.position.set(x, 0.2 + k * 0.285, z);
      m.rotation.y = rotY + (k % 2 === 0 ? 0.03 : -0.04);
      m.castShadow = true;
      createSmoothOutline(m, 0.01);
      wh.add(m);
    }
  };
  addCrateStack(-1.8, 1.9, 3, 0.1);
  addCrateStack(-0.9, 2.35, 2, -0.08);
  addCrateStack(0.85, -1.65, 3, 0.22);

  // Wall-hung Rubber Rain Boots (墙上挂着雨靴)
  const bootMat = createAnimeMaterial({ color: 0xe2a83c, wetness: 0.38 });
  const pegRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.2), woodMat);
  pegRail.position.set(-whW * 0.5 + 0.22, 1.45, -1.65);
  wh.add(pegRail);
  for (const bz of [-1.85, -1.45]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.34, 8), bootMat);
    leg.position.set(-whW * 0.5 + 0.3, 1.22, bz);
    leg.rotation.z = 0.08;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), bootMat);
    foot.position.set(-whW * 0.5 + 0.34, 1.06, bz);
    wh.add(leg, foot);
  }

  // =========================================================================
  // 2. Ferry Waiting Room (候船室, Section 7.2)
  // Footprint: X in [-13.5, -8.8], Z in [-7.4, -3.2], Floor Y = 1.40
  // =========================================================================
  const wr = new THREE.Group();
  wr.name = 'FerryWaitingRoom';
  wr.position.set(-11.15, LAYOUT.QUAY_Y, -5.3); // local X in [-2.35, 2.35], Z in [-2.1, 2.1]
  root.add(wr);

  const wrW = 4.7;
  const wrD = 4.2;
  const wrH = 2.75;

  const wrFloor = new THREE.Mesh(new THREE.BoxGeometry(wrW, 0.08, wrD), woodMat);
  wrFloor.position.y = 0.04;
  wrFloor.receiveShadow = true;
  wr.add(wrFloor);

  const wrWallMat = createAnimeMaterial({ color: 0xf0ebe0, wetness: 0.16 });
  const wrRoofMat = createAnimeMaterial({ color: 0xffffff, map: roofTileTex, wetness: 0.4 });

  // Solid Back (-X) and North (-Z) walls; Floor-to-ceiling Glass on Front (+X) & Alley (+Z)!
  const wrBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, wrH, wrD), wrWallMat);
  wrBackWall.position.set(-wrW * 0.5 + 0.08, wrH * 0.5, 0);
  wrBackWall.castShadow = true;
  wrBackWall.receiveShadow = true;
  wr.add(wrBackWall);

  const wrNorthWall = new THREE.Mesh(new THREE.BoxGeometry(wrW, wrH, 0.16), wrWallMat);
  wrNorthWall.position.set(0, wrH * 0.5, -wrD * 0.5 + 0.08);
  wrNorthWall.castShadow = true;
  wrNorthWall.receiveShadow = true;
  wr.add(wrNorthWall);

  // Floor-to-ceiling window mullions & crystal-clear glass (+X & +Z)
  const addWindowWall = (x, z, len, rotY, openDoorOffset = null) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    // Low concrete/wood sill (0.14m) & header beam
    const sill = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.12), frameTealMat);
    sill.position.y = 0.07;
    const head = new THREE.Mesh(new THREE.BoxGeometry(len, 0.18, 0.14), frameTealMat);
    head.position.y = wrH - 0.09;
    g.add(sill, head);

    // Vertical slender mullions
    for (let px = -len * 0.5; px <= len * 0.5 + 0.01; px += len / 3) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, wrH, 0.1), frameTealMat);
      post.position.set(px, wrH * 0.5, 0);
      g.add(post);
    }

    // Clear glass panes (skip door bay if openDoorOffset is specified)
    const paneW = len / 3 - 0.08;
    for (let i = 0; i < 3; i++) {
      if (openDoorOffset === i) continue;
      const cx = -len * 0.5 + (i + 0.5) * (len / 3);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(paneW, wrH - 0.3), glassMat);
      pane.position.set(cx, wrH * 0.5, 0);
      g.add(pane);
    }
    wr.add(g);
  };

  addWindowWall(wrW * 0.5 - 0.06, 0, wrD, Math.PI * 0.5, 2); // Open sliding door on south bay!
  addWindowWall(0, wrD * 0.5 - 0.06, wrW, 0, null);

  // Pitched Japanese tiled roof over Waiting Room
  const wrRoofShape = new THREE.Shape();
  wrRoofShape.moveTo(-wrW * 0.58, 0);
  wrRoofShape.lineTo(0, 0.85);
  wrRoofShape.lineTo(wrW * 0.58, 0);
  wrRoofShape.lineTo(wrW * 0.54, -0.08);
  wrRoofShape.lineTo(0, 0.75);
  wrRoofShape.lineTo(-wrW * 0.54, -0.08);
  wrRoofShape.closePath();
  const wrRoofGeo = new THREE.ExtrudeGeometry(wrRoofShape, {
    depth: wrD + 0.7,
    bevelEnabled: false,
  });
  wrRoofGeo.translate(0, 0, -(wrD + 0.7) * 0.5);
  const wrRoof = new THREE.Mesh(wrRoofGeo, wrRoofMat);
  wrRoof.position.set(0, wrH - 0.02, 0);
  wrRoof.castShadow = true;
  wrRoof.receiveShadow = true;
  addOutline(wrRoof, 0.015);
  wr.add(wrRoof);

  // --- Waiting Room Interior Details ---
  // 2 Wooden Benches (木长椅)
  const addBench = (bx, bz, rotY) => {
    const bg = new THREE.Group();
    bg.position.set(bx, 0.08, bz);
    bg.rotation.y = rotY;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.48), woodMat);
    seat.position.y = 0.42;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.42, 0.06), woodMat);
    back.position.set(0, 0.68, -0.21);
    back.rotation.x = -0.1;
    const legMat = createAnimeMaterial({ color: 0x3b4d56 });
    for (const lx of [-0.68, 0.68]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.42), legMat);
      leg.position.set(lx, 0.21, 0);
      bg.add(leg);
    }
    createSmoothOutline(seat, 0.008);
    bg.add(seat, back);
    wr.add(bg);
  };
  addBench(-0.2, -1.25, 0);
  addBench(-1.25, 0.45, Math.PI * 0.5);

  // Faded Ferry Timetable on back wall (航班时刻表)
  const ttPoster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.02),
    createAnimeMaterial({ color: 0xffffff, map: timetableTex, wetness: 0.04 })
  );
  ttPoster.rotation.y = Math.PI * 0.5;
  ttPoster.position.set(-wrW * 0.5 + 0.19, 1.48, -0.2);
  wr.add(ttPoster);

  // Slightly Tilted Wall Clock (略微歪斜的挂钟)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-wrW * 0.5 + 0.21, 2.24, 0.95);
  clockGroup.rotation.y = Math.PI * 0.5;
  clockGroup.rotation.z = 0.12; // Visibly crooked (~7 deg)
  const clockRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.06, 18),
    createAnimeMaterial({ color: 0x4c626d })
  );
  clockRim.rotation.x = Math.PI * 0.5;
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 18),
    createAnimeMaterial({ color: 0xffffff, map: clockTex })
  );
  clockFace.position.z = 0.034;
  clockGroup.add(clockRim, clockFace);
  wr.add(clockGroup);

  // Side wooden shelf/table holding Vintage Radio & Hot Water Kettle
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.68, 1.35), woodMat);
  counter.position.set(1.25, 0.42, -1.25);
  createSmoothOutline(counter, 0.01);
  wr.add(counter);

  // Vintage Radio (老式收音机)
  const radioGroup = new THREE.Group();
  radioGroup.position.set(1.22, 0.76, -1.45);
  radioGroup.rotation.y = -0.35;
  const radioBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.24, 0.44),
    createAnimeMaterial({ color: 0x865942, wetness: 0.2 })
  );
  radioBody.position.y = 0.12;
  const radioDial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 0.09),
    new THREE.MeshBasicMaterial({ color: 0xffdf99 })
  );
  radioDial.rotation.y = Math.PI * 0.5;
  radioDial.position.set(0.145, 0.15, 0);
  const radioAnt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.01, 0.38, 6),
    createAnimeMaterial({ color: 0xd0dde0 })
  );
  radioAnt.position.set(-0.08, 0.38, -0.14);
  radioAnt.rotation.z = 0.25;
  radioGroup.add(radioBody, radioDial, radioAnt);
  wr.add(radioGroup);

  // Hot Water Kettle / Thermos Pot (热水壶)
  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(1.26, 0.76, -0.82);
  const kettleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.28, 12),
    createAnimeMaterial({ color: 0xd9e3e6, wetness: 0.4 })
  );
  kettleBody.position.y = 0.14;
  const kettleLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.12, 0.06, 12),
    createAnimeMaterial({ color: 0x3b4e57 })
  );
  kettleLid.position.y = 0.3;
  kettleGroup.add(kettleBody, kettleLid);
  wr.add(kettleGroup);

  // Potted Green Pothos Plant in corner (一盆绿萝)
  const pothosGroup = new THREE.Group();
  pothosGroup.position.set(1.68, 0.08, 1.48);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.14, 0.32, 12),
    createAnimeMaterial({ color: 0xc26e4e, wetness: 0.18 })
  );
  pot.position.y = 0.16;
  pothosGroup.add(pot);
  const pothosMat = createAnimeMaterial({
    color: 0x5fb872,
    side: THREE.DoubleSide,
    wetness: 0.25,
    rimStrength: 0.22,
  });
  const leafGeo = new THREE.CircleGeometry(0.095, 6);
  leafGeo.scale(0.8, 1.3, 1);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rad = 0.08 + (i % 3) * 0.08;
    const leaf = new THREE.Mesh(leafGeo, pothosMat);
    leaf.position.set(Math.cos(a) * rad, 0.36 + (i % 4) * 0.07 - (i > 10 ? 0.12 : 0), Math.sin(a) * rad);
    leaf.rotation.set(-0.6 + (i % 3) * 0.25, a, 0.2);
    pothosGroup.add(leaf);
  }
  wr.add(pothosGroup);

  function update() {
    // Caustics and sunbeams read globalToonUniforms directly
  }

  return { group: root, update };
}
