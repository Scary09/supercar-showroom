import * as THREE from 'three';
import { LIGHTING } from './renderQuality.js';

/**
 * The studio light rig: a key light tinted by the theme, a theme-coloured fill,
 * and soft rim, overhead, side and bounce lights that keep every panel of the
 * car readable against the dark backdrop. Returns the lights that theme changes
 * update.
 */
export function addStudioLights(scene, theme) {
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6b7280, LIGHTING.hemisphere);
  hemiLight.position.set(0, 20, 0);
  scene.add(hemiLight);

  const tLightRgb = theme?.lightRgb || [1.0, 0.98, 1.05];
  const keyLight = new THREE.DirectionalLight(new THREE.Color(...tLightRgb), LIGHTING.key);
  keyLight.position.set(6, 12, 7);
  scene.add(keyLight);

  const themeColorObj = new THREE.Color(theme?.primary || '#a78bfa');
  const fillLight = new THREE.DirectionalLight(themeColorObj, LIGHTING.themeFill);
  fillLight.position.set(-8, 6, -5);
  scene.add(fillLight);

  const frontFill = new THREE.DirectionalLight(0xf8fafc, LIGHTING.frontFill);
  frontFill.position.set(-5, 3.5, 8);
  scene.add(frontFill);

  // Two rim lights behind and to either side trace the silhouette and keep
  // the rear quarters from falling into black against the dark backdrop.
  [-1, 1].forEach((side) => {
    const rim = new THREE.DirectionalLight(0xe8eefc, LIGHTING.rim);
    rim.position.set(side * 7, 4.5, -9);
    scene.add(rim);
  });

  // A soft light from straight above, like a studio softbox, for the roof,
  // bonnet and engine cover.
  const overhead = new THREE.DirectionalLight(0xffffff, LIGHTING.overhead);
  overhead.position.set(0, 14, -5);
  scene.add(overhead);

  // Low lights from each side reach the sills, doors and wheel arches.
  [-1, 1].forEach((side) => {
    const lowSide = new THREE.DirectionalLight(0xf1f5f9, LIGHTING.lowSide);
    lowSide.position.set(side * 9, 0.8, 1.5);
    scene.add(lowSide);
  });

  // Warm bounce from below, as if light came off the floor, for the lower
  // bumpers and the undersides of the body.
  const bounce = new THREE.DirectionalLight(0xfff4e6, LIGHTING.bounce);
  bounce.position.set(0, -6, 3);
  scene.add(bounce);

  return { hemiLight, keyLight, fillLight };
}
