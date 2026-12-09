import * as THREE from 'three';

// Keeps the orbit camera out of the car body.
//
// The fixed body is stored as a height map: for each 4 cm cell of the floor,
// the highest point of the car above it (anything below counts as solid).
// Moving parts (doors, covers, wings) are each kept as their box when closed;
// the camera is carried back by however far the part has since swung, so the
// box stays tight at any opening.

const CELL = 0.04;
// How far the camera stays from any surface, so the near plane never cuts in.
const MARGIN = 0.1;

const isUnderPivot = (object, root) => {
  for (let o = object.parent; o && o !== root; o = o.parent) {
    if (o.name && o.name.startsWith('pivot:')) return o;
  }
  return null;
};

export function buildCarVolume(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model).expandByScalar(MARGIN + CELL);
  const nx = Math.ceil((bounds.max.x - bounds.min.x) / CELL);
  const nz = Math.ceil((bounds.max.z - bounds.min.z) / CELL);
  const heights = new Float32Array(nx * nz).fill(-Infinity);

  const parts = new Map();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();

  model.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.visible) return;
    const position = mesh.geometry.attributes.position;
    if (!position) return;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const vertex = (i, out) => out.fromBufferAttribute(position, index ? index.getX(i) : i);

    const pivot = isUnderPivot(mesh, model);
    if (pivot) {
      let box = parts.get(pivot);
      if (!box) parts.set(pivot, (box = new THREE.Box3()));
      for (let i = 0; i < count; i++) box.expandByPoint(vertex(i, a).applyMatrix4(mesh.matrixWorld));
      return;
    }

    // Each triangle raises every cell its footprint covers to its top.
    const world = mesh.matrixWorld;
    for (let i = 0; i + 2 < count; i += 3) {
      vertex(i, a).applyMatrix4(world);
      vertex(i + 1, b).applyMatrix4(world);
      vertex(i + 2, c).applyMatrix4(world);
      const top = Math.max(a.y, b.y, c.y);
      const x0 = Math.floor((Math.min(a.x, b.x, c.x) - bounds.min.x) / CELL);
      const x1 = Math.floor((Math.max(a.x, b.x, c.x) - bounds.min.x) / CELL);
      const z0 = Math.floor((Math.min(a.z, b.z, c.z) - bounds.min.z) / CELL);
      const z1 = Math.floor((Math.max(a.z, b.z, c.z) - bounds.min.z) / CELL);
      for (let z = Math.max(z0, 0); z <= Math.min(z1, nz - 1); z++) {
        for (let x = Math.max(x0, 0); x <= Math.min(x1, nx - 1); x++) {
          const k = z * nx + x;
          if (top > heights[k]) heights[k] = top;
        }
      }
    }
  });

  // Grow the footprint sideways by the margin.
  const reach = Math.ceil(MARGIN / CELL);
  const grownX = new Float32Array(nx * nz).fill(-Infinity);
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      let h = -Infinity;
      for (let d = -reach; d <= reach; d++) {
        const xx = x + d;
        if (xx >= 0 && xx < nx && heights[z * nx + xx] > h) h = heights[z * nx + xx];
      }
      grownX[z * nx + x] = h;
    }
  }
  const grown = new Float32Array(nx * nz).fill(-Infinity);
  for (let z = 0; z < nz; z++) {
    for (let x = 0; x < nx; x++) {
      let h = -Infinity;
      for (let d = -reach; d <= reach; d++) {
        const zz = z + d;
        if (zz >= 0 && zz < nz && grownX[zz * nx + x] > h) h = grownX[zz * nx + x];
      }
      grown[z * nx + x] = h;
    }
  }

  return {
    origin: bounds.min.clone(),
    nx,
    nz,
    heights: grown,
    parts: [...parts.entries()].map(([pivot, box]) => ({
      pivot,
      box: box.expandByScalar(MARGIN),
      closed: pivot.matrixWorld.clone(),
      inverse: new THREE.Matrix4()
    }))
  };
}

const local = new THREE.Vector3();

function isInside(volume, p) {
  const x = Math.floor((p.x - volume.origin.x) / CELL);
  const z = Math.floor((p.z - volume.origin.z) / CELL);
  if (x >= 0 && x < volume.nx && z >= 0 && z < volume.nz && p.y < volume.heights[z * volume.nx + x] + MARGIN) {
    return true;
  }
  return volume.parts.some((part) => part.box.containsPoint(local.copy(p).applyMatrix4(part.inverse)));
}

const dir = new THREE.Vector3();
const probe = new THREE.Vector3();

/**
 * If the camera has ended up inside the car, slides it back out along its
 * line of sight to the target, so zooming or orbiting meets a soft wall.
 */
export function keepCameraOutside(camera, target, volume) {
  if (!volume) return;
  // Undo each part's movement since it was closed (a rigid motion in world space).
  volume.parts.forEach((part) => part.inverse.copy(part.pivot.matrixWorld).invert().premultiply(part.closed));
  if (!isInside(volume, camera.position)) return;

  dir.subVectors(camera.position, target);
  const start = dir.length();
  if (start < 1e-6) dir.set(0, 1, 0);
  else dir.divideScalar(start);
  for (let r = start; r < start + 8; r += CELL / 2) {
    probe.copy(target).addScaledVector(dir, r);
    if (!isInside(volume, probe)) {
      camera.position.copy(probe);
      return;
    }
  }
}
