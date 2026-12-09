import * as THREE from 'three';

/**
 * The night sky dome around the showroom: twinkling stars and the odd shooting
 * star, fading to exactly the fog colour at the horizon.
 *
 * The sky is coloured by view direction rather than screen position, so its
 * horizon always meets the floor. At and below the horizon it is exactly the
 * fog colour. Like three.js fog, it skips tone mapping, so the two match.
 *
 * Returns the mesh to add to the scene and the uniforms the render loop and
 * theme updates write to.
 */
export function createSky({ fogColor, themeRgb = [0.3, 0.22, 0.52], width, height, pixelRatio }) {
  const uniforms = {
    u_time: { value: 0 },
    u_res: { value: new THREE.Vector2(width * pixelRatio, height * pixelRatio) },
    u_mouse: { value: new THREE.Vector2(0.5, 0.5) },
    u_themeColor: { value: new THREE.Vector3(...themeRgb) },
    u_fogColor: { value: fogColor }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float u_time;
      uniform vec2 u_res;
      uniform vec2 u_mouse;
      uniform vec3 u_themeColor;
      uniform vec3 u_fogColor;
      varying vec3 vDir;

      float hash(float n){ return fract(sin(n) * 43758.5453123); }
      float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      float stars(vec2 uv, float density){
        vec2 cell = floor(uv * density);
        vec2 sub = fract(uv * density);
        float h = hash2(cell);
        float brightness = step(0.972, h);
        float size = 0.03 + h * 0.045;
        float d = length(sub - vec2(hash2(cell + 100.0), hash2(cell + 200.0)));
        float star = brightness * smoothstep(size, 0.0, d);
        star *= 0.65 + 0.35 * sin(u_time * (1.5 + h * 4.0) + h * 6.28);
        return star * 2.2;
      }

      float singleShootingStar(vec2 uv, float t){
        float localT = t * 0.14;
        float cycle = fract(localT);
        float seed = floor(localT);
        float h1 = hash(seed * 7.31);
        float h2 = hash(seed * 13.17);

        vec2 start = vec2(0.18 + h1 * 0.65, 0.64 + h2 * 0.28);
        vec2 dir = normalize(vec2(1.0, -0.45 - h1 * 0.22));
        float progress = smoothstep(0.0, 0.38, cycle);
        vec2 pos = start + dir * progress * 0.68;

        vec2 toP = uv - pos;
        float along = dot(toP, dir);
        float perp = length(toP - dir * along);

        float trail = smoothstep(0.0, -0.22, along) * smoothstep(-0.34, -0.02, along);
        float core = smoothstep(0.0032, 0.0, perp) * trail;
        float glow = smoothstep(0.016, 0.0, perp) * trail * 0.55;
        float fade = smoothstep(0.0, 0.05, cycle) * smoothstep(0.45, 0.28, cycle);
        return (core + glow) * fade * 3.2;
      }

      void main(){
        vec2 uv = gl_FragCoord.xy / max(u_res, vec2(1.0));
        float aspect = u_res.x / max(u_res.y, 1.0);

        float elevation = normalize(vDir).y;
        float aboveHorizon = max(elevation, 0.0);

        vec3 skyTop = vec3(0.0025, 0.003, 0.006);
        vec3 col = mix(u_fogColor, skyTop, pow(smoothstep(0.0, 0.6, aboveHorizon), 0.7));

        // Stars and shooting stars stay clear of the haze above the horizon.
        float starMask = smoothstep(0.06, 0.3, aboveHorizon);
        vec2 aspectUv = vec2(uv.x * aspect, uv.y);
        float starField = stars(aspectUv, 75.0) + stars(aspectUv + 300.0, 120.0) * 0.85;
        col += vec3(0.95, 0.96, 1.0) * starField * starMask;

        float s1 = singleShootingStar(aspectUv, u_time);
        col += (vec3(0.95, 0.98, 1.0) + u_themeColor * 0.45) * s1 * starMask;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(85, 32, 32), material);
  return { mesh, uniforms };
}
