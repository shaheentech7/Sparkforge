import {
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { SparkProject, UserProfileData } from "../types/game";
import { mergeTutorialIds } from "../engine/tutorials";
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from "./client";
import {
  sanitizeFirestoreId,
  sanitizeProfilePayload,
  sanitizeProjectForFirestore,
} from "./projectSync";

function toMillis(ts: unknown, fallback = Date.now()): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === "object" && "toMillis" in ts && typeof (ts as { toMillis: () => number }).toMillis === "function") {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || "";
  const msg = err instanceof Error ? err.message : String(err);
  if (code === "auth/operation-not-allowed") {
    return "Email/Password sign-in is not enabled yet in Firebase Console Authentication settings. You can still use Google sign-in or Guest mode!";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password. Double-check and try again.";
  }
  if (code === "auth/email-already-in-use") {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (code === "auth/weak-password") {
    return "Please choose a stronger password (at least 6 characters).";
  }
  if (code === "auth/invalid-email") {
    return "Please enter a valid email address.";
  }
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Sign-in window was closed before completing.";
  }
  if (code === "auth/popup-blocked") {
    return "Your browser blocked the sign-in popup. Please allow popups and try again.";
  }
  if (code === "auth/too-many-requests") {
    return "Too many attempts right now. Please wait a moment and try again.";
  }
  if (code === "auth/network-request-failed") {
    return "You appear to be offline. You can continue working in Guest mode!";
  }
  return msg || "Could not complete sign-in.";
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 80);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  await sendEmailVerification(cred.user);
  return cred;
}

export async function resendVerificationEmail(user: User) {
  await sendEmailVerification(user);
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser() {
  await signOut(auth);
}

export async function ensureUserProfile(
  user: User,
  localTutorialIds: string[],
  localWalkthroughStep: number,
  localAchievementIds: string[],
): Promise<UserProfileData> {
  const uid = sanitizeFirestoreId(user.uid, "usr");
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) {
    const payload = sanitizeProfilePayload({
      uid,
      displayName: user.displayName,
      email: user.email,
      photoUrl: user.photoURL,
      completedTutorialIds: localTutorialIds,
      walkthroughStep: localWalkthroughStep,
      achievementsUnlocked: localAchievementIds,
    });
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return {
      ...payload,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  const data = snap.data() as Record<string, unknown>;
  const cloudTutorials = Array.isArray(data.completedTutorialIds)
    ? (data.completedTutorialIds as string[])
    : [];
  const cloudAchievements = Array.isArray(data.achievementsUnlocked)
    ? (data.achievementsUnlocked as string[])
    : [];
  const cloudStep =
    typeof data.walkthroughStep === "number" ? data.walkthroughStep : 0;

  const mergedTutorials = mergeTutorialIds(localTutorialIds, cloudTutorials);
  const mergedAchievements = Array.from(new Set([...cloudAchievements, ...localAchievementIds])).slice(0, 12);
  const mergedStep = Math.max(cloudStep, localWalkthroughStep);

  const needsProgressMerge =
    mergedTutorials.length !== cloudTutorials.length ||
    mergedAchievements.length !== cloudAchievements.length ||
    mergedStep !== cloudStep;

  if (needsProgressMerge) {
    try {
      await updateDoc(ref, {
        completedTutorialIds: mergedTutorials,
        walkthroughStep: mergedStep,
        achievementsUnlocked: mergedAchievements,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  return {
    uid,
    displayName: typeof data.displayName === "string" ? data.displayName : user.displayName || "Spark Creator",
    email: typeof data.email === "string" ? data.email : user.email || "",
    photoUrl: typeof data.photoUrl === "string" ? data.photoUrl : undefined,
    completedTutorialIds: mergedTutorials,
    walkthroughStep: mergedStep,
    achievementsUnlocked: mergedAchievements,
    createdAt: toMillis(data.createdAt),
    updatedAt: toMillis(data.updatedAt),
  };
}

export async function updateProfileDisplayName(uid: string, nextDisplayName: string): Promise<string> {
  const cleanName = nextDisplayName.trim().slice(0, 80) || "Spark Creator";
  const path = `users/${uid}`;
  try {
    if (auth.currentUser && auth.currentUser.uid === uid) {
      await updateProfile(auth.currentUser, { displayName: cleanName });
    }
    await updateDoc(doc(db, "users", uid), {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return cleanName;
}

export async function syncTutorialProgressToCloud(
  uid: string,
  completedTutorialIds: string[],
  walkthroughStep: number,
  achievementsUnlocked: string[],
): Promise<void> {
  const path = `users/${uid}`;
  const clean = sanitizeProfilePayload({
    uid,
    completedTutorialIds,
    walkthroughStep,
    achievementsUnlocked,
  });
  try {
    await updateDoc(doc(db, "users", uid), {
      completedTutorialIds: clean.completedTutorialIds,
      walkthroughStep: clean.walkthroughStep,
      achievementsUnlocked: clean.achievementsUnlocked,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCloudProjects(
  uid: string,
  onProjects: (projects: SparkProject[], cloudIds: Set<string>) => void,
  onError?: (err: Error) => void,
): () => void {
  const path = "projects";
  const q = query(collection(db, path), where("ownerId", "==", uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const ids = new Set<string>();
      const list: SparkProject[] = [];
      snapshot.forEach((docSnap) => {
        ids.add(docSnap.id);
        const data = docSnap.data() as Record<string, unknown>;
        const rawProject = data.projectData as SparkProject | undefined;
        if (rawProject && Array.isArray(rawProject.scenes) && rawProject.scenes.length > 0) {
          list.push({
            ...rawProject,
            id: docSnap.id,
            title: typeof data.title === "string" ? data.title : rawProject.title,
            updatedAt: toMillis(data.updatedAt, rawProject.updatedAt || Date.now()),
          });
        }
      });
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onProjects(list, ids);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export async function saveProjectToCloud(
  uid: string,
  project: SparkProject,
  knownCloudIds: Set<string>,
): Promise<string> {
  const sanitized = sanitizeProjectForFirestore(project, uid);
  const path = `projects/${sanitized.id}`;
  const ref = doc(db, "projects", sanitized.id);

  let isUpdate = knownCloudIds.has(sanitized.id);
  if (!isUpdate) {
    try {
      const snap = await getDoc(ref);
      isUpdate = snap.exists();
    } catch {
      // If get fails because doc doesn't exist yet or permission rule checks existing().ownerId on non-existent doc:
      // Note: Firestore rules on `get` check `existing().ownerId == request.auth.uid`, which returns permission-denied if doc doesn't exist!
      isUpdate = false;
    }
  }

  if (isUpdate) {
    try {
      await updateDoc(ref, {
        title: sanitized.title,
        description: sanitized.description,
        dimension: sanitized.dimension,
        mode2d: sanitized.mode2d,
        sceneCount: sanitized.sceneCount,
        projectData: sanitized.projectData,
        updatedAt: serverTimestamp(),
      });
      knownCloudIds.add(sanitized.id);
      return sanitized.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownCloudIds.add(sanitized.id);
      return sanitized.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function renameCloudProject(
  uid: string,
  project: SparkProject,
  nextTitle: string,
): Promise<SparkProject> {
  const updatedProject: SparkProject = {
    ...project,
    title: nextTitle.trim().slice(0, 120) || "Untitled Game",
    updatedAt: Date.now(),
  };
  const sanitized = sanitizeProjectForFirestore(updatedProject, uid);
  const path = `projects/${sanitized.id}`;
  try {
    await updateDoc(doc(db, "projects", sanitized.id), {
      title: sanitized.title,
      projectData: sanitized.projectData,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return sanitized.projectData;
}

export async function duplicateCloudProject(
  uid: string,
  source: SparkProject,
  generateId: () => string = () => `proj_${Math.random().toString(36).slice(2, 10)}`,
): Promise<SparkProject> {
  const cloned = JSON.parse(JSON.stringify(source)) as SparkProject;
  const copy: SparkProject = {
    ...cloned,
    id: generateId(),
    title: `${source.title.slice(0, 110)} Copy`,
    updatedAt: Date.now(),
  };
  const sanitized = sanitizeProjectForFirestore(copy, uid);
  const path = `projects/${sanitized.id}`;
  try {
    await setDoc(doc(db, "projects", sanitized.id), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return sanitized.projectData;
}

export async function deleteCloudProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, "projects", projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadLocalProjectsToCloud(
  uid: string,
  localProjects: SparkProject[],
  knownCloudIds: Set<string>,
): Promise<number> {
  let count = 0;
  for (const proj of localProjects) {
    const safeId = sanitizeFirestoreId(proj.id, "proj");
    if (knownCloudIds.has(safeId)) continue;
    await saveProjectToCloud(uid, proj, knownCloudIds);
    count += 1;
  }
  return count;
}
