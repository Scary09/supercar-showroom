import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

// Layer the car's meshes are put on so the contact-shadow camera sees only them.
export const SHADOW_CASTER_LAYER = 5;

/**
 * Mirror shader with a soft, polished-concrete blur: the reflection is sampled
 * from a mipmapped copy in a small disc, sharp where the car meets the floor
 * and softer further out.
 */
export const BlurredReflectorShader = {
  name: 'BlurredReflectorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    blur: { value: 0.012 }
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vFloorPos;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vFloorPos = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float blur;
    varying vec4 vUv;
    varying vec3 vFloorPos;
    #include <logdepthbuf_pars_fragment>

    float blendOverlay(float base, float blend) {
      return base < 0.5 ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
    }
    vec3 blendOverlay(vec3 base, vec3 blend) {
      return vec3(blendOverlay(base.r, blend.r), blendOverlay(base.g, blend.g), blendOverlay(base.b, blend.b));
    }

    const vec2 DISC[12] = vec2[12](
      vec2(-0.326, -0.406), vec2(-0.840, -0.074), vec2(-0.696, 0.457), vec2(-0.203, 0.621),
      vec2(0.962, -0.195), vec2(0.473, -0.480), vec2(0.519, 0.767), vec2(0.185, -0.893),
      vec2(0.507, 0.064), vec2(0.896, 0.412), vec2(-0.322, -0.933), vec2(-0.792, -0.598)
    );

    void main() {
      #include <logdepthbuf_fragment>
      vec2 uv = vUv.xy / vUv.w;
      // Sharper under the car, softer as the floor runs away from it.
      float spread = mix(0.35, 1.6, smoothstep(1.2, 5.0, length(vFloorPos.xz * vec2(1.4, 0.8))));
      float radius = blur * spread;
      vec3 sum = texture2D(tDiffuse, uv, 1.5).rgb;
      for (int i = 0; i < 12; i++) {
        sum += texture2D(tDiffuse, uv + DISC[i] * radius, 2.0).rgb;
      }
      vec3 base = sum / 13.0;
      gl_FragColor = vec4(blendOverlay(base, color), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
};

/** Lets the mirror's render target build mipmaps, which the blur samples. */
export function enableReflectionMipmaps(reflector) {
  const texture = reflector.getRenderTarget().texture;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
}

/**
 * Adds a soft pool of light on the floor under the car, and makes the glossy
 * overlay more opaque away from it so the reflection fades out with distance.
 * Call from the overlay material's onBeforeCompile.
 */
export function addFloorLightPool(shader, uniforms) {
  shader.uniforms.uPoolColor = uniforms.poolColor;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFloorPos;')
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloorPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uPoolColor;\nvarying vec3 vFloorPos;')
    .replace(
      '#include <opaque_fragment>',
      `float poolDist = length(vFloorPos.xz / vec2(2.7, 4.0));
      float pool = pow(1.0 - smoothstep(0.0, 1.0, poolDist), 1.6);
      outgoingLight += uPoolColor * pool;
      diffuseColor.a = mix(diffuseColor.a, 1.0, smoothstep(0.9, 2.6, poolDist) * 0.55);
      #include <opaque_fragment>`
    );
}

/**
 * Soft contact shadow under the car: the car is drawn from below into a small
 * texture as a darkness-by-height mask, blurred, and laid on the floor.
 * Re-render it whenever the car or its moving parts change.
 */
export class ContactShadow {
  constructor({
    width = 3.0,
    depth = 5.4,
    height = 0.55,
    resolution = 512,
    blur = 2.4,
    darkness = 1.6,
    opacity = 0.95
  } = {}) {
    this.blur = blur;
    this.resolution = resolution;
    this.group = new THREE.Group();

    this.target = new THREE.WebGLRenderTarget(resolution, resolution);
    this.target.texture.generateMipmaps = false;
    this.targetBlur = new THREE.WebGLRenderTarget(resolution, resolution);
    this.targetBlur.texture.generateMipmaps = false;

    const plane = new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2);
    this.plane = new THREE.Mesh(
      plane,
      new THREE.MeshBasicMaterial({
        map: this.target.texture,
        opacity,
        transparent: true,
        depthWrite: false,
        fog: false
      })
    );
    this.plane.renderOrder = 1;
    // Seen from below, the shadow camera's image is mirrored; flip it back.
    this.plane.scale.y = -1;
    this.group.add(this.plane);

    this.blurPlane = new THREE.Mesh(plane);
    this.blurPlane.visible = false;
    this.blurPlane.layers.set(SHADOW_CASTER_LAYER);
    this.group.add(this.blurPlane);

    this.camera = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, height);
    this.camera.rotation.x = Math.PI / 2;
    this.camera.layers.set(SHADOW_CASTER_LAYER);
    this.group.add(this.camera);

    this.depthMaterial = new THREE.MeshDepthMaterial();
    this.depthMaterial.userData.darkness = { value: darkness };
    this.depthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.darkness = this.depthMaterial.userData.darkness;
      shader.fragmentShader = `uniform float darkness;\n${shader.fragmentShader.replace(
        'gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );',
        'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );'
      )}`;
    };
    this.depthMaterial.depthTest = false;
    this.depthMaterial.depthWrite = false;

    this.horizontalBlur = new THREE.ShaderMaterial(HorizontalBlurShader);
    this.horizontalBlur.depthTest = false;
    this.verticalBlur = new THREE.ShaderMaterial(VerticalBlurShader);
    this.verticalBlur.depthTest = false;
  }

  /** Marks every mesh of the car as a shadow caster. */
  addCaster(object) {
    object.traverse((child) => {
      if (child.isMesh) child.layers.enable(SHADOW_CASTER_LAYER);
    });
  }

  blurPass(renderer, amount) {
    this.blurPlane.visible = true;
    this.blurPlane.material = this.horizontalBlur;
    this.horizontalBlur.uniforms.tDiffuse.value = this.target.texture;
    this.horizontalBlur.uniforms.h.value = amount / this.resolution;
    renderer.setRenderTarget(this.targetBlur);
    renderer.render(this.blurPlane, this.camera);

    this.blurPlane.material = this.verticalBlur;
    this.verticalBlur.uniforms.tDiffuse.value = this.targetBlur.texture;
    this.verticalBlur.uniforms.v.value = amount / this.resolution;
    renderer.setRenderTarget(this.target);
    renderer.render(this.blurPlane, this.camera);
    this.blurPlane.visible = false;
  }

  render(renderer, scene) {
    const background = scene.background;
    const fog = scene.fog;
    const previousTarget = renderer.getRenderTarget();
    const clearAlpha = renderer.getClearAlpha();
    const clearColor = renderer.getClearColor(new THREE.Color());
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = this.depthMaterial;
    this.group.updateMatrixWorld(true);

    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null;

    this.blurPass(renderer, this.blur);
    // A second, lighter pass smooths the banding of the first.
    this.blurPass(renderer, this.blur * 0.4);

    renderer.setRenderTarget(previousTarget);
    renderer.setClearColor(clearColor, clearAlpha);
    scene.background = background;
    scene.fog = fog;
  }

  dispose() {
    this.target.dispose();
    this.targetBlur.dispose();
    this.plane.geometry.dispose();
    this.plane.material.dispose();
    this.depthMaterial.dispose();
    this.horizontalBlur.dispose();
    this.verticalBlur.dispose();
  }
}
