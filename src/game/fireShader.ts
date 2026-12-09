import * as THREE from 'three';

/**
 * Turbulent additive volumetric-style flame shader for the towering Flare Stack
 * and ruptured high-pressure pipe fires.
 */
export function createFlameMaterial(intensity = 1.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: intensity },
      uWindX: { value: 0.45 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindX;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 p = position;
        // Wind bends upper tongue of the flame dramatically
        float h = clamp(uv.y, 0.0, 1.0);
        float flutter = sin(uTime * 11.0 + h * 7.5 + position.x * 2.0) * 0.35 * h;
        p.x += uWindX * h * h * 2.4 + flutter;
        p.z += cos(uTime * 9.3 + h * 6.0) * 0.28 * h;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 centered = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float n = fbm(vec2(vUv.x * 3.8, vUv.y * 2.8 - uTime * 3.8));
        float taper = mix(0.95, 0.08, pow(vUv.y, 1.15));
        float dist = abs(centered.x + (n - 0.5) * 0.65 * vUv.y);
        float shape = smoothstep(taper, taper * 0.12, dist) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
        float core = smoothstep(0.18, 0.85, shape * (0.65 + n * 0.75));

        vec3 redOuter = vec3(0.92, 0.16, 0.02);
        vec3 orangeMid = vec3(1.0, 0.52, 0.08);
        vec3 yellowCore = vec3(1.0, 0.94, 0.72);

        vec3 col = mix(redOuter, orangeMid, smoothstep(0.15, 0.58, core));
        col = mix(col, yellowCore, smoothstep(0.60, 0.92, core) * (1.0 - vUv.y * 0.5));

        float alpha = core * smoothstep(0.0, 0.12, vUv.y) * uIntensity;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
