import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merges static non-instanced meshes sharing the same material and shadow flags
 * into single draw calls, slashing thousands of draw calls to ~25 for fast WebGL2 / SwiftShader rendering.
 */
export function bakeStaticMeshes(scene) {
  scene.updateMatrixWorld(true);

  const buckets = new Map();
  const toRemove = [];

  function walk(obj, isInsideDynamic) {
    const dyn = isInsideDynamic || obj.userData?.dynamic === true;
    if (obj.isMesh && !obj.isInstancedMesh && !dyn) {
      if (obj.geometry && obj.material && !Array.isArray(obj.material)) {
        const hasColor = Boolean(obj.geometry.attributes.color);
        const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${hasColor ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material: obj.material,
            castShadow: obj.castShadow,
            receiveShadow: obj.receiveShadow,
            hasColor,
            geometries: [],
          };
          buckets.set(key, bucket);
        }

        let g = obj.geometry.clone();
        if (g.index) g = g.toNonIndexed();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          const cnt = g.attributes.position.count;
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
        }

        const keep = hasColor ? new Set(['position', 'normal', 'uv', 'color']) : new Set(['position', 'normal', 'uv']);
        for (const attrName of Object.keys(g.attributes)) {
          if (!keep.has(attrName)) g.deleteAttribute(attrName);
        }

        g.applyMatrix4(obj.matrixWorld);
        bucket.geometries.push(g);
        toRemove.push(obj);
      }
      return;
    }

    for (const child of obj.children) {
      walk(child, dyn);
    }
  }

  walk(scene, false);

  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
    if (m.geometry) m.geometry.dispose();
  }

  const bakedGroup = new THREE.Group();
  bakedGroup.name = 'BakedStaticArchitecture';

  for (const bucket of buckets.values()) {
    if (bucket.geometries.length === 0) continue;
    const merged = mergeGeometries(bucket.geometries, false);
    for (const g of bucket.geometries) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    bakedGroup.add(mesh);
  }

  scene.add(bakedGroup);
  return {
    mergedSourceCount: toRemove.length,
    drawBuckets: bakedGroup.children.length,
  };
}
