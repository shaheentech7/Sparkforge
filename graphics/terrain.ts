import type { GameScene } from "../types/game";

export interface AtmosphereState {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  sunColor: string;
  sunIntensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  isNight: boolean;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [125, 211, 252];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(lerpNum(r1, r2, t));
  const g = Math.round(lerpNum(g1, g2, t));
  const b = Math.round(lerpNum(b1, b2, t));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

const KEYFRAMES: Array<{
  hour: number;
  skyTop: string;
  skyHorizon: string;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
}> = [
  {
    hour: 0,
    skyTop: "#090f24",
    skyHorizon: "#1e2952",
    sunColor: "#93c5fd",
    sunIntensity: 0.72,
    hemiSky: "#4f46e5",
    hemiGround: "#111827",
    hemiIntensity: 0.58,
  },
  {
    hour: 6,
    skyTop: "#2f4b8c",
    skyHorizon: "#fda4af",
    sunColor: "#fed7aa",
    sunIntensity: 1.15,
    hemiSky: "#fbcfe8",
    hemiGround: "#334155",
    hemiIntensity: 0.65,
  },
  {
    hour: 12,
    skyTop: "#1d63c6",
    skyHorizon: "#87cefa",
    sunColor: "#fff4dc",
    sunIntensity: 1.35,
    hemiSky: "#bae6fd",
    hemiGround: "#3f4c5e",
    hemiIntensity: 0.72,
  },
  {
    hour: 17.5,
    skyTop: "#312e81",
    skyHorizon: "#fb923c",
    sunColor: "#fdba74",
    sunIntensity: 1.3,
    hemiSky: "#fed7aa",
    hemiGround: "#451a03",
    hemiIntensity: 0.68,
  },
  {
    hour: 20,
    skyTop: "#0d132b",
    skyHorizon: "#1e1b4b",
    sunColor: "#a5b4fc",
    sunIntensity: 0.78,
    hemiSky: "#4338ca",
    hemiGround: "#111827",
    hemiIntensity: 0.6,
  },
  {
    hour: 24,
    skyTop: "#090f24",
    skyHorizon: "#1e2952",
    sunColor: "#93c5fd",
    sunIntensity: 0.72,
    hemiSky: "#4f46e5",
    hemiGround: "#111827",
    hemiIntensity: 0.58,
  },
];

export function computeTimeOfDayAtmosphere(timeOfDay: number): AtmosphereState {
  const wrapped = ((timeOfDay % 24) + 24) % 24;
  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (wrapped >= KEYFRAMES[i].hour && wrapped <= KEYFRAMES[i + 1].hour) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, k1.hour - k0.hour);
  const t = (wrapped - k0.hour) / span;

  // Sun arcs across forward sky (-125° to -205°) so the visible sun disc & clouds frame nicely
  const dayAngle = ((wrapped - 6) / 12) * Math.PI;
  const rawElev = Math.sin(dayAngle) * 18;
  const sunElevationDeg = wrapped >= 6 && wrapped <= 18 ? Math.max(8, rawElev) : 14;
  const sunAzimuthDeg = lerpNum(-128, -205, wrapped / 24);
  const skyHorizon = lerpColor(k0.skyHorizon, k1.skyHorizon, t);

  return {
    skyTop: lerpColor(k0.skyTop, k1.skyTop, t),
    skyHorizon,
    fogColor: skyHorizon,
    sunColor: lerpColor(k0.sunColor, k1.sunColor, t),
    sunIntensity: lerpNum(k0.sunIntensity, k1.sunIntensity, t),
    sunElevationDeg,
    sunAzimuthDeg,
    hemiSky: lerpColor(k0.hemiSky, k1.hemiSky, t),
    hemiGround: lerpColor(k0.hemiGround, k1.hemiGround, t),
    hemiIntensity: lerpNum(k0.hemiIntensity, k1.hemiIntensity, t),
    isNight: wrapped < 5.5 || wrapped > 19.2,
  };
}

export function applyLightingPresetToScene(
  scene: GameScene,
  preset: GameScene["lightingPreset"],
): GameScene {
  if (preset === "studio") {
    return {
      ...scene,
      lightingPreset: "studio",
      timeOfDay: 12.5,
      skyColor: "#94a3b8",
      fogColor: "#94a3b8",
      ambientIntensity: 0.85,
      sunIntensity: 1.35,
      skyBrightness: 1.0,
      exposure: 0.88,
      shadowSoftness: 2.5,
    };
  }
  if (preset === "cloudy") {
    return {
      ...scene,
      lightingPreset: "cloudy",
      timeOfDay: 14.0,
      skyColor: "#94a3b8",
      fogColor: "#94a3b8",
      ambientIntensity: 0.92,
      sunIntensity: 0.85,
      skyBrightness: 0.95,
      exposure: 0.86,
      shadowSoftness: 4.5,
    };
  }
  const presetHour = preset === "moonlight" ? 22 : preset === "sunset" ? 17.5 : 13.5;
  const atm = computeTimeOfDayAtmosphere(presetHour);
  return {
    ...scene,
    lightingPreset: preset,
    timeOfDay: presetHour,
    skyColor: atm.isNight ? atm.skyTop : atm.skyHorizon,
    fogColor: atm.fogColor,
    ambientIntensity: +atm.hemiIntensity.toFixed(2),
    sunIntensity: +atm.sunIntensity.toFixed(2),
    skyBrightness: 1.0,
    exposure: preset === "moonlight" ? 0.92 : 0.88,
    shadowSoftness: preset === "sunset" ? 3.2 : 2.5,
  };
}

export function resetSceneLighting(scene: GameScene, fogEnabled = false): GameScene {
  return {
    ...applyLightingPresetToScene(scene, "daylight"),
    fogEnabled,
    fogDensity: 0.012,
  };
}

/**
 * Deterministic multi-octave procedural heightfield for 3D terrain hills.
 * Returns height >= 0 in local Y coordinates, tapering gently toward edges.
 */
export function sampleTerrainHeight(
  localX: number,
  localZ: number,
  width: number,
  depth: number,
  amplitude = 2.6,
): number {
  const hw = Math.max(1, width / 2);
  const hd = Math.max(1, depth / 2);
  const nx = localX / hw;
  const nz = localZ / hd;
  const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
  const falloff = edgeDist >= 1 ? 0 : Math.pow(Math.max(0, 1 - edgeDist * edgeDist), 0.75);

  const wave1 = Math.sin(localX * 0.24 + 0.4) * Math.cos(localZ * 0.22 - 0.3);
  const wave2 = 0.5 * Math.sin((localX + localZ) * 0.45) + 0.35 * Math.cos((localX - localZ) * 0.38);
  const ridge = Math.abs(Math.sin(localX * 0.14 - localZ * 0.16));
  const combined = (wave1 * 0.5 + wave2 * 0.3 + ridge * 0.6 + 0.55) / 1.95;

  return Math.max(0, combined * amplitude * falloff);
}
