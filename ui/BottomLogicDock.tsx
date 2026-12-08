import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  FolderOpen,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  Zap,
} from "lucide-react";
import {
  ConsoleEntry,
  DialogueNode,
  EditorExperienceMode,
  GameScene,
  ParticleStyle,
  SoundPresetId,
  ThenAction,
  WhenThenRule,
  WhenTrigger,
} from "../types/game";
import { PaletteItem, uid } from "../templates/presets";

export type BottomDockTab = "assets" | "rules" | "story" | "console" | "advanced";

interface BottomLogicDockProps {
  scene: GameScene;
  paletteItems: PaletteItem[];
  editorMode: EditorExperienceMode;
  isPlaying: boolean;
  aiAvailable: boolean;
  aiEnabled: boolean;
  consoleLogs: ConsoleEntry[];
  height?: number;
  collapsed?: boolean;
  activeTab?: BottomDockTab;
  onTabChange?: (tab: BottomDockTab) => void;
  onToggleCollapse?: () => void;
  onAddFromPalette: (paletteId: string) => void;
  onClearConsole: () => void;
  onUpdateRules: (rules: WhenThenRule[]) => void;
  onUpdateDialogues: (dialogues: DialogueNode[]) => void;
  onUpdateScript: (script: string) => void;
  onAiWriteStory: (theme: string) => Promise<void>;
}

const WHEN_OPTIONS: Array<{ value: WhenTrigger; label: string }> = [
  { value: "key_space", label: "Player presses Space" },
  { value: "key_e", label: "Player presses E" },
  { value: "touch_coin", label: "Player touches Coin" },
  { value: "touch_enemy", label: "Player touches Enemy" },
  { value: "touch_obstacle", label: "Player touches Obstacle" },
  { value: "touch_goal", label: "Player touches Goal" },
  { value: "health_zero", label: "Health reaches 0" },
  { value: "timer_zero", label: "Timer reaches 0" },
  { value: "score_target", label: "Score reaches target" },
  { value: "every_2s", label: "Every 2 seconds" },
];

const THEN_OPTIONS: Array<{ value: ThenAction; label: string }> = [
  { value: "jump", label: "Jump" },
  { value: "add_score_remove", label: "Add 1 score & remove Coin" },
  { value: "take_damage", label: "Lose 1 health" },
  { value: "heal", label: "Restore 1 health" },
  { value: "shoot", label: "Shoot projectile" },
  { value: "next_scene", label: "Go to next level / Win" },
  { value: "win_game", label: "Show Victory screen" },
  { value: "game_over", label: "Show Game Over" },
  { value: "show_dialogue", label: "Show dialogue box" },
  { value: "play_sound", label: "Play sound only" },
  { value: "spawn_particles", label: "Burst particles only" },
];

export const BottomLogicDock: React.FC<BottomLogicDockProps> = ({
  scene,
  paletteItems,
  editorMode,
  isPlaying,
  aiAvailable,
  aiEnabled,
  consoleLogs,
  height = 196,
  collapsed: controlledCollapsed,
  activeTab: controlledTab,
  onTabChange,
  onToggleCollapse,
  onAddFromPalette,
  onClearConsole,
  onUpdateRules,
  onUpdateDialogues,
  onUpdateScript,
  onAiWriteStory,
}) => {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const [internalTab, setInternalTab] = useState<BottomDockTab>("assets");
  const [assetQuery, setAssetQuery] = useState("");
  const [assetCategory, setAssetCategory] = useState<"all" | "characters" | "world" | "lights">("all");
  const [logFilter, setLogFilter] = useState<"all" | "info" | "warn" | "error">("all");
  const [storyTheme, setStoryTheme] = useState("");
  const [storyLoading, setStoryLoading] = useState(false);

  const collapsed = controlledCollapsed ?? internalCollapsed;
  const tab = controlledTab ?? internalTab;

  const setTab = (next: BottomDockTab) => {
    if (onTabChange) onTabChange(next);
    else setInternalTab(next);
    if (collapsed && onToggleCollapse) onToggleCollapse();
    else if (collapsed) setInternalCollapsed(false);
  };

  const toggleCollapse = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setInternalCollapsed((c) => !c);
  };

  const showAi = aiAvailable && aiEnabled;

  const filteredAssets = paletteItems.filter((item) => {
    const matchesCat = assetCategory === "all" || item.category === assetCategory;
    const q = assetQuery.trim().toLowerCase();
    const matchesQuery =
      !q || item.label.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  const filteredLogs = consoleLogs.filter((entry) => {
    if (logFilter === "all") return true;
    if (logFilter === "info") return entry.level === "info" || entry.level === "tip";
    return entry.level === logFilter;
  });

  const addRule = () => {
    const newRule: WhenThenRule = {
      id: uid("rule"),
      enabled: true,
      when: "key_e",
      then: "shoot",
      sound: "shoot",
      particles: "sparkles",
    };
    onUpdateRules([...scene.rules, newRule]);
  };

  const updateRule = (id: string, patch: Partial<WhenThenRule>) => {
    onUpdateRules(scene.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRule = (id: string) => {
    onUpdateRules(scene.rules.filter((r) => r.id !== id));
  };

  const addDialogue = () => {
    const d: DialogueNode = {
      id: uid("dlg"),
      speaker: "Guide",
      text: "Welcome! Collect the coins and reach the green flag.",
      trigger: "on_start",
    };
    onUpdateDialogues([...scene.dialogues, d]);
  };

  const handleStoryAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storyTheme.trim() || storyLoading) return;
    setStoryLoading(true);
    try {
      await onAiWriteStory(storyTheme.trim());
      setStoryTheme("");
    } finally {
      setStoryLoading(false);
    }
  };

  const tabClass = (t: BottomDockTab) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
      tab === t && !collapsed
        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
    }`;

  return (
    <section
      data-testid="bottom-dock"
      className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] flex flex-col shrink-0"
    >
      {/* Header Strip */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 gap-2 overflow-x-auto">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Browse characters, world props, and lights to drag into your scene"
            onClick={() => setTab("assets")}
            className={tabClass("assets")}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Asset Browser ({paletteItems.length})
          </button>
          <button
            type="button"
            title="Visual When / Then game rules (no coding required)"
            onClick={() => setTab("rules")}
            className={tabClass("rules")}
          >
            <Zap className="w-3.5 h-3.5" />
            When / Then Logic ({scene.rules.length})
          </button>
          <button
            type="button"
            title="Create opening cutscenes and character dialogue"
            onClick={() => setTab("story")}
            className={tabClass("story")}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Story ({scene.dialogues.length})
          </button>
          <button
            type="button"
            title="View build logs, runtime messages, and helpful tips"
            onClick={() => setTab("console")}
            className={tabClass("console")}
          >
            <Terminal className="w-3.5 h-3.5" />
            Console ({consoleLogs.length})
          </button>
          {editorMode === "pro" && (
            <button
              type="button"
              title="Pro Mode: Optional JavaScript frame hook"
              onClick={() => setTab("advanced")}
              className={tabClass("advanced")}
            >
              <Code2 className="w-3.5 h-3.5" />
              Script (JS)
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tab === "rules" && !collapsed && (
            <button
              type="button"
              data-testid="add-rule-btn"
              onClick={addRule}
              title="Add a new When / Then behavior rule"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Rule
            </button>
          )}
          {tab === "story" && !collapsed && (
            <button
              type="button"
              onClick={addDialogue}
              title="Add a new dialogue message"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Dialogue
            </button>
          )}
          {tab === "console" && !collapsed && consoleLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearConsole}
              title="Clear all console messages"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={toggleCollapse}
            title={collapsed ? "Expand bottom dock" : "Collapse bottom dock"}
            aria-label={collapsed ? "Expand bottom dock" : "Collapse bottom dock"}
            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Panel Body */}
      {!collapsed && (
        <div
          className="overflow-y-auto px-4 py-2.5"
          style={{ height: `${height}px` }}
        >
          {tab === "assets" && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      ["all", "All"],
                      ["characters", "Characters & Goals"],
                      ["world", "World & Terrain"],
                      ["lights", "Lights & FX"],
                    ] as const
                  ).map(([cat, label]) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setAssetCategory(cat)}
                      title={`Filter assets: ${label}`}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        assetCategory === cat
                          ? "bg-amber-500 text-slate-950 font-semibold"
                          : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-52">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={assetQuery}
                    onChange={(e) => setAssetQuery(e.target.value)}
                    placeholder="Search assets..."
                    aria-label="Search assets"
                    className="w-full pl-8 pr-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {filteredAssets.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching assets found. Try clearing your search filter or switching categories.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-6 xl:grid-cols-6 gap-2">
                  {filteredAssets.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      draggable={!isPlaying}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/sparkforge-asset", item.id);
                      }}
                      onClick={() => onAddFromPalette(item.id)}
                      disabled={isPlaying}
                      title={`${item.label} — ${item.description}. Click or drag into the scene.`}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#171E2C] border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-left transition-colors disabled:opacity-50 group flex items-center gap-2.5"
                    >
                      <span
                        className="w-6 h-6 rounded-md border border-black/15 shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{item.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.description}
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-slate-400 group-hover:text-amber-500 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "rules" && (
            <div className="space-y-2">
              {scene.rules.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No rules yet. Click &ldquo;Add Rule&rdquo; to tell your game what happens when keys are pressed or objects touch.
                </p>
              ) : (
                scene.rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#161C29] border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                      aria-label="Enable rule"
                      title="Turn this rule on or off"
                      className="rounded accent-amber-500"
                    />
                    <span className="font-semibold text-sky-600 dark:text-sky-400">WHEN</span>
                    <select
                      value={rule.when}
                      onChange={(e) => updateRule(rule.id, { when: e.target.value as WhenTrigger })}
                      aria-label="When condition"
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {WHEN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {rule.when === "score_target" && (
                      <input
                        type="number"
                        value={rule.targetValue ?? 5}
                        onChange={(e) => updateRule(rule.id, { targetValue: Number(e.target.value) || 1 })}
                        className="w-16 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                        aria-label="Target score"
                      />
                    )}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">THEN</span>
                    <select
                      value={rule.then}
                      onChange={(e) => updateRule(rule.id, { then: e.target.value as ThenAction })}
                      aria-label="Then action"
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {THEN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-400">Sound:</span>
                    <select
                      value={rule.sound}
                      onChange={(e) => updateRule(rule.id, { sound: e.target.value as SoundPresetId })}
                      aria-label="Sound effect"
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="none">None</option>
                      <option value="jump">Jump</option>
                      <option value="coin">Coin</option>
                      <option value="hit">Hit</option>
                      <option value="shoot">Shoot</option>
                      <option value="win">Win</option>
                      <option value="lose">Lose</option>
                    </select>
                    <span className="text-slate-400 inline-flex items-center gap-1" title="Particle burst effect">
                      <Sparkles className="w-3 h-3" />
                    </span>
                    <select
                      value={rule.particles}
                      onChange={(e) => updateRule(rule.id, { particles: e.target.value as ParticleStyle })}
                      aria-label="Particle effect"
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="none">No Particles</option>
                      <option value="sparkles">Sparkles</option>
                      <option value="smoke">Smoke</option>
                      <option value="explosion">Explosion</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeRule(rule.id)}
                      title="Delete this rule"
                      aria-label="Delete rule"
                      className="ml-auto p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "story" && (
            <div className="space-y-2.5">
              {showAi && (
                <form onSubmit={handleStoryAi} className="flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-amber-500 shrink-0" />
                  <input
                    type="text"
                    value={storyTheme}
                    onChange={(e) => setStoryTheme(e.target.value)}
                    placeholder="AI Story Writer: e.g. 'A lost astronaut searching for a glowing crystal'"
                    className="flex-1 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={storyLoading || !storyTheme.trim()}
                    title="Generate story dialogue with AI"
                    className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs disabled:opacity-50"
                  >
                    {storyLoading ? "Writing..." : "Write Story"}
                  </button>
                </form>
              )}
              {scene.dialogues.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No dialogues yet. Click &ldquo;Add Dialogue&rdquo; to create opening cutscenes or NPC messages.
                </p>
              ) : (
                scene.dialogues.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-slate-50 dark:bg-[#161C29] border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <input
                      type="text"
                      value={d.speaker}
                      onChange={(e) =>
                        onUpdateDialogues(scene.dialogues.map((x) => (x.id === d.id ? { ...x, speaker: e.target.value } : x)))
                      }
                      placeholder="Speaker"
                      className="w-28 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold"
                    />
                    <input
                      type="text"
                      value={d.text}
                      onChange={(e) =>
                        onUpdateDialogues(scene.dialogues.map((x) => (x.id === d.id ? { ...x, text: e.target.value } : x)))
                      }
                      placeholder="Dialogue text..."
                      className="flex-1 min-w-[200px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <select
                      value={d.trigger}
                      onChange={(e) =>
                        onUpdateDialogues(
                          scene.dialogues.map((x) =>
                            x.id === d.id ? { ...x, trigger: e.target.value as DialogueNode["trigger"] } : x,
                          ),
                        )
                      }
                      className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="on_start">When level starts</option>
                      <option value="on_interact">On Show Dialogue rule</option>
                      <option value="on_goal">At Goal</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onUpdateDialogues(scene.dialogues.filter((x) => x.id !== d.id))}
                      title="Delete dialogue"
                      aria-label="Delete dialogue"
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "console" && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                {(["all", "info", "warn", "error"] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLogFilter(lvl)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                      logFilter === lvl
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              {filteredLogs.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Console is clear. Runtime messages and helpful tips will appear here.
                </div>
              ) : (
                <div className="space-y-1 font-mono text-xs">
                  {filteredLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex items-start gap-2 px-2.5 py-1.5 rounded-md border ${
                        entry.level === "error"
                          ? "bg-rose-500/10 border-rose-500/30 text-rose-500"
                          : entry.level === "warn"
                            ? "bg-amber-500/10 border-amber-500/30 text-amber-500"
                            : "bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <span className="text-[11px] text-slate-400 shrink-0">{entry.time}</span>
                      <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 shrink-0">
                        {entry.level}
                      </span>
                      <span className="break-words">{entry.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "advanced" && editorMode === "pro" && (
            <div className="space-y-2 h-full flex flex-col">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Optional JavaScript hook that runs every frame during Play. Use{" "}
                <code className="text-amber-500">api.score</code>, <code className="text-amber-500">api.setScore(n)</code>,{" "}
                <code className="text-amber-500">api.player</code>, <code className="text-amber-500">api.win()</code>.
              </p>
              <textarea
                value={scene.customScript}
                onChange={(e) => onUpdateScript(e.target.value)}
                placeholder="// Optional: if (api.score >= 10) api.win();"
                className="flex-1 w-full font-mono text-xs p-2.5 rounded-lg bg-slate-950 text-emerald-300 border border-slate-800 resize-none focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};
