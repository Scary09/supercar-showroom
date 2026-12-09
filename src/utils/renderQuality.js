// Light levels for the studio. Exposure is tone-mapping exposure; the rest are
// light intensities.
export const LIGHTING = {
  exposure: 1.0,
  performanceExposure: 1.05,
  interiorExposureBoost: 1.8,
  hemisphere: 0.7,
  key: 1.5,
  themeFill: 0.5,
  frontFill: 0.6,
  // Studio rig additions: they lift the parts that the key light misses
  // (rear haunches, roof line, sills, wheel arches) without raising exposure.
  rim: 0.6,
  overhead: 0.25,
  lowSide: 0.3,
  bounce: 0.2,
  floorReflection: 0.3
};

// Graphics presets, from the best picture to the lightest load.
//   maxDpr      cap on the device pixel ratio the scene renders at
//   reflection  resolution of the mirrored floor, as a share of the screen (0 = off)
//   shadows     soft shadow maps from the key light
//   envSigma    blur of the studio reflections (more blur hides a coarser map)
// The floor values keep the floor looking right with and without the mirror.
export const QUALITY_PRESETS = {
  quality: {
    maxDpr: 2,
    reflection: 1,
    shadows: true,
    envSigma: 0.02,
    floor: { opacity: 0.62, roughness: 0.16, metalness: 0.88 },
    exposure: LIGHTING.exposure
  },
  balanced: {
    maxDpr: 1.5,
    reflection: 0.5,
    shadows: true,
    envSigma: 0.02,
    floor: { opacity: 0.62, roughness: 0.16, metalness: 0.88 },
    exposure: LIGHTING.exposure
  },
  performance: {
    maxDpr: 1,
    reflection: 0,
    shadows: false,
    envSigma: 0.06,
    floor: { opacity: 1.0, roughness: 0.35, metalness: 0.75 },
    exposure: LIGHTING.performanceExposure
  }
};

export const qualityPreset = (key) => QUALITY_PRESETS[key] || QUALITY_PRESETS.quality;

export const presetDpr = (preset) => Math.min(window.devicePixelRatio || 1, preset.maxDpr);
