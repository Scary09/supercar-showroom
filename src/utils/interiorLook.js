import * as THREE from 'three';
import { INTERIOR_LOOK } from './cameraFraming.js';

const LOOK_SPEED = 0.0022; // radians per pixel dragged

/**
 * Drag-to-look for the interior view. Follows one pointer (a finger on phones,
 * the mouse on desktop) and ignores any second finger, so a stray touch can't
 * make the view jump or stop. Pointer capture keeps the drag going when the
 * finger slides over the control bars.
 *
 * `isActive()` says whether the interior view is showing, `angles` is the
 * { lon, lat } object the render loop reads, and `onMove` sees every pointer
 * move (the sky shader follows the cursor). Returns a function that detaches
 * all listeners.
 */
export function attachInteriorLook(domEl, { isActive, angles, onMove }) {
  let pointerId = null;
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (e) => {
    if (!isActive() || pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    try {
      domEl.setPointerCapture(e.pointerId);
    } catch {
      // Capture isn't essential; the window listeners still see the moves.
    }
  };

  const onPointerMove = (e) => {
    if (e.pointerId === pointerId && isActive()) {
      const current = angles();
      current.lon -= (e.clientX - lastX) * LOOK_SPEED;
      current.lat -= (e.clientY - lastY) * LOOK_SPEED;
      current.lon = THREE.MathUtils.clamp(current.lon, -INTERIOR_LOOK.lon, INTERIOR_LOOK.lon);
      current.lat = THREE.MathUtils.clamp(current.lat, INTERIOR_LOOK.latMin, INTERIOR_LOOK.latMax);
      lastX = e.clientX;
      lastY = e.clientY;
    }
    onMove?.(e);
  };

  const onPointerUp = (e) => {
    if (e.pointerId === pointerId) pointerId = null;
  };

  // No browser scrolling or pinch-zooming on the 3D view, in every mode.
  domEl.style.touchAction = 'none';
  domEl.addEventListener('pointerdown', onPointerDown);
  domEl.addEventListener('lostpointercapture', onPointerUp);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  return () => {
    domEl.removeEventListener('pointerdown', onPointerDown);
    domEl.removeEventListener('lostpointercapture', onPointerUp);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
  };
}
