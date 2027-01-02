import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT, mappedToon } from './materials.js';
import { box, cyl, sph, outlineTree, hash } from './utils.js';
import { vendingTex, umbrellaTex, buoyTex, netTex } from './textures.js';

function bollard(parent, x, z) {
  const g = new THREE.Group();
  g.position.set(x, CFG.quayTop, z);
  cyl(g, MAT.ironDark, 0.13, 0.16, 0.42, 0, 0.21, 0, 10);
  sph(g, MAT.ironDark, 0.14, 0, 0.44, 0, 10);
  parent.add(g);
  return g;
}

function lampPost(parent, x, z) {
  const g = new THREE.Group();
  g.position.set(x, CFG.quayTop, z);
  cyl(g, MAT.iron, 0.045, 0.06, 2.3, 0, 1.15, 0, 8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), MAT.iron);
  ring.position.y = 2.28;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);
  sph(g, MAT.lamp, 0.1, 0, 2.22, 0, 10);
  parent.add(g);
  return g;
}

function ropeCoil(parent, x, y, z, wet = false) {
  const mat = wet ? MAT.ropeWet : MAT.rope;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, y, z),
    new THREE.Vector3(x + 0.15, y - 0.4, z + 0.1),
    new THREE.Vector3(x + 0.05, CFG.waterY - 0.3, z + 0.25),
  ]);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.035, 6, false), mat);
  parent.add(mesh);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 12), MAT.rope);
  coil.position.set(x, y + 0.02, z);
  coil.rotation.x = Math.PI / 2;
  parent.add(coil);
}

export function createProps(scene) {
  const root = new THREE.Group();
  const TOP = CFG.quayTop;
  const bollards = [];

  for (let i = 0; i < 6; i++) {
    bollards.push(bollard(root, CFG.armInnerX - 0.55, 3.4 - i * 1.35));
  }
  for (let i = 0; i < 4; i++) {
    bollards.push(bollard(root, 1.2 + i * 1.6, CFG.frontInnerZ + 0.55));
  }

  ropeCoil(root, CFG.armInnerX - 0.55, TOP + 0.35, 2.05);
  ropeCoil(root, CFG.armInnerX - 0.55, TOP + 0.35, -0.7);
  ropeCoil(root, 2.8, TOP + 0.35, CFG.frontInnerZ + 0.55);

  lampPost(root, -6.2, 7.4);
  lampPost(root, -11.2, 1.2);
  lampPost(root, 4.8, 8.8);
  lampPost(root, CFG.armInnerX - 0.7, -6.4);

  const wires = new THREE.Group();
  const wmat = new THREE.LineBasicMaterial({ color: 0x3a4448 });
  const pts = [
    new THREE.Vector3(-6.2, TOP + 2.35, 7.4),
    new THREE.Vector3(-8.6, TOP + 2.7, 4.4),
    new THREE.Vector3(-11.2, TOP + 2.35, 1.2),
  ];
  wires.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wmat));
  const pts2 = [
    new THREE.Vector3(-6.2, TOP + 2.35, 7.4),
    new THREE.Vector3(-1.0, TOP + 2.55, 8.2),
    new THREE.Vector3(4.8, TOP + 2.35, 8.8),
  ];
  wires.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts2), wmat));
  root.add(wires);

  for (let i = 0; i < 5; i++) {
    box(root, MAT.whitePlastic, 0.5, 0.2, 0.36, -11.4, TOP + 0.12 + i * 0.2, 4.6);
  }
  for (let i = 0; i < 3; i++) {
    box(root, MAT.blueCrate, 0.48, 0.22, 0.34, -10.7, TOP + 0.13 + i * 0.23, 4.55);
  }

  const rack = new THREE.Group();
  rack.position.set(-11.5, TOP, -5.4);
  cyl(rack, MAT.iron, 0.03, 0.03, 1.5, -0.6, 0.75, 0, 6);
  cyl(rack, MAT.iron, 0.03, 0.03, 1.5, 0.6, 0.75, 0, 6);
  box(rack, MAT.iron, 1.3, 0.04, 0.04, 0, 1.45, 0);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1, 6, 6), new THREE.MeshToonMaterial({
    map: netTex(),
    transparent: true,
    side: THREE.DoubleSide,
    alphaTest: 0.2,
  }));
  net.position.set(0, 0.85, 0.02);
  rack.add(net);
  rack.userData.net = net;
  root.add(rack);

  const floats = new THREE.Group();
  floats.position.set(-10.6, TOP + 1.35, -5.4);
  for (let i = 0; i < 8; i++) {
    sph(floats, i % 2 ? MAT.orange : MAT.whitePlastic, 0.07, i * 0.16, Math.sin(i) * 0.04, 0, 8);
  }
  root.add(floats);
  root.userData.floats = floats;
  root.userData.net = net;
  root.userData.rack = rack;

  const winch = new THREE.Group();
  winch.position.set(-5.4, TOP, -6.6);
  cyl(winch, MAT.rust, 0.22, 0.22, 0.28, 0, 0.28, 0, 12, 0, 0, Math.PI / 2);
  box(winch, MAT.rust, 0.08, 0.5, 0.08, 0.28, 0.4, 0);
  cyl(winch, MAT.iron, 0.03, 0.03, 0.35, 0.28, 0.62, 0.12, 6, Math.PI / 2, 0, 0);
  root.add(winch);

  const crane = new THREE.Group();
  crane.position.set(6.4, TOP, CFG.frontInnerZ + 0.7);
  cyl(crane, MAT.rust, 0.06, 0.08, 1.6, 0, 0.8, 0, 8);
  box(crane, MAT.rust, 1.3, 0.06, 0.06, 0.55, 1.55, 0);
  cyl(crane, MAT.iron, 0.015, 0.015, 0.7, 1.1, 1.15, 0, 6);
  root.add(crane);

  [1, 2, 3].forEach((n, i) => {
    const buoy = new THREE.Group();
    buoy.position.set(0.2 + i * 1.8, CFG.waterY + 0.12, 2.4 - i * 0.3);
    sph(buoy, mappedToon(buoyTex(n)), 0.22, 0, 0, 0, 10);
    cyl(buoy, MAT.iron, 0.02, 0.02, 0.3, 0, 0.28, 0, 6);
    buoy.userData.phase = i;
    root.add(buoy);
    root.userData.buoys = root.userData.buoys || [];
    root.userData.buoys.push(buoy);
  });

  const scoop = new THREE.Group();
  scoop.position.set(-7.2, TOP, 6.6);
  scoop.rotation.z = 0.4;
  cyl(scoop, MAT.wood, 0.025, 0.025, 1.6, 0, 0.8, 0, 6);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 12), MAT.iron);
  hoop.position.y = 1.55;
  scoop.add(hoop);
  root.add(scoop);
  cyl(root, MAT.blueCrate, 0.16, 0.14, 0.28, -6.7, TOP + 0.14, 6.7, 10);

  const vend = new THREE.Group();
  vend.position.set(-6.6, TOP, 4.55);
  box(vend, mappedToon(vendingTex()), 0.7, 1.45, 0.55, 0, 0.73, 0);
  box(vend, MAT.rust, 0.86, 0.06, 0.7, 0, 1.5, 0.05);
  const lamp = box(vend, MAT.lamp, 0.62, 0.18, 0.04, 0, 1.28, 0.28);
  vend.userData.lamp = lamp;
  root.add(vend);

  const dinghy = new THREE.Group();
  dinghy.position.set(8.5, TOP + 0.18, 7.6);
  dinghy.rotation.z = Math.PI;
  dinghy.rotation.y = 0.4;
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.wood);
  hull.scale.set(1.3, 0.45, 0.7);
  dinghy.add(hull);
  root.add(dinghy);
  root.userData.dinghy = dinghy;

  const cases = new THREE.Group();
  box(cases, MAT.iron, 0.55, 0.18, 0.38, 0, 0.09, 0);
  box(cases, MAT.whitePlastic, 0.5, 0.16, 0.34, 0.62, 0.08, 0.02);
  cases.position.set(-3.4, TOP, 8.6);
  root.add(cases);

  const umb = new THREE.Group();
  umb.position.set(-1.55, TOP, 6.85);
  umb.rotation.z = 0.55;
  umb.rotation.x = 0.15;
  cyl(umb, MAT.iron, 0.015, 0.015, 0.85, 0, 0.42, 0, 6);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), MAT.umbrella);
  canopy.position.y = 0.82;
  canopy.material = MAT.umbrella.clone();
  canopy.material.map = umbrellaTex();
  canopy.userData.noOutline = true;
  umb.add(canopy);
  root.add(umb);
  root.userData.umbrella = umb;

  const drips = [];
  for (let i = 0; i < 6; i++) {
    const d = sph(root, MAT.rainDrop, 0.025, 0, 0, 0, 6);
    d.userData.noOutline = true;
    d.castShadow = false;
    drips.push(d);
  }
  root.userData.drips = drips;

  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.85, 20),
    new THREE.MeshPhongMaterial({ color: 0x8fb8b8, shininess: 90, transparent: true, opacity: 0.55, specular: 0xfff2cc })
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(-2.5, TOP + 0.015, 8.3);
  root.add(puddle);
  root.userData.puddle = puddle;

  const sock = new THREE.Group();
  sock.position.set(-4.6, TOP, -7.3);
  cyl(sock, MAT.iron, 0.03, 0.03, 1.8, 0, 0.9, 0, 6);
  const cloth = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 8, 1, true), MAT.sock);
  cloth.rotation.z = Math.PI / 2;
  cloth.position.set(0.4, 1.7, 0);
  sock.add(cloth);
  sock.userData.cloth = cloth;
  root.add(sock);

  const flag = new THREE.Group();
  flag.position.set(-12.2, TOP, 9.5);
  cyl(flag, MAT.iron, 0.025, 0.025, 1.6, 0, 0.8, 0, 6);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.32, 6, 2), MAT.flag);
  fl.position.set(0.3, 1.4, 0);
  flag.add(fl);
  flag.userData.cloth = fl;
  root.add(flag);

  outlineTree(root, 1.02);
  scene.add(root);

  return {
    root,
    bollards,
    update(t, wind, rain) {
      const n = root.userData.net;
      n.rotation.y = Math.sin(t * 1.5) * (0.08 + wind * 0.2);
      n.rotation.z = Math.sin(t * 1.2) * (0.04 + wind * 0.1);
      root.userData.floats.children.forEach((f, i) => {
        f.position.y = Math.sin(t * 2 + i) * (0.03 + wind * 0.05);
      });
      (root.userData.buoys || []).forEach((b) => {
        b.position.y = CFG.waterY + 0.12 + Math.sin(t * 1.6 + b.userData.phase) * 0.05;
        b.rotation.z = Math.sin(t * 1.3 + b.userData.phase) * 0.08;
      });
      sock.userData.cloth.rotation.y = Math.sin(t * 2.2) * (0.15 + wind * 0.4);
      sock.userData.cloth.scale.x = 1 + wind * 0.25;
      flag.userData.cloth.rotation.y = Math.sin(t * 2.4) * (0.2 + wind * 0.45);
      drips.forEach((d, i) => {
        const src = i < 3 ? umb.position : new THREE.Vector3(-6.2, TOP + 2.2, 7.4);
        const cycle = (t * (0.6 + rain * 0.5) + i * 0.37) % 1;
        d.position.set(src.x + 0.35, src.y + 0.7 - cycle * 0.9, src.z + 0.1);
        d.visible = cycle < 0.85;
      });
    },
  };
}
