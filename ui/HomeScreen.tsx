import React, { useRef, useState } from "react";
import { User } from "firebase/auth";
import {
  Box,
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  FolderOpen,
  Gamepad2,
  HardDrive,
  HelpCircle,
  LayoutTemplate,
  LogIn,
  Moon,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User as UserIcon,
  Wand2,
  X,
} from "lucide-react";
import { EditorSettings, GameDimension, SparkProject } from "../types/game";
import { GAME_TEMPLATES } from "../templates/presets";
import { TUTORIAL_MODULES } from "../engine/tutorials";

interface HomeScreenProps {
  projects: SparkProject[];
  settings: EditorSettings;
  aiAvailable: boolean;
  user: User | null;
  profileName: string;
  cloudSynced: boolean;
  localUnsyncedCount: number;
  completedTutorialCount: number;
  onNew2D: () => void;
  onNew3D: () => void;
  onOpenProject: (project: SparkProject) => void;
  onRenameProject: (id: string, nextTitle: string) => Promise<void> | void;
  onDuplicateProject: (project: SparkProject) => Promise<void> | void;
  onDownloadProject: (project: SparkProject) => void;
  onDeleteProject: (id: string) => Promise<void> | void;
  onSyncLocalToCloud: () => Promise<void>;
  onSelectTemplate: (templateId: string) => void;
  onDownloadTemplate: (templateId: string) => void;
  onOpenTemplatesModal: () => void;
  onImportJson: (project: SparkProject) => void;
  onAiCreateGame: (idea: string, dimension: GameDimension) => Promise<void>;
  onStartTutorial: () => void;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onToggleTheme: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  projects,
  settings,
  aiAvailable,
  user,
  profileName,
  cloudSynced,
  localUnsyncedCount,
  completedTutorialCount,
  onNew2D,
  onNew3D,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDownloadProject,
  onDeleteProject,
  onSyncLocalToCloud,
  onSelectTemplate,
  onDownloadTemplate,
  onOpenTemplatesModal,
  onImportJson,
  onAiCreateGame,
  onStartTutorial,
  onOpenAuth,
  onOpenProfile,
  onOpenSettings,
  onOpenHelp,
  onToggleTheme,
}) => {
  const [aiIdea, setAiIdea] = useState("");
  const [aiDim, setAiDim] = useState<GameDimension>("2d");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [syncingLocal, setSyncingLocal] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const projectsSectionRef = useRef<HTMLElement | null>(null);

  const showAiTools = aiAvailable && settings.aiEnabled;

  const handleAiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiIdea.trim() || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      await onAiCreateGame(aiIdea.trim(), aiDim);
      setAiIdea("");
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : "Could not generate game.");
    } finally {
      setAiLoading(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "")) as SparkProject;
        if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
          onImportJson(parsed);
        } else {
          setAiError("That file is not a valid SparkForge project backup.");
        }
      } catch {
        setAiError("Could not read that JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const commitRename = async (projectId: string) => {
    if (renameDraft.trim()) {
      await onRenameProject(projectId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft("");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-slate-950 font-bold">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">SparkForge</span>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onOpenTemplatesModal}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Templates
            </button>
            <button
              type="button"
              onClick={() => projectsSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              My Projects
            </button>
            <button
              type="button"
              onClick={onStartTutorial}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              5-Min Tutorial
            </button>
            <button
              type="button"
              onClick={onOpenHelp}
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Help
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="home-profile-btn"
              onClick={onOpenProfile}
              title="Open Profile & Tutorial Progress"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={profileName}
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-sky-500" />
              )}
              <span className="hidden sm:inline max-w-[110px] truncate">
                {user ? profileName || "Profile" : "Profile"}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {completedTutorialCount}/{TUTORIAL_MODULES.length}
              </span>
            </button>

            {!user && (
              <button
                type="button"
                data-testid="home-signin-btn"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-amber-500" />
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title="Switch dark or light theme"
              aria-label="Switch dark or light theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {settings.theme === "dark" ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings & Accessibility"
              aria-label="Open settings"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onStartTutorial}
              className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Quick Tutorial
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-10">
        {/* Hero & 4 Primary Actions */}
        <section className="space-y-6">
          <div className="max-w-2xl">
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-slate-950 dark:text-white" style={{ textWrap: "balance" }}>
              Build 2D and 3D games right in your browser
            </h1>
            <p className="text-slate-600 dark:text-slate-400 mt-2 text-base">
              Drag objects into your scene, snap together plain-English When / Then rules, download playable games anytime, or sign in to sync across devices.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              data-testid="new-2d-btn"
              onClick={onNew2D}
              className="group text-left p-5 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 hover:border-sky-500 dark:hover:border-sky-400 transition-colors shadow-sm"
            >
              <div className="w-11 h-11 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center mb-3">
                <Gamepad2 className="w-6 h-6" />
              </div>
              <div className="font-display font-semibold text-lg text-slate-950 dark:text-white">New 2D Game</div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Platformers, top-down adventures, mazes, and shooters on HTML Canvas.
              </p>
            </button>

            <button
              type="button"
              data-testid="new-3d-btn"
              onClick={onNew3D}
              className="group text-left p-5 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 hover:border-amber-500 dark:hover:border-amber-400 transition-colors shadow-sm"
            >
              <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center mb-3">
                <Box className="w-6 h-6" />
              </div>
              <div className="font-display font-semibold text-lg text-slate-950 dark:text-white">New 3D Game</div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Explore 3D obstacle courses and worlds with lights, fog, and cameras.
              </p>
            </button>

            <button
              type="button"
              data-testid="open-templates-btn"
              onClick={onOpenTemplatesModal}
              className="group text-left p-5 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 hover:border-emerald-500 dark:hover:border-emerald-400 transition-colors shadow-sm"
            >
              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mb-3">
                <LayoutTemplate className="w-6 h-6" />
              </div>
              <div className="font-display font-semibold text-lg text-slate-950 dark:text-white">Start from Template</div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Pick from 8 ready-to-play 2D and 3D starter games or download them right away.
              </p>
            </button>

            <button
              type="button"
              onClick={() => projectsSectionRef.current?.scrollIntoView({ behavior: "smooth" })}
              className="group text-left p-5 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-400 transition-colors shadow-sm"
            >
              <div className="w-11 h-11 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center mb-3">
                <FolderOpen className="w-6 h-6" />
              </div>
              <div className="font-display font-semibold text-lg text-slate-950 dark:text-white">My Projects</div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {projects.length} {cloudSynced ? "synced in your cloud account." : "saved locally in your browser."}
              </p>
            </button>
          </div>
        </section>

        {/* Optional AI "Make a game from my idea" */}
        <section className="rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 p-5">
          {showAiTools ? (
            <form onSubmit={handleAiSubmit} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-amber-500" />
                  <h2 className="font-display font-semibold text-lg">Make a game from my idea</h2>
                </div>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setAiDim("2d")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      aiDim === "2d" ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-500"
                    }`}
                  >
                    2D Game
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiDim("3d")}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      aiDim === "3d" ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-500"
                    }`}
                  >
                    3D Game
                  </button>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={aiIdea}
                  onChange={(e) => setAiIdea(e.target.value)}
                  placeholder="Describe your game idea, e.g. 'A space robot jumping across asteroids to collect energy crystals'"
                  className="flex-1 px-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiIdea.trim()}
                  className="px-5 py-2.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {aiLoading ? "Building..." : "Generate Game"}
                </button>
              </div>
              {aiError && <p className="text-xs text-rose-500">{aiError}</p>}
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3" data-testid="ai-off-banner">
              <div>
                <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                  AI Assistant is off
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {!aiAvailable
                    ? "No Gemini API key is configured on the server. All 2D/3D editing, templates, logic blocks, sound maker, and HTML exports work 100% offline."
                    : "AI features are currently turned off in Settings. Turn them back on anytime."}
                </p>
              </div>
              {aiAvailable && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Open Settings
                </button>
              )}
            </div>
          )}
        </section>

        {/* Template Highlights */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold">Starter Templates</h2>
            <button
              type="button"
              onClick={onOpenTemplatesModal}
              className="text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline"
            >
              View all 8 templates
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {GAME_TEMPLATES.slice(0, 4).map((tpl) => (
              <div
                key={tpl.id}
                className="p-4 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 hover:border-amber-500 transition-colors flex flex-col justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onSelectTemplate(tpl.id)}
                  className="text-left flex-1"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <span>{tpl.dimension.toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tpl.genre}</span>
                  </div>
                  <div className="font-display font-semibold text-base mt-1 text-slate-950 dark:text-white">
                    {tpl.name}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">{tpl.description}</p>
                </button>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => onSelectTemplate(tpl.id)}
                    className="font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    Open Editor
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadTemplate(tpl.id)}
                    title={`Download ${tpl.name} game`}
                    aria-label={`Download ${tpl.name}`}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* My Projects */}
        <section ref={projectsSectionRef} className="space-y-4" data-testid="my-projects-section">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-xl font-semibold">My Projects</h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {cloudSynced ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-500" />
                    Synced to your account
                  </>
                ) : (
                  <>
                    <HardDrive className="w-3.5 h-3.5 text-sky-500" />
                    Guest mode · saved in this browser
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {cloudSynced && localUnsyncedCount > 0 && (
                <button
                  type="button"
                  disabled={syncingLocal}
                  onClick={async () => {
                    setSyncingLocal(true);
                    try {
                      await onSyncLocalToCloud();
                    } finally {
                      setSyncingLocal(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  {syncingLocal ? "Uploading..." : `Upload ${localUnsyncedCount} Local ${localUnsyncedCount === 1 ? "Game" : "Games"}`}
                </button>
              )}

              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-500/50 text-amber-600 dark:text-amber-400 text-xs font-semibold hover:bg-amber-500/10"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Sync Across Devices
                </button>
              )}

              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Backup (.json)
              </button>
              <button
                type="button"
                onClick={onNew2D}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" />
                New Project
              </button>
            </div>
          </div>

          {user && !user.emailVerified && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Signed in as <strong>{user.email}</strong>. Verify your email from Profile to enable cloud saving across devices — saving locally meanwhile.
              </span>
              <button
                type="button"
                onClick={onOpenProfile}
                className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-semibold"
              >
                Verify in Profile
              </button>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                You have no saved projects yet. Start a New 2D Game, New 3D Game, or pick a Template above!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => {
                const isRenaming = renamingId === p.id;
                return (
                  <div
                    key={p.id}
                    data-testid={`project-card-${p.id}`}
                    className="p-4 rounded-xl bg-white dark:bg-[#141A26] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitRename(p.id);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          maxLength={120}
                          aria-label={`New title for ${p.title}`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-amber-500 text-sm font-semibold focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save project name"
                          className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(null);
                            setRenameDraft("");
                          }}
                          aria-label="Cancel rename"
                          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenProject(p)}
                        className="text-left min-w-0"
                      >
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {p.dimension.toUpperCase()} · {p.scenes.length} {p.scenes.length === 1 ? "Scene" : "Scenes"}
                        </div>
                        <div className="font-display font-semibold text-base truncate text-slate-950 dark:text-white mt-0.5">
                          {p.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          Updated {new Date(p.updatedAt).toLocaleDateString()}
                        </div>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onOpenProject(p)}
                        className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                      >
                        Open Editor
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onDownloadProject(p)}
                          aria-label={`Download ${p.title}`}
                          title="Download playable HTML game"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-500 hover:bg-emerald-500/10 transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(p.id);
                            setRenameDraft(p.title);
                          }}
                          aria-label={`Rename ${p.title}`}
                          title="Rename project"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-sky-500 hover:bg-sky-500/10 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDuplicateProject(p)}
                          aria-label={`Duplicate ${p.title}`}
                          title="Duplicate project"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-amber-500 hover:bg-amber-500/10 transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteProject(p.id)}
                          aria-label={`Delete ${p.title}`}
                          title="Delete project"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>SparkForge · Browser 2D & 3D Game Maker</span>
          <button
            type="button"
            onClick={onOpenHelp}
            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Help & Shortcuts
          </button>
        </div>
      </footer>
    </div>
  );
};
