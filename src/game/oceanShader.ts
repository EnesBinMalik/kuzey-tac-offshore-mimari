import * as THREE from 'three';

/**
 * Multi-wave Gerstner stormy midnight ocean shader.
 * Produces deep indigo-slate rolling swells, crest whitecap foam,
 * warm orange floodlight & flare-stack specular reflections, lightning flashes,
 * and seamless exponential horizon fog fade.
 */
export function createStormOceanMaterial(fogColor: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: fogColor.clone() },
      uFogDensity: { value: 0.0052 },
      uLightning: { value: 0 },
      uFlarePos: { value: new THREE.Vector3(24, 34, -18) },
      uFlareColor: { value: new THREE.Color(0xff7424) },
      uRigLightPos: { value: new THREE.Vector3(0, 16, 0) },
      uRigLightColor: { value: new THREE.Color(0xff9b3d) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFoam;

      vec3 gerstnerWave(vec4 wave, vec3 p, inout vec3 tangent, inout vec3 binormal) {
        float steepness = wave.z;
        float wavelength = wave.w;
        float k = 6.2831853 / wavelength;
        float c = sqrt(9.8 / k);
        vec2 d = normalize(wave.xy);
        float f = k * (dot(d, p.xz) - c * uTime);
        float a = steepness / k;

        tangent += vec3(
          -d.x * d.x * (steepness * sin(f)),
          d.x * (steepness * cos(f)),
          -d.x * d.y * (steepness * sin(f))
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sin(f)),
          d.y * (steepness * cos(f)),
          -d.y * d.y * (steepness * sin(f))
        );
        return vec3(
          d.x * (a * cos(f)),
          a * sin(f),
          d.y * (a * cos(f))
        );
      }

      void main() {
        vec3 basePos = (modelMatrix * vec4(position, 1.0)).xyz;
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 p = basePos;

        // 5 layered storm swells (heavy North Sea spectrum)
        p += gerstnerWave(vec4(1.0, 0.35, 0.30, 56.0), basePos, tangent, binormal);
        p += gerstnerWave(vec4(0.82, -0.58, 0.24, 34.0), basePos, tangent, binormal);
        p += gerstnerWave(vec4(-0.45, 0.89, 0.18, 21.0), basePos, tangent, binormal);
        p += gerstnerWave(vec4(0.28, 0.96, 0.14, 13.0), basePos, tangent, binormal);
        p += gerstnerWave(vec4(-0.91, -0.41, 0.10, 7.5), basePos, tangent, binormal);

        vec3 n = normalize(cross(binormal, tangent));
        vWorldPos = p;
        vNormal = n;

        // Crest foam & turbulence factor near rig legs
        float heightFoam = smoothstep(1.35, 3.85, p.y);
        float slopeFoam = smoothstep(0.68, 0.32, n.y);
        vFoam = clamp(heightFoam * 0.95 + slopeFoam * 0.45, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uLightning;
      uniform vec3 uFlarePos;
      uniform vec3 uFlareColor;
      uniform vec3 uRigLightPos;
      uniform vec3 uRigLightColor;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFoam;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);

        // Micro-ripple normal perturbation for crisp rain/wind chop
        vec2 uv1 = vWorldPos.xz * 0.24 + vec2(uTime * 0.55, uTime * 0.22);
        vec2 uv2 = vWorldPos.xz * 0.58 - vec2(uTime * 0.41, -uTime * 0.62);
        float r1 = noise(uv1) - 0.5;
        float r2 = noise(uv2) - 0.5;
        vec3 N = normalize(vNormal + vec3(r1 * 0.32 + r2 * 0.20, 0.0, r2 * 0.32 - r1 * 0.18));

        // Fresnel between deep abyssal slate and stormy sky reflection
        float fresnel = pow(1.0 - max(dot(viewDir, N), 0.0), 3.6);
        vec3 deepColor = vec3(0.012, 0.032, 0.055);
        vec3 shallowColor = vec3(0.025, 0.078, 0.105);
        vec3 skyReflect = vec3(0.06, 0.11, 0.17) + vec3(0.45, 0.58, 0.78) * uLightning;

        float crestScatter = smoothstep(0.4, 3.2, vWorldPos.y) * 0.55;
        vec3 col = mix(deepColor, shallowColor, crestScatter);
        col = mix(col, skyReflect, clamp(fresnel * 0.85, 0.0, 0.92));

        // Moonlight / storm sky directional specular
        vec3 moonDir = normalize(vec3(-0.4, 0.65, -0.55));
        vec3 halfMoon = normalize(moonDir + viewDir);
        float moonSpec = pow(max(dot(N, halfMoon), 0.0), 64.0);
        col += vec3(0.32, 0.45, 0.62) * moonSpec * (0.55 + uLightning * 3.0);

        // Flare stack warm blazing orange reflection on waves
        vec3 toFlare = uFlarePos - vWorldPos;
        float flareDist = length(toFlare);
        vec3 flareDir = toFlare / max(flareDist, 0.001);
        float flareAtten = 1.0 / (1.0 + 0.00055 * flareDist * flareDist);
        float flareSpec = pow(max(dot(N, normalize(flareDir + viewDir)), 0.0), 28.0);
        float flareDiff = max(dot(N, flareDir), 0.0) * 0.35;
        col += uFlareColor * (flareSpec * 2.4 + flareDiff) * flareAtten;

        // Platform orange floodlight glow on churning water around the legs
        vec3 toRig = uRigLightPos - vWorldPos;
        float rigDist = length(toRig);
        vec3 rigDir = toRig / max(rigDist, 0.001);
        float rigAtten = 1.0 / (1.0 + 0.0011 * rigDist * rigDist);
        float rigSpec = pow(max(dot(N, normalize(rigDir + viewDir)), 0.0), 18.0);
        col += uRigLightColor * (rigSpec * 1.45 + 0.22 * max(dot(N, rigDir), 0.0)) * rigAtten;

        // Extra churning white foam ring around the 4 massive corner steel legs
        float legFoam = 0.0;
        vec2 legCoords[4];
        legCoords[0] = vec2(-13.0, -11.0);
        legCoords[1] = vec2(13.0, -11.0);
        legCoords[2] = vec2(-13.0, 11.0);
        legCoords[3] = vec2(13.0, 11.0);
        for (int i = 0; i < 4; i++) {
          float dLeg = length(vWorldPos.xz - legCoords[i]);
          legFoam = max(legFoam, smoothstep(7.2, 2.8, dLeg));
        }

        float foamNoise = noise(vWorldPos.xz * 0.45 + vec2(uTime * 0.7, -uTime * 0.35));
        float totalFoam = smoothstep(0.32, 0.85, vFoam * 0.85 + legFoam * 0.95 + foamNoise * 0.42 - 0.25);
        vec3 foamLit = vec3(0.42, 0.50, 0.58)
          + uRigLightColor * rigAtten * 0.65
          + uFlareColor * flareAtten * 0.55
          + vec3(0.55, 0.65, 0.82) * uLightning;
        col = mix(col, foamLit, clamp(totalFoam * 0.82, 0.0, 0.9));

        // Exponential distance fog matched to storm sky
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        vec3 litFog = uFogColor + vec3(0.18, 0.24, 0.34) * uLightning;
        col = mix(col, litFog, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}
