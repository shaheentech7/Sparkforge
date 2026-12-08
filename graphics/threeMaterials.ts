import * as THREE from "three";
import { SceneObject } from "../types/game";

let cachedStoneBump: THREE.CanvasTexture | null = null;
let cachedWoodBump: THREE.CanvasTexture | null = null;
let cachedGridTex: THREE.CanvasTexture | null = null;

export function getStoneBumpTexture(): THREE.CanvasTexture {
  if (cachedStoneBump) return cachedStoneBump;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const v = 95 + Math.floor(Math.random() * 75);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 124, Math.random() * 124, 3 + Math.random() * 6, 3 + Math.random() * 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedStoneBump = tex;
  return tex;
}

export function getWoodBumpTexture(): THREE.CanvasTexture {
  if (cachedWoodBump) return cachedWoodBump;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#7f7f7f";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    const v = 105 + Math.floor(Math.sin(y * 0.35) * 28 + Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 128, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedWoodBump = tex;
  return tex;
}

export function createGridTexture(maxAniso = 4): THREE.CanvasTexture {
  if (cachedGridTex) return cachedGridTex;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1a2333";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#222e42";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = "rgba(148,163,184,0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(148,163,184,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  tex.anisotropy = maxAniso;
  cachedGridTex = tex;
  return tex;
}

export function createPbrMaterial(
  obj: SceneObject,
  options?: {
    color?: string | number;
    roughnessOffset?: number;
    metalnessOffset?: number;
    bump?: THREE.Texture;
  },
): THREE.MeshStandardMaterial {
  const m = obj.material;
  const baseColor = new THREE.Color(options?.color ?? obj.color);
  const roughness = THREE.MathUtils.clamp((m?.roughness ?? 0.45) + (options?.roughnessOffset ?? 0), 0.04, 1);
  const metalness = THREE.MathUtils.clamp((m?.metalness ?? 0.15) + (options?.metalnessOffset ?? 0), 0, 1);
  const emissive = new THREE.Color(m?.emissive ?? "#000000");
  const emissiveIntensity = m?.emissiveIntensity ?? 0;

  const bumpProps = options?.bump ? { bumpMap: options.bump, bumpScale: 0.04 } : {};

  if ((m?.clearcoat ?? 0) > 0.05) {
    return new THREE.MeshPhysicalMaterial({
      color: baseColor,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      clearcoat: m?.clearcoat ?? 0,
      clearcoatRoughness: 0.12,
      ...bumpProps,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    ...bumpProps,
  });
}

export const SparkColorVignetteShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uGrading: { value: 1.0 },
    uVignette: { value: 1.0 },
    uAoBoost: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uGrading;
    uniform float uVignette;
    uniform float uAoBoost;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      if (uGrading > 0.5) {
        // Filmic contrast + warm highlight lift
        col = pow(max(col, vec3(0.0)), vec3(0.96));
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(luma), col, 1.12);
      }
      if (uAoBoost > 0.5) {
        // Subtle screen-space contact contrast
        float edge = smoothstep(0.0, 0.35, vUv.y);
        col *= mix(0.88, 1.0, edge);
      }
      if (uVignette > 0.5) {
        vec2 centered = vUv - 0.5;
        float dist = dot(centered, centered);
        col *= smoothstep(0.95, 0.18, dist * 1.15);
      }
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

export interface ProceduralSkyDome {
  mesh: THREE.Mesh;
  uniforms: {
    uSkyTop: { value: THREE.Color };
    uSkyHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyBrightness: { value: number };
    uCloudiness: { value: number };
    uIsNight: { value: number };
  };
}

export function createProceduralSkyDome(): ProceduralSkyDome {
  const uniforms = {
    uSkyTop: { value: new THREE.Color("#1d63c6") },
    uSkyHorizon: { value: new THREE.Color("#87cefa") },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
    uSunColor: { value: new THREE.Color("#fff3c4") },
    uSkyBrightness: { value: 1.0 },
    uCloudiness: { value: 0.28 },
    uIsNight: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSkyTop;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSkyBrightness;
      uniform float uCloudiness;
      uniform float uIsNight;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        float curve = pow(h, 0.55);
        vec3 baseCol = mix(uSkyHorizon, uSkyTop, curve) * clamp(uSkyBrightness, 0.35, 1.55);

        // Soft cloud bands on upper dome
        if (dir.y > 0.04 && uCloudiness > 0.02) {
          float cloudBand = sin(dir.x * 9.0 + dir.z * 5.0) * 0.5 + cos(dir.z * 7.5 - dir.x * 4.0) * 0.5;
          float cloudMask = smoothstep(0.18, 0.85, cloudBand) * smoothstep(0.05, 0.35, dir.y) * uCloudiness;
          vec3 cloudCol = mix(uSkyHorizon * 1.08, vec3(0.95, 0.97, 1.0), 0.55) * (1.0 - uIsNight * 0.55);
          baseCol = mix(baseCol, cloudCol, clamp(cloudMask, 0.0, 0.55));
        }

        // Visible sun / moon disc + soft atmospheric halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 16.0) * (0.28 - uIsNight * 0.12);
        float disc = smoothstep(0.9965, 0.9988, sunDot);
        vec3 sunGlow = uSunColor * (halo + disc * 0.95);

        vec3 finalCol = clamp(baseCol + sunGlow, 0.0, 1.05);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(170, 32, 20);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

