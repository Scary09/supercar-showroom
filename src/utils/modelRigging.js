import * as THREE from 'three';

export function inspectAndRigModel(model) {
  const parts = {
    steering: null
  };

  model.updateMatrixWorld(true);

  const bbox = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bbox.getSize(size);
  bbox.getCenter(center);

  const maxAxis = Math.max(size.x, size.y, size.z) || 1;
  const scale = 4.4 / maxAxis;
  model.scale.setScalar(scale);

  model.updateMatrixWorld(true);
  bbox.setFromObject(model);
  bbox.getCenter(center);
  model.position.x = -center.x;
  model.position.y = -bbox.min.y;
  model.position.z = -center.z;

  model.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (child.material) {
        child.material.envMapIntensity = 1;
        child.material.needsUpdate = true;
      }
    }

    const name = (child.name || '').toLowerCase();
    if (name.includes('steering') && !parts.steering) {
      parts.steering = child;
    }
  });

  return parts;
}

// Body paint that the model ships with poorly. The Enzo's comes as a pale
// salmon set fully metallic at medium roughness, so it reflects a grey haze
// over everything; this gives it Rosso Corsa as a proper car paint: a coloured
// base coat under a glossy clear coat that carries the studio reflections.
const PAINT_FINISHES = {
  'ferrari-enzo': {
    material: /Paint_Material/,
    color: '#b3060a',
    metalness: 0.25,
    roughness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.03
  }
};

export function applyPaintFinish(model, carId) {
  const finish = PAINT_FINISHES[carId];
  if (!finish) return;
  model.traverse((child) => {
    if (!child.isMesh) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((mat) => {
      if (!mat || !finish.material.test(mat.name || '')) return;
      mat.color.set(finish.color);
      mat.metalness = finish.metalness;
      mat.roughness = finish.roughness;
      if ('clearcoat' in mat) {
        mat.clearcoat = finish.clearcoat;
        mat.clearcoatRoughness = finish.clearcoatRoughness;
      }
      mat.needsUpdate = true;
    });
  });
}

export function disposeModel(model) {
  model.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((mat) => {
          Object.values(mat).forEach((val) => {
            if (val && typeof val.dispose === 'function') {
              val.dispose();
            }
          });
          mat.dispose();
        });
      }
    }
  });
}
