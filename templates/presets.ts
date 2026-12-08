import {
  BehaviorType,
  GameDimension,
  ObjectKind,
  ObjectShape,
  SceneObject,
  SparkProject,
  WhenThenRule,
} from "../types/game";

export interface TemplateMeta {
  id: string;
  name: string;
  genre: string;
  dimension: GameDimension;
  description: string;
  accent: string;
  create: () => SparkProject;
}

export interface PaletteItem {
  id: string;
  label: string;
  category: "characters" | "world" | "lights";
  kind: ObjectKind;
  shape: ObjectShape;
  behavior: BehaviorType;
  color: string;
  dimension: "2d" | "3d" | "both";
  description: string;
}

export const BEHAVIOR_PRESETS: Array<{
  behavior: BehaviorType;
  label: string;
  description: string;
}> = [
  { behavior: "player", label: "Player (Move with Keys)", description: "Controlled with WASD or Arrow keys and Space" },
  { behavior: "enemy_patrol", label: "Enemy (Patrol)", description: "Walks back and forth automatically" },
  { behavior: "enemy_chase", label: "Enemy (Chase)", description: "Follows the player when nearby" },
  { behavior: "collectible", label: "Collectible", description: "Gives points and vanishes when touched" },
  { behavior: "platform", label: "Platform / Wall", description: "Solid floor or wall the player stands on" },
  { behavior: "obstacle", label: "Obstacle / Hazard", description: "Hurts the player on contact" },
  { behavior: "goal", label: "Goal Flag", description: "Wins the level or advances to next scene" },
  { behavior: "mover", label: "Moving Platform", description: "Glides back and forth as a moving bridge" },
  { behavior: "shooter", label: "Shooter Turret", description: "Fires projectiles toward the player" },
  { behavior: "none", label: "Prop (Decoration)", description: "Background scenery with no collision" },
];

export const ASSET_PALETTE: PaletteItem[] = [
  { id: "hero", label: "Hero Player", category: "characters", kind: "player", shape: "sprite_hero", behavior: "player", color: "#38bdf8", dimension: "both", description: "Playable character" },
  { id: "coin", label: "Gold Coin", category: "characters", kind: "coin", shape: "sprite_gem", behavior: "collectible", color: "#facc15", dimension: "both", description: "+1 score pickup" },
  { id: "slime", label: "Patrol Slime", category: "characters", kind: "enemy", shape: "sprite_slime", behavior: "enemy_patrol", color: "#ef4444", dimension: "both", description: "Back-and-forth enemy" },
  { id: "chaser", label: "Chaser Bot", category: "characters", kind: "enemy", shape: "box", behavior: "enemy_chase", color: "#f97316", dimension: "both", description: "Chases player" },
  { id: "platform", label: "Platform Block", category: "world", kind: "platform", shape: "box", behavior: "platform", color: "#334155", dimension: "both", description: "Solid ground or wall" },
  { id: "mover", label: "Moving Bridge", category: "world", kind: "mover", shape: "box", behavior: "mover", color: "#6366f1", dimension: "both", description: "Gliding platform" },
  { id: "spike", label: "Hazard Spike", category: "world", kind: "obstacle", shape: "crystal", behavior: "obstacle", color: "#dc2626", dimension: "both", description: "Damages player" },
  { id: "shooter", label: "Turret", category: "characters", kind: "shooter", shape: "cylinder", behavior: "shooter", color: "#a855f7", dimension: "both", description: "Fires energy bolts" },
  { id: "goal", label: "Goal Flag", category: "world", kind: "goal", shape: "sprite_flag", behavior: "goal", color: "#10b981", dimension: "both", description: "Win or next level" },
  { id: "tree", label: "Low-Poly Tree", category: "world", kind: "prop", shape: "tree", behavior: "none", color: "#16a34a", dimension: "3d", description: "Scenic 3D pine tree" },
  { id: "rock", label: "Boulder", category: "world", kind: "platform", shape: "rock", behavior: "platform", color: "#64748b", dimension: "3d", description: "Solid 3D rock" },
  { id: "house", label: "Cottage", category: "world", kind: "platform", shape: "house", behavior: "platform", color: "#eab308", dimension: "3d", description: "3D building" },
  { id: "car", label: "Rover Car", category: "world", kind: "mover", shape: "car", behavior: "mover", color: "#0ea5e9", dimension: "3d", description: "3D moving vehicle" },
  { id: "terrain", label: "Terrain Hills", category: "world", kind: "terrain", shape: "terrain", behavior: "platform", color: "#22c55e", dimension: "3d", description: "Rolling 3D hills terrain" },
  { id: "water", label: "Animated Water", category: "world", kind: "water", shape: "water", behavior: "none", color: "#0ea5e9", dimension: "3d", description: "Water plane with waves" },
  { id: "point_light", label: "Point Light", category: "lights", kind: "light", shape: "light_point", behavior: "none", color: "#fde047", dimension: "both", description: "Omnidirectional light source" },
  { id: "spot_light", label: "Spot Light", category: "lights", kind: "light", shape: "light_spot", behavior: "none", color: "#38bdf8", dimension: "3d", description: "Focused cone spotlight" },
  { id: "sphere", label: "Sphere", category: "world", kind: "prop", shape: "sphere", behavior: "none", color: "#ec4899", dimension: "both", description: "Smooth sphere shape" },
  { id: "crate", label: "Wood Crate", category: "world", kind: "platform", shape: "sprite_crate", behavior: "platform", color: "#b45309", dimension: "both", description: "Wooden crate block" },
];

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createObjectFromPalette(
  item: PaletteItem,
  dimension: GameDimension,
  x?: number,
  y?: number,
  z?: number,
): SceneObject {
  const is3D = dimension === "3d";
  const defaultW = is3D
    ? item.kind === "terrain" || item.kind === "water"
      ? 18
      : item.kind === "platform"
        ? 4
        : item.shape === "house"
          ? 3.2
          : item.kind === "coin"
            ? 0.9
            : item.kind === "light"
              ? 0.8
              : 1.2
    : item.kind === "platform"
      ? 140
      : item.kind === "coin"
        ? 28
        : 38;

  const defaultH = is3D
    ? item.kind === "terrain"
      ? 2.8
      : item.kind === "water"
        ? 0.4
        : item.kind === "platform"
          ? 0.8
          : item.shape === "tree"
            ? 3.2
            : item.shape === "house"
              ? 2.8
              : item.kind === "coin"
                ? 0.9
                : item.kind === "light"
                  ? 0.8
                  : 1.4
    : item.kind === "platform"
      ? 26
      : item.kind === "coin"
        ? 28
        : 40;

  const defaultD = is3D
    ? item.kind === "terrain" || item.kind === "water"
      ? 18
      : item.kind === "platform"
        ? 4
        : item.shape === "house"
          ? 3.2
          : item.kind === "light"
            ? 0.8
            : 1.2
    : 1;

  return {
    id: uid("obj"),
    name: item.label,
    kind: item.kind,
    shape: item.shape,
    x: x ?? (is3D ? 0 : 380),
    y: y ?? (is3D ? (item.kind === "light" ? 4.5 : 0) : 260),
    z: z ?? 0,
    width: defaultW,
    height: defaultH,
    depth: defaultD,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    color: item.color,
    behavior: item.behavior,
    speed: item.kind === "player" ? (is3D ? 7.5 : 240) : is3D ? 2.6 : 95,
    jumpForce: is3D ? 9.5 : 490,
    hp: item.kind === "enemy" ? 2 : 3,
    points: item.kind === "coin" ? 1 : 5,
    patrolRange: is3D ? 4.5 : 95,
    shootInterval: 2.0,
    particleEffect: item.kind === "coin" ? "sparkles" : "none",
    animStyle: item.kind === "coin" ? "bob" : "none",
    visible: true,
    castShadow: item.kind !== "water" && item.kind !== "terrain",
    material: {
      metalness: item.kind === "coin" ? 0.72 : item.shape === "car" ? 0.65 : 0.15,
      roughness: item.kind === "coin" ? 0.2 : item.kind === "water" ? 0.12 : 0.48,
      emissive: item.kind === "light" ? item.color : item.kind === "coin" ? "#ca8a04" : "#000000",
      emissiveIntensity: item.kind === "light" ? 1.5 : item.kind === "coin" ? 0.2 : 0,
      clearcoat: item.shape === "car" ? 0.85 : 0,
    },
    light:
      item.kind === "light"
        ? {
            lightType: item.shape === "light_spot" ? "spot" : "point",
            intensity: 3.5,
            distance: 18,
            angle: 42,
          }
        : undefined,
  };
}

export function defaultStarterRules(): WhenThenRule[] {
  return [
    { id: uid("rule"), enabled: true, when: "key_space", then: "jump", sound: "jump", particles: "smoke" },
    { id: uid("rule"), enabled: true, when: "touch_coin", then: "add_score_remove", param: "1", sound: "coin", particles: "sparkles" },
    { id: uid("rule"), enabled: true, when: "touch_enemy", then: "take_damage", param: "1", sound: "hit", particles: "explosion" },
    { id: uid("rule"), enabled: true, when: "touch_obstacle", then: "take_damage", param: "1", sound: "hit", particles: "explosion" },
    { id: uid("rule"), enabled: true, when: "touch_goal", then: "next_scene", sound: "win", particles: "sparkles" },
    { id: uid("rule"), enabled: true, when: "health_zero", then: "game_over", sound: "lose", particles: "explosion" },
  ];
}

function makeObj(partial: Partial<SceneObject> & Pick<SceneObject, "name" | "kind" | "shape" | "x" | "y" | "color" | "behavior">): SceneObject {
  return {
    id: uid("obj"),
    z: 0,
    width: 40,
    height: 40,
    depth: 1,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    speed: 240,
    jumpForce: 490,
    hp: 2,
    points: 1,
    patrolRange: 90,
    shootInterval: 2,
    particleEffect: "none",
    animStyle: "none",
    ...partial,
  };
}

export function createBlank2DProject(title = "My 2D Game"): SparkProject {
  const sceneId = uid("scene");
  return {
    id: uid("proj"),
    title,
    description: "A brand-new 2D SparkForge game. Drag objects in and press Play!",
    icon: "gamepad",
    dimension: "2d",
    mode2d: "platformer",
    cameraMode: "follow",
    cameraShake: true,
    resolution: { width: 800, height: 500 },
    gravity: 980,
    mobileControls: false,
    hud: {
      showScore: true,
      showHealth: true,
      showTimer: false,
      showLives: true,
      startHealth: 3,
      startLives: 3,
      timerSeconds: 90,
      targetScore: 5,
    },
    scenes: [
      {
        id: sceneId,
        name: "Level 1",
        backgroundColor: "#0f172a",
        skyColor: "#1e293b",
        fogEnabled: false,
        fogColor: "#0f172a",
        fogDensity: 0.02,
        lightingPreset: "daylight",
        timeOfDay: 13.5,
        pixelArt2D: false,
        parallaxEnabled: true,
        lighting2DEnabled: true,
        objects: [
          makeObj({ name: "Hero", kind: "player", shape: "sprite_hero", x: 110, y: 400, width: 36, height: 42, color: "#38bdf8", behavior: "player", speed: 245, jumpForce: 510 }),
          makeObj({ name: "Ground Floor", kind: "platform", shape: "box", x: 400, y: 478, width: 800, height: 44, color: "#334155", behavior: "platform" }),
          makeObj({ name: "Step Platform", kind: "platform", shape: "box", x: 340, y: 365, width: 150, height: 24, color: "#475569", behavior: "platform" }),
          makeObj({ name: "Gold Coin", kind: "coin", shape: "sprite_gem", x: 340, y: 320, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
          makeObj({ name: "Goal Flag", kind: "goal", shape: "sprite_flag", x: 690, y: 424, width: 34, height: 64, color: "#10b981", behavior: "goal" }),
        ],
        tiles: [],
        rules: defaultStarterRules(),
        dialogues: [],
        customScript: "",
      },
    ],
    activeSceneId: sceneId,
    soundOverrides: {},
    updatedAt: Date.now(),
  };
}

export function createBlank3DProject(title = "My 3D World"): SparkProject {
  const sceneId = uid("scene");
  return {
    id: uid("proj"),
    title,
    description: "A 3D SparkForge world powered by Three.js.",
    icon: "box",
    dimension: "3d",
    mode2d: "topdown",
    cameraMode: "third-person",
    cameraShake: true,
    resolution: { width: 800, height: 500 },
    gravity: 980,
    mobileControls: false,
    hud: {
      showScore: true,
      showHealth: true,
      showTimer: false,
      showLives: true,
      startHealth: 3,
      startLives: 3,
      timerSeconds: 120,
      targetScore: 5,
    },
    scenes: [
      {
        id: sceneId,
        name: "3D Meadow",
        backgroundColor: "#0c192c",
        skyColor: "#87cefa",
        fogEnabled: false,
        fogColor: "#87cefa",
        fogDensity: 0.012,
        lightingPreset: "daylight",
        timeOfDay: 13.5,
        sunIntensity: 1.35,
        ambientIntensity: 0.72,
        skyBrightness: 1.0,
        exposure: 0.88,
        shadowSoftness: 2.5,
        postProcessing: {
          bloom: true,
          bloomStrength: 0.3,
          ao: false,
          colorGrading: true,
          vignette: true,
        },
        objects: [
          makeObj({ name: "Explorer", kind: "player", shape: "sprite_hero", x: 0, y: 0, z: 9, width: 1.1, height: 1.6, depth: 1.1, color: "#38bdf8", behavior: "player", speed: 7.5, jumpForce: 9.5 }),
          makeObj({ name: "Stone Pad", kind: "platform", shape: "box", x: 0, y: 0, z: 2, width: 4.5, height: 0.8, depth: 4.5, color: "#64748b", behavior: "platform" }),
          makeObj({ name: "Sky Gem", kind: "coin", shape: "crystal", x: 0, y: 1.2, z: 2, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
          makeObj({ name: "Crystal Gem", kind: "coin", shape: "crystal", x: -4.5, y: 0.3, z: -2, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
          makeObj({ name: "Pine Tree", kind: "prop", shape: "tree", x: -7, y: 0, z: -5, width: 1.6, height: 3.4, depth: 1.6, color: "#16a34a", behavior: "none" }),
          makeObj({ name: "Pine Tree 2", kind: "prop", shape: "tree", x: 7.5, y: 0, z: -3, width: 1.6, height: 3.4, depth: 1.6, color: "#15803d", behavior: "none" }),
          makeObj({ name: "Meadow Hills", kind: "terrain", shape: "terrain", x: -13, y: 0, z: -12, width: 12, height: 2.2, depth: 12, color: "#22c55e", behavior: "none" }),
          makeObj({ name: "Crystal Pond", kind: "water", shape: "water", x: 11, y: 0.02, z: 5, width: 9, height: 0.25, depth: 9, color: "#0ea5e9", behavior: "none" }),
          makeObj({ name: "Goal Arch", kind: "goal", shape: "sprite_flag", x: 0, y: 0, z: -10, width: 1.8, height: 3.2, depth: 1.8, color: "#10b981", behavior: "goal" }),
        ],
        tiles: [],
        rules: defaultStarterRules(),
        dialogues: [],
        customScript: "",
      },
    ],
    activeSceneId: sceneId,
    soundOverrides: {},
    updatedAt: Date.now(),
  };
}

export const GAME_TEMPLATES: TemplateMeta[] = [
  {
    id: "platformer",
    name: "Sky Hopper",
    genre: "Platformer",
    dimension: "2d",
    description: "Jump across floating ledges, dodge patrol slimes, collect coins, and reach the flag.",
    accent: "#38bdf8",
    create: () => {
      const p = createBlank2DProject("Sky Hopper");
      const s1 = p.scenes[0];
      s1.name = "Cloud Valley";
      s1.backgroundColor = "#0b1528";
      s1.objects = [
        makeObj({ name: "Hero", kind: "player", shape: "sprite_hero", x: 80, y: 410, width: 36, height: 42, color: "#38bdf8", behavior: "player", speed: 250, jumpForce: 520 }),
        makeObj({ name: "Ground", kind: "platform", shape: "box", x: 400, y: 480, width: 800, height: 40, color: "#1e3a5f", behavior: "platform" }),
        makeObj({ name: "Ledge 1", kind: "platform", shape: "box", x: 230, y: 375, width: 140, height: 22, color: "#334155", behavior: "platform" }),
        makeObj({ name: "Ledge 2", kind: "platform", shape: "box", x: 450, y: 295, width: 150, height: 22, color: "#334155", behavior: "platform" }),
        makeObj({ name: "Moving Bridge", kind: "mover", shape: "box", x: 640, y: 225, width: 110, height: 20, color: "#6366f1", behavior: "mover", speed: 70, patrolRange: 65 }),
        makeObj({ name: "Coin 1", kind: "coin", shape: "sprite_gem", x: 230, y: 335, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Coin 2", kind: "coin", shape: "sprite_gem", x: 450, y: 255, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Coin 3", kind: "coin", shape: "sprite_gem", x: 640, y: 185, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Slime", kind: "enemy", shape: "sprite_slime", x: 450, y: 440, width: 34, height: 32, color: "#ef4444", behavior: "enemy_patrol", speed: 95, patrolRange: 110 }),
        makeObj({ name: "Goal Flag", kind: "goal", shape: "sprite_flag", x: 730, y: 430, width: 34, height: 60, color: "#10b981", behavior: "goal" }),
      ];
      return p;
    },
  },
  {
    id: "runner",
    name: "Neon Dash",
    genre: "Endless Runner",
    dimension: "2d",
    description: "Sprint automatically across rooftops, leap over spikes, and grab stars before time runs out.",
    accent: "#f59e0b",
    create: () => {
      const p = createBlank2DProject("Neon Dash");
      p.mode2d = "runner";
      p.hud.showTimer = true;
      p.hud.timerSeconds = 45;
      const s1 = p.scenes[0];
      s1.name = "Skyline Run";
      s1.backgroundColor = "#13111c";
      s1.objects = [
        makeObj({ name: "Runner", kind: "player", shape: "sprite_hero", x: 90, y: 400, width: 34, height: 42, color: "#f59e0b", behavior: "player", speed: 220, jumpForce: 540 }),
        makeObj({ name: "Track", kind: "platform", shape: "box", x: 400, y: 480, width: 800, height: 40, color: "#312e81", behavior: "platform" }),
        makeObj({ name: "Spike 1", kind: "obstacle", shape: "crystal", x: 300, y: 445, width: 30, height: 32, color: "#ef4444", behavior: "obstacle" }),
        makeObj({ name: "Spike 2", kind: "obstacle", shape: "crystal", x: 520, y: 445, width: 30, height: 32, color: "#ef4444", behavior: "obstacle" }),
        makeObj({ name: "Boost Coin", kind: "coin", shape: "sprite_gem", x: 300, y: 365, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Boost Coin 2", kind: "coin", shape: "sprite_gem", x: 520, y: 365, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Finish Gate", kind: "goal", shape: "sprite_flag", x: 750, y: 425, width: 36, height: 68, color: "#10b981", behavior: "goal" }),
      ];
      return p;
    },
  },
  {
    id: "topdown",
    name: "Emerald Quest",
    genre: "Top-down Adventure",
    dimension: "2d",
    description: "Explore a woodland clearing from above, outrun chaser bots, and recover ancient gems.",
    accent: "#10b981",
    create: () => {
      const p = createBlank2DProject("Emerald Quest");
      p.mode2d = "topdown";
      const s1 = p.scenes[0];
      s1.name = "Forest Clearing";
      s1.backgroundColor = "#0d2818";
      s1.objects = [
        makeObj({ name: "Hero", kind: "player", shape: "sprite_hero", x: 100, y: 250, width: 34, height: 34, color: "#38bdf8", behavior: "player", speed: 220 }),
        makeObj({ name: "Stone Wall 1", kind: "platform", shape: "sprite_crate", x: 280, y: 170, width: 60, height: 180, color: "#475569", behavior: "platform" }),
        makeObj({ name: "Stone Wall 2", kind: "platform", shape: "sprite_crate", x: 520, y: 320, width: 60, height: 180, color: "#475569", behavior: "platform" }),
        makeObj({ name: "Forest Bot", kind: "enemy", shape: "sprite_slime", x: 420, y: 240, width: 34, height: 34, color: "#f97316", behavior: "enemy_chase", speed: 95 }),
        makeObj({ name: "Gem 1", kind: "coin", shape: "sprite_gem", x: 180, y: 100, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Gem 2", kind: "coin", shape: "sprite_gem", x: 410, y: 410, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Gem 3", kind: "coin", shape: "sprite_gem", x: 640, y: 120, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Portal", kind: "goal", shape: "sprite_flag", x: 710, y: 250, width: 40, height: 48, color: "#10b981", behavior: "goal" }),
      ];
      return p;
    },
  },
  {
    id: "maze",
    name: "Clockwork Maze",
    genre: "Maze Escape",
    dimension: "2d",
    description: "Navigate tight corridors, evade patrolling guards, and escape before the timer hits zero.",
    accent: "#a855f7",
    create: () => {
      const p = createBlank2DProject("Clockwork Maze");
      p.mode2d = "topdown";
      p.hud.showTimer = true;
      p.hud.timerSeconds = 60;
      const s1 = p.scenes[0];
      s1.name = "Vault Maze";
      s1.backgroundColor = "#14111f";
      s1.objects = [
        makeObj({ name: "Explorer", kind: "player", shape: "sprite_hero", x: 70, y: 70, width: 30, height: 30, color: "#38bdf8", behavior: "player", speed: 215 }),
        makeObj({ name: "Maze Wall A", kind: "platform", shape: "box", x: 200, y: 180, width: 26, height: 320, color: "#4c1d95", behavior: "platform" }),
        makeObj({ name: "Maze Wall B", kind: "platform", shape: "box", x: 400, y: 310, width: 26, height: 320, color: "#4c1d95", behavior: "platform" }),
        makeObj({ name: "Maze Wall C", kind: "platform", shape: "box", x: 600, y: 180, width: 26, height: 320, color: "#4c1d95", behavior: "platform" }),
        makeObj({ name: "Guard", kind: "enemy", shape: "sprite_slime", x: 300, y: 250, width: 30, height: 30, color: "#ef4444", behavior: "enemy_patrol", speed: 110, patrolRange: 70 }),
        makeObj({ name: "Key Gem", kind: "coin", shape: "sprite_gem", x: 300, y: 420, width: 26, height: 26, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Exit Door", kind: "goal", shape: "sprite_flag", x: 720, y: 420, width: 38, height: 48, color: "#10b981", behavior: "goal" }),
      ];
      return p;
    },
  },
  {
    id: "shooter",
    name: "Star Blaster",
    genre: "Shooter",
    dimension: "2d",
    description: "Press E to fire energy bolts at enemy turrets and patrol drones while dodging incoming shots.",
    accent: "#ef4444",
    create: () => {
      const p = createBlank2DProject("Star Blaster");
      p.mode2d = "topdown";
      const s1 = p.scenes[0];
      s1.name = "Sector 7";
      s1.backgroundColor = "#070b14";
      s1.objects = [
        makeObj({ name: "Pilot", kind: "player", shape: "sprite_hero", x: 110, y: 250, width: 36, height: 36, color: "#38bdf8", behavior: "player", speed: 250 }),
        makeObj({ name: "Turret A", kind: "shooter", shape: "cylinder", x: 520, y: 130, width: 36, height: 36, color: "#a855f7", behavior: "shooter", shootInterval: 1.8, hp: 2 }),
        makeObj({ name: "Turret B", kind: "shooter", shape: "cylinder", x: 520, y: 370, width: 36, height: 36, color: "#a855f7", behavior: "shooter", shootInterval: 2.1, hp: 2 }),
        makeObj({ name: "Drone", kind: "enemy", shape: "sprite_slime", x: 360, y: 250, width: 34, height: 34, color: "#ef4444", behavior: "enemy_patrol", speed: 120, patrolRange: 80, hp: 2 }),
        makeObj({ name: "Energy Cell", kind: "coin", shape: "sprite_gem", x: 640, y: 250, width: 26, height: 26, color: "#facc15", behavior: "collectible" }),
        makeObj({ name: "Warp Gate", kind: "goal", shape: "sprite_flag", x: 730, y: 250, width: 38, height: 52, color: "#10b981", behavior: "goal" }),
      ];
      s1.rules = [
        ...defaultStarterRules(),
        { id: uid("rule"), enabled: true, when: "key_e", then: "shoot", sound: "shoot", particles: "sparkles" },
      ];
      return p;
    },
  },
  {
    id: "puzzle",
    name: "Gem Switch",
    genre: "Puzzle",
    dimension: "2d",
    description: "Collect all 4 gems to reach the target score and unlock victory across shifting blocks.",
    accent: "#ec4899",
    create: () => {
      const p = createBlank2DProject("Gem Switch");
      p.mode2d = "topdown";
      p.hud.targetScore = 4;
      const s1 = p.scenes[0];
      s1.name = "Chamber 1";
      s1.backgroundColor = "#111827";
      s1.objects = [
        makeObj({ name: "Solver", kind: "player", shape: "sprite_hero", x: 100, y: 250, width: 34, height: 34, color: "#38bdf8", behavior: "player", speed: 220 }),
        makeObj({ name: "Block 1", kind: "platform", shape: "sprite_crate", x: 260, y: 250, width: 52, height: 52, color: "#b45309", behavior: "platform" }),
        makeObj({ name: "Block 2", kind: "mover", shape: "box", x: 460, y: 250, width: 48, height: 140, color: "#6366f1", behavior: "mover", speed: 90, patrolRange: 100 }),
        makeObj({ name: "Gem North", kind: "coin", shape: "sprite_gem", x: 260, y: 90, width: 26, height: 26, color: "#facc15", behavior: "collectible" }),
        makeObj({ name: "Gem South", kind: "coin", shape: "sprite_gem", x: 260, y: 410, width: 26, height: 26, color: "#facc15", behavior: "collectible" }),
        makeObj({ name: "Gem East", kind: "coin", shape: "sprite_gem", x: 660, y: 110, width: 26, height: 26, color: "#facc15", behavior: "collectible" }),
        makeObj({ name: "Gem West", kind: "coin", shape: "sprite_gem", x: 660, y: 390, width: 26, height: 26, color: "#facc15", behavior: "collectible" }),
      ];
      s1.rules = [
        ...defaultStarterRules(),
        { id: uid("rule"), enabled: true, when: "score_target", targetValue: 4, then: "win_game", sound: "win", particles: "sparkles" },
      ];
      return p;
    },
  },
  {
    id: "obby3d",
    name: "Summit Trials",
    genre: "3D Obstacle Course",
    dimension: "3d",
    description: "Leap across floating 3D platforms, dodge moving rovers, and reach the summit arch.",
    accent: "#0ea5e9",
    create: () => {
      const p = createBlank3DProject("Summit Trials");
      const s1 = p.scenes[0];
      s1.name = "Sky Course";
      s1.objects = [
        makeObj({ name: "Runner", kind: "player", shape: "sprite_hero", x: 0, y: 0, z: 12, width: 1.1, height: 1.6, depth: 1.1, color: "#38bdf8", behavior: "player", speed: 8, jumpForce: 10 }),
        makeObj({ name: "Step 1", kind: "platform", shape: "box", x: 0, y: 0, z: 6, width: 4, height: 0.9, depth: 4, color: "#475569", behavior: "platform" }),
        makeObj({ name: "Step 2", kind: "platform", shape: "box", x: 0, y: 0.9, z: 1, width: 4, height: 0.9, depth: 4, color: "#64748b", behavior: "platform" }),
        makeObj({ name: "Moving Bridge", kind: "mover", shape: "car", x: 0, y: 1.8, z: -4.5, width: 4.5, height: 0.8, depth: 3.5, color: "#6366f1", behavior: "mover", speed: 2.4, patrolRange: 4.5 }),
        makeObj({ name: "Summit Pad", kind: "platform", shape: "box", x: 0, y: 2.2, z: -11, width: 6, height: 1.0, depth: 6, color: "#334155", behavior: "platform" }),
        makeObj({ name: "Coin 1", kind: "coin", shape: "crystal", x: 0, y: 1.3, z: 6, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Coin 2", kind: "coin", shape: "crystal", x: 0, y: 2.2, z: 1, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Pine Tree", kind: "prop", shape: "tree", x: -7, y: 0, z: 4, width: 1.6, height: 3.2, depth: 1.6, color: "#16a34a", behavior: "none" }),
        makeObj({ name: "Cottage", kind: "prop", shape: "house", x: 8, y: 0, z: -2, width: 3.2, height: 2.8, depth: 3.2, color: "#eab308", behavior: "none" }),
        makeObj({ name: "Summit Goal", kind: "goal", shape: "sprite_flag", x: 0, y: 3.2, z: -12, width: 1.8, height: 3.2, depth: 1.8, color: "#10b981", behavior: "goal" }),
      ];
      return p;
    },
  },
  {
    id: "story",
    name: "Lantern Hollow",
    genre: "Story Adventure",
    dimension: "3d",
    description: "A 3D narrative adventure with opening cutscenes, quest dialogue, and two connected scenes.",
    accent: "#eab308",
    create: () => {
      const p = createBlank3DProject("Lantern Hollow");
      const s1 = p.scenes[0];
      const s2Id = uid("scene");
      s1.name = "Village Square";
      s1.lightingPreset = "sunset";
      s1.timeOfDay = 17.5;
      s1.skyColor = "#fb923c";
      s1.fogEnabled = false;
      s1.fogColor = "#fb923c";
      s1.sunIntensity = 1.3;
      s1.ambientIntensity = 0.68;
      s1.exposure = 0.88;
      s1.dialogues = [
        {
          id: uid("dlg"),
          speaker: "Village Elder",
          text: "The Star Lanterns went dark! Collect the glowing crystals and reach the forest gate to enter the Moonlit Shrine.",
          trigger: "on_start",
        },
        {
          id: uid("dlg"),
          speaker: "Scout",
          text: "Careful near the red spire — jump over it or circle around!",
          trigger: "on_interact",
        },
      ];
      s1.objects = [
        makeObj({ name: "Traveler", kind: "player", shape: "sprite_hero", x: 0, y: 0, z: 9, width: 1.1, height: 1.6, depth: 1.1, color: "#38bdf8", behavior: "player", speed: 7.5, jumpForce: 9.5 }),
        makeObj({ name: "Cottage", kind: "platform", shape: "house", x: -5.5, y: 0, z: 2, width: 3.2, height: 2.8, depth: 3.2, color: "#eab308", behavior: "platform" }),
        makeObj({ name: "Oak Tree", kind: "prop", shape: "tree", x: 5.5, y: 0, z: 3, width: 1.6, height: 3.4, depth: 1.6, color: "#15803d", behavior: "none" }),
        makeObj({ name: "Red Spire", kind: "obstacle", shape: "crystal", x: 0, y: 0, z: 2, width: 1.2, height: 2.0, depth: 1.2, color: "#ef4444", behavior: "obstacle" }),
        makeObj({ name: "Lantern Crystal", kind: "coin", shape: "crystal", x: -2.8, y: 0.4, z: -2, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Lantern Crystal 2", kind: "coin", shape: "crystal", x: 3.2, y: 0.4, z: -4, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
        makeObj({ name: "Forest Gate", kind: "goal", shape: "sprite_flag", x: 0, y: 0, z: -9, width: 1.8, height: 3.2, depth: 1.8, color: "#10b981", behavior: "goal" }),
      ];
      p.scenes.push({
        id: s2Id,
        name: "Moonlit Shrine",
        backgroundColor: "#090d1a",
        skyColor: "#1e2952",
        fogEnabled: true,
        fogColor: "#1e2952",
        fogDensity: 0.012,
        lightingPreset: "moonlight",
        timeOfDay: 22,
        sunIntensity: 0.8,
        ambientIntensity: 0.65,
        exposure: 0.92,
        objects: [
          makeObj({ name: "Traveler", kind: "player", shape: "sprite_hero", x: 0, y: 0, z: 9, width: 1.1, height: 1.6, depth: 1.1, color: "#38bdf8", behavior: "player", speed: 7.5, jumpForce: 9.5 }),
          makeObj({ name: "Shrine Guard", kind: "enemy", shape: "sprite_slime", x: 0, y: 0, z: 0, width: 1.3, height: 1.3, depth: 1.3, color: "#ef4444", behavior: "enemy_patrol", speed: 3.0, patrolRange: 5 }),
          makeObj({ name: "Moon Crystal", kind: "coin", shape: "crystal", x: 3.5, y: 0.4, z: -3, width: 0.9, height: 1.1, depth: 0.9, color: "#facc15", behavior: "collectible", animStyle: "bob" }),
          makeObj({ name: "Final Beacon", kind: "goal", shape: "sprite_flag", x: 0, y: 0, z: -9, width: 1.8, height: 3.2, depth: 1.8, color: "#10b981", behavior: "goal" }),
        ],
        tiles: [],
        rules: defaultStarterRules(),
        dialogues: [
          {
            id: uid("dlg"),
            speaker: "Narrator",
            text: "You arrived at the Moonlit Shrine! Reach the Final Beacon to restore light to the valley.",
            trigger: "on_start",
          },
        ],
        customScript: "",
      });
      return p;
    },
  },
];
