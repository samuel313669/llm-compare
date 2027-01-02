import * as THREE from 'three';
import { CFG } from './config.js';
import { hash } from './utils.js';

function rainbowMesh() {
  const geo = new THREE.RingGeometry(11.5, 12.3, 48, 1, 0.15, Math.PI * 0.7);
  const colors = [];
  const pos = geo.attributes.position;
  const cols = [
    [0.95, 0.45, 0.45],
    [0.95, 0.7, 0.4],
    [0.95, 0.9, 0.45],
    [0.5, 0.85, 0.5],
    [0.45, 0.7, 0.95],
    [0.6, 0.5, 0.9],
  ];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y + 0) / 12, 0, 1);
    const c = cols[Math.min(cols.length - 1, Math.floor(t * cols.length))];
    colors.push(c[0], c[1], c[2]);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(2, 6, -18);
  mesh.rotation.x = -0.15;
  return mesh;
}

export function createWeather(scene) {
  const count = 1600;
  const positions = new Float32Array(count * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const rain = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color: 0xffe7b0, transparent: true, opacity: 0.72 })
  );
  rain.frustumCulled = false;
  scene.add(rain);

  const rainbow = rainbowMesh();
  scene.add(rainbow);

  const mist = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 6),
    new THREE.MeshBasicMaterial({ color: 0xe8f4f4, transparent: true, opacity: 0.12, depthWrite: false })
  );
  mist.position.set(0, 1.4, -17);
  scene.add(mist);

  return {
    rain,
    rainbow,
    state: { rain: 0.6, wind: 0.15, cloud: 1, gust: 0 },
    update(t) {
      const rainAmt = 0.42 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.17));
      const gustPhase = (t % 18);
      const gust = gustPhase > 12 && gustPhase < 15.5 ? Math.sin(((gustPhase - 12) / 3.5) * Math.PI) : 0;
      const wind = 0.12 + gust * 0.85;
      const cloud = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.11 + 1.2));
      this.state.rain = rainAmt;
      this.state.wind = wind;
      this.state.cloud = cloud;
      this.state.gust = gust;

      const slant = 0.18 + wind * 0.35;
      const speed = 7 + rainAmt * 5;
      const pos = rain.geometry.attributes.position.array;
      const n = rainAmt > 0.55 ? count : Math.floor(count * 0.7);
      for (let i = 0; i < count; i++) {
        const hx = hash(i) * 28 - 14;
        const hz = hash(i + 9) * 28 - 14;
        const y = ((hash(i + 3) * 16 - t * speed) % 16 + 16) % 16;
        const i6 = i * 6;
        if (i < n) {
          pos[i6] = hx;
          pos[i6 + 1] = y;
          pos[i6 + 2] = hz;
          pos[i6 + 3] = hx + slant * 1.4;
          pos[i6 + 4] = y - 0.55;
          pos[i6 + 5] = hz + slant * 0.45;
        } else {
          pos[i6] = pos[i6 + 1] = pos[i6 + 2] = 0;
          pos[i6 + 3] = pos[i6 + 4] = pos[i6 + 5] = 0;
        }
      }
      rain.geometry.attributes.position.needsUpdate = true;
      rain.material.opacity = 0.48 + rainAmt * 0.32;

      const weak = rainAmt < 0.48;
      rainbow.material.opacity = weak ? 0.18 + Math.sin(t * 0.8) * 0.04 : Math.max(0, rainbow.material.opacity - 0.01);
      mist.position.x = Math.sin(t * 0.07) * 3;
      mist.material.opacity = 0.08 + Math.sin(t * 0.13) * 0.03;

      return this.state;
    },
  };
}
