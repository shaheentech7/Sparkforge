import { Achievement, EditorSettings, GraphicsQuality, SparkProject, TutorialProgressState } from "../types/game";
import { normalizeTutorialIds } from "./tutorials";

const PROJECTS_KEY = "sparkforge_projects_v1";
const SETTINGS_KEY = "sparkforge_settings_v1";
const ACHIEVEMENTS_KEY = "sparkforge_achievements_v1";
const TUTORIALS_KEY = "sparkforge_tutorials_v1";

export function detectRecommendedQuality(): GraphicsQuality {
  if (typeof navigator === "undefined") return "high";
  try {
    const cores = navigator.hardwareConcurrency ?? 8;
    const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
    if (cores <= 4 || mem <= 4) return "low";
  } catch {
    return "low";
  }
  return "high";
}

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: "dark",
  editorMode: "beginner",
  qualityPreset: detectRecommendedQuality(),
  aiEnabled: true,
  colorBlindSafe: false,
  textScale: "normal",
  snapToGrid: true,
  gridSize: 20,
  soundMuted: false,
  musicEnabled: false,
  gameJamMode: false,
  gameJamMinutes: 30,
  gameJamEndsAt: null,
};

export const INITIAL_ACHIEVEMENTS: Achievement[] = [
  { id: "first_game", title: "First Spark", description: "Create or open your first game project.", unlockedAt: null },
  { id: "playtester", title: "Playtester", description: "Press Play and test a game in the editor.", unlockedAt: null },
  { id: "rule_builder", title: "Logic Tinkerer", description: "Add a custom When / Then rule block.", unlockedAt: null },
  { id: "dimension_hopper", title: "Dimension Hopper", description: "Build or open a 3D game world.", unlockedAt: null },
  { id: "shipped_it", title: "Ready for itch.io", description: "Export or download a playable HTML game.", unlockedAt: null },
];

export function loadProjects(): SparkProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeProjectsToStorage(list: SparkProject[]): void {
  try {
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveProjectToStorage(project: SparkProject): SparkProject[] {
  const list = loadProjects();
  const updated: SparkProject = { ...project, updatedAt: Date.now() };
  const idx = list.findIndex((p) => p.id === updated.id);
  if (idx >= 0) {
    list[idx] = updated;
  } else {
    list.unshift(updated);
  }
  writeProjectsToStorage(list);
  return list;
}

export function renameProjectInStorage(projectId: string, nextTitle: string): SparkProject[] {
  const cleanTitle = nextTitle.trim().slice(0, 120) || "Untitled Game";
  const list = loadProjects().map((p) =>
    p.id === projectId ? { ...p, title: cleanTitle, updatedAt: Date.now() } : p,
  );
  writeProjectsToStorage(list);
  return list;
}

export function duplicateProjectInStorage(
  projectId: string,
  generateId: () => string = () => `proj_${Math.random().toString(36).slice(2, 10)}`,
): { list: SparkProject[]; duplicated: SparkProject | null } {
  const list = loadProjects();
  const source = list.find((p) => p.id === projectId);
  if (!source) return { list, duplicated: null };
  const clonedData = JSON.parse(JSON.stringify(source)) as SparkProject;
  const duplicated: SparkProject = {
    ...clonedData,
    id: generateId(),
    title: `${source.title.slice(0, 110)} Copy`,
    updatedAt: Date.now(),
  };
  const nextList = [duplicated, ...list];
  writeProjectsToStorage(nextList);
  return { list: nextList, duplicated };
}

export function deleteProjectFromStorage(projectId: string): SparkProject[] {
  const list = loadProjects().filter((p) => p.id !== projectId);
  writeProjectsToStorage(list);
  return list;
}

export function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: EditorSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadAchievements(): Achievement[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return INITIAL_ACHIEVEMENTS;
    const saved = JSON.parse(raw) as Achievement[];
    return INITIAL_ACHIEVEMENTS.map((base) => {
      const match = saved.find((s) => s.id === base.id);
      return match ? { ...base, unlockedAt: match.unlockedAt } : base;
    });
  } catch {
    return INITIAL_ACHIEVEMENTS;
  }
}

export function unlockAchievement(id: string): { list: Achievement[]; newlyUnlocked: Achievement | null } {
  const list = loadAchievements();
  const item = list.find((a) => a.id === id);
  if (!item || item.unlockedAt !== null) {
    return { list, newlyUnlocked: null };
  }
  item.unlockedAt = Date.now();
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
  return { list, newlyUnlocked: item };
}

export function mergeUnlockedAchievements(ids: string[]): Achievement[] {
  const list = loadAchievements();
  let changed = false;
  const now = Date.now();
  for (const id of ids) {
    const item = list.find((a) => a.id === id);
    if (item && item.unlockedAt === null) {
      item.unlockedAt = now;
      changed = true;
    }
  }
  if (changed) {
    try {
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
    } catch {
      // Ignore
    }
  }
  return list;
}

export function loadTutorialProgress(): TutorialProgressState {
  try {
    const raw = localStorage.getItem(TUTORIALS_KEY);
    if (!raw) return { completedIds: [], walkthroughStep: 0 };
    const parsed = JSON.parse(raw) as Partial<TutorialProgressState>;
    return {
      completedIds: normalizeTutorialIds(Array.isArray(parsed.completedIds) ? parsed.completedIds : []),
      walkthroughStep:
        typeof parsed.walkthroughStep === "number" && Number.isFinite(parsed.walkthroughStep)
          ? Math.max(0, Math.min(10, Math.floor(parsed.walkthroughStep)))
          : 0,
    };
  } catch {
    return { completedIds: [], walkthroughStep: 0 };
  }
}

export function saveTutorialProgress(state: TutorialProgressState): void {
  try {
    localStorage.setItem(
      TUTORIALS_KEY,
      JSON.stringify({
        completedIds: normalizeTutorialIds(state.completedIds),
        walkthroughStep: Math.max(0, Math.min(10, Math.floor(state.walkthroughStep))),
      }),
    );
  } catch {
    // Ignore
  }
}

