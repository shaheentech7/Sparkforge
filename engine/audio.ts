import { CustomSoundConfig, SoundPresetId } from "../types/game";

export const DEFAULT_SOUND_PRESETS: Record<Exclude<SoundPresetId, "none">, CustomSoundConfig> = {
  jump: {
    id: "jump",
    label: "Jump",
    wave: "sine",
    startFreq: 240,
    endFreq: 560,
    duration: 0.16,
    volume: 0.22,
  },
  coin: {
    id: "coin",
    label: "Coin",
    wave: "triangle",
    startFreq: 660,
    endFreq: 1120,
    duration: 0.18,
    volume: 0.22,
  },
  hit: {
    id: "hit",
    label: "Hit",
    wave: "sawtooth",
    startFreq: 190,
    endFreq: 75,
    duration: 0.18,
    volume: 0.24,
  },
  win: {
    id: "win",
    label: "Win",
    wave: "triangle",
    startFreq: 440,
    endFreq: 880,
    duration: 0.45,
    volume: 0.24,
  },
  lose: {
    id: "lose",
    label: "Lose",
    wave: "sawtooth",
    startFreq: 320,
    endFreq: 110,
    duration: 0.42,
    volume: 0.22,
  },
  shoot: {
    id: "shoot",
    label: "Shoot",
    wave: "square",
    startFreq: 520,
    endFreq: 180,
    duration: 0.11,
    volume: 0.16,
  },
};

class SparkAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  public playPreset(
    id: SoundPresetId,
    overrides?: Partial<Record<SoundPresetId, CustomSoundConfig>>,
    pitchJitter = 0.06,
  ) {
    if (this.muted || id === "none") return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const cfg = overrides?.[id] ?? DEFAULT_SOUND_PRESETS[id];
    if (!cfg) return;

    const now = ctx.currentTime;
    const jitter = 1 + (Math.random() * 2 - 1) * pitchJitter;

    if (id === "win") {
      const notes = [cfg.startFreq, cfg.startFreq * 1.25, cfg.startFreq * 1.5, cfg.endFreq];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = cfg.wave;
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);
        gain.gain.setValueAtTime(0.001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(cfg.volume, now + idx * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 0.17);
      });
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = cfg.wave;
    osc.frequency.setValueAtTime(Math.max(40, cfg.startFreq * jitter), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, cfg.endFreq * jitter), now + cfg.duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(cfg.volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + cfg.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + cfg.duration + 0.02);
  }

  public playCustom(cfg: CustomSoundConfig) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = cfg.wave;
    osc.frequency.setValueAtTime(Math.max(40, cfg.startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, cfg.endFreq), now + cfg.duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(cfg.volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + cfg.duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + cfg.duration + 0.02);
  }

  public startMusic() {
    if (this.muted || typeof window === "undefined" || this.musicTimer !== null) return;
    const scale = [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23];
    this.musicTimer = window.setInterval(() => {
      if (this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = scale[this.musicStep % scale.length];
      this.musicStep++;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    }, 380);
  }

  public stopMusic() {
    if (this.musicTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audioEngine = new SparkAudioEngine();
