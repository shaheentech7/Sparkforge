export type GameDimension = "2d" | "3d";
export type Mode2D = "platformer" | "topdown" | "runner";
export type CameraMode = "follow" | "fixed" | "first-person" | "third-person";
export type EditorExperienceMode = "beginner" | "pro";
export type GraphicsQuality = "low" | "medium" | "high" | "ultra";
export type TileLayerId = "background" | "ground" | "foreground";

export type ObjectKind =
  | "player"
  | "enemy"
  | "coin"
  | "platform"
  | "obstacle"
  | "goal"
  | "mover"
  | "shooter"
  | "prop"
  | "light"
  | "terrain"
  | "water";

export type ObjectShape =
  | "box"
  | "sphere"
  | "cylinder"
  | "plane"
  | "tree"
  | "rock"
  | "house"
  | "car"
  | "crystal"
  | "terrain"
  | "water"
  | "light_point"
  | "light_spot"
  | "light_sun"
  | "sprite_hero"
  | "sprite_slime"
  | "sprite_gem"
  | "sprite_flag"
  | "sprite_crate";

export type BehaviorType =
  | "none"
  | "player"
  | "enemy_patrol"
  | "enemy_chase"
  | "collectible"
  | "platform"
  | "obstacle"
  | "goal"
  | "mover"
  | "shooter";

export type ParticleStyle = "none" | "sparkles" | "smoke" | "explosion";
export type SoundPresetId = "none" | "jump" | "coin" | "hit" | "win" | "lose" | "shoot";

export interface CustomSoundConfig {
  id: SoundPresetId;
  label: string;
  wave: OscillatorType;
  startFreq: number;
  endFreq: number;
  duration: number;
  volume: number;
}

export interface PBRMaterialConfig {
  metalness: number; // 0..1
  roughness: number; // 0..1
  emissive: string;
  emissiveIntensity: number; // 0..3
  clearcoat?: number; // 0..1
}

export interface LightObjectConfig {
  lightType: "point" | "spot" | "directional";
  intensity: number;
  distance: number;
  angle: number; // degrees for spot
}

export interface SceneObject {
  id: string;
  name: string;
  kind: ObjectKind;
  shape: ObjectShape;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotation: number; // degrees
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  color: string;
  behavior: BehaviorType;
  speed: number;
  jumpForce: number;
  hp: number;
  points: number;
  patrolRange: number;
  shootInterval: number;
  particleEffect: ParticleStyle;
  animStyle: "none" | "bob" | "spin" | "pulse";
  visible?: boolean;
  castShadow?: boolean;
  material?: PBRMaterialConfig;
  light?: LightObjectConfig;
}

export type WhenTrigger =
  | "key_space"
  | "key_e"
  | "touch_coin"
  | "touch_enemy"
  | "touch_goal"
  | "touch_obstacle"
  | "health_zero"
  | "timer_zero"
  | "score_target"
  | "every_2s";

export type ThenAction =
  | "jump"
  | "add_score_remove"
  | "take_damage"
  | "heal"
  | "win_game"
  | "game_over"
  | "next_scene"
  | "play_sound"
  | "spawn_particles"
  | "show_dialogue"
  | "shoot";

export interface WhenThenRule {
  id: string;
  enabled: boolean;
  when: WhenTrigger;
  targetValue?: number;
  then: ThenAction;
  param?: string;
  sound: SoundPresetId;
  particles: ParticleStyle;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  text: string;
  trigger: "on_start" | "on_goal" | "on_interact";
}

export interface TileCell {
  col: number;
  row: number;
  color: string;
  solid: boolean;
  layer?: TileLayerId;
}

export interface PostProcessingConfig {
  bloom: boolean;
  bloomStrength: number;
  ao: boolean;
  colorGrading: boolean;
  vignette: boolean;
}

export interface GameScene {
  id: string;
  name: string;
  objects: SceneObject[];
  tiles: TileCell[];
  rules: WhenThenRule[];
  dialogues: DialogueNode[];
  customScript: string;
  backgroundColor: string;
  skyColor: string;
  fogEnabled: boolean;
  fogColor: string;
  fogDensity: number;
  lightingPreset: "daylight" | "sunset" | "moonlight" | "cloudy" | "studio";
  timeOfDay?: number; // 0..24
  ambientIntensity?: number;
  sunIntensity?: number;
  skyBrightness?: number;
  exposure?: number;
  shadowSoftness?: number;
  pixelArt2D?: boolean;
  parallaxEnabled?: boolean;
  lighting2DEnabled?: boolean;
  postProcessing?: PostProcessingConfig;
}

export interface HudConfig {
  showScore: boolean;
  showHealth: boolean;
  showTimer: boolean;
  showLives: boolean;
  startHealth: number;
  startLives: number;
  timerSeconds: number;
  targetScore: number;
}

export interface SparkProject {
  id: string;
  title: string;
  description: string;
  icon: string;
  dimension: GameDimension;
  mode2d: Mode2D;
  cameraMode: CameraMode;
  cameraShake: boolean;
  resolution: { width: number; height: number };
  gravity: number;
  mobileControls: boolean;
  hud: HudConfig;
  scenes: GameScene[];
  activeSceneId: string;
  soundOverrides: Partial<Record<SoundPresetId, CustomSoundConfig>>;
  updatedAt: number;
}

export interface EditorSettings {
  theme: "dark" | "light";
  editorMode: EditorExperienceMode;
  qualityPreset: GraphicsQuality;
  aiEnabled: boolean;
  colorBlindSafe: boolean;
  textScale: "normal" | "large" | "xlarge";
  snapToGrid: boolean;
  gridSize: number;
  soundMuted: boolean;
  musicEnabled: boolean;
  gameJamMode: boolean;
  gameJamMinutes: number;
  gameJamEndsAt: number | null;
}

export interface ConsoleEntry {
  id: string;
  time: string;
  level: "info" | "warn" | "error" | "tip";
  text: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlockedAt: number | null;
}

export interface TutorialProgressState {
  completedIds: string[];
  walkthroughStep: number;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  completedTutorialIds: string[];
  walkthroughStep: number;
  achievementsUnlocked: string[];
  createdAt?: number;
  updatedAt?: number;
}

export type PlayPhase = "title" | "playing" | "paused" | "victory" | "gameover";

export interface RuntimeActor extends SceneObject {
  vx: number;
  vy: number;
  vz: number;
  originX: number;
  originY: number;
  originZ: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  facingX: number;
  facingZ: number;
  shootTimer: number;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
  alive: boolean;
  patrolDir: number;
}

export interface RuntimeProjectile {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fromPlayer: boolean;
  color: string;
  ttl: number;
}

export interface RuntimeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
}

export interface RuntimeEvent {
  type: "sound" | "dialogue" | "error";
  sound?: SoundPresetId;
  dialogue?: DialogueNode;
  message?: string;
}

export interface RuntimeState {
  phase: PlayPhase;
  sceneIndex: number;
  sceneId: string;
  actors: RuntimeActor[];
  projectiles: RuntimeProjectile[];
  particles: RuntimeParticle[];
  popups: FloatingPopup[];
  score: number;
  bestScore: number;
  health: number;
  maxHealth: number;
  lives: number;
  timeRemaining: number;
  elapsed: number;
  every2sAccum: number;
  damageCooldown: number;
  shakeTrauma: number;
  hitstopTimer: number;
  activeDialogue: DialogueNode | null;
  shownDialogueIds: string[];
  events: RuntimeEvent[];
  scriptError: string | null;
  statusMessage: string;
}

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  actionJustPressed: boolean;
  yawDelta?: number;
}
