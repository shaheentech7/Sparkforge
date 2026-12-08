import { SparkProject } from "../types/game";
import { MAX_TUTORIAL_BADGES, normalizeTutorialIds } from "../engine/tutorials";

// Verbatim constraints synced with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  idMin: 3,
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  titleMin: 1,
  titleMax: 120,
  descriptionMax: 600,
  displayNameMin: 1,
  displayNameMax: 80,
  emailMin: 3,
  emailMax: 160,
  photoUrlMax: 500,
  maxScenes: 50,
  maxBadgeList: MAX_TUTORIAL_BADGES,
  maxWalkthroughStep: 10,
} as const;

export interface SanitizedCloudProjectDoc {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  dimension: "2d" | "3d";
  mode2d: "platformer" | "topdown" | "runner";
  sceneCount: number;
  projectData: SparkProject;
}

export interface SanitizedUserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  completedTutorialIds: string[];
  walkthroughStep: number;
  achievementsUnlocked: string[];
}

export function sanitizeFirestoreId(rawId: string, fallbackPrefix = "proj"): string {
  const cleaned = (rawId || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, BLUEPRINT_LIMITS.idMax);
  if (cleaned.length >= BLUEPRINT_LIMITS.idMin && BLUEPRINT_LIMITS.idPattern.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function sanitizeProjectForFirestore(project: SparkProject, ownerId: string): SanitizedCloudProjectDoc {
  const safeId = sanitizeFirestoreId(project.id, "proj");
  const safeOwnerId = sanitizeFirestoreId(ownerId, "usr");
  const rawTitle = (project.title || "").trim();
  const title = (rawTitle.length >= BLUEPRINT_LIMITS.titleMin ? rawTitle : "Untitled Game").slice(
    0,
    BLUEPRINT_LIMITS.titleMax,
  );
  const description = (project.description || "").trim().slice(0, BLUEPRINT_LIMITS.descriptionMax);
  const dimension: "2d" | "3d" = project.dimension === "3d" ? "3d" : "2d";
  const mode2d: "platformer" | "topdown" | "runner" =
    project.mode2d === "topdown" || project.mode2d === "runner" ? project.mode2d : "platformer";

  const clampedScenes =
    Array.isArray(project.scenes) && project.scenes.length > 0
      ? project.scenes.slice(0, BLUEPRINT_LIMITS.maxScenes)
      : [
          {
            id: "scene_1",
            name: "Level 1",
            objects: [],
            tiles: [],
            rules: [],
            dialogues: [],
            customScript: "",
            backgroundColor: "#0f172a",
            skyColor: "#38bdf8",
            fogEnabled: false,
            fogColor: "#93c5fd",
            fogDensity: 0.008,
            lightingPreset: "daylight" as const,
          },
        ];

  const cleanProjectData = stripUndefinedDeep<SparkProject>({
    ...project,
    id: safeId,
    title,
    description,
    dimension,
    mode2d,
    scenes: clampedScenes,
  });

  return {
    id: safeId,
    ownerId: safeOwnerId,
    title,
    description,
    dimension,
    mode2d,
    sceneCount: clampedScenes.length,
    projectData: cleanProjectData,
  };
}

export function sanitizeProfilePayload(input: {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoUrl?: string | null;
  completedTutorialIds?: string[];
  walkthroughStep?: number;
  achievementsUnlocked?: string[];
}): SanitizedUserProfileDoc {
  const uid = sanitizeFirestoreId(input.uid, "usr");
  const fallbackName =
    input.email && input.email.includes("@") ? input.email.split("@")[0] : "Spark Creator";
  const trimmedName = (input.displayName || "").trim();
  const displayName = (trimmedName || fallbackName || "Spark Creator").slice(0, BLUEPRINT_LIMITS.displayNameMax);

  const rawEmail = (input.email || "creator@sparkforge.local").trim();
  const email = (rawEmail.length >= BLUEPRINT_LIMITS.emailMin ? rawEmail : "creator@sparkforge.local").slice(
    0,
    BLUEPRINT_LIMITS.emailMax,
  );

  const cleanPhoto =
    input.photoUrl && input.photoUrl.trim().length > 0
      ? input.photoUrl.trim().slice(0, BLUEPRINT_LIMITS.photoUrlMax)
      : undefined;

  const completedTutorialIds = normalizeTutorialIds(input.completedTutorialIds ?? []);
  const walkthroughStep = Math.max(
    0,
    Math.min(BLUEPRINT_LIMITS.maxWalkthroughStep, Math.floor(input.walkthroughStep ?? 0)),
  );
  const achievementsUnlocked = Array.from(
    new Set((input.achievementsUnlocked ?? []).filter((a): a is string => typeof a === "string" && a.length > 0)),
  ).slice(0, BLUEPRINT_LIMITS.maxBadgeList);

  const doc: SanitizedUserProfileDoc = {
    uid,
    displayName,
    email,
    completedTutorialIds,
    walkthroughStep,
    achievementsUnlocked,
  };
  if (cleanPhoto) {
    doc.photoUrl = cleanPhoto;
  }
  return doc;
}

export function projectSyncFingerprint(project: SparkProject): string {
  const { updatedAt: _ignored, ...rest } = project;
  return JSON.stringify(rest);
}
