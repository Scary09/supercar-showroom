import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { inspectAndRigModel, applyPaintFinish, disposeModel } from '../utils/modelRigging.js';
import { createStudioEnvironment } from '../utils/studioEnvironment.js';
import { buildMovableParts } from '../utils/movableParts.js';
import { buildCarVolume, keepCameraOutside } from '../utils/cameraCollision.js';
import {
  BlurredReflectorShader,
  enableReflectionMipmaps,
  addFloorLightPool,
  ContactShadow
} from '../utils/showroomFloor.js';
import { createCameraRig, flushOrbitInertia } from '../utils/cameraRig.js';
import { downloadModel } from '../utils/modelDownload.js';
import {
  CAMERA_PRESETS,
  carConfig,
  viewFovFor,
  viewDistanceScale,
  FLIGHT_SMOOTH_TIME,
  INTERIOR_FLIGHT_SMOOTH_TIME,
  INTERIOR_LOOK_SMOOTH_TIME,
  FREE_ORBIT_LIMITS,
  INTERIOR_LOOK,
  applyHotspotLimits,
  getHotspotCameraPosition
} from '../utils/cameraFraming.js';
import { LIGHTING, qualityPreset, presetDpr } from '../utils/renderQuality.js';
import { attachInteriorLook } from '../utils/interiorLook.js';
import { createSky } from '../utils/showroomSky.js';
import { addStudioLights } from '../utils/studioLights.js';

const PROGRESS_DOWNLOADED = 90;
const PROGRESS_BUILT = 94;
const PROGRESS_COMPILED = 98;
const FIRST_FRAME_TIMEOUT_MS = 800;
// A download that receives nothing for this long is treated as failed.
const DOWNLOAD_STALL_TIMEOUT_MS = 25000;

// Resolves once a frame has drawn the model, so its textures have reached the GPU.
function waitForRenderedFrames() {
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, FIRST_FRAME_TIMEOUT_MS);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        clearTimeout(timeout);
        resolve();
      })
    );
  });
}

// How much of the theme colour tints the horizon haze.
const HORIZON_TINT = 0.05;

// The soft pool of light on the floor under the car: brightness, and how much
// of the theme colour it picks up.
const FLOOR_POOL = { intensity: 0.5, tint: 0.2 };
const floorPoolColor = (theme, out = new THREE.Color()) =>
  out
    .set(0xffffff)
    .lerp(new THREE.Color(theme?.primary || '#a78bfa'), FLOOR_POOL.tint)
    .multiplyScalar(FLOOR_POOL.intensity);

export default function CanvasScene({
  currentCar,
  cameraPreset,
  cameraRequest,
  activeHotspot,
  graphicsQuality,
  isAutoRotate,
  currentTheme,
  onHotspotsProjected,
  onModelLoaded,
  onLoadProgress,
  onLoadError,
  loadAttempt,
  onUserInteract,
  openParts
}) {
  const mountRef = useRef(null);
  const currentCarRef = useRef(currentCar);
  const onHotspotsProjectedRef = useRef(onHotspotsProjected);
  const onModelLoadedRef = useRef(onModelLoaded);
  const onLoadProgressRef = useRef(onLoadProgress);
  const onLoadErrorRef = useRef(onLoadError);
  const onUserInteractRef = useRef(onUserInteract);
  const cameraPresetRef = useRef(cameraPreset);
  const graphicsQualityRef = useRef(graphicsQuality);
  const currentThemeRef = useRef(currentTheme);
  const activeHotspotRef = useRef(activeHotspot);
  const isAutoRotateRef = useRef(isAutoRotate);
  const openPartsRef = useRef(openParts);

  currentCarRef.current = currentCar;
  onHotspotsProjectedRef.current = onHotspotsProjected;
  onModelLoadedRef.current = onModelLoaded;
  onLoadProgressRef.current = onLoadProgress;
  onLoadErrorRef.current = onLoadError;
  onUserInteractRef.current = onUserInteract;
  cameraPresetRef.current = cameraPreset;
  graphicsQualityRef.current = graphicsQuality;
  currentThemeRef.current = currentTheme;
  activeHotspotRef.current = activeHotspot;
  isAutoRotateRef.current = isAutoRotate;
  openPartsRef.current = openParts;

  const stateRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    currentModel: null,
    riggedParts: null,
    movableParts: null,
    carVolume: null,
    skyUniforms: null,
    reflector: null,
    floorOverlayMat: null,
    shadowMesh: null,
    contactShadow: null,
    shadowDirty: false,
    floorPool: null,
    keyLight: null,
    fillLight: null,
    hemiLight: null,
    rig: createCameraRig(),
    cameraMode: 'free',
    canInterruptFlight: true,
    flightSmoothTime: FLIGHT_SMOOTH_TIME,
    hasInteriorArrived: false,
    savedOrbitPose: null,
    lastCameraRequest: cameraRequest,
    isCameraEffectReady: false,
    pinOccluder: null,
    pmremGenerator: null,
    envTarget: null,
    envSigma: 0.02,
    interiorAngles: { lon: 0, lat: 0 }
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    // The same object for the scene's whole life; the cleanup below disposes what it holds.
    const sceneState = stateRef.current;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07080c);
    scene.fog = new THREE.FogExp2(0x08090f, 0.034);

    const camera = new THREE.PerspectiveCamera(viewFovFor(width / height, false), width / height, 0.05, 120);
    camera.position
      .set(...CAMERA_PRESETS.hero.pos)
      .sub(new THREE.Vector3(...CAMERA_PRESETS.hero.target))
      .multiplyScalar(viewDistanceScale(width / height))
      .add(new THREE.Vector3(...CAMERA_PRESETS.hero.target));

    const preset = qualityPreset(graphicsQualityRef.current);
    const renderer = new THREE.WebGLRenderer({
      antialias: preset.maxDpr > 1,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(presetDpr(preset));
    renderer.shadowMap.enabled = preset.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = preset.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    // A studio of softboxes and strip lights, with accents in the theme colour,
    // for the car to reflect. Rebuilt when the theme changes.
    const envSigma = preset.envSigma;
    stateRef.current.envTarget = createStudioEnvironment(
      pmremGenerator,
      currentThemeRef.current?.primary || '#a78bfa',
      envSigma
    );
    stateRef.current.pmremGenerator = pmremGenerator;
    stateRef.current.envSigma = envSigma;
    scene.environment = stateRef.current.envTarget.texture;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.autoRotateSpeed = 0.8;
    Object.assign(controls, FREE_ORBIT_LIMITS);
    controls.target.set(...CAMERA_PRESETS.hero.target);

    const { mesh: skyMesh, uniforms: skyUniforms } = createSky({
      fogColor: scene.fog.color,
      themeRgb: currentThemeRef.current?.rgb,
      width,
      height,
      pixelRatio: renderer.getPixelRatio()
    });
    scene.add(skyMesh);
    stateRef.current.skyUniforms = skyUniforms;

    const domEl = renderer.domElement;
    const detachInteriorLook = attachInteriorLook(domEl, {
      isActive: () => cameraPresetRef.current === 'interior',
      angles: () => stateRef.current.interiorAngles,
      onMove: (e) =>
        stateRef.current.skyUniforms?.u_mouse.value.set(
          e.clientX / window.innerWidth,
          1.0 - e.clientY / window.innerHeight
        )
    });

    const stopTransition = () => {
      stateRef.current.rig.active = false;
      onUserInteractRef.current?.();
    };
    controls.addEventListener('start', stopTransition);

    const { hemiLight, keyLight, fillLight } = addStudioLights(scene, currentThemeRef.current);

    stateRef.current.keyLight = keyLight;
    stateRef.current.fillLight = fillLight;
    stateRef.current.hemiLight = hemiLight;

    // The mirror only needs to reach where the fog has made the overlay opaque. A
    // mirror as large as the overlay meets it at the far horizon, where the depth
    // buffer can no longer separate the two and the black mirror flickers through.
    const reflectorGeo = new THREE.CircleGeometry(70, 96);
    const reflector = new Reflector(reflectorGeo, {
      clipBias: 0.003,
      textureWidth: Math.max(1, Math.floor(width * presetDpr(preset) * (preset.reflection || 0.5))),
      textureHeight: Math.max(1, Math.floor(height * presetDpr(preset) * (preset.reflection || 0.5))),
      color: 0x383c4d,
      shader: BlurredReflectorShader
    });
    enableReflectionMipmaps(reflector);
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0;
    reflector.visible = preset.reflection > 0;
    scene.add(reflector);
    stateRef.current.reflector = reflector;

    const floorOverlayGeo = new THREE.PlaneGeometry(240, 240);
    const floorOverlayMat = new THREE.MeshStandardMaterial({
      color: 0x0a0b12,
      roughness: preset.floor.roughness,
      metalness: preset.floor.metalness,
      transparent: true,
      opacity: preset.floor.opacity,
      envMapIntensity: LIGHTING.floorReflection,
      fog: true
    });
    // The overlay turns opaque as it fades into fog, hiding the mirror far away so the
    // distant floor becomes exactly the fog colour and meets the sky without a seam.
    // The studio lights' own highlights are left off the floor: at grazing angles they
    // stretch into bright streaks that slide and cut off at the horizon as the camera
    // moves, and the environment's light panels are left off for the same reason (they
    // showed as a grey patch sliding across the floor). The
    // mirror below still carries the car's reflection.
    const floorPool = { poolColor: { value: floorPoolColor(currentThemeRef.current) } };
    stateRef.current.floorPool = floorPool;
    floorOverlayMat.customProgramCacheKey = () => 'showroom-floor';
    floorOverlayMat.onBeforeCompile = (shader) => {
      addFloorLightPool(shader, floorPool);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        reflectedLight.directSpecular = vec3(0.0);
        reflectedLight.indirectSpecular = vec3(0.0);`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, fogFactor);
        #endif`
      );
    };
    const floorOverlay = new THREE.Mesh(floorOverlayGeo, floorOverlayMat);
    floorOverlay.rotation.x = -Math.PI / 2;
    floorOverlay.position.y = 0.003;
    scene.add(floorOverlay);
    stateRef.current.floorOverlayMat = floorOverlayMat;

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const ctx = shadowCanvas.getContext('2d');
    const gradient = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.92)');
    gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.52)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);

    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.PlaneGeometry(2.5, 4.8);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.006;
    shadowMesh.scale.set(1.35, 1.2, 1);
    shadowMat.opacity = 0.55;
    scene.add(shadowMesh);
    stateRef.current.shadowMesh = shadowMesh;

    // Sharp, shape-true shadow where the tyres and sills meet the floor.
    const contactShadow = new ContactShadow();
    contactShadow.group.position.y = 0.008;
    scene.add(contactShadow.group);
    stateRef.current.contactShadow = contactShadow;

    stateRef.current.scene = scene;
    stateRef.current.camera = camera;
    stateRef.current.renderer = renderer;
    stateRef.current.controls = controls;

    const projVec = new THREE.Vector3();
    const pinRay = new THREE.Ray();
    const pinHit = new THREE.Vector3();
    const interiorHead = new THREE.Vector3();
    let lastFrameTime = null;
    let reqId;

    const animate = (t) => {
      reqId = requestAnimationFrame(animate);
      const st = stateRef.current;
      const curPreset = cameraPresetRef.current;
      const activeCarData = currentCarRef.current;

      if (st.skyUniforms) {
        st.skyUniforms.u_time.value = t * 0.001;
      }

      const rig = st.rig;
      const dt = lastFrameTime === null ? 0 : Math.min((t - lastFrameTime) / 1000, 0.05);
      lastFrameTime = t;

      if (st.movableParts) {
        const moving = Object.values(st.movableParts.groups).some((group) => group.progress !== group.target);
        st.movableParts.step(dt);
        if (moving) st.shadowDirty = true;
      }

      // The cabin is shaded, so exposure opens up gradually in the interior view.
      const baseExposure = qualityPreset(graphicsQualityRef.current).exposure;
      const targetExposure = baseExposure * (st.cameraMode === 'interior' ? LIGHTING.interiorExposureBoost : 1);
      renderer.toneMappingExposure += (targetExposure - renderer.toneMappingExposure) * (1 - Math.exp(-dt * 3));

      const targetFov = viewFovFor(camera.aspect, st.cameraMode === 'interior');
      if (Math.abs(camera.fov - targetFov) > 0.01) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 4));
        camera.updateProjectionMatrix();
      }

      if (st.cameraMode === 'interior') {
        controls.enabled = false;
        controls.autoRotate = false;

        const carId = activeCarData?.id || 'ferrari-enzo';
        const config = carConfig(carId).interior;

        interiorHead.set(...config.head);

        const phi = Math.PI / 2 + st.interiorAngles.lat;
        const theta = st.interiorAngles.lon;
        rig.desiredPos.copy(interiorHead);
        rig.desiredTarget.set(
          interiorHead.x + INTERIOR_LOOK.distance * Math.sin(phi) * Math.sin(theta),
          interiorHead.y + INTERIOR_LOOK.distance * Math.cos(phi),
          interiorHead.z + INTERIOR_LOOK.distance * Math.sin(phi) * Math.cos(theta)
        );

        const smoothTime = st.hasInteriorArrived ? INTERIOR_LOOK_SMOOTH_TIME : st.flightSmoothTime;
        if (rig.step(camera, dt, smoothTime)) st.hasInteriorArrived = true;
        controls.target.copy(rig.target);
      } else if (rig.active) {
        controls.enabled = st.canInterruptFlight;
        controls.autoRotate = false;
        const arrived = rig.step(camera, dt, st.flightSmoothTime);
        controls.target.copy(rig.target);
        if (arrived) {
          rig.active = false;
          if (st.cameraMode === 'hotspot') applyHotspotLimits(st);
        }
      } else {
        controls.enabled = true;
        controls.autoRotate = st.cameraMode === 'free' && isAutoRotateRef.current;
        controls.update();
        // Zooming or orbiting can't take the camera inside the car.
        keepCameraOutside(camera, controls.target, st.carVolume);
      }

      camera.updateMatrixWorld();

      const emitHotspots = onHotspotsProjectedRef.current;
      if (activeCarData?.hotspots && emitHotspots && mountRef.current && curPreset !== 'interior') {
        const w = mountRef.current.clientWidth;
        const h = mountRef.current.clientHeight;
        const activeId = activeHotspotRef.current?.id;
        const coords = activeCarData.hotspots.map((spot) => {
          projVec.set(spot.position[0], spot.position[1], spot.position[2]);

          // Pins on the far side of the car are hidden behind its body.
          let hiddenByCar = false;
          if (st.pinOccluder && spot.id !== activeId && !st.pinOccluder.containsPoint(projVec)) {
            pinRay.origin.copy(camera.position);
            pinRay.direction.copy(projVec).sub(camera.position);
            const pinDistance = pinRay.direction.length();
            pinRay.direction.normalize();
            const hit = pinRay.intersectBox(st.pinOccluder, pinHit);
            hiddenByCar = !!hit && hit.distanceTo(camera.position) < pinDistance;
          }

          projVec.project(camera);
          return {
            ...spot,
            x: ((projVec.x + 1) * w) / 2,
            y: ((-projVec.y + 1) * h) / 2,
            visible: projVec.z < 1 && !hiddenByCar
          };
        });
        emitHotspots(coords);
      } else if (curPreset === 'interior' && emitHotspots) {
        emitHotspots([]);
      }

      if (st.shadowDirty && st.contactShadow) {
        st.contactShadow.render(renderer, scene);
        st.shadowDirty = false;
      }

      renderer.render(scene, camera);
    };
    reqId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const dpr = renderer.getPixelRatio();
      if (stateRef.current.skyUniforms) {
        stateRef.current.skyUniforms.u_res.value.set(w * dpr, h * dpr);
      }
      if (stateRef.current.reflector) {
        const share = qualityPreset(graphicsQualityRef.current).reflection || 0.5;
        stateRef.current.reflector
          .getRenderTarget()
          .setSize(Math.max(1, Math.floor(w * dpr * share)), Math.max(1, Math.floor(h * dpr * share)));
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(reqId);
      window.removeEventListener('resize', handleResize);
      detachInteriorLook();
      controls.removeEventListener('start', stopTransition);
      if (sceneState.currentModel) {
        disposeModel(sceneState.currentModel);
      }
      shadowTex.dispose();
      contactShadow.dispose();
      sceneState.envTarget?.dispose();
      sceneState.envTarget = null;
      pmremGenerator.dispose();
      renderer.dispose();
      if (container && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.skyUniforms || !currentTheme) return;
    st.skyUniforms.u_themeColor.value.set(...currentTheme.rgb);
    if (st.fillLight) {
      st.fillLight.color.set(currentTheme.primary);
    }
    if (st.keyLight) {
      st.keyLight.color.set(new THREE.Color(...currentTheme.lightRgb));
    }
    if (st.floorPool) floorPoolColor(currentTheme, st.floorPool.poolColor.value);
    if (st.pmremGenerator && st.envTarget && st.scene) {
      const previous = st.envTarget;
      st.envTarget = createStudioEnvironment(st.pmremGenerator, currentTheme.primary, st.envSigma);
      st.scene.environment = st.envTarget.texture;
      previous.dispose();
    }
    if (st.scene?.fog) {
      const fogBase = new THREE.Color(0x07080c).lerp(new THREE.Color(currentTheme.primary), HORIZON_TINT);
      st.scene.fog.color.copy(fogBase);
    }
  }, [currentTheme]);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.renderer || !mountRef.current) return;
    const preset = qualityPreset(graphicsQuality);

    const dpr = presetDpr(preset);
    st.renderer.setPixelRatio(dpr);

    const w = mountRef.current.clientWidth;
    const h = mountRef.current.clientHeight;
    if (st.skyUniforms) {
      st.skyUniforms.u_res.value.set(w * dpr, h * dpr);
    }

    if (st.reflector) {
      st.reflector.visible = preset.reflection > 0;
      if (preset.reflection > 0) {
        st.reflector
          .getRenderTarget()
          .setSize(
            Math.max(1, Math.floor(w * dpr * preset.reflection)),
            Math.max(1, Math.floor(h * dpr * preset.reflection))
          );
      }
    }

    if (st.floorOverlayMat) {
      Object.assign(st.floorOverlayMat, preset.floor);
      st.floorOverlayMat.needsUpdate = true;
    }

    // Shadow maps change the shaders, so every material recompiles when they toggle.
    if (st.renderer.shadowMap.enabled !== preset.shadows) {
      st.renderer.shadowMap.enabled = preset.shadows;
      st.scene?.traverse((obj) => {
        const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
        materials.forEach((m) => (m.needsUpdate = true));
      });
    }

    // Softer reflections hide the coarser map; rebuild the studio when that changes.
    if (st.pmremGenerator && st.envSigma !== preset.envSigma) {
      st.envSigma = preset.envSigma;
      const previous = st.envTarget;
      st.envTarget = createStudioEnvironment(
        st.pmremGenerator,
        currentThemeRef.current?.primary || '#a78bfa',
        preset.envSigma
      );
      st.scene.environment = st.envTarget.texture;
      previous?.dispose();
    }
  }, [graphicsQuality]);

  useEffect(() => {
    const movable = stateRef.current.movableParts;
    if (!movable) return;
    Object.entries(openParts || {}).forEach(([group, open]) => movable.set(group, open));
  }, [openParts]);

  useEffect(() => {
    if (!currentCar?.modelPath || !stateRef.current.scene) return;
    const { scene } = stateRef.current;

    if (stateRef.current.currentModel) {
      scene.remove(stateRef.current.currentModel);
      disposeModel(stateRef.current.currentModel);
      stateRef.current.currentModel = null;
      stateRef.current.riggedParts = null;
      stateRef.current.movableParts = null;
      stateRef.current.carVolume = null;
      stateRef.current.pinOccluder = null;
      stateRef.current.shadowDirty = true;
    }

    let cancelled = false;
    const abort = new AbortController();
    const reportProgress = (pct, stage) => {
      if (!cancelled && onLoadProgressRef.current) onLoadProgressRef.current(pct, stage);
    };

    let stallTimer = null;
    let stalled = false;
    const resetStallTimer = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        stalled = true;
        abort.abort();
      }, DOWNLOAD_STALL_TIMEOUT_MS);
    };

    const loadModel = async () => {
      let lastPct = -1;
      reportProgress(0, 'Downloading');
      resetStallTimer();
      const download = await downloadModel(
        currentCar.modelPath,
        (fraction) => {
          resetStallTimer();
          const pct = Math.floor(fraction * PROGRESS_DOWNLOADED);
          if (pct !== lastPct) {
            lastPct = pct;
            reportProgress(pct, 'Downloading');
          }
        },
        abort.signal
      );
      clearTimeout(stallTimer);
      reportProgress(PROGRESS_DOWNLOADED, 'Preparing');

      let gltf;
      try {
        const manager = new THREE.LoadingManager();
        manager.setURLModifier((url) => download.blobUrls.get(url) ?? url);
        gltf = await new GLTFLoader(manager).parseAsync(download.gltfText, download.basePath);
      } finally {
        download.dispose();
      }

      const model = gltf.scene;
      if (cancelled) {
        disposeModel(model);
        return;
      }
      reportProgress(PROGRESS_BUILT, 'Preparing');

      const rigged = inspectAndRigModel(model);
      const carId = currentCar.id || 'ferrari-enzo';
      applyPaintFinish(model, carId);
      const config = carConfig(carId);
      model.position.y += config.groundOffset;
      const movable = buildMovableParts(model, carId);

      const body = new THREE.Box3().setFromObject(model);
      const bodySize = body.getSize(new THREE.Vector3());
      const occluder = new THREE.Box3(
        new THREE.Vector3(-bodySize.z * 0.165, bodySize.z * 0.015, -bodySize.z * 0.43),
        new THREE.Vector3(bodySize.z * 0.165, bodySize.z * 0.17, bodySize.z * 0.43)
      );

      const st = stateRef.current;
      await st.renderer.compileAsync(model, st.camera, scene);
      if (cancelled) {
        disposeModel(model);
        return;
      }
      reportProgress(PROGRESS_COMPILED, 'Preparing');

      scene.add(model);
      st.currentModel = model;
      st.riggedParts = rigged;
      st.movableParts = movable;
      // Built with every part closed; moving parts are tracked in their own frames.
      st.carVolume = buildCarVolume(model);
      st.contactShadow.addCaster(model);
      st.shadowDirty = true;
      Object.entries(openPartsRef.current || {}).forEach(([group, open]) => movable.set(group, open));
      st.pinOccluder = occluder;

      await waitForRenderedFrames();
      if (cancelled) return;
      reportProgress(100, 'Preparing');
      if (onModelLoadedRef.current) onModelLoadedRef.current(rigged);
    };

    loadModel().catch((err) => {
      clearTimeout(stallTimer);
      if (cancelled) return;
      console.error('GLTF Load Error:', err);
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const reason = stalled ? 'stalled' : offline ? 'offline' : 'failed';
      if (onLoadErrorRef.current) onLoadErrorRef.current(reason);
    });

    return () => {
      cancelled = true;
      clearTimeout(stallTimer);
      abort.abort();
    };
  }, [currentCar, loadAttempt]);

  useEffect(() => {
    const st = stateRef.current;
    const { camera, controls, rig } = st;
    if (!camera || !controls) return;

    const wasPresetRequested = st.lastCameraRequest !== cameraRequest;
    st.lastCameraRequest = cameraRequest;

    // The camera already starts at the hero pose on first mount.
    if (!st.isCameraEffectReady) {
      st.isCameraEffectReady = true;
      return;
    }

    const previousMode = st.cameraMode;
    const nextMode = cameraPreset === 'interior' ? 'interior' : activeHotspot ? 'hotspot' : 'free';

    if (previousMode === 'free' && nextMode !== 'free') {
      st.savedOrbitPose = {
        pos: (rig.active ? rig.desiredPos : camera.position).clone(),
        target: (rig.active ? rig.desiredTarget : controls.target).clone()
      };
    }

    if (!rig.active) flushOrbitInertia(controls, camera);
    rig.begin(camera, controls.target);
    st.cameraMode = nextMode;
    st.flightSmoothTime =
      previousMode === 'interior' || nextMode === 'interior' ? INTERIOR_FLIGHT_SMOOTH_TIME : FLIGHT_SMOOTH_TIME;

    if (nextMode === 'interior') {
      // On tall phone screens the control bars cover the lower part of the view,
      // so the driver glances a little down to keep the wheel and dials in sight.
      st.interiorAngles = { lon: 0, lat: camera.aspect < 1 ? INTERIOR_LOOK.portraitLat : 0 };
      st.hasInteriorArrived = false;
      st.canInterruptFlight = false;
      return;
    }

    if (nextMode === 'hotspot') {
      st.canInterruptFlight = false;
      getHotspotCameraPosition(activeHotspot, rig.desiredPos);
      rig.desiredTarget.set(...activeHotspot.position);
      rig.desiredPos
        .sub(rig.desiredTarget)
        .multiplyScalar(Math.min(viewDistanceScale(camera.aspect), 1.6))
        .add(rig.desiredTarget);
      return;
    }

    const fit = viewDistanceScale(camera.aspect);
    Object.assign(controls, FREE_ORBIT_LIMITS, { maxDistance: FREE_ORBIT_LIMITS.maxDistance * fit });
    st.canInterruptFlight = previousMode !== 'interior';
    if (st.savedOrbitPose && !wasPresetRequested) {
      rig.desiredPos.copy(st.savedOrbitPose.pos);
      rig.desiredTarget.copy(st.savedOrbitPose.target);
    } else {
      const preset = CAMERA_PRESETS[cameraPreset] || CAMERA_PRESETS.hero;
      rig.desiredTarget.set(...preset.target);
      rig.desiredPos
        .set(...preset.pos)
        .sub(rig.desiredTarget)
        .multiplyScalar(fit)
        .add(rig.desiredTarget);
    }
    st.savedOrbitPose = null;
  }, [cameraPreset, cameraRequest, activeHotspot]);

  return <div ref={mountRef} className="w-full h-full relative cursor-grab active:cursor-grabbing" />;
}
