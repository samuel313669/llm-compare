import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT, mappedToon } from './materials.js';
import { box, cyl, sph, outlineTree, hash } from './utils.js';
import { radarTex, fishfinderTex, chartTex, tideTex, photoTex, charmTex } from './textures.js';

function hullMesh(len, beam) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.92, 0.36, len * 0.7), MAT.hull);
  body.position.set(0, 0.16, 0.06);
  body.castShadow = true;
  g.add(body);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(beam * 0.46, len * 0.32, 4), MAT.hull);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(0, 0.16, -len * 0.42);
  bow.castShadow = true;
  g.add(bow);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.86, 0.34, 0.12), MAT.hull);
  stern.position.set(0, 0.16, len * 0.4);
  g.add(stern);
  const keel = new THREE.Mesh(new THREE.BoxGeometry(beam * 0.5, 0.12, len * 0.62), MAT.rust);
  keel.position.set(0, -0.02, 0.04);
  g.add(keel);
  return g;
}

function addCabinInterior(cabin, w, d) {
  box(cabin, MAT.wood, w * 0.92, 0.04, d * 0.92, 0, 0.02, 0);
  cyl(cabin, MAT.iron, 0.16, 0.16, 0.03, 0, 0.42, -d * 0.22, 16, Math.PI / 2, 0, 0);
  cyl(cabin, MAT.woodDark, 0.025, 0.025, 0.28, 0, 0.28, -d * 0.22, 8);

  const radar = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), mappedToon(radarTex()));
  radar.position.set(-w * 0.28, 0.48, -d * 0.38);
  radar.userData.noOutline = true;
  cabin.add(radar);
  const glowR = new THREE.PointLight(0x66ffaa, 0.55, 1.6);
  glowR.position.copy(radar.position);
  cabin.add(glowR);

  const finder = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.18), mappedToon(fishfinderTex()));
  finder.position.set(w * 0.26, 0.46, -d * 0.38);
  finder.userData.noOutline = true;
  cabin.add(finder);

  const chart = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), mappedToon(chartTex()));
  chart.position.set(-w * 0.05, 0.5, d * 0.05);
  chart.rotation.x = -0.7;
  chart.userData.noOutline = true;
  cabin.add(chart);
  const tide = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.18), mappedToon(tideTex()));
  tide.position.set(w * 0.22, 0.52, d * 0.02);
  tide.rotation.x = -0.65;
  tide.userData.noOutline = true;
  cabin.add(tide);

  cyl(cabin, MAT.thermos, 0.045, 0.05, 0.16, -w * 0.28, 0.14, d * 0.22, 10);
  cyl(cabin, MAT.enamel, 0.04, 0.035, 0.07, -w * 0.16, 0.09, d * 0.24, 10);
  box(cabin, MAT.yellowCoat, 0.16, 0.38, 0.08, w * 0.38, 0.4, 0.08);

  const charm = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.12), mappedToon(charmTex()));
  charm.position.set(-w * 0.42, 0.52, 0.1);
  charm.rotation.y = Math.PI / 2;
  charm.userData.noOutline = true;
  cabin.add(charm);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.09), mappedToon(photoTex()));
  photo.position.set(-w * 0.42, 0.38, -0.08);
  photo.rotation.y = Math.PI / 2;
  photo.userData.noOutline = true;
  cabin.add(photo);

  const fill = new THREE.PointLight(0xfff1d0, 0.7, 2.2);
  fill.position.set(0, 0.55, 0);
  cabin.add(fill);
}

function makeBoat({ cabin = false, len = 2.6, beam = 0.95, name = 'boat' }) {
  const g = new THREE.Group();
  g.name = name;
  g.add(hullMesh(len, beam));

  box(g, MAT.wood, beam * 0.78, 0.05, len * 0.62, 0, 0.36, 0.04);
  box(g, MAT.hull, beam * 0.9, 0.14, 0.06, 0, 0.44, -len * 0.28);
  box(g, MAT.hull, 0.05, 0.14, len * 0.62, beam * 0.42, 0.44, 0.04);
  box(g, MAT.hull, 0.05, 0.14, len * 0.62, -beam * 0.42, 0.44, 0.04);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 16), MAT.orange);
  ring.position.set(beam * 0.48, 0.38, 0.12);
  ring.rotation.y = Math.PI / 2;
  g.add(ring);
  const ringW = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 16), MAT.lifeRing);
  ringW.position.copy(ring.position);
  ringW.rotation.y = Math.PI / 2;
  ringW.scale.set(1, 1, 0.55);
  g.add(ringW);

  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 8, 12), MAT.rubber);
  fender.position.set(-beam * 0.5, 0.24, -0.15);
  fender.rotation.y = Math.PI / 2;
  g.add(fender);

  cyl(g, MAT.iron, 0.022, 0.028, 1.05, 0, 0.95, -len * 0.08, 8);
  cyl(g, MAT.iron, 0.012, 0.012, 0.62, 0.12, 0.88, -len * 0.02, 6);
  sph(g, MAT.whitePlastic, 0.08, 0.12, 1.22, -len * 0.02, 8);

  if (cabin) {
    const cw = beam * 0.7;
    const cd = len * 0.36;
    const ch = 0.74;
    const cab = new THREE.Group();
    cab.position.set(0, 0.38, -len * 0.04);
    box(cab, MAT.hullCabin, cw, ch, 0.05, 0, ch / 2, -cd / 2);
    box(cab, MAT.hullCabin, 0.05, ch, cd, -cw / 2, ch / 2, 0);
    box(cab, MAT.hullCabin, 0.05, ch, cd, cw / 2, ch / 2, 0);
    box(cab, MAT.hullCabin, cw, 0.06, cd, 0, ch, 0);
    box(cab, MAT.hullCabin, cw * 0.34, ch, 0.05, -cw * 0.33, ch / 2, cd / 2);
    box(cab, MAT.hullCabin, cw * 0.34, ch, 0.05, cw * 0.33, ch / 2, cd / 2);
    const glassF = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.72, ch * 0.4), MAT.glassClear);
    glassF.position.set(0, ch * 0.62, -cd / 2 - 0.01);
    glassF.userData.noOutline = true;
    cab.add(glassF);
    const glassL = new THREE.Mesh(new THREE.PlaneGeometry(cd * 0.55, ch * 0.38), MAT.glassClear);
    glassL.position.set(-cw / 2 - 0.01, ch * 0.58, 0);
    glassL.rotation.y = Math.PI / 2;
    glassL.userData.noOutline = true;
    cab.add(glassL);
    const glassR = glassL.clone();
    glassR.position.x = cw / 2 + 0.01;
    cab.add(glassR);
    const door = box(cab, MAT.hullCabin, cw * 0.26, ch * 0.76, 0.04, cw * 0.2, ch * 0.4, cd / 2 + 0.1);
    door.rotation.y = -0.95;
    addCabinInterior(cab, cw, cd);
    g.add(cab);
    g.userData.cabin = cab;
    box(g, MAT.iron, cw * 0.95, 0.035, 0.035, 0, 0.38 + ch + 0.1, -len * 0.04);
    cyl(g, MAT.iron, 0.014, 0.014, 0.5, -cw * 0.4, 0.38 + ch + 0.26, -len * 0.04, 6);
    cyl(g, MAT.iron, 0.014, 0.014, 0.5, cw * 0.4, 0.38 + ch + 0.26, -len * 0.04, 6);
  } else {
    box(g, MAT.wood, beam * 0.46, 0.1, 0.32, 0, 0.46, 0.12);
  }

  const refl = new THREE.Mesh(
    new THREE.PlaneGeometry(beam * 0.95, len * 0.9),
    new THREE.MeshBasicMaterial({ color: 0xe8f2f0, transparent: true, opacity: 0.22, depthWrite: false })
  );
  refl.rotation.x = -Math.PI / 2;
  refl.position.y = CFG.waterY + 0.03 - 0.08;
  refl.userData.noOutline = true;
  g.add(refl);
  g.userData.reflection = refl;

  outlineTree(g, 1.018);
  g.userData.phase = hash(len * 10 + beam) * 6;
  g.userData.bob = 0.03 + hash(len + 3) * 0.018;
  return g;
}

export function createBoats(scene) {
  const root = new THREE.Group();
  const boats = [];

  const b1 = makeBoat({ cabin: false, len: 2.5, beam: 0.9, name: 'skiffA' });
  b1.position.set(CFG.armInnerX + 0.95, 0.1, 2.3);
  b1.rotation.y = Math.PI / 2;
  root.add(b1);
  boats.push(b1);

  const b2 = makeBoat({ cabin: true, len: 3.1, beam: 1.08, name: 'cabinA' });
  b2.position.set(CFG.armInnerX + 1.05, 0.1, -0.55);
  b2.rotation.y = Math.PI / 2;
  root.add(b2);
  boats.push(b2);

  const b3 = makeBoat({ cabin: false, len: 2.4, beam: 0.88, name: 'skiffB' });
  b3.position.set(2.7, 0.1, CFG.frontInnerZ - 0.95);
  root.add(b3);
  boats.push(b3);

  const voyager = makeBoat({ cabin: true, len: 3.2, beam: 1.1, name: 'voyager' });
  voyager.position.set(CFG.armInnerX + 1.05, 0.1, -3.65);
  voyager.rotation.y = Math.PI / 2;
  voyager.userData.home = voyager.position.clone();
  voyager.userData.homeRot = voyager.rotation.y;
  root.add(voyager);
  boats.push(voyager);

  const distant = makeBoat({ cabin: false, len: 2.2, beam: 0.7, name: 'distant' });
  distant.position.set(-6, 0.06, -15.2);
  distant.scale.setScalar(0.7);
  distant.rotation.y = 0.4;
  root.add(distant);

  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 2.8),
    new THREE.MeshBasicMaterial({ color: 0xf2fbfb, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide })
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.y = CFG.waterY + 0.05;
  root.add(wake);

  scene.add(root);

  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(CFG.armInnerX + 1.05, 0.1, -3.65),
    new THREE.Vector3(CFG.armInnerX + 2.5, 0.1, -5.6),
    new THREE.Vector3(1.2, 0.1, -10.4),
    new THREE.Vector3(6.8, 0.1, -11.2),
    new THREE.Vector3(8.4, 0.1, -8.2),
    new THREE.Vector3(4.2, 0.1, -6.4),
    new THREE.Vector3(CFG.armInnerX + 2.3, 0.1, -4.6),
    new THREE.Vector3(CFG.armInnerX + 1.05, 0.1, -3.65),
  ]);

  return {
    root,
    boats,
    voyager,
    distant,
    cabinBoat: b2,
    update(t) {
      boats.forEach((b) => {
        if (b === voyager && b.userData.sailing) return;
        const p = b.userData.phase;
        b.position.y = 0.1 + Math.sin(t * 1.3 + p) * b.userData.bob;
        b.rotation.z = Math.sin(t * 1.1 + p) * 0.03;
        b.rotation.x = Math.cos(t * 0.9 + p) * 0.02;
        if (b.userData.reflection) {
          b.userData.reflection.material.opacity = 0.16 + Math.sin(t * 1.7 + p) * 0.05;
        }
      });

      const cycle = 32;
      const u = (t % cycle) / cycle;
      let sailing = false;
      if (u > 0.42 && u < 0.78) {
        sailing = true;
        const k = (u - 0.42) / 0.36;
        const pt = path.getPoint(k);
        const tan = path.getTangent(k);
        voyager.position.copy(pt);
        voyager.position.y = 0.1 + Math.sin(t * 2.0) * 0.03;
        voyager.rotation.y = Math.atan2(tan.x, tan.z);
        voyager.rotation.z = Math.sin(t * 2) * 0.03;
        wake.material.opacity = 0.45;
        wake.position.set(pt.x - tan.x * 1.6, CFG.waterY + 0.05, pt.z - tan.z * 1.6);
        wake.rotation.z = -voyager.rotation.y;
      } else {
        voyager.position.copy(voyager.userData.home);
        voyager.rotation.y = voyager.userData.homeRot;
        wake.material.opacity = 0;
      }
      voyager.userData.sailing = sailing;

      distant.position.x = -8 + ((t * 0.35) % 16);
      distant.position.z = -15.4 + Math.sin(t * 0.2) * 0.3;
      distant.rotation.y = Math.PI / 2;
      return { sailing };
    },
  };
}
