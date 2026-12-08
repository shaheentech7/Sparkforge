import React, { useEffect, useState } from "react";
import {
  Award,
  Bot,
  Check,
  Copy,
  Download,
  HelpCircle,
  Keyboard,
  Music,
  Send,
  Timer,
  Volume2,
  X,
} from "lucide-react";
import {
  Achievement,
  CustomSoundConfig,
  EditorSettings,
  SoundPresetId,
  SparkProject,
} from "../types/game";
import { GAME_TEMPLATES } from "../templates/presets";
import { DEFAULT_SOUND_PRESETS, audioEngine } from "../engine/audio";
import { downloadPlayableHtmlGame, encodeProjectShareHash, slugifyProjectTitle } from "../engine/exporter";
import { aiChatHelper } from "../ai/aiClient";

interface ModalWrapProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}

const ModalWrap: React.FC<ModalWrapProps> = ({ title, onClose, children, maxWidth = "max-w-2xl" }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label={title}
        className={`bg-white dark:bg-[#141A26] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-2xl w-full ${maxWidth} max-h-[88vh] flex flex-col shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const TemplateGalleryModal: React.FC<{
  onClose: () => void;
  onSelect: (templateId: string) => void;
  onDownloadTemplate?: (templateId: string) => void;
}> = ({ onClose, onSelect, onDownloadTemplate }) => {
  const [filter, setFilter] = useState<"all" | "2d" | "3d">("all");
  const filtered = GAME_TEMPLATES.filter((t) => filter === "all" || t.dimension === filter);

  return (
    <ModalWrap title="Choose a Game Template" onClose={onClose} maxWidth="max-w-4xl">
      <div className="flex items-center gap-2 mb-4">
        {(["all", "2d", "3d"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filter === f
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            {f === "all" ? "All Templates (8)" : `${f.toUpperCase()} Games`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((tpl) => (
          <div
            key={tpl.id}
            className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 hover:border-amber-500 transition-colors flex flex-col justify-between gap-3"
          >
            <button type="button" onClick={() => onSelect(tpl.id)} className="text-left flex-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tpl.dimension.toUpperCase()} · {tpl.genre}
              </div>
              <div className="font-display font-bold text-base mt-1">{tpl.name}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">{tpl.description}</p>
            </button>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => onSelect(tpl.id)}
                className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
              >
                Open in Editor &rarr;
              </button>
              {onDownloadTemplate && (
                <button
                  type="button"
                  onClick={() => onDownloadTemplate(tpl.id)}
                  title={`Download ${tpl.name} as playable HTML`}
                  aria-label={`Download ${tpl.name}`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-600 text-[11px] font-semibold hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  <Download className="w-3 h-3" />
                  Download
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </ModalWrap>
  );
};

export const ExportShareModal: React.FC<{
  project: SparkProject;
  onClose: () => void;
  onExported: () => void;
}> = ({ project, onClose, onExported }) => {
  const [copied, setCopied] = useState(false);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onExported();
  };

  const handleDownloadHtml = () => {
    downloadPlayableHtmlGame(project);
    onExported();
  };

  const handleDownloadJson = () => {
    const slug = slugifyProjectTitle(project.title || "sparkforge-project");
    downloadFile(`${slug}.sparkforge.json`, JSON.stringify(project, null, 2), "application/json");
  };

  const handleCopyShareLink = async () => {
    const hash = encodeProjectShareHash(project);
    const shareUrl = `${window.location.origin}${window.location.pathname}#project=${hash}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onExported();
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <ModalWrap title="Export & Share Game" onClose={onClose} maxWidth="max-w-lg">
      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold text-base">Playable HTML File (itch.io Ready)</div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Downloads a single self-contained <code className="font-mono">.html</code> file with graphics, controls, and synthesized audio that runs offline anywhere.
          </p>
          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400"
          >
            <Download className="w-4 h-4" />
            Download Playable HTML
          </button>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold text-base">Share Link</div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Copies a direct link containing your entire game so friends can open and play or remix it.
          </p>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 text-slate-950 font-semibold text-sm hover:bg-sky-400"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "Share Link Copied!" : "Copy Share Link"}
          </button>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold text-base">Project Backup (.json)</div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Save a backup file to your computer that you can re-import from the Home screen anytime.
          </p>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            Save Project Backup (.json)
          </button>
        </div>
      </div>
    </ModalWrap>
  );
};

export const SoundMakerModal: React.FC<{
  project: SparkProject;
  settings: EditorSettings;
  onUpdateSound: (id: SoundPresetId, cfg: CustomSoundConfig) => void;
  onToggleMusic: () => void;
  onClose: () => void;
}> = ({ project, settings, onUpdateSound, onToggleMusic, onClose }) => {
  const keys = Object.keys(DEFAULT_SOUND_PRESETS) as Array<Exclude<SoundPresetId, "none">>;
  const [activeId, setActiveId] = useState<Exclude<SoundPresetId, "none">>("jump");
  const current = project.soundOverrides[activeId] ?? DEFAULT_SOUND_PRESETS[activeId];

  const updateField = (patch: Partial<CustomSoundConfig>) => {
    onUpdateSound(activeId, { ...current, ...patch });
  };

  return (
    <ModalWrap title="Sound Maker (Web Audio Synth)" onClose={onClose} maxWidth="max-w-xl">
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <Music className="w-5 h-5 text-amber-500" />
            <div>
              <div className="text-sm font-semibold">Background Synth Music</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Gentle procedural chiptune loop during Play</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleMusic}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              settings.musicEnabled ? "bg-emerald-500 text-slate-950" : "bg-slate-200 dark:bg-slate-700"
            }`}
          >
            {settings.musicEnabled ? "Music On" : "Music Off"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {keys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setActiveId(k);
                audioEngine.playPreset(k, project.soundOverrides, 0);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border ${
                activeId === k
                  ? "bg-amber-500 text-slate-950 border-amber-500"
                  : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              {DEFAULT_SOUND_PRESETS[k].label}
            </button>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500">Wave Shape</span>
              <select
                value={current.wave}
                onChange={(e) => updateField({ wave: e.target.value as OscillatorType })}
                className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="sine">Sine (Soft)</option>
                <option value="triangle">Triangle (Warm)</option>
                <option value="square">Square (Retro 8-bit)</option>
                <option value="sawtooth">Sawtooth (Bold)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Duration (sec): {current.duration.toFixed(2)}</span>
              <input
                type="range"
                min={0.05}
                max={0.6}
                step={0.02}
                value={current.duration}
                onChange={(e) => updateField({ duration: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">Start Pitch: {current.startFreq} Hz</span>
              <input
                type="range"
                min={80}
                max={1200}
                step={20}
                value={current.startFreq}
                onChange={(e) => updateField({ startFreq: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500">End Pitch: {current.endFreq} Hz</span>
              <input
                type="range"
                min={60}
                max={1400}
                step={20}
                value={current.endFreq}
                onChange={(e) => updateField({ endFreq: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => audioEngine.playCustom(current)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400"
          >
            <Volume2 className="w-4 h-4" />
            Test Sound
          </button>
        </div>
      </div>
    </ModalWrap>
  );
};

export const SettingsModal: React.FC<{
  settings: EditorSettings;
  achievements: Achievement[];
  aiAvailable: boolean;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onClose: () => void;
}> = ({ settings, achievements, aiAvailable, onUpdateSettings, onClose }) => {
  const startJam = () => {
    if (settings.gameJamMode) {
      onUpdateSettings({ gameJamMode: false, gameJamEndsAt: null });
    } else {
      onUpdateSettings({
        gameJamMode: true,
        gameJamEndsAt: Date.now() + settings.gameJamMinutes * 60 * 1000,
      });
    }
  };

  return (
    <ModalWrap title="Settings, Accessibility & Achievements" onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>Theme Mode</span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
              className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold"
            >
              {settings.theme === "dark" ? "Dark" : "Light"}
            </button>
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>AI Assistant</span>
            <input
              type="checkbox"
              disabled={!aiAvailable}
              checked={aiAvailable && settings.aiEnabled}
              onChange={(e) => onUpdateSettings({ aiEnabled: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>Color-Blind-Safe Labels</span>
            <input
              type="checkbox"
              checked={settings.colorBlindSafe}
              onChange={(e) => onUpdateSettings({ colorBlindSafe: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>Snap Objects to Grid</span>
            <input
              type="checkbox"
              checked={settings.snapToGrid}
              onChange={(e) => onUpdateSettings({ snapToGrid: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>Text Size</span>
            <select
              value={settings.textScale}
              onChange={(e) => onUpdateSettings({ textScale: e.target.value as EditorSettings["textScale"] })}
              className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
            >
              <option value="normal">Normal</option>
              <option value="large">Large</option>
              <option value="xlarge">Extra Large</option>
            </select>
          </label>

          <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700">
            <span>Mute Audio</span>
            <input
              type="checkbox"
              checked={settings.soundMuted}
              onChange={(e) => onUpdateSettings({ soundMuted: e.target.checked })}
              className="w-4 h-4 accent-amber-500"
            />
          </label>
        </div>

        {/* Game Jam Mode */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Timer className="w-5 h-5 text-amber-500" />
            <div>
              <div className="font-semibold text-sm">Game Jam Mode</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Challenge yourself with a live countdown timer while building!
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={settings.gameJamMinutes}
              onChange={(e) => onUpdateSettings({ gameJamMinutes: Number(e.target.value) })}
              className="px-2 py-1.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs"
            >
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>60 min</option>
            </select>
            <button
              type="button"
              onClick={startJam}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
                settings.gameJamMode ? "bg-rose-500 text-white" : "bg-amber-500 text-slate-950"
              }`}
            >
              {settings.gameJamMode ? "Stop Jam Timer" : "Start Jam"}
            </button>
          </div>
        </div>

        {/* Achievements */}
        <div>
          <h3 className="font-display font-semibold text-sm mb-2 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-500" />
            Creator Achievements
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`p-3 rounded-xl border text-xs ${
                  a.unlockedAt
                    ? "bg-emerald-500/10 border-emerald-500/40"
                    : "bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-70"
                }`}
              >
                <div className="font-semibold flex items-center justify-between">
                  <span>{a.title}</span>
                  <span>{a.unlockedAt ? "Unlocked" : "Locked"}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{a.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalWrap>
  );
};

export const HelpModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <ModalWrap title="How SparkForge Works" onClose={onClose} maxWidth="max-w-2xl">
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-sky-400" />
            1. Drag & Drop Objects
          </div>
          <svg viewBox="0 0 180 70" className="w-full h-16 rounded bg-slate-900 border border-slate-700">
            <rect x="14" y="18" width="28" height="28" rx="6" fill="#38bdf8" />
            <path d="M52 32 L114 32" stroke="#f59e0b" strokeWidth="2" strokeDasharray="4 3" />
            <polygon points="114,27 124,32 114,37" fill="#f59e0b" />
            <rect x="132" y="16" width="32" height="32" rx="6" fill="#38bdf8" stroke="#f59e0b" strokeWidth="2" />
          </svg>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Drag any character, coin, platform, or 3D prop from the left panel onto the scene, or click it to add immediately.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold">2. Move, Rotate & Scale</div>
          <svg viewBox="0 0 180 70" className="w-full h-16 rounded bg-slate-900 border border-slate-700">
            <rect x="70" y="22" width="40" height="30" rx="4" fill="#6366f1" stroke="#f59e0b" strokeDasharray="3 2" />
            <circle cx="90" cy="10" r="5" fill="#f59e0b" />
            <rect x="108" y="50" width="8" height="8" fill="#38bdf8" />
          </svg>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Select an object to drag it, pull the blue corner handle to resize, or pull the amber top dot to rotate.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold">3. Snap When / Then Blocks</div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Use the bottom panel to combine triggers like &ldquo;Player touches Coin&rdquo; with actions like &ldquo;Add 1 score &amp; remove Coin&rdquo; with sound and sparkles.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2">
          <div className="font-display font-semibold">4. Keyboard Shortcuts</div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
            <li><kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">WASD / Arrows</kbd> Move in Play mode</li>
            <li><kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">Space</kbd> Jump · <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">E</kbd> Action/Shoot</li>
            <li><kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">Ctrl/Cmd + Z</kbd> Undo · <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">Del</kbd> Delete selected</li>
          </ul>
        </div>
      </div>
    </div>
  </ModalWrap>
);

export const AiHelperModal: React.FC<{
  project: SparkProject;
  onClose: () => void;
}> = ({ project, onClose }) => {
  const [messages, setMessages] = useState<Array<{ role: "user" | "assistant"; text: string }>>([
    {
      role: "assistant",
      text: "Hi! Ask me anything like 'How do I make enemies chase the player?' or 'Why isn't my player jumping?'",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const q = input.trim();
    setInput("");
    setMessages((m) => [...m, { role: "user", text: q }]);
    setLoading(true);
    try {
      const summary = `${project.dimension.toUpperCase()} game "${project.title}" (${project.mode2d}) with ${project.scenes[0]?.objects.length ?? 0} objects and ${project.scenes[0]?.rules.length ?? 0} rules.`;
      const reply = await aiChatHelper(q, summary);
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
    } catch (err: unknown) {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: err instanceof Error ? err.message : "Could not reach AI Helper." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalWrap title="AI Helper Chat" onClose={onClose} maxWidth="max-w-lg">
      <div className="flex flex-col h-80">
        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl text-sm ${
                m.role === "user"
                  ? "bg-amber-500 text-slate-950 ml-8 font-medium"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 mr-8"
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs opacity-75 mb-1">
                {m.role === "assistant" && <Bot className="w-3.5 h-3.5" />}
                <span>{m.role === "user" ? "You" : "SparkForge Helper"}</span>
              </div>
              <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
            </div>
          ))}
          {loading && <div className="text-xs text-slate-500">Thinking...</div>}
        </div>
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </ModalWrap>
  );
};

export const ShortcutsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const editorKeys: Array<[string, string]> = [
    ["W", "Move / Translate tool"],
    ["E", "Rotate tool"],
    ["R", "Scale tool"],
    ["B", "Tilemap Painter (2D)"],
    ["F", "Focus camera on selected object"],
    ["Ctrl / Cmd + Z", "Undo last change"],
    ["Ctrl / Cmd + Y", "Redo change"],
    ["Ctrl / Cmd + S", "Save project now"],
    ["Ctrl / Cmd + D", "Duplicate selected object"],
    ["Delete / Backspace", "Delete selected object"],
    ["?", "Open this shortcuts cheat sheet"],
  ];

  const playKeys: Array<[string, string]> = [
    ["WASD / Arrow Keys", "Move Hero or Explorer"],
    ["Space", "Jump (or continue dialogue)"],
    ["E / Enter", "Action / Shoot"],
    ["P / Escape", "Pause or resume game"],
    ["R", "Restart level"],
  ];

  return (
    <ModalWrap title="Keyboard Shortcuts Cheat Sheet" onClose={onClose} maxWidth="max-w-2xl">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="font-display font-bold text-sm flex items-center gap-2 text-amber-500">
            <Keyboard className="w-4 h-4" />
            Scene Editor Shortcuts
          </div>
          <div className="space-y-1.5">
            {editorKeys.map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between gap-2 py-1 border-b border-slate-200/70 dark:border-slate-800 last:border-0">
                <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                <kbd className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-[11px] font-semibold shrink-0">
                  {k}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-2.5">
          <div className="font-display font-bold text-sm flex items-center gap-2 text-emerald-500">
            <Keyboard className="w-4 h-4" />
            Play Mode Controls
          </div>
          <div className="space-y-1.5">
            {playKeys.map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between gap-2 py-1 border-b border-slate-200/70 dark:border-slate-800 last:border-0">
                <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                <kbd className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 font-mono text-[11px] font-semibold shrink-0">
                  {k}
                </kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </ModalWrap>
  );
};

