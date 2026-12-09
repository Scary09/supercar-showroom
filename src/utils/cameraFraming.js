import * as THREE from 'three';

// Where the camera sits for each named view. Cars are normalised to 4.4 units
// long with the nose towards +z, so these work for every model.
export const CAMERA_PRESETS = {
  hero: { pos: [4.4, 1.55, 4.8], target: [0, 0.58, 0] },
  profile: { pos: [5.6, 1.1, 0], target: [0, 0.55, 0] },
  rear: { pos: [-2.6, 1.45, -4.6], target: [0, 0.58, 0] }
};

// Per-car adjustments. `head` is the driver's eye point for the interior view,
// measured in each cabin: in line with the steering wheel, about 10 cm ahead of
// the seat back and 15-20 cm below the roof.
export const CAR_CONFIGS = {
  'ferrari-enzo': {
    groundOffset: 0,
    interior: { head: [0.3, 0.86, -0.15] }
  },
  'mclaren-p1': {
    groundOffset: -0.16,
    interior: { head: [0.31, 0.93, -0.17] }
  },
  'porsche-918': {
    groundOffset: -0.06,
    interior: { head: [0.31, 0.89, -0.2] }
  }
};

export const carConfig = (carId) => CAR_CONFIGS[carId] || CAR_CONFIGS['ferrari-enzo'];

// The showroom lens, and a wider one for the cabin so the wheel and dash sit
// at a natural size instead of filling the view.
export const BASE_FOV = 40;
const INTERIOR_FOV = 62;

// Narrow (portrait) screens see less of the car from side to side, so the lens
// widens a little and the preset views pull back to keep the whole car in frame.
const FIT_ASPECT = 1.2;

export function viewFovFor(aspect, isInterior) {
  const base = isInterior ? INTERIOR_FOV : BASE_FOV;
  if (aspect >= 1) return base;
  return Math.min(isInterior ? 84 : 52, base + (1 - aspect) * (isInterior ? 40 : 22));
}

// How much further back the preset views sit on a narrow screen.
export function viewDistanceScale(aspect) {
  const halfFov = THREE.MathUtils.degToRad(viewFovFor(aspect, false)) / 2;
  const wanted = Math.tan(THREE.MathUtils.degToRad(BASE_FOV) / 2) * FIT_ASPECT;
  return THREE.MathUtils.clamp(wanted / (Math.tan(halfFov) * aspect), 1, 2.1);
}

// How quickly camera flights settle, in seconds (smaller is snappier).
export const FLIGHT_SMOOTH_TIME = 0.38;
export const INTERIOR_FLIGHT_SMOOTH_TIME = 0.55;
export const INTERIOR_LOOK_SMOOTH_TIME = 0.14;

export const FREE_ORBIT_LIMITS = {
  minDistance: 0.6,
  maxDistance: 12,
  minPolarAngle: 0,
  maxPolarAngle: Math.PI / 2 - 0.012,
  minAzimuthAngle: -Infinity,
  maxAzimuthAngle: Infinity,
  enablePan: true
};

// How far the camera may move around a selected hotspot.
const HOTSPOT_ORBIT = { azimuth: 0.6, polar: 0.3, zoomIn: 0.75, zoomOut: 1.25 };

// How far the driver can look around, in radians from straight ahead.
// Positive `lat` tilts the view down, negative tilts it up. On tall phone
// screens the control bars cover the bottom of the view, so the driver starts
// glancing a little down to keep the wheel and dials in sight.
export const INTERIOR_LOOK = { lon: 1.25, latMin: -0.45, latMax: 0.35, distance: 1.5, portraitLat: 0.3 };

const HOTSPOT_VIEW_DISTANCE = 2.4;
const HOTSPOT_VIEW_HEIGHT = 0.85;

// Once the camera reaches a hotspot, keep it orbiting close to that view.
export function applyHotspotLimits({ controls, rig }) {
  const spherical = new THREE.Spherical().setFromVector3(
    new THREE.Vector3().subVectors(rig.desiredPos, rig.desiredTarget)
  );
  Object.assign(controls, {
    minDistance: spherical.radius * HOTSPOT_ORBIT.zoomIn,
    maxDistance: spherical.radius * HOTSPOT_ORBIT.zoomOut,
    minPolarAngle: Math.max(0.1, spherical.phi - HOTSPOT_ORBIT.polar),
    maxPolarAngle: Math.min(FREE_ORBIT_LIMITS.maxPolarAngle, spherical.phi + HOTSPOT_ORBIT.polar),
    minAzimuthAngle: spherical.theta - HOTSPOT_ORBIT.azimuth,
    maxAzimuthAngle: spherical.theta + HOTSPOT_ORBIT.azimuth,
    enablePan: false
  });
}

// A hotspot's own camera position if cars.json gives one, otherwise a point
// out from the car's centre, past the hotspot and a little above it.
export function getHotspotCameraPosition(hotspot, out) {
  if (hotspot.camera) return out.set(...hotspot.camera);
  const [hx, hy, hz] = hotspot.position;
  const outward = new THREE.Vector2(hx || 0.4, hz || 0.8).normalize();
  return out.set(
    hx + outward.x * HOTSPOT_VIEW_DISTANCE,
    hy + HOTSPOT_VIEW_HEIGHT,
    hz + outward.y * HOTSPOT_VIEW_DISTANCE
  );
}
