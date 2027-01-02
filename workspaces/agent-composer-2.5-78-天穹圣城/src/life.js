import * as THREE from 'three';

export function createLife(scene) {
  const birds = new THREE.Group();
  const bgeo = new THREE.ConeGeometry(0.15, 0.5, 4);
  const bmat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9 });
  const flocks = [];
  for (let f = 0; f < 3; f++) {
    const members = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(bgeo, bmat);
      birds.add(m);
      members.push(m);
    }
    flocks.push({
      members,
      center: new THREE.Vector3(-10 + f * 12, 28 + f * 4, -5 + f * 8),
      radius: 12 + f * 4,
      speed: 0.15 + f * 0.05,
      phase: f * 2.1,
    });
  }
  scene.add(birds);

  let bellBurst = 0;
  return {
    triggerBell() {
      bellBurst = 3;
    },
    update(t, wind) {
      flocks.forEach((f) => {
        f.members.forEach((m, i) => {
          const a = t * f.speed + f.phase + (i / f.members.length) * Math.PI * 2;
          m.position.set(
            f.center.x + Math.cos(a) * f.radius,
            f.center.y + Math.sin(t * 2 + i) * 2,
            f.center.z + Math.sin(a) * f.radius,
          );
          m.rotation.y = -a + Math.PI / 2;
        });
      });
      if (bellBurst > 0) {
        bellBurst -= 0.016;
        flocks[1].center.y += 0.08;
        if (bellBurst <= 0) flocks[1].center.y = 32;
      }
    },
  };
}