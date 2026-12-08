import { GameDimension } from "../types/game";

export interface TutorialModule {
  id: string;
  title: string;
  duration: string;
  summary: string;
  dimension: GameDimension;
  templateId?: string;
}

export const TUTORIAL_MODULES: TutorialModule[] = [
  {
    id: "interface_tour",
    title: "SparkForge Tour & Controls",
    duration: "2 min",
    summary: "Learn the Hierarchy, Scene View, Inspector, Asset Browser, and Beginner vs Pro modes.",
    dimension: "2d",
  },
  {
    id: "first_2d",
    title: "Your First 2D Platformer",
    duration: "5 min",
    summary: "Place a Hero, add coins and platforms, and press Play right inside your browser.",
    dimension: "2d",
  },
  {
    id: "when_then",
    title: "No-Code When / Then Logic",
    duration: "4 min",
    summary: "Snap together triggers like Touch Coin or Press E to Shoot with sound effects.",
    dimension: "2d",
  },
  {
    id: "behaviors",
    title: "Enemies, Movers & Goals",
    duration: "4 min",
    summary: "Turn shapes into patrolling slimes, chaser bots, or moving bridges with one click.",
    dimension: "2d",
  },
  {
    id: "first_3d",
    title: "3D Worlds, Lights & Cameras",
    duration: "5 min",
    summary: "Explore the 3D Meadow, switch lighting presets, and pick Third-Person or First-Person cameras.",
    dimension: "3d",
  },
  {
    id: "download_share",
    title: "Download & Share Anywhere",
    duration: "2 min",
    summary: "Download a standalone playable HTML game file or sync your projects across devices.",
    dimension: "2d",
  },
];

const VALID_TUTORIAL_IDS = new Set(TUTORIAL_MODULES.map((m) => m.id));
export const MAX_TUTORIAL_BADGES = 12;

export function normalizeTutorialIds(ids: string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of ids) {
    if (typeof id === "string" && VALID_TUTORIAL_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      clean.push(id);
      if (clean.length >= MAX_TUTORIAL_BADGES) break;
    }
  }
  return clean;
}

export function toggleTutorialCompletion(completedIds: string[], tutorialId: string): string[] {
  if (!VALID_TUTORIAL_IDS.has(tutorialId)) return normalizeTutorialIds(completedIds);
  const current = normalizeTutorialIds(completedIds);
  if (current.includes(tutorialId)) {
    return current.filter((id) => id !== tutorialId);
  }
  return [...current, tutorialId].slice(0, MAX_TUTORIAL_BADGES);
}

export function markTutorialCompleted(completedIds: string[], tutorialId: string): string[] {
  if (!VALID_TUTORIAL_IDS.has(tutorialId)) return normalizeTutorialIds(completedIds);
  const current = normalizeTutorialIds(completedIds);
  if (current.includes(tutorialId)) return current;
  return [...current, tutorialId].slice(0, MAX_TUTORIAL_BADGES);
}

export function mergeTutorialIds(localIds: string[], cloudIds: string[]): string[] {
  return normalizeTutorialIds([...cloudIds, ...localIds]);
}

export function computeTutorialSummary(completedIds: string[]): {
  completedCount: number;
  totalCount: number;
  percent: number;
} {
  const normalized = normalizeTutorialIds(completedIds);
  const totalCount = TUTORIAL_MODULES.length;
  const completedCount = normalized.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  return { completedCount, totalCount, percent };
}
