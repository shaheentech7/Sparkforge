import {
  BehaviorType,
  GameDimension,
  GameScene,
  ObjectKind,
  ObjectShape,
  SceneObject,
  SparkProject,
} from "../types/game";
import { createBlank2DProject, createBlank3DProject, defaultStarterRules, uid } from "../templates/presets";

export interface AiGeneratedObject {
  name: string;
  kind: string;
  shape: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  color: string;
  behavior: string;
}

const VALID_KINDS: ObjectKind[] = ["player", "enemy", "coin", "platform", "obstacle", "goal", "mover", "shooter", "prop"];
const VALID_SHAPES: ObjectShape[] = [
  "box", "sphere", "cylinder", "plane", "tree", "rock", "house", "car", "crystal",
  "sprite_hero", "sprite_slime", "sprite_gem", "sprite_flag", "sprite_crate",
];
const VALID_BEHAVIORS: BehaviorType[] = [
  "none", "player", "enemy_patrol", "enemy_chase", "collectible", "platform", "obstacle", "goal", "mover", "shooter",
];

function sanitizeObjects(raw: AiGeneratedObject[], dimension: GameDimension): SceneObject[] {
  const is3D = dimension === "3d";
  return (raw || []).slice(0, 24).map((o, idx) => {
    const kind = VALID_KINDS.includes(o.kind as ObjectKind) ? (o.kind as ObjectKind) : "prop";
    const shape = VALID_SHAPES.includes(o.shape as ObjectShape) ? (o.shape as ObjectShape) : "box";
    const behavior = VALID_BEHAVIORS.includes(o.behavior as BehaviorType) ? (o.behavior as BehaviorType) : "none";
    return {
      id: uid(`ai_${idx}`),
      name: String(o.name || `Object ${idx + 1}`).slice(0, 32),
      kind,
      shape,
      x: Number.isFinite(o.x) ? o.x : is3D ? 0 : 200,
      y: Number.isFinite(o.y) ? (is3D ? Math.max(0, o.y) : o.y) : is3D ? 0 : 300,
      z: Number.isFinite(o.z) ? o.z : 0,
      width: Math.max(is3D ? 0.6 : 20, Math.min(is3D ? 10 : 800, Number(o.width) || (is3D ? 1.5 : 40))),
      height: Math.max(is3D ? 0.5 : 18, Math.min(is3D ? 8 : 300, Number(o.height) || (is3D ? 1.5 : 40))),
      depth: Math.max(is3D ? 0.6 : 1, Math.min(is3D ? 10 : 2, Number(o.depth) || (is3D ? 1.5 : 1))),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      color: /^#[0-9a-fA-F]{6}$/.test(String(o.color)) ? String(o.color) : "#38bdf8",
      behavior,
      speed: kind === "player" ? (is3D ? 7.5 : 240) : is3D ? 2.8 : 95,
      jumpForce: is3D ? 9.5 : 500,
      hp: 2,
      points: kind === "coin" ? 1 : 5,
      patrolRange: is3D ? 4.5 : 95,
      shootInterval: 2.0,
      particleEffect: kind === "coin" ? "sparkles" : "none",
      animStyle: kind === "coin" ? "bob" : "none",
    };
  });
}

export async function checkAiStatus(): Promise<boolean> {
  try {
    const res = await fetch("/api/ai/status");
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.available);
  } catch {
    return false;
  }
}

export async function aiMakeGame(idea: string, dimension: GameDimension): Promise<SparkProject> {
  const res = await fetch("/api/ai/make-game", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idea, dimension }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Could not generate game.");

  const base = dimension === "3d" ? createBlank3DProject(data.title || "AI Game") : createBlank2DProject(data.title || "AI Game");
  if (dimension === "2d" && (data.mode2d === "platformer" || data.mode2d === "topdown" || data.mode2d === "runner")) {
    base.mode2d = data.mode2d;
  }
  base.description = idea;
  const objects = sanitizeObjects(data.objects, dimension);
  if (objects.length > 0) {
    base.scenes[0].objects = objects;
  }
  if (/^#[0-9a-fA-F]{6}$/.test(data.backgroundColor)) {
    base.scenes[0].backgroundColor = data.backgroundColor;
  }
  if (/^#[0-9a-fA-F]{6}$/.test(data.skyColor)) {
    base.scenes[0].skyColor = data.skyColor;
  }
  if (Array.isArray(data.dialogues)) {
    base.scenes[0].dialogues = data.dialogues.map((d: { speaker?: string; text?: string; trigger?: string }) => ({
      id: uid("dlg"),
      speaker: String(d.speaker || "Guide"),
      text: String(d.text || ""),
      trigger: d.trigger === "on_goal" ? "on_goal" : d.trigger === "on_interact" ? "on_interact" : "on_start",
    }));
  }
  base.scenes[0].rules = defaultStarterRules();
  return base;
}

export async function aiGenerateLevel(prompt: string, dimension: GameDimension): Promise<GameScene> {
  const res = await fetch("/api/ai/level", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, dimension }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Could not generate level.");

  return {
    id: uid("scene"),
    name: String(data.sceneName || "AI Level").slice(0, 30),
    objects: sanitizeObjects(data.objects, dimension),
    tiles: [],
    rules: defaultStarterRules(),
    dialogues: [],
    customScript: "",
    backgroundColor: "#0f172a",
    skyColor: dimension === "3d" ? "#7dd3fc" : "#1e293b",
    fogEnabled: dimension === "3d",
    fogColor: "#bae6fd",
    fogDensity: 0.018,
    lightingPreset: "daylight",
  };
}

export async function aiWriteStory(theme: string): Promise<{
  description: string;
  questText: string;
  dialogues: Array<{ speaker: string; text: string; trigger: "on_start" | "on_goal" | "on_interact" }>;
}> {
  const res = await fetch("/api/ai/story", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Could not write story.");
  return data;
}

export async function aiChatHelper(question: string, projectSummary: string): Promise<string> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, projectSummary }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "AI Helper is unavailable.");
  return String(data.reply || "");
}
