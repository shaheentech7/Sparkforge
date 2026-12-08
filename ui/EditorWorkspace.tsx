import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Focus,
  Gamepad2,
  Grid,
  HelpCircle,
  Home,
  Keyboard,
  Layers,
  Magnet,
  Maximize2,
  Moon,
  Move,
  Paintbrush,
  Palette,
  PanelLeftOpen,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Search,
  Settings,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Timer,
  Trash2,
  Undo2,
  User as UserIcon,
  Volume2,
  Wand2,
} from "lucide-react";
import {
  BehaviorType,
  CameraMode,
  ConsoleEntry,
  EditorExperienceMode,
  EditorSettings,
  GameScene,
  GraphicsQuality,
  PostProcessingConfig,
  SceneObject,
  SparkProject,
  TileLayerId,
} from "../types/game";
import { ASSET_PALETTE, BEHAVIOR_PRESETS } from "../templates/presets";
import { applyLightingPresetToScene, computeTimeOfDayAtmosphere, resetSceneLighting } from "../graphics/terrain";
import { SceneViewport2D, ToolMode2D } from "../editor/SceneViewport2D";
import { SceneViewport3D, ToolMode3D } from "../editor/SceneViewport3D";
import { BottomDockTab, BottomLogicDock } from "./BottomLogicDock";

interface EditorWorkspaceProps {
  project: SparkProject;
  settings: EditorSettings;
  aiAvailable: boolean;
  isPlaying: boolean;
  canUndo: boolean;
  canRedo: boolean;
  tutorialStep: number | null;
  saveStatus: string;
  consoleLogs: ConsoleEntry[];
  onClearConsole: () => void;
  onLogConsole: (level: ConsoleEntry["level"], text: string) => void;
  onBackHome: () => void;
  onNew2D: () => void;
  onNew3D: () => void;
  onTogglePlay: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onManualSave: () => void;
  onUpdateProject: (updater: (prev: SparkProject) => SparkProject, recordHistory?: boolean) => void;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onAddFromPalette: (paletteId: string, x?: number, y?: number, z?: number) => void;
  onAiGenerateLevel: (prompt: string) => Promise<void>;
  onAiWriteStory: (theme: string) => Promise<void>;
  onDownloadGame: () => void;
  onOpenExport: () => void;
  onOpenProfile: () => void;
  onOpenSoundMaker: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onOpenShortcuts: () => void;
  onOpenAiHelper: () => void;
  onToggleTheme: () => void;
  onAutoLowerQuality?: (next: GraphicsQuality) => void;
  onSetTutorialStep: (step: number | null) => void;
  onCompleteWalkthrough?: () => void;
  profileName?: string;
  isCloudSignedIn?: boolean;
}

const COLOR_SWATCHES = [
  "#38bdf8", "#facc15", "#ef4444", "#10b981", "#f59e0b",
  "#a855f7", "#ec4899", "#334155", "#64748b", "#f8fafc",
];

const TUTORIAL_STEPS = [
  {
    title: "1. Drag or Click an Object",
    body: "Look at the Asset Browser at the bottom. Click or drag a Gold Coin, Patrol Slime, or Terrain Hills into the center scene!",
  },
  {
    title: "2. Move, Resize & Rotate",
    body: "Click any object in the scene or Hierarchy, then press W (Move), E (Rotate), or R (Scale) or drag its handles.",
  },
  {
    title: "3. Pick a One-Click Behavior",
    body: "In the Inspector panel on the right, try changing an object's Behavior (like Enemy Chase or Moving Platform).",
  },
  {
    title: "4. Check Your When / Then Rules",
    body: "Switch to the When / Then Logic tab at the bottom to edit rules like 'When player touches Coin -> Add 1 score'.",
  },
  {
    title: "5. Press Play!",
    body: "Click the green Play button in the top toolbar to test your game instantly with Arrow/WASD + Space!",
  },
];

const DEFAULT_POST_FX: PostProcessingConfig = {
  bloom: true,
  bloomStrength: 0.38,
  ao: false,
  colorGrading: true,
  vignette: true,
};

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  project,
  settings,
  aiAvailable,
  isPlaying,
  canUndo,
  canRedo,
  tutorialStep,
  saveStatus,
  consoleLogs,
  onClearConsole,
  onLogConsole,
  onBackHome,
  onNew2D,
  onNew3D,
  onTogglePlay,
  onUndo,
  onRedo,
  onManualSave,
  onUpdateProject,
  onUpdateSettings,
  onAddFromPalette,
  onAiGenerateLevel,
  onAiWriteStory,
  onDownloadGame,
  onOpenExport,
  onOpenProfile,
  onOpenSoundMaker,
  onOpenSettings,
  onOpenHelp,
  onOpenShortcuts,
  onOpenAiHelper,
  onToggleTheme,
  onAutoLowerQuality,
  onSetTutorialStep,
  onCompleteWalkthrough,
  profileName,
  isCloudSignedIn,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);
  const [frameAllTick, setFrameAllTick] = useState(0);
  const [leftTab, setLeftTab] = useState<"hierarchy" | "scenes">("hierarchy");
  const [rightTab, setRightTab] = useState<"object" | "game">("object");
  const [bottomTab, setBottomTab] = useState<BottomDockTab>("assets");
  const [hierarchySearch, setHierarchySearch] = useState("");
  const [tool2D, setTool2D] = useState<ToolMode2D>("move");
  const [tool3D, setTool3D] = useState<ToolMode3D>("translate");
  const [tileColor, setTileColor] = useState("#334155");
  const [tileErase, setTileErase] = useState(false);
  const [tileLayer, setTileLayer] = useState<TileLayerId>("ground");
  const [autoTile, setAutoTile] = useState(true);
  const [levelPrompt, setLevelPrompt] = useState("");
  const [levelLoading, setLevelLoading] = useState(false);
  const [jamClock, setJamClock] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"scene" | "hierarchy" | "inspector">("scene");
  const [openMenu, setOpenMenu] = useState<"file" | "edit" | "view" | "game" | "help" | null>(null);

  // Resizable & dockable panel state
  const [leftWidth, setLeftWidth] = useState(256);
  const [rightWidth, setRightWidth] = useState(292);
  const [bottomHeight, setBottomHeight] = useState(192);
  const [leftDocked, setLeftDocked] = useState(true);
  const [rightDocked, setRightDocked] = useState(true);
  const [bottomCollapsed, setBottomCollapsed] = useState(false);

  const menuBarRef = useRef<HTMLDivElement | null>(null);

  const scene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const selectedObject = scene.objects.find((o) => o.id === selectedId) ?? null;
  const showAi = aiAvailable && settings.aiEnabled;
  const editorMode: EditorExperienceMode = settings.editorMode ?? "beginner";
  const postFx: PostProcessingConfig = scene.postProcessing ?? DEFAULT_POST_FX;

  const resetLayout = () => {
    setLeftWidth(256);
    setRightWidth(292);
    setBottomHeight(192);
    setLeftDocked(true);
    setRightDocked(true);
    setBottomCollapsed(false);
    setOpenMenu(null);
  };

  // Close top menu dropdown when clicking outside
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [openMenu]);

  // Game Jam Countdown
  useEffect(() => {
    if (!settings.gameJamMode || !settings.gameJamEndsAt) {
      setJamClock(null);
      return;
    }
    const updateClock = () => {
      const rem = Math.max(0, Math.floor((settings.gameJamEndsAt! - Date.now()) / 1000));
      const m = Math.floor(rem / 60);
      const s = rem % 60;
      setJamClock(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`);
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, [settings.gameJamMode, settings.gameJamEndsAt]);

  // Drag-resize helper for pro-engine dividers
  const startResize = (axis: "left" | "right" | "bottom", startEvent: React.PointerEvent) => {
    startEvent.preventDefault();
    const startX = startEvent.clientX;
    const startY = startEvent.clientY;
    const initLeft = leftWidth;
    const initRight = rightWidth;
    const initBottom = bottomHeight;

    const onMove = (e: PointerEvent) => {
      if (axis === "left") {
        setLeftWidth(Math.max(200, Math.min(380, initLeft + (e.clientX - startX))));
      } else if (axis === "right") {
        setRightWidth(Math.max(240, Math.min(420, initRight - (e.clientX - startX))));
      } else if (axis === "bottom") {
        setBottomHeight(Math.max(120, Math.min(360, initBottom - (e.clientY - startY))));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const updateActiveScene = (updater: (sc: GameScene) => GameScene, recordHistory = true) => {
    onUpdateProject(
      (prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) => (sc.id === scene.id ? updater(sc) : sc)),
      }),
      recordHistory,
    );
  };

  const handleUpdateObject = (id: string, patch: Partial<SceneObject>, recordHistory = true) => {
    updateActiveScene(
      (sc) => ({
        ...sc,
        objects: sc.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
      }),
      recordHistory,
    );
  };

  const deleteObject = (id: string) => {
    const target = scene.objects.find((o) => o.id === id);
    updateActiveScene((sc) => ({
      ...sc,
      objects: sc.objects.filter((o) => o.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
    if (target) onLogConsole("info", `Deleted "${target.name}" from ${scene.name}.`);
  };

  const duplicateObject = (obj: SceneObject) => {
    const copy: SceneObject = {
      ...obj,
      id: `obj_${Math.random().toString(36).slice(2, 9)}`,
      name: `${obj.name} Copy`,
      x: obj.x + (project.dimension === "2d" ? 30 : 2),
    };
    updateActiveScene((sc) => ({ ...sc, objects: [...sc.objects, copy] }));
    setSelectedId(copy.id);
    onLogConsole("info", `Duplicated "${obj.name}".`);
  };

  // Comprehensive Editor Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isPlaying) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const key = e.key.toLowerCase();
      if (e.key === "?") {
        e.preventDefault();
        onOpenShortcuts();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "s") {
        e.preventDefault();
        onManualSave();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "y") {
        e.preventDefault();
        onRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && key === "d" && selectedObject) {
        e.preventDefault();
        duplicateObject(selectedObject);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteObject(selectedId);
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (key === "w") {
          setTool2D("move");
          setTool3D("translate");
        } else if (key === "e") {
          setTool2D("rotate");
          setTool3D("rotate");
        } else if (key === "r") {
          setTool2D("scale");
          setTool3D("scale");
        } else if (key === "b" && project.dimension === "2d") {
          setTool2D("tile");
        } else if (key === "f") {
          if (selectedId) setFocusTick((t) => t + 1);
          else if (project.dimension === "3d") setFrameAllTick((t) => t + 1);
        } else if (e.key === "Escape") {
          setOpenMenu(null);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPlaying, selectedId, selectedObject, project.dimension, onUndo, onRedo, onManualSave, onOpenShortcuts]);

  const handleToggleTile = (
    col: number,
    row: number,
    erase: boolean,
    color: string,
    layer: TileLayerId = tileLayer,
    recordHistory = false,
  ) => {
    if (col < 0 || row < 0 || col >= 20 || row >= 13) return;
    updateActiveScene((sc) => {
      const filtered = sc.tiles.filter((t) => !(t.col === col && t.row === row && (t.layer ?? "ground") === layer));
      if (erase) return { ...sc, tiles: filtered };
      return {
        ...sc,
        tiles: [...filtered, { col, row, color, solid: layer === "ground", layer }],
      };
    }, recordHistory);
  };

  const addBlankScene = () => {
    const newId = `scene_${Math.random().toString(36).slice(2, 8)}`;
    onUpdateProject((prev) => ({
      ...prev,
      activeSceneId: newId,
      scenes: [
        ...prev.scenes,
        {
          ...scene,
          id: newId,
          name: `Level ${prev.scenes.length + 1}`,
          objects: scene.objects
            .filter((o) => o.behavior === "player" || o.behavior === "goal")
            .map((o) => ({
              ...o,
              id: `obj_${Math.random().toString(36).slice(2, 8)}`,
            })),
          tiles: [],
          dialogues: [],
        },
      ],
    }));
    onLogConsole("info", `Created Level ${project.scenes.length + 1}.`);
  };

  const handleAiLevelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!levelPrompt.trim() || levelLoading) return;
    setLevelLoading(true);
    try {
      await onAiGenerateLevel(levelPrompt.trim());
      setLevelPrompt("");
    } finally {
      setLevelLoading(false);
    }
  };

  const paletteItems = ASSET_PALETTE.filter(
    (item) => item.dimension === "both" || item.dimension === project.dimension,
  );

  const visibleHierarchyObjects = scene.objects.filter((o) => {
    if (!hierarchySearch.trim()) return true;
    const q = hierarchySearch.trim().toLowerCase();
    return o.name.toLowerCase().includes(q) || o.kind.toLowerCase().includes(q);
  });

  const activeMaterial = selectedObject?.material ?? {
    metalness: 0.15,
    roughness: 0.48,
    emissive: "#000000",
    emissiveIntensity: 0,
    clearcoat: 0,
  };

  const menuBtnClass = (m: typeof openMenu) =>
    `px-2.5 py-1 rounded text-xs font-medium transition-colors ${
      openMenu === m
        ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
    }`;

  const menuItemClass =
    "w-full flex items-center justify-between gap-4 px-3 py-1.5 text-left text-xs hover:bg-amber-500/15 hover:text-amber-600 dark:hover:text-amber-400 rounded-md";

  return (
    <div className="h-screen flex flex-col bg-slate-100 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* 1. Pro-Engine Top Menu Bar */}
      <div
        ref={menuBarRef}
        className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E131D] px-3 py-1 flex items-center justify-between gap-3 shrink-0 z-30"
      >
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            title="Return to SparkForge Home"
            aria-label="Back to Home"
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-display font-bold text-amber-600 dark:text-amber-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">SparkForge</span>
          </button>

          {/* Menu Dropdown Triggers */}
          <div className="relative flex items-center gap-0.5 ml-1">
            {(["file", "edit", "view", "game", "help"] as const).map((m) => (
              <div key={m} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((cur) => (cur === m ? null : m))}
                  className={menuBtnClass(m)}
                >
                  {m[0].toUpperCase() + m.slice(1)}
                </button>
                {openMenu === m && (
                  <div className="absolute left-0 top-full mt-1 w-56 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-700 shadow-2xl p-1.5 z-50">
                    {m === "file" && (
                      <>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onNew2D(); }}>
                          <span>New 2D Game</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onNew3D(); }}>
                          <span>New 3D World</span>
                        </button>
                        <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onManualSave(); }}>
                          <span>Save Project</span>
                          <kbd className="text-[10px] text-slate-400">Ctrl+S</kbd>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onOpenExport(); }}>
                          <span>Export HTML / Share...</span>
                        </button>
                        <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onBackHome(); }}>
                          <span>Back to Home Screen</span>
                        </button>
                      </>
                    )}
                    {m === "edit" && (
                      <>
                        <button type="button" disabled={!canUndo} className={`${menuItemClass} disabled:opacity-40`} onClick={() => { setOpenMenu(null); onUndo(); }}>
                          <span>Undo</span>
                          <kbd className="text-[10px] text-slate-400">Ctrl+Z</kbd>
                        </button>
                        <button type="button" disabled={!canRedo} className={`${menuItemClass} disabled:opacity-40`} onClick={() => { setOpenMenu(null); onRedo(); }}>
                          <span>Redo</span>
                          <kbd className="text-[10px] text-slate-400">Ctrl+Y</kbd>
                        </button>
                        <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                        <button type="button" disabled={!selectedObject} className={`${menuItemClass} disabled:opacity-40`} onClick={() => { setOpenMenu(null); if (selectedObject) duplicateObject(selectedObject); }}>
                          <span>Duplicate Selected</span>
                          <kbd className="text-[10px] text-slate-400">Ctrl+D</kbd>
                        </button>
                        <button type="button" disabled={!selectedId} className={`${menuItemClass} disabled:opacity-40`} onClick={() => { setOpenMenu(null); setFocusTick((t) => t + 1); }}>
                          <span>Focus Selected</span>
                          <kbd className="text-[10px] text-slate-400">F</kbd>
                        </button>
                        <button type="button" disabled={!selectedId} className={`${menuItemClass} text-rose-500 disabled:opacity-40`} onClick={() => { setOpenMenu(null); if (selectedId) deleteObject(selectedId); }}>
                          <span>Delete Selected</span>
                          <kbd className="text-[10px] text-slate-400">Del</kbd>
                        </button>
                      </>
                    )}
                    {m === "view" && (
                      <>
                        <button
                          type="button"
                          className={menuItemClass}
                          onClick={() => {
                            setOpenMenu(null);
                            onUpdateSettings({ editorMode: editorMode === "beginner" ? "pro" : "beginner" });
                          }}
                        >
                          <span>Switch to {editorMode === "beginner" ? "Pro Mode" : "Beginner Mode"}</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); setLeftDocked((v) => !v); }}>
                          <span>{leftDocked ? "Hide Hierarchy Panel" : "Show Hierarchy Panel"}</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); setRightDocked((v) => !v); }}>
                          <span>{rightDocked ? "Hide Inspector Panel" : "Show Inspector Panel"}</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); setBottomCollapsed((v) => !v); }}>
                          <span>{bottomCollapsed ? "Expand Bottom Dock" : "Collapse Bottom Dock"}</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={resetLayout}>
                          <span>Reset Panel Layout</span>
                        </button>
                        <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onToggleTheme(); }}>
                          <span>Toggle {settings.theme === "dark" ? "Light" : "Dark"} Theme</span>
                        </button>
                      </>
                    )}
                    {m === "game" && (
                      <>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onTogglePlay(); }}>
                          <span>{isPlaying ? "Stop Game" : "Play Game"}</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onOpenSoundMaker(); }}>
                          <span>Open Sound Maker</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onOpenSettings(); }}>
                          <span>Engine & Accessibility Settings</span>
                        </button>
                      </>
                    )}
                    {m === "help" && (
                      <>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onOpenShortcuts(); }}>
                          <span>Keyboard Shortcuts</span>
                          <kbd className="text-[10px] text-slate-400">?</kbd>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onSetTutorialStep(tutorialStep === null ? 0 : null); }}>
                          <span>5-Minute Walkthrough</span>
                        </button>
                        <button type="button" className={menuItemClass} onClick={() => { setOpenMenu(null); onOpenHelp(); }}>
                          <span>How SparkForge Works</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Center Project Title + Save Status */}
        <div className="hidden md:flex items-center gap-2 min-w-0">
          <input
            type="text"
            value={project.title}
            onChange={(e) => onUpdateProject((p) => ({ ...p, title: e.target.value }), false)}
            aria-label="Game Title"
            title="Click to rename your game"
            className="font-display font-bold text-xs md:text-sm bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-amber-500 rounded px-2 py-0.5 min-w-[110px] max-w-[200px] truncate text-center focus:outline-none"
          />
          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {project.dimension.toUpperCase()} · {saveStatus}
          </span>
        </div>

        {/* Beginner Mode / Pro Mode Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Editor Mode"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 border border-slate-300/60 dark:border-slate-700"
          >
            <button
              type="button"
              data-testid="mode-beginner-btn"
              onClick={() => onUpdateSettings({ editorMode: "beginner" })}
              title="Beginner Mode: Clean layout with simple, friendly controls"
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                editorMode === "beginner"
                  ? "bg-white dark:bg-slate-950 text-amber-600 dark:text-amber-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Beginner Mode
            </button>
            <button
              type="button"
              data-testid="mode-pro-btn"
              onClick={() => onUpdateSettings({ editorMode: "pro" })}
              title="Pro Mode: Unlocks PBR materials, post-processing, lighting controls, tile layers, and JS hooks"
              className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                editorMode === "pro"
                  ? "bg-white dark:bg-slate-950 text-amber-600 dark:text-amber-400 shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Pro Mode
            </button>
          </div>
        </div>
      </div>

      {/* 2. Engine Action Toolbar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 overflow-x-auto">
        {/* Left Tools: Undo/Redo + Transform Tools + Snap/Focus */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo || isPlaying}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo || isPlaying}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5" />

          <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-[#161C29] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => { setTool2D("move"); setTool3D("translate"); }}
              title="Move Tool (W)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                (project.dimension === "2d" ? tool2D === "move" : tool3D === "translate")
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Move</span>
            </button>
            <button
              type="button"
              onClick={() => { setTool2D("rotate"); setTool3D("rotate"); }}
              title="Rotate Tool (E)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                (project.dimension === "2d" ? tool2D === "rotate" : tool3D === "rotate")
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Rotate</span>
            </button>
            <button
              type="button"
              onClick={() => { setTool2D("scale"); setTool3D("scale"); }}
              title="Scale Tool (R)"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                (project.dimension === "2d" ? tool2D === "scale" : tool3D === "scale")
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Scale</span>
            </button>
            {project.dimension === "2d" && (
              <button
                type="button"
                onClick={() => setTool2D("tile")}
                title="Tilemap Painter (B)"
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold ${
                  tool2D === "tile"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Tiles</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onUpdateSettings({ snapToGrid: !settings.snapToGrid })}
            title={settings.snapToGrid ? "Snap to Grid: On" : "Snap to Grid: Off"}
            aria-label="Toggle Grid Snap"
            className={`p-1.5 rounded-lg border text-xs ${
              settings.snapToGrid
                ? "bg-amber-500/15 border-amber-500/60 text-amber-500"
                : "border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Magnet className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setFocusTick((t) => t + 1)}
            disabled={!selectedId || isPlaying}
            title="Focus Camera on Selected Object (F)"
            aria-label="Focus Selected"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <Focus className="w-4 h-4" />
          </button>

          {project.dimension === "3d" && (
            <button
              type="button"
              onClick={() => setFrameAllTick((t) => t + 1)}
              disabled={isPlaying}
              title="Frame All 3D Objects in Scene (F)"
              aria-label="Frame All"
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
            >
              Frame All
            </button>
          )}
        </div>

        {/* Center Primary Transport: Play / Stop + Save + Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="play-stop-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePlay();
            }}
            title={isPlaying ? "Stop testing and return to Scene Editor" : "Play your game immediately"}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 shadow-sm ${
              isPlaying
                ? "bg-rose-500 text-white hover:bg-rose-400"
                : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            }`}
          >
            {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            {isPlaying ? "Stop" : "Play"}
          </button>

          <button
            type="button"
            onClick={onManualSave}
            title="Save project (Ctrl+S)"
            aria-label="Save project"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
          <button
            type="button"
            data-testid="download-game-btn"
            onClick={onDownloadGame}
            title="Download playable HTML game file immediately"
            aria-label="Download Game"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/10 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>
          <button
            type="button"
            data-testid="export-btn"
            onClick={onOpenExport}
            title="Export playable HTML file or shareable link"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {jamClock && (
            <div
              title="Game Jam Countdown Timer"
              className="hidden md:flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 text-amber-500 text-xs font-mono font-semibold tabular-nums"
            >
              <Timer className="w-3.5 h-3.5" />
              {jamClock}
            </div>
          )}

          {editorMode === "pro" && (
            <select
              value={settings.qualityPreset}
              onChange={(e) => onUpdateSettings({ qualityPreset: e.target.value as GraphicsQuality })}
              title="Graphics Quality Preset (Low runs faster on older laptops)"
              aria-label="Graphics Quality"
              className="hidden md:block px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              <option value="low">Quality: Low</option>
              <option value="medium">Quality: Medium</option>
              <option value="high">Quality: High</option>
              <option value="ultra">Quality: Ultra</option>
            </select>
          )}

          <button
            type="button"
            onClick={onOpenSoundMaker}
            title="Sound Maker (Web Audio Synth)"
            aria-label="Sound Maker"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Volume2 className="w-4 h-4" />
          </button>

          {showAi && (
            <button
              type="button"
              onClick={onOpenAiHelper}
              title="Ask AI Helper a question"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/50 text-amber-500 text-xs font-semibold"
            >
              <Bot className="w-3.5 h-3.5" />
              AI Helper
            </button>
          )}

          <button
            type="button"
            onClick={() => onSetTutorialStep(tutorialStep === null ? 0 : null)}
            title="5-Minute Interactive Walkthrough"
            aria-label="5-Minute Tutorial"
            className={`hidden md:inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold border ${
              tutorialStep !== null
                ? "bg-sky-500 text-slate-950 border-sky-500"
                : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Tutorial
          </button>

          <button
            type="button"
            onClick={onOpenShortcuts}
            title="Keyboard Shortcuts Cheat Sheet (?)"
            aria-label="Keyboard Shortcuts"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            title="Help Guide"
            aria-label="Help"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Engine & Accessibility Settings"
            aria-label="Settings"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="editor-profile-btn"
            onClick={onOpenProfile}
            title={isCloudSignedIn ? `Profile (${profileName || "Signed In"})` : "Creator Profile & Tutorial Progress"}
            aria-label="Profile"
            className={`p-1.5 rounded-lg border ${
              isCloudSignedIn
                ? "border-emerald-500/50 text-emerald-500 hover:bg-emerald-500/10"
                : "border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <UserIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title="Toggle Light / Dark Theme"
            aria-label="Toggle theme"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {settings.theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Narrow Screen Panel Switcher */}
      <div className="lg:hidden flex border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] px-3 py-1.5 gap-2">
        {(
          [
            ["scene", "Scene"],
            ["hierarchy", "Hierarchy"],
            ["inspector", "Inspector"],
          ] as const
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setMobilePanel(tabId)}
            className={`flex-1 py-1 rounded-lg text-xs font-semibold ${
              mobilePanel === tabId ? "bg-amber-500 text-slate-950" : "text-slate-500"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 3. Main Pro-Engine Resizable 3-Column Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Restore Left Hierarchy Strip when undocked */}
        {!leftDocked && (
          <div className="hidden lg:flex flex-col items-center py-2 px-1 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621]">
            <button
              type="button"
              onClick={() => setLeftDocked(true)}
              title="Dock Hierarchy Panel"
              aria-label="Show Hierarchy Panel"
              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Left Panel: Hierarchy & Levels */}
        {leftDocked && (
          <aside
            data-testid="hierarchy-panel"
            style={{ width: undefined }}
            className={`${
              mobilePanel === "hierarchy" ? "flex w-full" : "hidden lg:flex"
            } border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] flex-col shrink-0`}
          >
            <style>{`@media (min-width: 1024px) { [data-testid="hierarchy-panel"] { width: ${leftWidth}px; } }`}</style>

            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 p-1.5 gap-1">
              <div className="flex flex-1 gap-1">
                <button
                  type="button"
                  onClick={() => setLeftTab("hierarchy")}
                  title="View all objects in the current scene"
                  className={`flex-1 py-1 rounded-lg text-xs font-semibold ${
                    leftTab === "hierarchy"
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  Hierarchy ({scene.objects.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab("scenes")}
                  title="Manage multiple levels or generate new levels"
                  className={`flex-1 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                    leftTab === "scenes"
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Levels ({project.scenes.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLeftDocked(false)}
                title="Hide Hierarchy panel"
                aria-label="Hide Hierarchy panel"
                className="hidden lg:inline-flex p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {leftTab === "hierarchy" ? (
                <>
                  {editorMode === "pro" && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={hierarchySearch}
                        onChange={(e) => setHierarchySearch(e.target.value)}
                        placeholder="Filter hierarchy..."
                        aria-label="Filter hierarchy"
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  )}

                  {scene.objects.length === 0 ? (
                    <div className="py-8 px-3 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 space-y-1.5">
                      <p className="font-semibold text-slate-700 dark:text-slate-300">Scene is empty</p>
                      <p>Drag or click any object from the Asset Browser at the bottom to place it here.</p>
                    </div>
                  ) : visibleHierarchyObjects.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      No objects match &ldquo;{hierarchySearch}&rdquo;.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {visibleHierarchyObjects.map((o) => {
                        const isVisible = o.visible !== false;
                        return (
                          <div
                            key={o.id}
                            className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-colors ${
                              selectedId === o.id
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold"
                                : "hover:bg-slate-100 dark:hover:bg-slate-800/70"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleUpdateObject(o.id, { visible: !isVisible })}
                              title={isVisible ? "Hide object in Scene" : "Show object in Scene"}
                              aria-label={isVisible ? `Hide ${o.name}` : `Show ${o.name}`}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0"
                            >
                              {isVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-60" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedId(o.id)}
                              className={`flex-1 flex items-center justify-between gap-2 min-w-0 text-left ${
                                !isVisible ? "opacity-50 line-through" : ""
                              }`}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0 border border-black/15"
                                  style={{ backgroundColor: o.color }}
                                />
                                <span className="truncate">{o.name}</span>
                              </span>
                              <span className="text-[11px] text-slate-400 shrink-0">{o.kind}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteObject(o.id)}
                              title={`Delete ${o.name}`}
                              aria-label={`Delete ${o.name}`}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 text-slate-400 hover:text-rose-500 transition-opacity shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Scenes / Levels</span>
                    <button
                      type="button"
                      onClick={addBlankScene}
                      title="Create a new empty level"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Level
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {project.scenes.map((sc, idx) => (
                      <div
                        key={sc.id}
                        className={`flex items-center justify-between p-2 rounded-lg border text-xs ${
                          sc.id === scene.id
                            ? "bg-amber-500/10 border-amber-500/50 font-semibold"
                            : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateProject((p) => ({ ...p, activeSceneId: sc.id }), false)}
                          className="flex-1 text-left truncate"
                        >
                          {idx + 1}. {sc.name}
                        </button>
                        {project.scenes.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProject((p) => {
                                const remaining = p.scenes.filter((x) => x.id !== sc.id);
                                return {
                                  ...p,
                                  scenes: remaining,
                                  activeSceneId: remaining[0].id,
                                };
                              })
                            }
                            title={`Delete ${sc.name}`}
                            aria-label={`Delete ${sc.name}`}
                            className="p-1 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {showAi && (
                    <form
                      onSubmit={handleAiLevelSubmit}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#171E2C] border border-slate-200 dark:border-slate-700 space-y-2"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                        AI Level Maker
                      </div>
                      <input
                        type="text"
                        value={levelPrompt}
                        onChange={(e) => setLevelPrompt(e.target.value)}
                        placeholder="e.g. 'Lava bridge with 3 coins'"
                        className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={levelLoading || !levelPrompt.trim()}
                        className="w-full py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs disabled:opacity-50"
                      >
                        {levelLoading ? "Generating..." : "Generate New Level"}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Left Drag Resizer */}
        {leftDocked && (
          <div
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize Hierarchy panel"
            onPointerDown={(e) => startResize("left", e)}
            className="hidden lg:block w-1 cursor-col-resize hover:bg-amber-500/60 active:bg-amber-500 transition-colors shrink-0"
          />
        )}

        {/* Center Scene Workspace */}
        <main
          className={`${
            mobilePanel === "scene" ? "flex" : "hidden lg:flex"
          } flex-1 flex-col min-w-0 p-2.5 gap-2 overflow-hidden bg-slate-100 dark:bg-[#0B0E14]`}
        >
          {/* Scene Context Strip (Camera, Tile Brush Options, Touch Controls) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="px-2 py-1 rounded-md bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                Scene: {scene.name}
              </span>

              {project.dimension === "2d" && tool2D === "tile" && (
                <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#141A26] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                  <input
                    type="color"
                    value={tileColor}
                    onChange={(e) => { setTileColor(e.target.value); setTileErase(false); }}
                    title="Tile paint color"
                    aria-label="Tile color"
                    className="w-5 h-5 rounded cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setTileErase((v) => !v)}
                    title="Toggle Tile Eraser"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                      tileErase ? "bg-rose-500 text-white" : "bg-slate-100 dark:bg-slate-800"
                    }`}
                  >
                    <Eraser className="w-3 h-3" />
                    {tileErase ? "Erasing" : "Eraser"}
                  </button>
                  {editorMode === "pro" && (
                    <>
                      <select
                        value={tileLayer}
                        onChange={(e) => setTileLayer(e.target.value as TileLayerId)}
                        title="Select Tilemap Layer (only Ground tiles block the player)"
                        aria-label="Tile Layer"
                        className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="background">Layer: Background</option>
                        <option value="ground">Layer: Ground (Solid)</option>
                        <option value="foreground">Layer: Foreground</option>
                      </select>
                      <label className="inline-flex items-center gap-1 cursor-pointer" title="Smoothly round exposed tile corners">
                        <input
                          type="checkbox"
                          checked={autoTile}
                          onChange={(e) => setAutoTile(e.target.checked)}
                          className="accent-amber-500"
                        />
                        <span>Auto-Tile</span>
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={project.cameraMode}
                onChange={(e) => onUpdateProject((p) => ({ ...p, cameraMode: e.target.value as CameraMode }))}
                title="Choose how the camera follows the player"
                aria-label="Camera mode"
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800"
              >
                <option value="follow">Camera: Follow Player</option>
                <option value="fixed">Camera: Fixed</option>
                {project.dimension === "3d" && (
                  <>
                    <option value="third-person">Camera: Third-Person</option>
                    <option value="first-person">Camera: First-Person</option>
                  </>
                )}
              </select>

              <button
                type="button"
                onClick={() => onUpdateProject((p) => ({ ...p, mobileControls: !p.mobileControls }))}
                title="Enable on-screen touch joystick & buttons during Play"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                  project.mobileControls
                    ? "bg-sky-500/15 border-sky-500 text-sky-500 font-semibold"
                    : "bg-white dark:bg-[#141A26] border-slate-200 dark:border-slate-800 text-slate-500"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Touch Controls</span>
              </button>
            </div>
          </div>

          {/* Interactive 5-Minute Walkthrough Banner */}
          {tutorialStep !== null && (
            <div className="bg-sky-500/10 border border-sky-500/40 rounded-xl px-4 py-2 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-sky-500">
                  5-Minute Walkthrough ({tutorialStep + 1} / {TUTORIAL_STEPS.length})
                </div>
                <div className="text-sm font-semibold">{TUTORIAL_STEPS[tutorialStep].title}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{TUTORIAL_STEPS[tutorialStep].body}</p>
              </div>
              <div className="flex items-center gap-2">
                {tutorialStep > 0 && (
                  <button
                    type="button"
                    onClick={() => onSetTutorialStep(tutorialStep - 1)}
                    className="px-3 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    Back
                  </button>
                )}
                {tutorialStep < TUTORIAL_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => onSetTutorialStep(tutorialStep + 1)}
                    className="px-3 py-1 rounded-md bg-sky-500 text-slate-950 text-xs font-bold"
                  >
                    Next Step
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onCompleteWalkthrough?.();
                      onSetTutorialStep(null);
                      if (!isPlaying) onTogglePlay();
                    }}
                    className="px-3 py-1 rounded-md bg-emerald-500 text-slate-950 text-xs font-bold"
                  >
                    Play Now!
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Scene Canvas */}
          <div className="flex-1 min-h-0">
            {project.dimension === "2d" ? (
              <SceneViewport2D
                project={project}
                scene={scene}
                isPlaying={isPlaying}
                selectedId={selectedId}
                focusTick={focusTick}
                toolMode={tool2D}
                tileColor={tileColor}
                tileErase={tileErase}
                tileLayer={tileLayer}
                autoTile={autoTile}
                settings={settings}
                onSelectObject={setSelectedId}
                onUpdateObject={handleUpdateObject}
                onToggleTile={handleToggleTile}
                onDropPaletteItem={onAddFromPalette}
                onStopPlay={onTogglePlay}
              />
            ) : (
              <SceneViewport3D
                project={project}
                scene={scene}
                isPlaying={isPlaying}
                selectedId={selectedId}
                focusTick={focusTick}
                frameAllTick={frameAllTick}
                toolMode={tool3D}
                settings={settings}
                onSelectObject={setSelectedId}
                onUpdateObject={handleUpdateObject}
                onDropPaletteItem={onAddFromPalette}
                onAutoLowerQuality={(nextQ) => {
                  onUpdateSettings({ qualityPreset: nextQ });
                  onLogConsole("warn", `Frame rate dropped — lowered 3D quality to ${nextQ.toUpperCase()} for smoother speed.`);
                  onAutoLowerQuality?.(nextQ);
                }}
                onStopPlay={onTogglePlay}
              />
            )}
          </div>
        </main>

        {/* Right Drag Resizer */}
        {rightDocked && (
          <div
            role="separator"
            aria-orientation="vertical"
            title="Drag to resize Inspector panel"
            onPointerDown={(e) => startResize("right", e)}
            className="hidden lg:block w-1 cursor-col-resize hover:bg-amber-500/60 active:bg-amber-500 transition-colors shrink-0"
          />
        )}

        {/* Right Panel: Inspector & World/Graphics Settings */}
        {rightDocked && (
          <aside
            data-testid="inspector-panel"
            className={`${
              mobilePanel === "inspector" ? "flex w-full" : "hidden lg:flex"
            } border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] flex-col shrink-0`}
          >
            <style>{`@media (min-width: 1024px) { [data-testid="inspector-panel"] { width: ${rightWidth}px; } }`}</style>

            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 p-1.5 gap-1">
              <button
                type="button"
                onClick={() => setRightDocked(false)}
                title="Hide Inspector panel"
                aria-label="Hide Inspector panel"
                className="hidden lg:inline-flex p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="flex flex-1 gap-1">
                <button
                  type="button"
                  onClick={() => setRightTab("object")}
                  title="Inspect and edit the selected object"
                  className={`flex-1 py-1 rounded-lg text-xs font-semibold ${
                    rightTab === "object"
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  Inspector
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("game")}
                  title="Configure HUD, Day/Night lighting, fog, and graphics"
                  className={`flex-1 py-1 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 ${
                    rightTab === "game"
                      ? "bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  World & FX
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              {rightTab === "object" ? (
                selectedObject ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={selectedObject.name}
                        onChange={(e) => handleUpdateObject(selectedObject.id, { name: e.target.value })}
                        aria-label="Object Name"
                        className="font-display font-bold text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 flex-1 min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => duplicateObject(selectedObject)}
                        title="Duplicate object (Ctrl+D)"
                        aria-label="Duplicate object"
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteObject(selectedObject.id)}
                        title="Delete object (Del)"
                        aria-label="Delete object"
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* One-Click Behavior Preset */}
                    {selectedObject.kind !== "light" && (
                      <label className="block space-y-1">
                        <span className="font-semibold text-slate-500">One-Click Behavior</span>
                        <select
                          value={selectedObject.behavior}
                          onChange={(e) => {
                            const b = e.target.value as BehaviorType;
                            const kindMap: Record<BehaviorType, SceneObject["kind"]> = {
                              none: selectedObject.kind === "terrain" || selectedObject.kind === "water" ? selectedObject.kind : "prop",
                              player: "player",
                              enemy_patrol: "enemy",
                              enemy_chase: "enemy",
                              collectible: "coin",
                              platform: selectedObject.kind === "terrain" ? "terrain" : "platform",
                              obstacle: "obstacle",
                              goal: "goal",
                              mover: "mover",
                              shooter: "shooter",
                            };
                            handleUpdateObject(selectedObject.id, { behavior: b, kind: kindMap[b] });
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium"
                        >
                          {BEHAVIOR_PRESETS.map((bp) => (
                            <option key={bp.behavior} value={bp.behavior}>
                              {bp.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {/* Color Swatches */}
                    <div className="space-y-1.5">
                      <span className="font-semibold text-slate-500 flex items-center gap-1">
                        <Palette className="w-3.5 h-3.5" />
                        Color
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => handleUpdateObject(selectedObject.id, { color: c })}
                            aria-label={`Set color ${c}`}
                            className={`w-6 h-6 rounded-md border ${
                              selectedObject.color === c ? "ring-2 ring-amber-500 border-white" : "border-black/20"
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                        <input
                          type="color"
                          value={selectedObject.color}
                          onChange={(e) => handleUpdateObject(selectedObject.id, { color: e.target.value })}
                          aria-label="Custom color"
                          className="w-6 h-6 rounded cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* Position & Transform */}
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-slate-500">X</span>
                        <input
                          type="number"
                          value={selectedObject.x}
                          onChange={(e) => handleUpdateObject(selectedObject.id, { x: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Y</span>
                        <input
                          type="number"
                          value={selectedObject.y}
                          onChange={(e) => handleUpdateObject(selectedObject.id, { y: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </label>
                      {project.dimension === "3d" && (
                        <label className="space-y-1">
                          <span className="text-slate-500">Z</span>
                          <input
                            type="number"
                            value={selectedObject.z}
                            onChange={(e) => handleUpdateObject(selectedObject.id, { z: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                          />
                        </label>
                      )}
                      <label className="space-y-1">
                        <span className="text-slate-500">Rotation (°)</span>
                        <input
                          type="number"
                          value={selectedObject.rotation}
                          onChange={(e) => handleUpdateObject(selectedObject.id, { rotation: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Width</span>
                        <input
                          type="number"
                          step={project.dimension === "3d" ? 0.2 : 4}
                          value={selectedObject.width}
                          onChange={(e) =>
                            handleUpdateObject(selectedObject.id, { width: Math.max(0.4, Number(e.target.value)) })
                          }
                          className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Height</span>
                        <input
                          type="number"
                          step={project.dimension === "3d" ? 0.2 : 4}
                          value={selectedObject.height}
                          onChange={(e) =>
                            handleUpdateObject(selectedObject.id, { height: Math.max(0.2, Number(e.target.value)) })
                          }
                          className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        />
                      </label>
                      {project.dimension === "3d" && (
                        <label className="space-y-1">
                          <span className="text-slate-500">Depth</span>
                          <input
                            type="number"
                            step={0.2}
                            value={selectedObject.depth}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, { depth: Math.max(0.2, Number(e.target.value)) })
                            }
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                          />
                        </label>
                      )}
                    </div>

                    {/* Behavior Parameters */}
                    {selectedObject.kind !== "light" && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-slate-500">Speed</span>
                          <input
                            type="number"
                            value={selectedObject.speed}
                            onChange={(e) => handleUpdateObject(selectedObject.id, { speed: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-slate-500">Jump / Range</span>
                          <input
                            type="number"
                            value={
                              selectedObject.behavior === "player"
                                ? selectedObject.jumpForce
                                : selectedObject.patrolRange
                            }
                            onChange={(e) =>
                              handleUpdateObject(
                                selectedObject.id,
                                selectedObject.behavior === "player"
                                  ? { jumpForce: Number(e.target.value) }
                                  : { patrolRange: Number(e.target.value) },
                              )
                            }
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                          />
                        </label>
                        <label className="space-y-1 col-span-2">
                          <span className="text-slate-500">Animation Style</span>
                          <select
                            value={selectedObject.animStyle}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, {
                                animStyle: e.target.value as SceneObject["animStyle"],
                              })
                            }
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          >
                            <option value="none">None</option>
                            <option value="bob">Gentle Floating Bob</option>
                            <option value="spin">Continuous Spin</option>
                          </select>
                        </label>
                      </div>
                    )}

                    {/* Light Settings */}
                    {selectedObject.kind === "light" && (
                      <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                        <div className="font-semibold text-amber-500 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Light Source Settings
                        </div>
                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Intensity</span>
                            <span className="tabular-nums">{(selectedObject.light?.intensity ?? 3.5).toFixed(1)}</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={10}
                            step={0.5}
                            value={selectedObject.light?.intensity ?? 3.5}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, {
                                light: {
                                  lightType:
                                    selectedObject.shape === "light_spot"
                                      ? "spot"
                                      : selectedObject.shape === "light_sun"
                                        ? "directional"
                                        : "point",
                                  distance: selectedObject.light?.distance ?? 18,
                                  angle: selectedObject.light?.angle ?? 42,
                                  intensity: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>
                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Range</span>
                            <span className="tabular-nums">{selectedObject.light?.distance ?? 18}</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={40}
                            step={1}
                            value={selectedObject.light?.distance ?? 18}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, {
                                light: {
                                  lightType:
                                    selectedObject.shape === "light_spot"
                                      ? "spot"
                                      : selectedObject.shape === "light_sun"
                                        ? "directional"
                                        : "point",
                                  intensity: selectedObject.light?.intensity ?? 3.5,
                                  angle: selectedObject.light?.angle ?? 42,
                                  distance: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>
                        {selectedObject.shape === "light_spot" && (
                          <label className="block space-y-1">
                            <div className="flex justify-between">
                              <span className="text-slate-500">Spot Angle</span>
                              <span className="tabular-nums">{selectedObject.light?.angle ?? 42}°</span>
                            </div>
                            <input
                              type="range"
                              min={15}
                              max={75}
                              step={3}
                              value={selectedObject.light?.angle ?? 42}
                              onChange={(e) =>
                                handleUpdateObject(selectedObject.id, {
                                  light: {
                                    lightType: "spot",
                                    intensity: selectedObject.light?.intensity ?? 3.5,
                                    distance: selectedObject.light?.distance ?? 18,
                                    angle: Number(e.target.value),
                                  },
                                })
                              }
                              className="w-full accent-amber-500"
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {/* Pro Mode: PBR Material & Advanced Transform */}
                    {editorMode === "pro" && (
                      <div
                        data-testid="pro-material-panel"
                        className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
                      >
                        <div className="font-semibold text-amber-500 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5" />
                          Pro Material & Transform
                        </div>

                        {project.dimension === "3d" && (
                          <div className="grid grid-cols-3 gap-1.5">
                            <label className="space-y-1">
                              <span className="text-slate-500">Scale X</span>
                              <input
                                type="number"
                                step={0.1}
                                value={selectedObject.scaleX}
                                onChange={(e) =>
                                  handleUpdateObject(selectedObject.id, { scaleX: Math.max(0.1, Number(e.target.value)) })
                                }
                                className="w-full px-1.5 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-500">Scale Y</span>
                              <input
                                type="number"
                                step={0.1}
                                value={selectedObject.scaleY}
                                onChange={(e) =>
                                  handleUpdateObject(selectedObject.id, { scaleY: Math.max(0.1, Number(e.target.value)) })
                                }
                                className="w-full px-1.5 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-slate-500">Scale Z</span>
                              <input
                                type="number"
                                step={0.1}
                                value={selectedObject.scaleZ}
                                onChange={(e) =>
                                  handleUpdateObject(selectedObject.id, { scaleZ: Math.max(0.1, Number(e.target.value)) })
                                }
                                className="w-full px-1.5 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                              />
                            </label>
                          </div>
                        )}

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Metalness</span>
                            <span className="tabular-nums">{activeMaterial.metalness.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={activeMaterial.metalness}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, {
                                material: { ...activeMaterial, metalness: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Roughness</span>
                            <span className="tabular-nums">{activeMaterial.roughness.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0.04}
                            max={1}
                            step={0.04}
                            value={activeMaterial.roughness}
                            onChange={(e) =>
                              handleUpdateObject(selectedObject.id, {
                                material: { ...activeMaterial, roughness: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">Emissive Glow</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={activeMaterial.emissive || "#000000"}
                              onChange={(e) =>
                                handleUpdateObject(selectedObject.id, {
                                  material: { ...activeMaterial, emissive: e.target.value },
                                })
                              }
                              aria-label="Emissive color"
                              className="w-6 h-6 rounded cursor-pointer"
                            />
                            <input
                              type="number"
                              min={0}
                              max={3}
                              step={0.1}
                              value={activeMaterial.emissiveIntensity}
                              onChange={(e) =>
                                handleUpdateObject(selectedObject.id, {
                                  material: { ...activeMaterial, emissiveIntensity: Number(e.target.value) },
                                })
                              }
                              aria-label="Emissive intensity"
                              className="w-16 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                            />
                          </div>
                        </div>

                        {project.dimension === "3d" && (
                          <label className="flex items-center justify-between">
                            <span className="text-slate-500">Cast Shadow</span>
                            <input
                              type="checkbox"
                              checked={selectedObject.castShadow !== false}
                              onChange={(e) =>
                                handleUpdateObject(selectedObject.id, { castShadow: e.target.checked })
                              }
                              className="accent-amber-500"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-8 px-3 text-slate-500 space-y-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                    <Grid className="w-7 h-7 mx-auto opacity-50" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">No object selected</p>
                    <p>Select any object in the Hierarchy or Scene to inspect and edit its properties.</p>
                  </div>
                )
              ) : (
                /* World & Graphics Tab */
                <div className="space-y-4">
                  {project.dimension === "2d" && (
                    <label className="block space-y-1">
                      <span className="font-semibold text-slate-500">2D Physics Style</span>
                      <select
                        value={project.mode2d}
                        onChange={(e) =>
                          onUpdateProject((p) => ({ ...p, mode2d: e.target.value as SparkProject["mode2d"] }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="platformer">Platformer (Gravity & Jumping)</option>
                        <option value="topdown">Top-down Adventure (4-way)</option>
                        <option value="runner">Endless Runner (Auto-Sprint)</option>
                      </select>
                    </label>
                  )}

                  <div className="space-y-2">
                    <div className="font-semibold text-slate-500">HUD Display</div>
                    {(
                      [
                        ["showScore", "Show Score Counter"],
                        ["showHealth", "Show Health Hearts"],
                        ["showLives", "Show Lives"],
                        ["showTimer", "Show Countdown Timer"],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex items-center justify-between">
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={project.hud[key]}
                          onChange={(e) =>
                            onUpdateProject((p) => ({
                              ...p,
                              hud: { ...p.hud, [key]: e.target.checked },
                            }))
                          }
                          className="accent-amber-500"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-slate-500">Start Health</span>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={project.hud.startHealth}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            hud: { ...p.hud, startHealth: Math.max(1, Number(e.target.value)) },
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Timer (sec)</span>
                      <input
                        type="number"
                        min={10}
                        max={600}
                        value={project.hud.timerSeconds}
                        onChange={(e) =>
                          onUpdateProject((p) => ({
                            ...p,
                            hud: { ...p.hud, timerSeconds: Math.max(10, Number(e.target.value)) },
                          }))
                        }
                        className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-500">
                        {project.dimension === "3d" ? "Lighting" : "World Atmosphere"}
                      </span>
                      {project.dimension === "3d" && (
                        <button
                          type="button"
                          data-testid="reset-lighting-btn"
                          onClick={() => updateActiveScene((sc) => resetSceneLighting(sc, false))}
                          className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Reset lighting
                        </button>
                      )}
                    </div>

                    <label className="flex items-center justify-between">
                      <span>Background / Sky</span>
                      <input
                        type="color"
                        value={project.dimension === "3d" ? scene.skyColor : scene.backgroundColor}
                        onChange={(e) =>
                          updateActiveScene((sc) =>
                            project.dimension === "3d"
                              ? { ...sc, skyColor: e.target.value, fogColor: e.target.value }
                              : { ...sc, backgroundColor: e.target.value },
                          )
                        }
                        className="w-8 h-6 rounded cursor-pointer"
                      />
                    </label>

                    {project.dimension === "3d" && (
                      <div data-testid="lighting-panel" className="space-y-2.5">
                        <label className="block space-y-1">
                          <span className="text-slate-500">Lighting Preset</span>
                          <select
                            aria-label="Lighting Preset"
                            value={scene.lightingPreset}
                            onChange={(e) => {
                              const preset = e.target.value as GameScene["lightingPreset"];
                              updateActiveScene((sc) => applyLightingPresetToScene(sc, preset));
                            }}
                            className="w-full px-2 py-1.5 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                          >
                            <option value="daylight">Day</option>
                            <option value="sunset">Sunset</option>
                            <option value="moonlight">Night</option>
                            <option value="cloudy">Cloudy</option>
                            <option value="studio">Studio</option>
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Day / Night Time</span>
                            <span className="tabular-nums font-medium">
                              {Math.floor(scene.timeOfDay ?? 13.5)}:00
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={24}
                            step={0.5}
                            aria-label="Day Night Time"
                            value={scene.timeOfDay ?? 13.5}
                            onChange={(e) => {
                              const tod = Number(e.target.value);
                              const atm = computeTimeOfDayAtmosphere(tod);
                              const nextPreset: GameScene["lightingPreset"] = atm.isNight
                                ? "moonlight"
                                : (tod >= 16 && tod <= 19.2) || (tod >= 5.2 && tod <= 7.5)
                                  ? "sunset"
                                  : "daylight";
                              updateActiveScene(
                                (sc) => ({
                                  ...sc,
                                  timeOfDay: tod,
                                  lightingPreset: nextPreset,
                                  skyColor: atm.isNight ? atm.skyTop : atm.skyHorizon,
                                  fogColor: atm.fogColor,
                                  sunIntensity: Number(atm.sunIntensity.toFixed(2)),
                                  ambientIntensity: Number(atm.hemiIntensity.toFixed(2)),
                                }),
                                false,
                              );
                            }}
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Sun Brightness</span>
                            <span className="tabular-nums font-medium">
                              {(scene.sunIntensity ?? 1.35).toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={2.2}
                            step={0.05}
                            aria-label="Sun Brightness"
                            value={scene.sunIntensity ?? 1.35}
                            onChange={(e) =>
                              updateActiveScene((sc) => ({ ...sc, sunIntensity: Number(e.target.value) }), false)
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Sky Brightness</span>
                            <span className="tabular-nums font-medium">
                              {(scene.skyBrightness ?? 1.0).toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.4}
                            max={1.5}
                            step={0.05}
                            aria-label="Sky Brightness"
                            value={scene.skyBrightness ?? 1.0}
                            onChange={(e) =>
                              updateActiveScene((sc) => ({ ...sc, skyBrightness: Number(e.target.value) }), false)
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Exposure</span>
                            <span className="tabular-nums font-medium">
                              {(scene.exposure ?? 0.88).toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.4}
                            max={1.4}
                            step={0.02}
                            aria-label="Exposure"
                            value={scene.exposure ?? 0.88}
                            onChange={(e) =>
                              updateActiveScene((sc) => ({ ...sc, exposure: Number(e.target.value) }), false)
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="flex items-center justify-between">
                          <span>Horizon Fog</span>
                          <input
                            type="checkbox"
                            checked={scene.fogEnabled}
                            onChange={(e) => updateActiveScene((sc) => ({ ...sc, fogEnabled: e.target.checked }))}
                            className="accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Fog Amount</span>
                            <span className="tabular-nums font-medium">
                              {((scene.fogEnabled ? scene.fogDensity : 0) ?? 0).toFixed(3)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.002}
                            max={0.04}
                            step={0.002}
                            aria-label="Fog Amount"
                            value={scene.fogDensity ?? 0.012}
                            onChange={(e) =>
                              updateActiveScene(
                                (sc) => ({ ...sc, fogEnabled: true, fogDensity: Number(e.target.value) }),
                                false,
                              )
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-500">Shadow Softness</span>
                            <span className="tabular-nums font-medium">
                              {(scene.shadowSoftness ?? 2.5).toFixed(1)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={6}
                            step={0.5}
                            aria-label="Shadow Softness"
                            value={scene.shadowSoftness ?? 2.5}
                            onChange={(e) =>
                              updateActiveScene((sc) => ({ ...sc, shadowSoftness: Number(e.target.value) }), false)
                            }
                            className="w-full accent-amber-500"
                          />
                        </label>
                      </div>
                    )}

                    <label className="flex items-center justify-between">
                      <span>Camera Shake on Hit</span>
                      <input
                        type="checkbox"
                        checked={project.cameraShake}
                        onChange={(e) => onUpdateProject((p) => ({ ...p, cameraShake: e.target.checked }))}
                        className="accent-amber-500"
                      />
                    </label>
                  </div>

                  {/* Pro Mode Graphics & Post-Processing Controls */}
                  {editorMode === "pro" && (
                    <div
                      data-testid="pro-graphics-panel"
                      className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800"
                    >
                      <div className="font-semibold text-amber-500 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Pro Graphics & Post-FX
                      </div>

                      {project.dimension === "3d" ? (
                        <>
                          <div className="space-y-1.5">
                            <div className="text-slate-500 font-semibold">3D Post-Processing</div>
                            {(
                              [
                                ["bloom", "HDR Bloom Glow"],
                                ["ao", "Ambient Occlusion Boost"],
                                ["colorGrading", "Filmic Color Grading"],
                                ["vignette", "Cinema Vignette"],
                              ] as const
                            ).map(([k, label]) => (
                              <label key={k} className="flex items-center justify-between">
                                <span>{label}</span>
                                <input
                                  type="checkbox"
                                  checked={postFx[k]}
                                  onChange={(e) =>
                                    updateActiveScene((sc) => ({
                                      ...sc,
                                      postProcessing: { ...postFx, [k]: e.target.checked },
                                    }))
                                  }
                                  className="accent-amber-500"
                                />
                              </label>
                            ))}
                            {postFx.bloom && (
                              <label className="block space-y-1 pt-1">
                                <div className="flex justify-between">
                                  <span className="text-slate-500">Bloom Strength</span>
                                  <span className="tabular-nums">{postFx.bloomStrength.toFixed(2)}</span>
                                </div>
                                <input
                                  type="range"
                                  min={0.05}
                                  max={1.2}
                                  step={0.05}
                                  value={postFx.bloomStrength}
                                  onChange={(e) =>
                                    updateActiveScene((sc) => ({
                                      ...sc,
                                      postProcessing: { ...postFx, bloomStrength: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-full accent-amber-500"
                                />
                              </label>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="text-slate-500 font-semibold">2D Render Pipeline</div>
                          <label className="flex items-center justify-between">
                            <span>Parallax Backgrounds</span>
                            <input
                              type="checkbox"
                              checked={scene.parallaxEnabled !== false}
                              onChange={(e) =>
                                updateActiveScene((sc) => ({ ...sc, parallaxEnabled: e.target.checked }))
                              }
                              className="accent-amber-500"
                            />
                          </label>
                          <label className="flex items-center justify-between">
                            <span>2D Glow & Lighting</span>
                            <input
                              type="checkbox"
                              checked={scene.lighting2DEnabled !== false}
                              onChange={(e) =>
                                updateActiveScene((sc) => ({ ...sc, lighting2DEnabled: e.target.checked }))
                              }
                              className="accent-amber-500"
                            />
                          </label>
                          <label className="flex items-center justify-between">
                            <span>Pixel-Perfect Crisp Sprites</span>
                            <input
                              type="checkbox"
                              checked={!!scene.pixelArt2D}
                              onChange={(e) =>
                                updateActiveScene((sc) => ({ ...sc, pixelArt2D: e.target.checked }))
                              }
                              className="accent-amber-500"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Restore Right Inspector Strip when undocked */}
        {!rightDocked && (
          <div className="hidden lg:flex flex-col items-center py-2 px-1 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621]">
            <button
              type="button"
              onClick={() => setRightDocked(true)}
              title="Dock Inspector Panel"
              aria-label="Show Inspector Panel"
              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <PanelRightOpen className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Drag Resizer */}
      {!bottomCollapsed && (
        <div
          role="separator"
          aria-orientation="horizontal"
          title="Drag to resize bottom dock"
          onPointerDown={(e) => startResize("bottom", e)}
          className="h-1 cursor-row-resize hover:bg-amber-500/60 active:bg-amber-500 transition-colors shrink-0"
        />
      )}

      {/* 4. Bottom Dock: Asset Browser, When/Then Logic, Story, Console, JS Script */}
      <BottomLogicDock
        scene={scene}
        paletteItems={paletteItems}
        editorMode={editorMode}
        isPlaying={isPlaying}
        aiAvailable={aiAvailable}
        aiEnabled={settings.aiEnabled}
        consoleLogs={consoleLogs}
        height={bottomHeight}
        collapsed={bottomCollapsed}
        activeTab={bottomTab}
        onTabChange={setBottomTab}
        onToggleCollapse={() => setBottomCollapsed((c) => !c)}
        onAddFromPalette={(id) => onAddFromPalette(id)}
        onClearConsole={onClearConsole}
        onUpdateRules={(rules) => updateActiveScene((sc) => ({ ...sc, rules }))}
        onUpdateDialogues={(dialogues) => updateActiveScene((sc) => ({ ...sc, dialogues }))}
        onUpdateScript={(customScript) => updateActiveScene((sc) => ({ ...sc, customScript }), false)}
        onAiWriteStory={onAiWriteStory}
      />
    </div>
  );
};
