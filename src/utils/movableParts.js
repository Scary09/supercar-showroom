import * as THREE from 'three';

// Opening parts per car, grouped by the toggle that drives them.
// Coordinates are scene units (world space after the model is normalised and
// grounded): +z is the nose, +y is up. `nodes` lists glTF node names exactly as
// they appear in the model file. Each part swings about `axis` through `hinge`
// by `angle` radians and can also slide by `lift`.
//
// Parts can also be given as `islands`: separate pieces inside meshes that
// merge many panels together (see collectIslandPieces below).
const mirrorX = ([min, max]) => [
  [-max[0], min[1], min[2]],
  [-min[0], max[1], max[2]]
];

// Enzo door volume per material, left (+x) side. Each box is drawn tight
// enough to leave the dashboard, seats and sills behind; `exclude` boxes keep
// cabin pieces that poke into the door volume on the body.
const ENZO_DOOR_LEFT = [
  {
    meshes: ['Paint_Geo'],
    within: [
      [0.12, 0.1, -0.48],
      [0.94, 1.07, 0.61]
    ]
  },
  {
    meshes: ['Carbon2_Geo'],
    within: [
      [0.41, 0.2, -0.48],
      [0.94, 1.07, 0.6]
    ],
    exclude: [
      [
        [0.54, 0.73, 0.34],
        [0.59, 0.79, 0.4]
      ]
    ] // dashboard-end speaker
  },
  {
    meshes: ['Coloured_Geo'],
    within: [
      [0.44, 0.2, -0.48],
      [0.94, 1.07, 0.6]
    ],
    exclude: [
      [
        [0.45, 0.2, -0.38],
        [0.66, 0.77, -0.08]
      ]
    ] // seatbelt and buckle
  },
  {
    meshes: ['Window_Geo', 'WindowInside_Geo', 'Base_Geo'],
    within: [
      [0.44, 0.2, -0.48],
      [0.94, 1.07, 0.6]
    ]
  },
  {
    meshes: ['Interior_Geo', 'InteriorTilling_Geo'],
    within: [
      [0.58, 0.2, -0.48],
      [0.94, 1.07, 0.6]
    ],
    exclude: [
      [
        [0.58, 0.19, -0.2],
        [0.66, 0.25, 0.3]
      ]
    ] // sill trim on the floor
  },
  // Rear top corner of the door's window frame, beside the B-pillar.
  {
    meshes: ['Interior_Geo'],
    within: [
      [0.42, 0.78, -0.33],
      [0.59, 0.97, -0.16]
    ]
  },
  // The black window frame inside the door is welded into the cabin-wide trim
  // piece, so it is cut out face by face: whatever hugs the inside of the door
  // glass (which leans inward towards the roof), a few centimetres around the
  // glass outline.
  {
    meshes: ['Interior_Geo'],
    within: [
      [0.3, 0.68, -0.48],
      [0.94, 1.09, 0.6]
    ],
    minTriangles: 1000,
    faces: ({ x, y, z }) =>
      x > 0.39 + (1 - Math.min(y, 1)) * 0.85 && z > -0.13 - (y - 0.75) * 1.08 && z < 0.52 - (y - 0.75) * 1.28
  }
];
const ENZO_DOOR_RIGHT = ENZO_DOOR_LEFT.map((selector) => ({
  ...selector,
  within: mirrorX(selector.within),
  exclude: selector.exclude && selector.exclude.map(mirrorX),
  faces: selector.faces && ((p) => selector.faces({ x: -p.x, y: p.y, z: p.z }))
}));

export const MOVABLE_PARTS = {
  // The Enzo's panels are merged by material, but each door, its trim and the
  // engine-cover glass are separate pieces that can be lifted out at load.
  'ferrari-enzo': {
    // Butterfly doors hinged on the A-pillar: each pitches up and forward to
    // stand steeply upright with a slight outward lean, staying attached at
    // the front edge, its lower corner tucking behind the front wing (matched
    // against photos of the real car).
    doors: [
      { id: 'door-left', islands: ENZO_DOOR_LEFT, hinge: [0.65, 0.701, 0.514], axis: [0.66, -0.6, 0.45], angle: 1.45 },
      {
        id: 'door-right',
        islands: ENZO_DOOR_RIGHT,
        hinge: [-0.65, 0.701, 0.514],
        axis: [0.66, 0.6, -0.45],
        angle: 1.45
      }
    ],
    // The engine glass and its frame lift at the rear, hinged behind the roof.
    engine: [
      {
        id: 'engine-cover',
        islands: [
          {
            meshes: ['Window_Geo', 'WindowInside_Geo', 'Base_Geo'],
            within: [
              [-0.47, 0.76, -1.53],
              [0.47, 1.06, -0.515]
            ]
          },
          {
            meshes: ['Coloured_Geo'],
            within: [
              [-0.47, 0.76, -1.53],
              [0.47, 1.06, -0.4]
            ],
            exclude: [
              [
                [-0.05, 0.8, -0.94],
                [0.05, 0.85, -0.8]
              ]
            ] // badge on the intake plenum
          }
        ],
        hinge: [0, 1.04, -0.42],
        axis: [1, 0, 0],
        angle: 0.6
      }
    ],
    // The active rear spoiler is its own piece of the paint mesh, carrying the
    // script badge and the third brake light in its trailing edge. It pivots
    // on its front edge so the trailing edge rises.
    aero: [
      {
        id: 'spoiler',
        islands: [
          {
            meshes: ['Paint_Geo', 'Badge_Geo', 'Coloured_Geo', 'Light_Geo', 'LightEmissive_Geo', 'Window_Geo'],
            within: [
              [-0.6, 0.72, -2.1],
              [0.6, 0.83, -1.83]
            ]
          }
        ],
        hinge: [0, 0.787, -1.852],
        axis: [1, 0, 0],
        angle: 0.2
      }
    ]
  },
  'mclaren-p1': {
    // Dihedral doors: each turns about a line running down the A-pillar, so the
    // rear of the door swings up and outward.
    // The model nests each side's inner panel and the opposite side's outer
    // skin together, so pieces are listed per side here.
    doors: [
      {
        id: 'door-left',
        nodes: ['DOOR_L', 'polymsh5'],
        hinge: [0.394, 1.107, 0.195],
        axis: [0.42, -0.34, 0.84],
        angle: 1.15
      },
      {
        id: 'door-right',
        nodes: ['DOOR_R', 'GEO_DOOR_RR'],
        hinge: [-0.39, 1.107, 0.195],
        axis: [0.42, 0.34, -0.84],
        angle: 1.15
      }
    ],
    // The engine-bay glass hinges at its front edge, behind the cabin.
    engine: [{ id: 'engine-cover', nodes: ['MOTORHOOD'], hinge: [0.002, 1.068, -0.597], axis: [1, 0, 0], angle: 0.6 }],
    // The rear wing slides up its piston, then tilts to its high-downforce angle.
    aero: [
      { id: 'wing-lift', nodes: ['WINGAXLE_piston'], hinge: [0.002, 0.592, -1.821], lift: [0, 0.164, -0.074] },
      {
        id: 'wing-tilt',
        parent: 'wing-lift',
        nodes: ['WINGAXLE'],
        hinge: [0.002, 0.642, -1.78],
        axis: [1, 0, 0],
        angle: 0.21,
        delay: 0.45
      }
    ]
  },
  'porsche-918': {
    // Conventional doors hinged at the front edge, each with its glass,
    // mirror and inner trim panels. The chrome strips and the door-pull
    // stitching sit under misnamed nodes (Cockpit, Steering wheel) but belong
    // to the doors.
    doors: [
      {
        id: 'door-left',
        nodes: [
          'Door Left_191_389',
          'Door frame left_189_385',
          'Glass left_204_415',
          'left door inside_245_497',
          'Left door detail_243_493',
          'Left door detail.001_244_495',
          'Mirror -L_249_505',
          'Mirror left_251_509',
          'Inner door.025_233_473',
          'Inner door.026_234_475',
          'Inner door.027_235_477',
          'Inner door.028_236_479',
          'Inner door.029_237_481',
          'Inner door.030_238_483',
          'Inner door.031_239_485',
          'Inner door.032_240_487',
          'Inner door.033_241_489',
          'Cockpit.004_17_41',
          'Steering wheel.008_285_577'
        ],
        hinge: [0.84, 0.5, 0.66],
        axis: [0, 1, 0],
        angle: -1.1
      },
      {
        id: 'door-right',
        nodes: [
          'Door Right_192_391',
          'Door frame right_190_387',
          'Glass Right_205_417',
          'Right door inside_262_531',
          'Right door detail_260_527',
          'Right door detail.001_259_525',
          'Right door detail.003_261_529',
          'Mirror R_252_511',
          'Mirror Right_253_513',
          'Inner door.017_225_457',
          'Inner door.018_226_459',
          'Inner door.019_227_461',
          'Inner door.020_228_463',
          'Inner door.021_229_465',
          'Inner door.022_230_467',
          'Inner door.023_231_469',
          'Inner door.024_232_471',
          'Cockpit_203_413',
          'Steering wheel.009_286_579'
        ],
        hinge: [-0.84, 0.5, 0.66],
        axis: [0, 1, 0],
        angle: 1.1
      }
    ],
    // The rear wing rises on its struts and pitches up slightly.
    aero: [
      {
        id: 'wing',
        nodes: [
          'Spoiler_269_545',
          'Spoiler 2_270_547',
          'Spoiler detail_271_549',
          'Spoiler detail.001_272_551',
          'Spoiler detail.002_273_553',
          'Spoiler detail.003_274_555',
          'Spoiler detail.004_275_557'
        ],
        hinge: [0, 0.75, -1.9],
        lift: [0, 0.12, 0],
        axis: [1, 0, 0],
        angle: 0.12
      }
    ]
  }
};

export const PART_GROUP_LABELS = {
  doors: 'Doors',
  engine: 'Engine',
  aero: 'Aero'
};

const DURATION = { doors: 1.3, engine: 1.0, aero: 1.1 };

// GLTFLoader sanitises names the same way (spaces to "_", drops [ ] . : /).
const sanitize = (name) => THREE.PropertyBinding.sanitizeNodeName(name);

const ease = (t) => t * t * (3 - 2 * t);

export function getMovableGroups(carId) {
  const config = MOVABLE_PARTS[carId];
  if (!config) return [];
  return Object.keys(config).filter((group) => config[group].length > 0);
}

// --- Pieces inside merged meshes -------------------------------------------
// Some models merge every panel that shares a material into one mesh, but each
// panel is still a separate, unconnected piece of that mesh. These helpers find
// those pieces ("islands") and lift selected ones out into their own mesh.

const islandCache = new WeakMap();

export function findMeshIslands(mesh) {
  if (islandCache.has(mesh)) return islandCache.get(mesh);

  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const index = geometry.index
    ? Uint32Array.from(geometry.index.array)
    : Uint32Array.from({ length: position.count }, (_, i) => i);
  const triangleCount = index.length / 3;

  // Weld by position so seams in UVs or normals don't split a panel in two.
  const welded = new Map();
  const vertexId = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = `${Math.round(position.getX(i) * 1e4)},${Math.round(position.getY(i) * 1e4)},${Math.round(position.getZ(i) * 1e4)}`;
    let id = welded.get(key);
    if (id === undefined) {
      id = welded.size;
      welded.set(key, id);
    }
    vertexId[i] = id;
  }

  const parent = Uint32Array.from({ length: welded.size }, (_, i) => i);
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let t = 0; t < triangleCount; t++) {
    const a = find(vertexId[index[t * 3]]);
    const b = find(vertexId[index[t * 3 + 1]]);
    const c = find(vertexId[index[t * 3 + 2]]);
    parent[b] = a;
    parent[find(c)] = a;
  }

  mesh.updateMatrixWorld(true);
  const byRoot = new Map();
  const corner = new THREE.Vector3();
  for (let t = 0; t < triangleCount; t++) {
    const root = find(vertexId[index[t * 3]]);
    let island = byRoot.get(root);
    if (!island) {
      island = { triangles: [], box: new THREE.Box3() };
      byRoot.set(root, island);
    }
    island.triangles.push(t);
    for (let k = 0; k < 3; k++) {
      island.box.expandByPoint(corner.fromBufferAttribute(position, index[t * 3 + k]).applyMatrix4(mesh.matrixWorld));
    }
  }

  const entry = { index, islands: [...byRoot.values()], taken: new Uint8Array(triangleCount) };
  islandCache.set(mesh, entry);
  return entry;
}

function extractTriangles(mesh, triangles, name) {
  const entry = findMeshIslands(mesh);
  const picked = new Uint32Array(triangles.length * 3);
  triangles.forEach((t, i) => {
    picked.set(entry.index.subarray(t * 3, t * 3 + 3), i * 3);
    entry.taken[t] = 1;
  });

  const source = mesh.geometry;
  const geometry = new THREE.BufferGeometry();
  Object.entries(source.attributes).forEach(([key, attribute]) => geometry.setAttribute(key, attribute));
  geometry.setIndex(new THREE.BufferAttribute(picked, 1));
  geometry.computeBoundingSphere();

  const remaining = [];
  for (let t = 0; t < entry.taken.length; t++) {
    if (!entry.taken[t]) remaining.push(entry.index[t * 3], entry.index[t * 3 + 1], entry.index[t * 3 + 2]);
  }
  source.setIndex(new THREE.BufferAttribute(Uint32Array.from(remaining), 1));
  source.computeBoundingSphere();

  const piece = new THREE.Mesh(geometry, mesh.material);
  piece.name = name;
  piece.position.copy(mesh.position);
  piece.quaternion.copy(mesh.quaternion);
  piece.scale.copy(mesh.scale);
  piece.castShadow = mesh.castShadow;
  piece.receiveShadow = mesh.receiveShadow;
  piece.renderOrder = mesh.renderOrder;
  mesh.parent.add(piece);
  piece.updateMatrixWorld(true);
  return piece;
}

// Faces of large-enough islands touching `box` whose three corners all lie
// inside it and pass `test` (scene units): for trim welded to pieces that
// must stay put.
function pickFaces(mesh, entry, box, test, minTriangles) {
  const position = mesh.geometry.attributes.position;
  const corner = new THREE.Vector3();
  const picked = [];
  entry.islands.forEach((island) => {
    if (island.triangles.length < minTriangles || !box.intersectsBox(island.box)) return;
    island.triangles.forEach((t) => {
      if (entry.taken[t]) return;
      for (let k = 0; k < 3; k++) {
        corner.fromBufferAttribute(position, entry.index[t * 3 + k]).applyMatrix4(mesh.matrixWorld);
        if (!box.containsPoint(corner) || !test(corner)) return;
      }
      picked.push(t);
    });
  });
  return picked;
}

// Each selector claims the islands of meshes whose names start with one of
// `meshes` and whose bounds lie entirely inside `within` (scene units).
function collectIslandPieces(model, part) {
  const pieces = [];
  (part.islands || []).forEach((selector, s) => {
    const box = new THREE.Box3(new THREE.Vector3(...selector.within[0]), new THREE.Vector3(...selector.within[1]));
    const excluded = (selector.exclude || []).map(
      ([min, max]) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max))
    );
    const meshes = [];
    model.traverse((child) => {
      if (child.isMesh && selector.meshes.some((prefix) => child.name.startsWith(sanitize(prefix)))) meshes.push(child);
    });
    meshes.forEach((mesh) => {
      const entry = findMeshIslands(mesh);
      const name = `${mesh.name}:${part.id}:${s}`;
      if (selector.faces) {
        const triangles = pickFaces(mesh, entry, box, selector.faces, selector.minTriangles || 1);
        if (triangles.length) pieces.push(extractTriangles(mesh, triangles, name));
        return;
      }
      const chosen = entry.islands.filter(
        (island) =>
          box.containsBox(island.box) &&
          !entry.taken[island.triangles[0]] &&
          island.triangles.length >= (selector.minTriangles || 1) &&
          !excluded.some((skip) => skip.containsBox(island.box))
      );
      if (chosen.length)
        pieces.push(
          extractTriangles(
            mesh,
            chosen.flatMap((island) => island.triangles),
            name
          )
        );
    });
  });
  if ((part.islands || []).length && pieces.length === 0) {
    console.warn(`[movableParts] ${part.id}: no islands matched`);
  }
  return pieces;
}

/**
 * Re-parents each listed part under a pivot placed at its hinge, so it can be
 * rotated or slid without changing how the closed car looks.
 */
export function buildMovableParts(model, carId) {
  const config = MOVABLE_PARTS[carId];
  const groups = {};
  if (!config) return createController(groups);

  model.updateMatrixWorld(true);
  const byName = new Map();
  model.traverse((child) => {
    if (child.name && !byName.has(child.name)) byName.set(child.name, child);
  });

  const inverseModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const modelScale = model.scale.x || 1;

  Object.entries(config).forEach(([group, parts]) => {
    const built = [];
    parts.forEach((part) => {
      const nodeNames = part.nodes || [];
      const objects = nodeNames.map((name) => byName.get(sanitize(name))).filter(Boolean);
      if (objects.length !== nodeNames.length) {
        const missing = nodeNames.filter((name) => !byName.has(sanitize(name)));
        console.warn(`[movableParts] ${carId}/${part.id}: missing nodes`, missing);
      }
      objects.push(...collectIslandPieces(model, part));
      // A carrier part holds no geometry of its own; it only moves its children.
      if (objects.length === 0 && !part.carrier) return;

      const pivot = new THREE.Group();
      pivot.name = `pivot:${part.id}`;
      pivot.position.copy(new THREE.Vector3(...part.hinge).applyMatrix4(inverseModel));
      model.add(pivot);
      pivot.updateMatrixWorld(true);
      // A part nested inside another moving part follows its parent pivot.
      const parentPivot = part.parent ? built.find((b) => b.id === part.parent)?.pivot : null;
      if (parentPivot) parentPivot.attach(pivot);
      objects.forEach((object) => pivot.attach(object));

      built.push({
        id: part.id,
        pivot,
        basePosition: pivot.position.clone(),
        baseQuaternion: pivot.quaternion.clone(),
        axis: new THREE.Vector3(...(part.axis || [1, 0, 0])).normalize(),
        angle: part.angle || 0,
        lift: new THREE.Vector3(...(part.lift || [0, 0, 0])).divideScalar(modelScale),
        span: part.span || [part.delay || 0, 1]
      });
    });
    if (built.length) groups[group] = { parts: built, target: 0, progress: 0 };
  });

  return createController(groups);
}

function createController(groups) {
  const turn = new THREE.Quaternion();

  const apply = (group) => {
    group.parts.forEach((part) => {
      // `span` is the slice of the group's travel this part moves in, so parts
      // can be staggered: the wing lifts before it tilts, a door pops out
      // before it swings.
      const [start, end] = part.span;
      const local =
        end > start ? THREE.MathUtils.clamp((group.progress - start) / (end - start), 0, 1) : group.progress;
      const amount = ease(local);
      turn.setFromAxisAngle(part.axis, part.angle * amount);
      part.pivot.quaternion.copy(part.baseQuaternion).premultiply(turn);
      part.pivot.position.copy(part.basePosition).addScaledVector(part.lift, amount);
    });
  };

  return {
    groups,
    has(name) {
      return !!groups[name];
    },
    set(name, open) {
      if (groups[name]) groups[name].target = open ? 1 : 0;
    },
    step(dt) {
      Object.entries(groups).forEach(([name, group]) => {
        if (group.progress === group.target) return;
        const rate = dt / (DURATION[name] || 1);
        group.progress =
          group.target > group.progress
            ? Math.min(group.target, group.progress + rate)
            : Math.max(group.target, group.progress - rate);
        apply(group);
      });
    }
  };
}
