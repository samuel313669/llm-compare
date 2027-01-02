// 防波堤尽头的小型红白灯塔（白天在云影中会亮灯，旋转光束）
import * as THREE from 'three';
import { LAYOUT } from './config.js';
import { toon, glassMat } from './materials.js';
import { mesh, boxM, cylM, sphM, shadow } from './utils.js';
import { lighthouseOn, cloudCover } from './timeline.js';

export function createLighthouse(scene) {
  const g = new THREE.Group();
  g.name = 'lighthouse';
  const L = LAYOUT.lighthouse;
  const baseY = LAYOUT.breakwater.top;
  g.position.set(L.x, baseY, L.z);

  const white = toon(0xf7f4ea);
  const red = toon(0xdd4f41, { emissive: 0x2a0806, emissiveIntensity: 0.25 });
  const iron = toon(0x35424a);
  const stone = toon(0xc9d2ca);

  // 基座
  g.add(cylM(0.62, 0.7, 0.24, 18, stone, 0, 0.12, 0));
  g.add(cylM(0.5, 0.56, 0.12, 18, stone, 0, 0.3, 0));

  // 塔身：红白相间 5 段
  const segs = 5, towerH = 2.25;
  const y0 = 0.36;
  let rt = 0.33;
  for (let i = 0; i < segs; i++) {
    const rb = rt, rtp = rt * 0.9;
    const h = towerH / segs;
    const m = cylM(rtp, rb, h, 20, i % 2 === 0 ? red : white, 0, y0 + h * (i + 0.5), 0);
    g.add(m);
    rt = rtp;
  }
  const topTower = y0 + towerH; // 2.61

  // 小门与小窗
  const door = boxM(0.17, 0.3, 0.06, toon(0x4c3c34), 0, 0.56, 0.34);
  door.rotation.x = -0.08;
  g.add(door);
  for (const [yy, ang] of [[1.25, 0.5], [1.85, -0.6]]) {
    const w = boxM(0.1, 0.15, 0.04, toon(0x35505c), Math.sin(ang) * 0.295, yy, Math.cos(ang) * 0.295);
    w.rotation.y = ang;
    g.add(w);
  }

  // 回廊平台与栏杆
  g.add(cylM(0.4, 0.36, 0.08, 20, iron, 0, topTower + 0.04, 0));
  const rail = mesh(new THREE.TorusGeometry(0.36, 0.018, 6, 24), iron, 0, topTower + 0.27, 0);
  rail.rotation.x = Math.PI / 2;
  g.add(rail);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2;
    g.add(cylM(0.014, 0.014, 0.23, 5, iron, Math.cos(a) * 0.36, topTower + 0.155, Math.sin(a) * 0.36, { cast: false }));
  }

  // 灯室
  const lanternY = topTower + 0.08;
  const glass = glassMat(0xfff3cf, 0.34);
  g.add(cylM(0.21, 0.21, 0.32, 14, glass, 0, lanternY + 0.16, 0));
  // 灯室竖框
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    g.add(cylM(0.014, 0.014, 0.33, 5, iron, Math.cos(a) * 0.22, lanternY + 0.16, Math.sin(a) * 0.22, { cast: false }));
  }
  const lampMat = new THREE.MeshBasicMaterial({ color: 0x7b6a4a });
  const lamp = sphM(0.105, lampMat, 0, lanternY + 0.16, 0, { cast: false, receive: false }, 12, 10);
  g.add(lamp);
  // 塔顶
  g.add(cylM(0.27, 0.25, 0.05, 16, iron, 0, lanternY + 0.34, 0));
  g.add(mesh(new THREE.ConeGeometry(0.25, 0.3, 16), red, 0, lanternY + 0.52, 0));
  g.add(sphM(0.05, iron, 0, lanternY + 0.7, 0));

  // 旋转光束（两束相对）
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.85, 5.2, 16, 1, true);
  beamGeo.translate(0, 5.2 / 2 + 0.25, 0);
  beamGeo.rotateX(Math.PI / 2); // 沿 +z 方向
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Vector3(1.0, 0.93, 0.72) } },
    vertexShader: /* glsl */`
      varying float vT;
      varying vec3 vN; varying vec3 vView;
      void main(){
        vT = clamp(position.z / 5.2, 0.0, 1.0);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = normalize(-mv.xyz);
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying float vT; varying vec3 vN; varying vec3 vView;
      uniform float uOpacity; uniform vec3 uColor;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.4);
        float fade = pow(1.0 - vT, 1.9) * smoothstep(0.0, 0.06, vT);
        float a = uOpacity * fade * (0.35 + 0.65 * edge);
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const beamPivot = new THREE.Group();
  beamPivot.position.set(0, lanternY + 0.16, 0);
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  const beam2 = new THREE.Mesh(beamGeo, beamMat);
  beam2.rotation.y = Math.PI;
  beamPivot.add(beam1, beam2);
  beamPivot.layers.set(2);
  beam1.layers.set(2); beam2.layers.set(2);
  beamPivot.visible = false;
  g.add(beamPivot);

  // 灯室光晕 sprite
  const glowMat = new THREE.SpriteMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(1.8, 1.8, 1);
  glow.position.set(0, lanternY + 0.16, 0);
  glow.layers.set(2);
  g.add(glow);

  const lampOff = new THREE.Color(0x8a795a), lampOn = new THREE.Color(0xfff2ba);

  function update(t) {
    const on = lighthouseOn(t);
    beamPivot.visible = on > 0.015;
    if (beamPivot.visible) {
      beamPivot.rotation.y = t * 1.15;
      beamMat.uniforms.uOpacity.value = 0.34 * on;
    }
    lampMat.color.copy(lampOff).lerp(lampOn, on);
    glowMat.opacity = 0.85 * on;
  }

  scene.add(g);
  return { group: g, update };
}