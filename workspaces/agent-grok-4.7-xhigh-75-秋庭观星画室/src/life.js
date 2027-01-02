import * as THREE from 'three';
import {
  POND, H_STUDIO, H_TERRACE, timeUniform, windUniform, cloudUniform, camPosUniform,
} from './lib.js';
import { mapleGeo, ginkgoGeo } from './props.js';

const dummy = new THREE.Object3D();

export function createLife(anim) {
  const steamSprites = [];
  anim.steam.forEach((s) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      new THREE.MeshBasicMaterial({ color: s.smoke ? 0xc8c0b4 : 0xf4f0ea, transparent: true, opacity: 0.35, depthWrite: false }),
    );
    m.userData.noOutline = true;
    s.parent.add(m);
    steamSprites.push({ mesh: m, src: s, ph: Math.random() * 10 });
  });

  const catState = { mode: 'sleep', t: 0, trip: 0, path: 0 };
  const foxState = { t: 0, show: false };
  const gust = { t: 0, active: 0 };
  const cloud = { t: 0 };
  const react = { t: 0 };

  function update(time, camera, dt) {
    timeUniform.value = time;
    camPosUniform.value.copy(camera.position);

    const gustCycle = time % 18;
    gust.active = gustCycle > 12 && gustCycle < 16.5 ? Math.sin(((gustCycle - 12) / 4.5) * Math.PI) : 0;
    windUniform.value = gust.active;

    const cloudCycle = time % 22;
    let cloudLight = 1;
    if (cloudCycle > 8 && cloudCycle < 14) {
      cloudLight = 1 - 0.45 * Math.sin(((cloudCycle - 8) / 6) * Math.PI);
    }
    cloudUniform.value = cloudLight;

    anim.sway.forEach((o, i) => {
      o.rotation.z = Math.sin(time * 1.1 + (o.userData.phase || i) * 0.7) * (0.04 + gust.active * 0.12);
    });
    anim.persimmons.forEach((o, i) => {
      o.rotation.z = Math.sin(time * 0.9 + i) * (0.05 + gust.active * 0.1);
    });
    anim.chimes.forEach((o, i) => {
      o.rotation.z = Math.sin(time * 2.2 + i) * (0.08 + gust.active * 0.2);
    });
    anim.lanterns.forEach((o, i) => {
      if (o) o.rotation.z = Math.sin(time * 1.3 + i) * (0.05 + gust.active * 0.15);
    });
    anim.ema.forEach((o, i) => {
      o.rotation.z = Math.sin(time * 1.6 + i * 0.4) * (0.04 + gust.active * 0.18);
    });
    anim.flags.forEach((o, i) => {
      o.rotation.y = Math.sin(time * 1.8 + i * 0.3) * (0.2 + gust.active * 0.4);
    });
    anim.pinwheels.forEach((pw, i) => {
      const spin = pw.userData.spin;
      if (!spin) return;
      const local = (time * 0.7 + i * 0.2) % 6;
      const speed = local < 3.5 ? 2.2 : 0.2;
      spin.rotation.z += dt * (speed + gust.active * 6 + (gust.active > 0.2 ? i * 0.15 : 0));
    });
    anim.susuki.forEach((o, i) => {
      o.rotation.z = Math.sin(time * 1.2 + i) * 0.08 - gust.active * 0.35;
    });
    if (anim.bouquet) anim.bouquet.rotation.z = Math.sin(time * 1.1) * 0.02 + gust.active * 0.06;

    if (anim.fan) anim.fan.rotation.y = time * 0.6;
    if (anim.clock) anim.clock.rotation.z = Math.sin(time * 2.0) * 0.35;
    if (anim.mobile) anim.mobile.rotation.y = time * 0.25;

    anim.globeRings.forEach((r, i) => {
      r.rotation.x = time * (0.15 + i * 0.05) * (i % 2 ? 1 : -1);
      r.rotation.y = time * (0.12 + i * 0.04);
    });
    anim.planets.forEach((p) => {
      const o = p.userData.orbit;
      p.position.set(Math.cos(time * o.s + o.p) * o.r, 0.85 + Math.sin(time * o.s * 0.7) * 0.08, Math.sin(time * o.s + o.p) * o.r);
    });
    if (anim.sparks) anim.sparks.rotation.y = time * 0.15;
    const align = Math.abs(Math.sin(time * 0.22));
    const flash = align > 0.97 ? (align - 0.97) / 0.03 : 0;
    if (anim.globeCore) {
      const pulse = 0.85 + 0.15 * Math.sin(time * 1.5) + flash * 0.6;
      anim.globeCore.scale.setScalar(pulse);
    }
    if (anim.starDots) {
      anim.starDots.rotation.y = time * 0.08;
      anim.starDots.material.opacity = 0.15 + (1 - cloudLight) * 0.7 + flash * 0.4;
    }

    anim.limePads.forEach((p) => {
      p.position.y = POND.waterY + 0.02 + Math.sin(time * 0.8 + p.userData.phase) * 0.012;
      p.rotation.z = Math.sin(time * 0.5 + p.userData.phase) * 0.05;
    });
    anim.pondLeaves.forEach((p, i) => {
      p.position.x += Math.sin(time * 0.3 + i) * 0.0008;
    });

    const scare = camera.position.distanceTo(new THREE.Vector3(POND.x, 0.4, POND.z)) < 4.2
      || camera.position.distanceTo(new THREE.Vector3(-8, 1.2, -4.5)) < 3.4;
    if (scare) react.t = 1.6;
    react.t = Math.max(0, react.t - dt);

    anim.koi.forEach((k, i) => {
      const spread = react.t > 0 ? 1.35 : 1;
      const a = time * (0.25 + i * 0.03) + k.userData.phase;
      k.position.set(
        POND.x + Math.cos(a) * k.userData.r * spread,
        0.08 + Math.sin(time * 1.4 + i) * 0.02,
        POND.z + Math.sin(a * 0.9) * k.userData.r * 0.7 * spread,
      );
      k.rotation.y = -a + Math.PI / 2;
    });
    anim.goldfish.forEach((f, i) => {
      f.position.x = -5.0 + Math.cos(time * 0.6 + i) * 0.12;
      f.position.z = 2.0 + Math.sin(time * 0.6 + i) * 0.12;
    });

    if (anim.turtle) {
      const cycle = (time * 0.08) % 1;
      if (cycle < 0.7) {
        anim.turtle.position.set(POND.x - 0.8, POND.waterY + 0.05, POND.z - 0.4);
      } else {
        anim.turtle.position.set(POND.x + 0.6, 0.08, POND.z + 0.3);
      }
    }
    if (anim.dragonfly) {
      anim.dragonfly.position.set(
        POND.x + Math.sin(time * 0.7) * 1.6,
        0.45 + Math.sin(time * 2.2) * 0.12,
        POND.z + Math.cos(time * 0.55) * 1.3,
      );
      anim.dragonfly.rotation.y = time;
    }

    if (anim.shishi) {
      const c = (time * 0.35) % 1;
      anim.shishi.rotation.z = c < 0.7 ? c * 0.4 : 0.28 - (c - 0.7) * 1.4;
    }
    if (anim.waterfall) anim.waterfall.material.opacity = 0.55 + Math.sin(time * 4) * 0.05;

    steamSprites.forEach((s) => {
      const u = (time * 0.35 + s.ph) % 1;
      s.mesh.position.set(s.src.x, s.src.y + u * 0.45, s.src.z);
      s.mesh.scale.setScalar(0.6 + u * 1.4);
      s.mesh.material.opacity = 0.35 * (1 - u);
      if (s.src.smoke) s.mesh.position.x += gust.active * u * 0.4;
    });

    if (anim.leavesFall) {
      anim.leafState.forEach((st, i) => {
        st.y -= dt * (st.kind ? 0.35 : 0.55);
        if (st.kind) st.x += Math.sin(time * 1.4 + st.ph) * dt * 0.4;
        else {
          st.x += Math.cos(time * 2 + st.ph) * dt * 0.5;
          st.z += Math.sin(time * 2 + st.ph) * dt * 0.5;
        }
        if (gust.active > 0.4 && st.kind) st.y -= dt * 1.2;
        if (st.y < 0.12) {
          st.y = 6 + Math.random() * 3;
          st.x = -10 + Math.random() * 20;
          st.z = -10 + Math.random() * 20;
        }
        dummy.position.set(st.x, st.y, st.z);
        dummy.rotation.set(time * (st.kind ? 0.4 : 1.6) + st.ph, time * 0.5, time * (st.kind ? 1.2 : 0.3));
        dummy.scale.setScalar(st.s);
        dummy.updateMatrix();
        anim.leavesFall.setMatrixAt(i, dummy.matrix);
      });
      anim.leavesFall.instanceMatrix.needsUpdate = true;
    }

    if (anim.dust) {
      anim.dust.rotation.y = time * 0.02;
      const pos = anim.dust.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setY(i, 1 + ((pos.getY(i) + dt * 0.08) % 5));
      }
      pos.needsUpdate = true;
    }

    if (anim.caustics[0]) {
      anim.caustics[0].material.opacity = 0.12 + 0.08 * Math.sin(time * 1.3) * cloudLight;
      anim.caustics[0].rotation.z = time * 0.1;
    }
    if (anim.rays) {
      anim.rays.forEach((r) => {
        r.material.opacity = 0.04 + 0.05 * cloudLight;
      });
    }

    updateCat(anim, catState, time, dt, camera, react.t);
    updateFox(anim, foxState, time, dt, camera);
    updateBirds(anim, time, gust.active, camera);
    updateCrow(anim, time);

    anim.sketches.forEach((p, i) => {
      p.rotation.x = gust.active * 0.4 * ((i % 2) + 0.3);
    });
    if (anim.notebook) anim.notebook.rotation.y = gust.active * 0.3;

    return { cloudLight, gust: gust.active };
  }

  return { update };
}

function updateCat(anim, st, time, dt, camera, react) {
  const cat = anim.cat;
  if (!cat) return;
  st.t += dt;
  const near = camera.position.distanceTo(cat.getWorldPosition(new THREE.Vector3())) < 2.4;
  if (near || react > 0) {
    cat.userData.head.rotation.x = -0.3;
  } else {
    cat.userData.head.rotation.x = 0;
  }
  const floorY = (z) => (z < 3.3 ? 0.7 : 0.18);
  if (st.mode === 'sleep') {
    cat.scale.set(1.1, 0.7, 1.1);
    cat.position.set(1.9, 0.7, 0.85);
    if (st.t > 10) {
      st.mode = 'stretch';
      st.t = 0;
    }
  } else if (st.mode === 'stretch') {
    cat.scale.set(1.3, 0.9, 1.0);
    if (st.t > 1.4) {
      st.mode = 'walk';
      st.t = 0;
      st.path = (st.path + 1) % 3;
    }
  } else if (st.mode === 'walk') {
    cat.scale.set(1, 1, 1);
    const paths = [
      [[1.9, 0.85], [2.4, 3.7], [8.1, 12.6]],
      [[1.9, 0.85], [3.4, 3.8], [6.6, 11.2]],
      [[1.9, 0.85], [0.6, 3.5], [7.4, 12.0]],
    ];
    const path = paths[st.path];
    const u = Math.min(1, st.t / 8);
    const seg = u * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(seg));
    const f = seg - i;
    const x = path[i][0] + (path[i + 1][0] - path[i][0]) * f;
    const z = path[i][1] + (path[i + 1][1] - path[i][1]) * f;
    cat.position.set(x, floorY(z), z);
    cat.rotation.y = Math.atan2(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
    if (u >= 1) {
      st.mode = 'watch';
      st.t = 0;
    }
  } else if (st.mode === 'watch') {
    cat.rotation.y += Math.sin(time * 2) * 0.01;
    if (st.t > 3) {
      st.mode = 'return';
      st.t = 0;
    }
  } else if (st.mode === 'return') {
    const u = Math.min(1, st.t / 6);
    cat.position.x += (1.9 - cat.position.x) * 0.04;
    cat.position.z += (0.85 - cat.position.z) * 0.04;
    cat.position.y = floorY(cat.position.z);
    if (u >= 1) {
      st.mode = 'sleep';
      st.t = 0;
      cat.position.set(1.9, 0.7, 0.85);
    }
  }
  if (cat.userData.tail) cat.userData.tail.rotation.y = Math.sin(time * 1.5) * 0.3;
}

function updateFox(anim, st, time, dt, camera) {
  st.t += dt;
  const fox = anim.fox;
  if (!fox) return;
  const cycle = time % 16;
  const near = camera.position.distanceTo(fox.position) < 3.2;
  if (cycle > 4 && cycle < 10 && !near) {
    fox.visible = true;
    fox.position.set(10.5, H_TERRACE, -9.7);
  } else if (near) {
    fox.visible = true;
    fox.position.set(10.9, H_TERRACE, -10.4);
  } else {
    fox.visible = false;
  }
}

function updateBirds(anim, time, gust, camera) {
  anim.birds.forEach((b, i) => {
    const near = camera.position.distanceTo(b.position) < 2.2;
    if (gust > 0.5 || near) {
      b.position.y = 2.4 + Math.sin(time * 6 + i) * 0.2;
      b.position.x = 8 + Math.sin(time * 2 + i) * 2;
    } else {
      const hop = (time * 0.2 + i * 0.3) % 3;
      if (hop < 1) b.position.set(8.0, 2.7, 10.1);
      else if (hop < 2) b.position.set(6.7, 1.1, 2.4);
      else b.position.set(5.35, H_TERRACE + 0.55, -4.4);
      b.position.x += i * 0.12;
    }
    b.rotation.y = time + i;
  });
}

function updateCrow(anim, time) {
  const c = anim.crow;
  if (!c) return;
  const cycle = time % 28;
  if (cycle > 20 && cycle < 26) {
    c.visible = true;
    const u = (cycle - 20) / 6;
    c.position.set(-14 + u * 28, 9.5, -6 + u * 4);
  } else c.visible = false;
}
