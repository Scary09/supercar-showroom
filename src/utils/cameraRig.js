import * as THREE from 'three';

const SETTLE_DISTANCE = 0.012;
const MIN_CAMERA_HEIGHT = 0.05;

// Critically damped spring. Velocity carries over when the destination changes,
// so retargeting mid-flight never produces a jerk.
function smoothDamp(current, target, velocity, key, smoothTime, dt) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velocity[key] + omega * change) * dt;
  velocity[key] = (velocity[key] - omega * temp) * decay;
  return target + (change + temp) * decay;
}

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Flies the camera between poses. Position moves in cylindrical coordinates around
// the car so that the camera sweeps around it instead of cutting straight through.
export function createCameraRig() {
  const velocity = { theta: 0, radius: 0, y: 0, tx: 0, ty: 0, tz: 0 };

  const rig = {
    active: false,
    theta: 0,
    radius: 0,
    y: 0,
    target: new THREE.Vector3(),
    desiredPos: new THREE.Vector3(),
    desiredTarget: new THREE.Vector3(),

    // Picks up from the camera's current pose, unless already flying.
    begin(camera, currentTarget) {
      if (rig.active) return;
      rig.active = true;
      rig.theta = Math.atan2(camera.position.x, camera.position.z);
      rig.radius = Math.hypot(camera.position.x, camera.position.z);
      rig.y = camera.position.y;
      rig.target.copy(currentTarget);
      Object.keys(velocity).forEach((key) => {
        velocity[key] = 0;
      });
    },

    // Advances one frame and reports whether the destination has been reached.
    step(camera, dt, smoothTime) {
      if (dt <= 0) return false;
      const { desiredPos, desiredTarget, target } = rig;

      const desiredTheta = Math.atan2(desiredPos.x, desiredPos.z);
      const thetaGoal = rig.theta + shortestAngle(rig.theta, desiredTheta);
      rig.theta = smoothDamp(rig.theta, thetaGoal, velocity, 'theta', smoothTime, dt);
      rig.radius = smoothDamp(rig.radius, Math.hypot(desiredPos.x, desiredPos.z), velocity, 'radius', smoothTime, dt);
      rig.y = Math.max(MIN_CAMERA_HEIGHT, smoothDamp(rig.y, desiredPos.y, velocity, 'y', smoothTime, dt));

      target.x = smoothDamp(target.x, desiredTarget.x, velocity, 'tx', smoothTime, dt);
      target.y = smoothDamp(target.y, desiredTarget.y, velocity, 'ty', smoothTime, dt);
      target.z = smoothDamp(target.z, desiredTarget.z, velocity, 'tz', smoothTime, dt);

      camera.position.set(rig.radius * Math.sin(rig.theta), rig.y, rig.radius * Math.cos(rig.theta));
      camera.lookAt(target);

      return (
        camera.position.distanceTo(desiredPos) < SETTLE_DISTANCE && target.distanceTo(desiredTarget) < SETTLE_DISTANCE
      );
    }
  };

  return rig;
}

// OrbitControls keeps private inertia from the last drag. Applying and discarding it
// here stops it from nudging the camera when the controls take over again.
export function flushOrbitInertia(controls, camera) {
  const position = camera.position.clone();
  const quaternion = camera.quaternion.clone();
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = true;
  camera.position.copy(position);
  camera.quaternion.copy(quaternion);
}
