import * as THREE from 'three';

/**
 * A photo-studio environment for the car's reflections: a dark room with a big
 * softbox overhead, long white strips down each side that draw clean highlight
 * lines along the flanks, and accent strips in the theme colour so the paint
 * picks up the same coloured light as the floor.
 *
 * Only directions matter for an environment map, so sizes are arbitrary. The
 * panels use colours above 1.0, which PMREM keeps as HDR light.
 */
function buildStudioScene(themeHex, { lights = 1.3, accents = 3.5 } = {}) {
  const scene = new THREE.Scene();
  const owned = [];
  const material = (color, intensity) => {
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide
    });
    owned.push(m);
    return m;
  };
  const panel = (w, h, color, intensity, position, lookAt = [0, 0, 0]) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material(color, intensity));
    mesh.position.set(...position);
    mesh.lookAt(...lookAt);
    scene.add(mesh);
    return mesh;
  };

  // The room: dark walls, darker floor, so everything that isn't a light stays
  // a deep reflection and the paint keeps its colour.
  const roomGeometry = new THREE.BoxGeometry(24, 12, 24);
  owned.push(roomGeometry);
  const room = new THREE.Mesh(roomGeometry, material(0x1a1c24, 0.35));
  room.material.side = THREE.BackSide;
  room.position.y = 3;
  scene.add(room);
  panel(24, 24, 0x0c0d11, 0.4, [0, -2.9, 0], [0, 10, 0]);

  // Overhead softbox, plus two long strips either side of it.
  panel(9, 3.2, 0xffffff, 3.2 * lights, [0, 8.8, 0], [0, 0, 0]);
  panel(14, 0.7, 0xffffff, 3.6 * lights, [3.2, 8.6, 0], [3.2, 0, 0]).rotateZ(Math.PI / 2);
  panel(14, 0.7, 0xffffff, 3.6 * lights, [-3.2, 8.6, 0], [-3.2, 0, 0]).rotateZ(Math.PI / 2);

  // Long horizontal strips down each side, a little above the car.
  panel(16, 0.55, 0xf4f6ff, 4.0 * lights, [11.8, 2.4, 0], [0, 2.4, 0]);
  panel(16, 0.55, 0xf4f6ff, 4.0 * lights, [-11.8, 2.4, 0], [0, 2.4, 0]);

  // A warm strip in front and a cooler one behind.
  panel(10, 0.6, 0xfff1dc, 2.2 * lights, [0, 3.4, 11.8], [0, 3.4, 0]);
  panel(10, 0.6, 0xe8eeff, 1.6 * lights, [0, 3.4, -11.8], [0, 3.4, 0]);

  // Theme accents: tall strips at the front corners and a low band behind.
  panel(0.9, 7, themeHex, 3.0 * accents, [8.5, 2.5, 8.5], [0, 2.5, 0]);
  panel(0.9, 7, themeHex, 3.0 * accents, [-8.5, 2.5, 8.5], [0, 2.5, 0]);
  panel(18, 0.9, themeHex, 2.4 * accents, [0, 0.4, -11.8], [0, 0.4, 0]);
  panel(0.9, 6, themeHex, 2.0 * accents, [-8.5, 2.2, -8.5], [0, 2.2, 0]);
  panel(0.9, 6, themeHex, 2.0 * accents, [8.5, 2.2, -8.5], [0, 2.2, 0]);

  return { scene, dispose: () => owned.forEach((o) => o.dispose()) };
}

/**
 * Renders the studio into a prefiltered environment map. Use `.texture` as
 * `scene.environment`, and dispose the returned target when replacing it.
 */
export function createStudioEnvironment(pmremGenerator, themeHex, sigma = 0.02, options) {
  const { scene, dispose } = buildStudioScene(themeHex, options);
  const target = pmremGenerator.fromScene(scene, sigma);
  dispose();
  return target;
}
