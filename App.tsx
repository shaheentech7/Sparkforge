import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import {
  Achievement,
  ConsoleEntry,
  CustomSoundConfig,
  EditorSettings,
  GameDimension,
  SoundPresetId,
  SparkProject,
  UserProfileData,
} from "./types/game";
import {
  ASSET_PALETTE,
  GAME_TEMPLATES,
  createBlank2DProject,
  createBlank3DProject,
  createObjectFromPalette,
  uid,
} from "./templates/presets";
import {
  deleteProjectFromStorage,
  duplicateProjectInStorage,
  loadAchievements,
  loadProjects,
  loadSettings,
  loadTutorialProgress,
  mergeUnlockedAchievements,
  renameProjectInStorage,
  saveProjectToStorage,
  saveSettings,
  saveTutorialProgress,
  unlockAchievement,
} from "./engine/storage";
import {
  markTutorialCompleted,
  mergeTutorialIds,
  toggleTutorialCompletion,
} from "./engine/tutorials";
import { audioEngine } from "./engine/audio";
import { decodeProjectShareHash, downloadPlayableHtmlGame } from "./engine/exporter";
import { aiGenerateLevel, aiMakeGame, aiWriteStory, checkAiStatus } from "./ai/aiClient";
import { auth } from "./firebase/client";
import {
  deleteCloudProject,
  duplicateCloudProject,
  ensureUserProfile,
  renameCloudProject,
  saveProjectToCloud,
  signOutUser,
  subscribeCloudProjects,
  syncTutorialProgressToCloud,
  updateProfileDisplayName,
  uploadLocalProjectsToCloud,
} from "./firebase/cloudService";
import { projectSyncFingerprint, sanitizeFirestoreId } from "./firebase/projectSync";
import { HomeScreen } from "./ui/HomeScreen";
import { EditorWorkspace } from "./ui/EditorWorkspace";
import { AuthModal, ProfileModal } from "./ui/AccountModals";
import {
  AiHelperModal,
  ExportShareModal,
  HelpModal,
  SettingsModal,
  ShortcutsModal,
  SoundMakerModal,
  TemplateGalleryModal,
} from "./ui/Modals";
import { Award } from "lucide-react";

class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center space-y-3">
            <h1 className="font-display text-xl font-bold">Something hiccuped in SparkForge</h1>
            <p className="text-sm text-slate-400">{this.state.message || "Unexpected error"}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function SparkForgeApp() {
  const [settings, setSettings] = useState<EditorSettings>(() => loadSettings());
  const [localProjects, setLocalProjects] = useState<SparkProject[]>(() => loadProjects());
  const [cloudProjects, setCloudProjects] = useState<SparkProject[]>([]);
  const [achievements, setAchievements] = useState<Achievement[]>(() => loadAchievements());
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(() => loadTutorialProgress().completedIds);
  const [activeTutorialLesson, setActiveTutorialLesson] = useState<string | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);

  const [activeProject, setActiveProject] = useState<SparkProject | null>(null);
  const [historyPast, setHistoryPast] = useState<SparkProject[]>([]);
  const [historyFuture, setHistoryFuture] = useState<SparkProject[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Auto-saved");
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);

  const knownCloudIdsRef = useRef<Set<string>>(new Set());
  const lastCloudFingerprintRef = useRef<string>("");

  // Active modals
  const [modal, setModal] = useState<
    "templates" | "export" | "sound" | "settings" | "help" | "shortcuts" | "ai-helper" | "auth" | "profile" | null
  >(null);

  const isCloudVerified = Boolean(authReady && authUser && authUser.emailVerified);
  const cloudUid = isCloudVerified ? authUser!.uid : null;

  const displayedProjects = useMemo(() => {
    if (!isCloudVerified) return localProjects;
    return cloudProjects;
  }, [isCloudVerified, cloudProjects, localProjects]);

  const localUnsyncedCount = useMemo(() => {
    if (!isCloudVerified) return 0;
    const cloudIds = new Set(cloudProjects.map((p) => p.id));
    return localProjects.filter((lp) => !cloudIds.has(sanitizeFirestoreId(lp.id, "proj"))).length;
  }, [isCloudVerified, cloudProjects, localProjects]);

  const logConsole = useCallback((level: ConsoleEntry["level"], text: string) => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(
      now.getSeconds(),
    ).padStart(2, "0")}`;
    setConsoleLogs((prev) => [...prev.slice(-49), { id: uid("log"), time, level, text }]);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const triggerAchievement = useCallback(
    (id: string) => {
      const { list, newlyUnlocked } = unlockAchievement(id);
      setAchievements(list);
      if (newlyUnlocked) {
        showToast(`Achievement unlocked: ${newlyUnlocked.title}`);
        logConsole("tip", `Achievement unlocked: ${newlyUnlocked.title}`);
        if (cloudUid) {
          const unlockedIds = list.filter((a) => a.unlockedAt !== null).map((a) => a.id);
          void syncTutorialProgressToCloud(
            cloudUid,
            completedTutorials,
            tutorialStep ?? loadTutorialProgress().walkthroughStep,
            unlockedIds,
          );
        }
      }
    },
    [showToast, logConsole, cloudUid, completedTutorials, tutorialStep],
  );

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setUserProfile(null);
        setCloudProjects([]);
        knownCloudIdsRef.current = new Set();
      }
    });
    return unsub;
  }, []);

  // Sync user profile & subscribe to cloud projects ONLY when authReady && verified user
  useEffect(() => {
    if (!authReady || !cloudUid || !authUser) return;

    let cancelled = false;
    const localTut = loadTutorialProgress();
    const unlockedIds = loadAchievements()
      .filter((a) => a.unlockedAt !== null)
      .map((a) => a.id);

    ensureUserProfile(authUser, localTut.completedIds, localTut.walkthroughStep, unlockedIds)
      .then((profile) => {
        if (cancelled) return;
        setUserProfile(profile);
        const mergedTuts = mergeTutorialIds(localTut.completedIds, profile.completedTutorialIds);
        setCompletedTutorials(mergedTuts);
        saveTutorialProgress({ completedIds: mergedTuts, walkthroughStep: profile.walkthroughStep });
        setAchievements(mergeUnlockedAchievements(profile.achievementsUnlocked));
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err);
        }
      });

    const unsubProjects = subscribeCloudProjects(
      cloudUid,
      (projectsList, cloudIds) => {
        knownCloudIdsRef.current = cloudIds;
        setCloudProjects(projectsList);
      },
      (err) => {
        console.error(err);
      },
    );

    return () => {
      cancelled = true;
      unsubProjects();
    };
  }, [authReady, cloudUid, authUser]);

  // Sync theme class & text scale on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");

    root.classList.remove("text-scale-normal", "text-scale-large", "text-scale-xlarge");
    root.classList.add(`text-scale-${settings.textScale}`);

    audioEngine.setMuted(settings.soundMuted);
  }, [settings]);

  // Check optional AI key status on startup + handle ?autostart=1 and #project= share links
  useEffect(() => {
    checkAiStatus().then(setAiAvailable);

    const hash = window.location.hash;
    if (hash.startsWith("#project=")) {
      const shared = decodeProjectShareHash(hash);
      if (shared) {
        const cloned = { ...shared, id: uid("proj"), updatedAt: Date.now() };
        setActiveProject(cloned);
        setLocalProjects(saveProjectToStorage(cloned));
        showToast(`Loaded shared game: ${cloned.title}`);
        logConsole("info", `Loaded shared game "${cloned.title}".`);
        return;
      }
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("autostart") === "1") {
      const tpl = GAME_TEMPLATES[0].create();
      setActiveProject(tpl);
      setIsPlaying(true);
    }
  }, [showToast, logConsole]);

  // Auto-save active project to localStorage immediately, and debounce cloud sync >= 1.5s if verified
  useEffect(() => {
    if (!activeProject) return;
    setSaveStatus("Saving...");

    const localTimer = window.setTimeout(() => {
      const nextList = saveProjectToStorage(activeProject);
      setLocalProjects(nextList);
      if (!cloudUid) {
        setSaveStatus("Auto-saved locally");
      }
    }, 450);

    let cloudTimer: number | undefined;
    if (cloudUid) {
      const fp = projectSyncFingerprint(activeProject);
      if (fp === lastCloudFingerprintRef.current && knownCloudIdsRef.current.has(sanitizeFirestoreId(activeProject.id, "proj"))) {
        setSaveStatus("Cloud synced");
      } else {
        cloudTimer = window.setTimeout(() => {
          saveProjectToCloud(cloudUid, activeProject, knownCloudIdsRef.current)
            .then(() => {
              lastCloudFingerprintRef.current = fp;
              setSaveStatus("Cloud synced");
            })
            .catch(() => {
              setSaveStatus("Saved locally");
            });
        }, 1600);
      }
    }

    return () => {
      window.clearTimeout(localTimer);
      if (cloudTimer !== undefined) window.clearTimeout(cloudTimer);
    };
  }, [activeProject, cloudUid]);

  // Background music control during Play
  useEffect(() => {
    if (isPlaying && settings.musicEnabled && !settings.soundMuted) {
      audioEngine.startMusic();
    } else {
      audioEngine.stopMusic();
    }
    return () => audioEngine.stopMusic();
  }, [isPlaying, settings.musicEnabled, settings.soundMuted]);

  const updateSettings = (patch: Partial<EditorSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const persistTutorialProgress = useCallback(
    (nextIds: string[], nextStep: number) => {
      setCompletedTutorials(nextIds);
      saveTutorialProgress({ completedIds: nextIds, walkthroughStep: nextStep });
      if (cloudUid) {
        const unlockedIds = achievements.filter((a) => a.unlockedAt !== null).map((a) => a.id);
        void syncTutorialProgressToCloud(cloudUid, nextIds, nextStep, unlockedIds);
      }
    },
    [cloudUid, achievements],
  );

  const openProjectInEditor = (proj: SparkProject) => {
    setHistoryPast([]);
    setHistoryFuture([]);
    setIsPlaying(false);
    lastCloudFingerprintRef.current = projectSyncFingerprint(proj);
    setActiveProject(proj);
    setLocalProjects(saveProjectToStorage(proj));
    if (cloudUid) {
      void saveProjectToCloud(cloudUid, proj, knownCloudIdsRef.current);
    }
    logConsole("info", `Opened ${proj.dimension.toUpperCase()} project "${proj.title}".`);
    triggerAchievement("first_game");
    if (proj.dimension === "3d") triggerAchievement("dimension_hopper");
  };

  const handleUpdateProject = useCallback(
    (updater: (prev: SparkProject) => SparkProject, recordHistory = true) => {
      setActiveProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (recordHistory) {
          setHistoryPast((h) => [...h.slice(-29), prev]);
          setHistoryFuture([]);
        }
        return next;
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0 || !activeProject) return past;
      const previous = past[past.length - 1];
      setHistoryFuture((f) => [activeProject, ...f]);
      setActiveProject(previous);
      logConsole("info", "Undid last edit.");
      return past.slice(0, -1);
    });
  }, [activeProject, logConsole]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0 || !activeProject) return future;
      const next = future[0];
      setHistoryPast((p) => [...p, activeProject]);
      setActiveProject(next);
      logConsole("info", "Redid edit.");
      return future.slice(1);
    });
  }, [activeProject, logConsole]);

  const handleAddFromPalette = (paletteId: string, x?: number, y?: number, z?: number) => {
    if (!activeProject) return;
    const item = ASSET_PALETTE.find((p) => p.id === paletteId);
    if (!item) return;
    const obj = createObjectFromPalette(item, activeProject.dimension, x, y, z);
    handleUpdateProject((proj) => ({
      ...proj,
      scenes: proj.scenes.map((sc) =>
        sc.id === proj.activeSceneId ? { ...sc, objects: [...sc.objects, obj] } : sc,
      ),
    }));
    logConsole("info", `Added ${obj.name} to scene.`);
  };

  const handleAiCreateGame = async (idea: string, dimension: GameDimension) => {
    const generated = await aiMakeGame(idea, dimension);
    openProjectInEditor(generated);
    showToast(`AI built "${generated.title}"!`);
    logConsole("tip", `AI built "${generated.title}".`);
  };

  const handleAiGenerateLevel = async (prompt: string) => {
    if (!activeProject) return;
    const newScene = await aiGenerateLevel(prompt, activeProject.dimension);
    handleUpdateProject((proj) => ({
      ...proj,
      activeSceneId: newScene.id,
      scenes: [...proj.scenes, newScene],
    }));
    showToast(`Added AI level "${newScene.name}"`);
    logConsole("info", `Added AI level "${newScene.name}".`);
  };

  const handleAiWriteStory = async (theme: string) => {
    if (!activeProject) return;
    const res = await aiWriteStory(theme);
    handleUpdateProject((proj) => ({
      ...proj,
      description: res.description || proj.description,
      scenes: proj.scenes.map((sc) =>
        sc.id === proj.activeSceneId
          ? {
              ...sc,
              dialogues: [
                ...sc.dialogues,
                ...res.dialogues.map((d) => ({ id: uid("dlg"), ...d })),
              ],
            }
          : sc,
      ),
    }));
    showToast("Added AI story dialogues!");
    logConsole("info", "Added AI story dialogues.");
  };

  const handleTogglePlay = () => {
    setIsPlaying((p) => {
      const next = !p;
      if (next) {
        (document.activeElement as HTMLElement | null)?.blur?.();
        triggerAchievement("playtester");
        logConsole("info", "Play mode started.");
      } else {
        logConsole("info", "Stopped Play mode.");
      }
      return next;
    });
  };

  const handleDownloadGame = (proj: SparkProject) => {
    const filename = downloadPlayableHtmlGame(proj);
    triggerAchievement("shipped_it");
    showToast(`Downloaded ${filename}`);
    logConsole("info", `Downloaded playable HTML "${filename}".`);
  };

  const handleRenameProject = async (id: string, nextTitle: string) => {
    const cleanTitle = nextTitle.trim().slice(0, 120) || "Untitled Game";
    setLocalProjects(renameProjectInStorage(id, cleanTitle));
    if (cloudUid) {
      const target = cloudProjects.find((p) => p.id === id);
      if (target) {
        await renameCloudProject(cloudUid, target, cleanTitle);
      }
    }
    showToast(`Renamed to "${cleanTitle}"`);
  };

  const handleDuplicateProject = async (source: SparkProject) => {
    if (cloudUid) {
      const copied = await duplicateCloudProject(cloudUid, source);
      setLocalProjects(saveProjectToStorage(copied));
      showToast(`Duplicated "${source.title}"`);
    } else {
      const { list, duplicated } = duplicateProjectInStorage(source.id);
      setLocalProjects(list);
      if (duplicated) showToast(`Duplicated "${source.title}"`);
    }
  };

  const handleDeleteProject = async (id: string) => {
    setLocalProjects(deleteProjectFromStorage(id));
    if (cloudUid) {
      await deleteCloudProject(id);
    }
    showToast("Project deleted.");
  };

  const handleSyncLocalToCloud = async () => {
    if (!cloudUid) return;
    const uploaded = await uploadLocalProjectsToCloud(cloudUid, localProjects, knownCloudIdsRef.current);
    showToast(
      uploaded > 0
        ? `Uploaded ${uploaded} local ${uploaded === 1 ? "project" : "projects"} to your cloud account!`
        : "All local projects are already synced.",
    );
  };

  const handleManualSave = async () => {
    if (!activeProject) return;
    setLocalProjects(saveProjectToStorage(activeProject));
    if (cloudUid) {
      await saveProjectToCloud(cloudUid, activeProject, knownCloudIdsRef.current);
      lastCloudFingerprintRef.current = projectSyncFingerprint(activeProject);
      setSaveStatus("Cloud synced");
      showToast("Saved to cloud & browser storage.");
      logConsole("info", `Saved "${activeProject.title}" to cloud & browser storage.`);
    } else {
      setSaveStatus("Saved locally");
      showToast("Project saved in browser storage.");
      logConsole("info", `Saved "${activeProject.title}" to browser storage.`);
    }
  };

  const displayName = userProfile?.displayName || authUser?.displayName || authUser?.email?.split("@")[0] || "Creator";

  return (
    <>
      {!activeProject ? (
        <HomeScreen
          projects={displayedProjects}
          settings={settings}
          aiAvailable={aiAvailable}
          user={authUser}
          profileName={displayName}
          cloudSynced={isCloudVerified}
          localUnsyncedCount={localUnsyncedCount}
          completedTutorialCount={completedTutorials.length}
          onNew2D={() => openProjectInEditor(createBlank2DProject())}
          onNew3D={() => openProjectInEditor(createBlank3DProject())}
          onOpenProject={openProjectInEditor}
          onRenameProject={handleRenameProject}
          onDuplicateProject={handleDuplicateProject}
          onDownloadProject={handleDownloadGame}
          onDeleteProject={handleDeleteProject}
          onSyncLocalToCloud={handleSyncLocalToCloud}
          onSelectTemplate={(tplId) => {
            const found = GAME_TEMPLATES.find((t) => t.id === tplId);
            if (found) openProjectInEditor(found.create());
          }}
          onDownloadTemplate={(tplId) => {
            const found = GAME_TEMPLATES.find((t) => t.id === tplId);
            if (found) handleDownloadGame(found.create());
          }}
          onOpenTemplatesModal={() => setModal("templates")}
          onImportJson={(proj) => {
            const imported = { ...proj, id: uid("proj"), updatedAt: Date.now() };
            openProjectInEditor(imported);
            showToast(`Imported "${imported.title}"`);
          }}
          onAiCreateGame={handleAiCreateGame}
          onStartTutorial={() => {
            setActiveTutorialLesson("first_2d");
            openProjectInEditor(GAME_TEMPLATES[0].create());
            setTutorialStep(0);
          }}
          onOpenAuth={() => setModal("auth")}
          onOpenProfile={() => setModal("profile")}
          onOpenSettings={() => setModal("settings")}
          onOpenHelp={() => setModal("help")}
          onToggleTheme={() => updateSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
        />
      ) : (
        <EditorWorkspace
          project={activeProject}
          settings={settings}
          aiAvailable={aiAvailable}
          isPlaying={isPlaying}
          canUndo={historyPast.length > 0}
          canRedo={historyFuture.length > 0}
          tutorialStep={tutorialStep}
          saveStatus={saveStatus}
          consoleLogs={consoleLogs}
          onClearConsole={() => setConsoleLogs([])}
          onLogConsole={logConsole}
          onBackHome={() => {
            setIsPlaying(false);
            setActiveProject(null);
            setTutorialStep(null);
          }}
          onNew2D={() => openProjectInEditor(createBlank2DProject())}
          onNew3D={() => openProjectInEditor(createBlank3DProject())}
          onTogglePlay={handleTogglePlay}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onManualSave={() => void handleManualSave()}
          onUpdateProject={handleUpdateProject}
          onUpdateSettings={updateSettings}
          onAddFromPalette={handleAddFromPalette}
          onAiGenerateLevel={handleAiGenerateLevel}
          onAiWriteStory={handleAiWriteStory}
          onDownloadGame={() => handleDownloadGame(activeProject)}
          onOpenExport={() => setModal("export")}
          onOpenProfile={() => setModal("profile")}
          onOpenSoundMaker={() => setModal("sound")}
          onOpenSettings={() => setModal("settings")}
          onOpenHelp={() => setModal("help")}
          onOpenShortcuts={() => setModal("shortcuts")}
          onOpenAiHelper={() => setModal("ai-helper")}
          onToggleTheme={() => updateSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
          onAutoLowerQuality={(nextQ) => showToast(`Lowered 3D quality to ${nextQ.toUpperCase()} for smoother FPS`)}
          onSetTutorialStep={(step) => {
            setTutorialStep(step);
            if (step !== null) {
              persistTutorialProgress(completedTutorials, step);
            }
          }}
          onCompleteWalkthrough={() => {
            const lessonId =
              activeTutorialLesson || (activeProject.dimension === "3d" ? "first_3d" : "first_2d");
            const nextIds = markTutorialCompleted(completedTutorials, lessonId);
            persistTutorialProgress(nextIds, 5);
            showToast("Tutorial lesson completed!");
          }}
          profileName={displayName}
          isCloudSignedIn={isCloudVerified}
        />
      )}

      {/* Modals */}
      {modal === "auth" && (
        <AuthModal
          onClose={() => setModal(null)}
          onSignedIn={(msg) => showToast(msg)}
        />
      )}

      {modal === "profile" && (
        <ProfileModal
          user={authUser}
          displayName={displayName}
          cloudProjectCount={cloudProjects.length}
          localProjectCount={localProjects.length}
          completedTutorialIds={completedTutorials}
          achievements={achievements}
          onClose={() => setModal(null)}
          onOpenSignIn={() => setModal("auth")}
          onSignOut={async () => {
            await signOutUser();
            showToast("Signed out. Guest local mode active.");
          }}
          onUpdateDisplayName={async (nextName) => {
            if (!cloudUid) return;
            const saved = await updateProfileDisplayName(cloudUid, nextName);
            setUserProfile((prev) => (prev ? { ...prev, displayName: saved } : prev));
            showToast("Display name updated!");
          }}
          onRefreshUser={(refreshed) => {
            setAuthUser(refreshed ? ({ ...refreshed } as User) : null);
          }}
          onToggleTutorial={(tutId) => {
            const nextIds = toggleTutorialCompletion(completedTutorials, tutId);
            persistTutorialProgress(nextIds, tutorialStep ?? loadTutorialProgress().walkthroughStep);
          }}
          onStartTutorialLesson={(dim, tutId) => {
            setActiveTutorialLesson(tutId);
            const tpl =
              dim === "3d"
                ? GAME_TEMPLATES.find((t) => t.dimension === "3d") ?? GAME_TEMPLATES[0]
                : GAME_TEMPLATES[0];
            openProjectInEditor(tpl.create());
            setTutorialStep(0);
          }}
        />
      )}

      {modal === "templates" && (
        <TemplateGalleryModal
          onClose={() => setModal(null)}
          onSelect={(tplId) => {
            const found = GAME_TEMPLATES.find((t) => t.id === tplId);
            if (found) openProjectInEditor(found.create());
            setModal(null);
          }}
          onDownloadTemplate={(tplId) => {
            const found = GAME_TEMPLATES.find((t) => t.id === tplId);
            if (found) handleDownloadGame(found.create());
          }}
        />
      )}

      {modal === "export" && activeProject && (
        <ExportShareModal
          project={activeProject}
          onClose={() => setModal(null)}
          onExported={() => {
            triggerAchievement("shipped_it");
            logConsole("info", `Exported "${activeProject.title}".`);
          }}
        />
      )}

      {modal === "sound" && activeProject && (
        <SoundMakerModal
          project={activeProject}
          settings={settings}
          onUpdateSound={(id: SoundPresetId, cfg: CustomSoundConfig) =>
            handleUpdateProject((p) => ({
              ...p,
              soundOverrides: { ...p.soundOverrides, [id]: cfg },
            }))
          }
          onToggleMusic={() => updateSettings({ musicEnabled: !settings.musicEnabled })}
          onClose={() => setModal(null)}
        />
      )}

      {modal === "settings" && (
        <SettingsModal
          settings={settings}
          achievements={achievements}
          aiAvailable={aiAvailable}
          onUpdateSettings={updateSettings}
          onClose={() => setModal(null)}
        />
      )}

      {modal === "help" && <HelpModal onClose={() => setModal(null)} />}

      {modal === "shortcuts" && <ShortcutsModal onClose={() => setModal(null)} />}

      {modal === "ai-helper" && activeProject && (
        <AiHelperModal project={activeProject} onClose={() => setModal(null)} />
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 px-4 py-2.5 rounded-xl shadow-xl border border-slate-700 dark:border-slate-300 text-xs font-semibold flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SparkForgeApp />
    </ErrorBoundary>
  );
}
