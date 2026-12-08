import React, { useEffect, useRef, useState } from "react";
import {
  DialogueNode,
  EditorSettings,
  GameScene,
  InputState,
  PlayPhase,
  RuntimeState,
  SceneObject,
  SparkProject,
  TileLayerId,
} from "../types/game";
import { createRuntimeState, stepSimulation } from "../engine/simulation";
import { audioEngine } from "../engine/audio";
import {
  draw2DGlowPass,
  drawActor2D,
  drawParallaxBackdrop2D,
  drawTileLayer2D,
} from "../graphics/canvas2dRenderer";
import { Heart, Pause, Play, RotateCcw, ShieldAlert, Sparkles, Trophy } from "lucide-react";

export type ToolMode2D = "move" | "rotate" | "scale" | "tile";

interface SceneViewport2DProps {
  project: SparkProject;
  scene: GameScene;
  isPlaying: boolean;
  selectedId: string | null;
  focusTick?: number;
  toolMode: ToolMode2D;
  tileColor: string;
  tileErase: boolean;
  tileLayer?: TileLayerId;
  autoTile?: boolean;
  settings: EditorSettings;
  onSelectObject: (id: string | null) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>, recordHistory?: boolean) => void;
  onToggleTile: (col: number, row: number, erase: boolean, color: string, layer?: TileLayerId, recordHistory?: boolean) => void;
  onDropPaletteItem: (paletteId: string, x: number, y: number, z: number) => void;
  onStopPlay: () => void;
}

type DragHandle = "move" | "rotate" | "scale" | "paint" | null;

interface TrailPoint {
  x: number;
  y: number;
  color: string;
  radius: number;
  alpha: number;
}

export const SceneViewport2D: React.FC<SceneViewport2DProps> = ({
  project,
  scene,
  isPlaying,
  selectedId,
  focusTick = 0,
  toolMode,
  tileColor,
  tileErase,
  tileLayer = "ground",
  autoTile = true,
  settings,
  onSelectObject,
  onUpdateObject,
  onToggleTile,
  onDropPaletteItem,
  onStopPlay,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<RuntimeState | null>(null);
  const trailRef = useRef<TrailPoint[]>([]);
  const focusFlashUntilRef = useRef<number>(0);
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    actionJustPressed: false,
  });

  const dragRef = useRef<{
    handle: DragHandle;
    objId: string | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origScaleX: number;
    origScaleY: number;
    origRot: number;
  }>({
    handle: null,
    objId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    origScaleX: 1,
    origScaleY: 1,
    origRot: 0,
  });

  const [hudState, setHudState] = useState<{
    phase: PlayPhase;
    score: number;
    bestScore: number;
    health: number;
    maxHealth: number;
    lives: number;
    timeRemaining: number;
    dialogue: DialogueNode | null;
    statusMessage: string;
    scriptError: string | null;
  }>({
    phase: "playing",
    score: 0,
    bestScore: 0,
    health: project.hud.startHealth,
    maxHealth: project.hud.startHealth,
    lives: project.hud.startLives,
    timeRemaining: project.hud.timerSeconds,
    dialogue: null,
    statusMessage: "",
    scriptError: null,
  });

  const latestPropsRef = useRef({ project, scene, selectedId, settings, toolMode, autoTile });
  latestPropsRef.current = { project, scene, selectedId, settings, toolMode, autoTile };

  const worldWidth = project.resolution.width;
  const worldHeight = project.resolution.height;

  // Trigger a crisp focus pulse ring when pressing F in Edit mode
  useEffect(() => {
    if (focusTick > 0 && selectedId && !isPlaying) {
      focusFlashUntilRef.current = performance.now() + 550;
    }
  }, [focusTick, selectedId, isPlaying]);

  function clientToWorld(clientX: number, clientY: number) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * worldWidth,
      y: ((clientY - rect.top) / rect.height) * worldHeight,
    };
  }

  function restartPlay() {
    const rt = createRuntimeState(latestPropsRef.current.project);
    runtimeRef.current = rt;
    trailRef.current = [];
    document.body.dataset.state = "playing";
    setHudState({
      phase: rt.phase,
      score: rt.score,
      bestScore: rt.bestScore,
      health: rt.health,
      maxHealth: rt.maxHealth,
      lives: rt.lives,
      timeRemaining: rt.timeRemaining,
      dialogue: rt.activeDialogue,
      statusMessage: rt.statusMessage,
      scriptError: rt.scriptError,
    });
  }

  function togglePause() {
    const rt = runtimeRef.current;
    if (!rt) return;
    if (rt.phase === "playing") {
      rt.phase = "paused";
      document.body.dataset.state = "paused";
    } else if (rt.phase === "paused") {
      rt.phase = "playing";
      document.body.dataset.state = "playing";
    }
    setHudState((prev) => ({ ...prev, phase: rt.phase }));
  }

  // Initialize / teardown play mode
  useEffect(() => {
    if (!isPlaying) {
      runtimeRef.current = null;
      trailRef.current = [];
      document.body.dataset.state = "editor";
      return;
    }

    restartPlay();
    // Ensure keyboard focus sits inside the game viewport (crucial inside iframes)
    requestAnimationFrame(() => {
      canvasRef.current?.focus({ preventScroll: true });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code) || k === " ") {
        e.preventDefault();
      }
      const inp = inputRef.current;
      if (e.code === "ArrowLeft" || e.code === "KeyA" || k === "arrowleft" || k === "a") inp.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD" || k === "arrowright" || k === "d") inp.right = true;
      if (e.code === "ArrowUp" || e.code === "KeyW" || k === "arrowup" || k === "w") inp.up = true;
      if (e.code === "ArrowDown" || e.code === "KeyS" || k === "arrowdown" || k === "s") inp.down = true;
      if (
        e.code === "Space" ||
        k === " " ||
        ((e.code === "ArrowUp" || e.code === "KeyW" || k === "arrowup" || k === "w") &&
          latestPropsRef.current.project.mode2d !== "topdown")
      ) {
        if (!inp.jumpHeld) inp.jumpJustPressed = true;
        inp.jumpHeld = true;
      }
      if (e.code === "KeyE" || e.code === "Enter" || k === "e" || k === "enter") {
        inp.actionJustPressed = true;
      }
      if (e.code === "Escape" || e.code === "KeyP" || k === "p") {
        togglePause();
      }
      if (e.code === "KeyR" || k === "r") {
        restartPlay();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const inp = inputRef.current;
      if (e.code === "ArrowLeft" || e.code === "KeyA" || k === "arrowleft" || k === "a") inp.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD" || k === "arrowright" || k === "d") inp.right = false;
      if (e.code === "ArrowUp" || e.code === "KeyW" || k === "arrowup" || k === "w") inp.up = false;
      if (e.code === "ArrowDown" || e.code === "KeyS" || k === "arrowdown" || k === "s") inp.down = false;
      if (
        e.code === "Space" ||
        k === " " ||
        ((e.code === "ArrowUp" || e.code === "KeyW" || k === "arrowup" || k === "w") &&
          latestPropsRef.current.project.mode2d !== "topdown")
      ) {
        inp.jumpHeld = false;
      }
    };

    const clearAll = () => {
      inputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jumpHeld: false,
        jumpJustPressed: false,
        actionJustPressed: false,
      };
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearAll);
    return () => {
      clearAll();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearAll);
    };
  }, [isPlaying]);

  // Render loop: on-demand in Edit mode, continuous 60fps (paced on software) in Play mode
  useEffect(() => {
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const drawScene = (now: number) => {
      const { project: proj, scene: sc, selectedId: selId, settings: st, toolMode: mode, autoTile: useAutoTile } =
        latestPropsRef.current;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const rt = runtimeRef.current;
      ctx.imageSmoothingEnabled = !sc.pixelArt2D;

      // Compute parallax offset from player X or elapsed drift
      const playerActor = rt?.actors.find((a) => a.behavior === "player" && a.alive);
      const cameraOffsetX = isPlaying && playerActor ? playerActor.x - worldWidth * 0.35 : 0;

      ctx.save();
      drawParallaxBackdrop2D(ctx, sc, worldWidth, worldHeight, cameraOffsetX, st.qualityPreset);

      if (!isPlaying) {
        const gs = st.gridSize || 20;
        ctx.strokeStyle = "rgba(148,163,184,0.1)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = 0; x <= worldWidth; x += gs) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, worldHeight);
        }
        for (let y = 0; y <= worldHeight; y += gs) {
          ctx.moveTo(0, y);
          ctx.lineTo(worldWidth, y);
        }
        ctx.stroke();

        if (mode === "tile") {
          ctx.strokeStyle = "rgba(245,158,11,0.24)";
          ctx.beginPath();
          for (let x = 0; x <= worldWidth; x += 40) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, worldHeight);
          }
          for (let y = 0; y <= worldHeight; y += 40) {
            ctx.moveTo(0, y);
            ctx.lineTo(worldWidth, y);
          }
          ctx.stroke();
        }
      }

      if (isPlaying && rt && rt.shakeTrauma > 0) {
        const shake = rt.shakeTrauma * rt.shakeTrauma * 10;
        ctx.translate((Math.random() * 2 - 1) * shake, (Math.random() * 2 - 1) * shake);
      }

      // Draw multi-layer tiles with optional 4-bit auto-tiling
      drawTileLayer2D(ctx, sc.tiles, "background", 40, useAutoTile);
      drawTileLayer2D(ctx, sc.tiles, "ground", 40, useAutoTile);

      // Motion trails for moving player & projectiles in Play mode
      if (isPlaying && rt && st.qualityPreset !== "low") {
        if (playerActor && (Math.abs(playerActor.vx) > 40 || Math.abs(playerActor.vy) > 40)) {
          trailRef.current.push({
            x: playerActor.x,
            y: playerActor.y,
            color: playerActor.color,
            radius: Math.max(4, Math.min(12, playerActor.width * 0.22)),
            alpha: 0.35,
          });
        }
        for (const p of rt.projectiles) {
          trailRef.current.push({
            x: p.x,
            y: p.y,
            color: p.color,
            radius: 3.5,
            alpha: 0.45,
          });
        }
        if (trailRef.current.length > 50) {
          trailRef.current.splice(0, trailRef.current.length - 50);
        }
        for (let i = trailRef.current.length - 1; i >= 0; i--) {
          const tp = trailRef.current[i];
          tp.alpha *= 0.86;
          if (tp.alpha < 0.03) {
            trailRef.current.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = tp.alpha;
          ctx.fillStyle = tp.color;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, tp.radius * tp.alpha * 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      const list = isPlaying && rt ? rt.actors : sc.objects;
      const elapsed = isPlaying && rt ? rt.elapsed : now / 1000;
      for (const item of list) {
        drawActor2D(ctx, item, elapsed, st.colorBlindSafe, isPlaying);
      }

      // Foreground tiles render in front of actors for parallax depth
      drawTileLayer2D(ctx, sc.tiles, "foreground", 40, useAutoTile);

      if (isPlaying && rt) {
        for (const p of rt.projectiles) {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const pt of rt.particles) {
          ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        for (const pop of rt.popups) {
          ctx.globalAlpha = Math.max(0, pop.life / 0.75);
          ctx.fillStyle = pop.color;
          ctx.font = "bold 15px Plus Jakarta Sans, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(pop.text, pop.x, pop.y);
        }
        ctx.globalAlpha = 1;
      }

      // Additive 2D glow / lighting pass
      if (sc.lighting2DEnabled !== false && st.qualityPreset !== "low") {
        draw2DGlowPass(ctx, list, isPlaying && rt ? rt.projectiles : [], st.qualityPreset);
      }

      if (!isPlaying && selId) {
        const sel = sc.objects.find((o) => o.id === selId);
        if (sel && sel.visible !== false) {
          const w = sel.width * sel.scaleX;
          const h = sel.height * sel.scaleY;
          ctx.save();
          ctx.translate(sel.x, sel.y);
          if (sel.rotation) {
            ctx.rotate((sel.rotation * Math.PI) / 180);
          }
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8);
          ctx.setLineDash([]);

          // Focus ring pulse when F is pressed
          if (now < focusFlashUntilRef.current) {
            const t = 1 - (focusFlashUntilRef.current - now) / 550;
            ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(w, h) * 0.75 + t * 28, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(w / 2 + 1, h / 2 + 1, 10, 10);

          ctx.beginPath();
          ctx.moveTo(0, -h / 2 - 4);
          ctx.lineTo(0, -h / 2 - 22);
          ctx.strokeStyle = "#f59e0b";
          ctx.stroke();
          ctx.fillStyle = "#f59e0b";
          ctx.beginPath();
          ctx.arc(0, -h / 2 - 24, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    if (!isPlaying) {
      const renderOnceOrFlash = (now: number) => {
        drawScene(now);
        if (now < focusFlashUntilRef.current) {
          rafId = requestAnimationFrame(renderOnceOrFlash);
        }
      };
      rafId = requestAnimationFrame(renderOnceOrFlash);
      return () => cancelAnimationFrame(rafId);
    }

    const playLoop = (now: number) => {
      if (disposed) return;
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const { project: proj } = latestPropsRef.current;
      const rt = runtimeRef.current;

      if (rt) {
        stepSimulation(rt, inputRef.current, rawDt, proj);
        inputRef.current.jumpJustPressed = false;
        inputRef.current.actionJustPressed = false;

        for (const ev of rt.events) {
          if (ev.type === "sound" && ev.sound) {
            audioEngine.playPreset(ev.sound, proj.soundOverrides);
          }
        }

        hudSyncAccum += rawDt;
        if (hudSyncAccum >= 0.08 || rt.phase !== "playing" || rt.activeDialogue !== null || rt.events.length > 0) {
          hudSyncAccum = 0;
          document.body.dataset.state = rt.phase === "victory" ? "gameover" : rt.phase;
          setHudState({
            phase: rt.phase,
            score: rt.score,
            bestScore: rt.bestScore,
            health: rt.health,
            maxHealth: rt.maxHealth,
            lives: rt.lives,
            timeRemaining: rt.timeRemaining,
            dialogue: rt.activeDialogue,
            statusMessage: rt.statusMessage,
            scriptError: rt.scriptError,
          });
        }
      }

      drawScene(now);
      if (rawDt > 0.035) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(playLoop);
        }, 16);
      } else {
        rafId = requestAnimationFrame(playLoop);
      }
    };

    rafId = requestAnimationFrame(playLoop);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [isPlaying, scene, selectedId, focusTick, toolMode, autoTile, settings, worldWidth, worldHeight]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.focus({ preventScroll: true });
    if (isPlaying) return;
    const pos = clientToWorld(e.clientX, e.clientY);

    if (toolMode === "tile") {
      const col = Math.floor(pos.x / 40);
      const row = Math.floor(pos.y / 40);
      onToggleTile(col, row, tileErase || e.button === 2, tileColor, tileLayer, true);
      dragRef.current = {
        handle: "paint",
        objId: null,
        startX: pos.x,
        startY: pos.y,
        origX: 0,
        origY: 0,
        origScaleX: 1,
        origScaleY: 1,
        origRot: 0,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (selectedId) {
      const sel = scene.objects.find((o) => o.id === selectedId);
      if (sel && sel.visible !== false) {
        const w = sel.width * sel.scaleX;
        const h = sel.height * sel.scaleY;
        const scaleDist = Math.hypot(pos.x - (sel.x + w / 2 + 6), pos.y - (sel.y + h / 2 + 6));
        const rotDist = Math.hypot(pos.x - sel.x, pos.y - (sel.y - h / 2 - 24));
        if (scaleDist <= 14) {
          dragRef.current = {
            handle: "scale",
            objId: sel.id,
            startX: pos.x,
            startY: pos.y,
            origX: sel.x,
            origY: sel.y,
            origScaleX: sel.scaleX,
            origScaleY: sel.scaleY,
            origRot: sel.rotation,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        if (rotDist <= 14) {
          dragRef.current = {
            handle: "rotate",
            objId: sel.id,
            startX: pos.x,
            startY: pos.y,
            origX: sel.x,
            origY: sel.y,
            origScaleX: sel.scaleX,
            origScaleY: sel.scaleY,
            origRot: sel.rotation,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    let hitObj: SceneObject | null = null;
    for (let i = scene.objects.length - 1; i >= 0; i--) {
      const o = scene.objects[i];
      if (o.visible === false) continue;
      const hw = (o.width * o.scaleX) / 2 + 4;
      const hh = (o.height * o.scaleY) / 2 + 4;
      if (Math.abs(pos.x - o.x) <= hw && Math.abs(pos.y - o.y) <= hh) {
        hitObj = o;
        break;
      }
    }

    if (hitObj) {
      onSelectObject(hitObj.id);
      const handle: DragHandle = toolMode === "rotate" ? "rotate" : toolMode === "scale" ? "scale" : "move";
      dragRef.current = {
        handle,
        objId: hitObj.id,
        startX: pos.x,
        startY: pos.y,
        origX: hitObj.x,
        origY: hitObj.y,
        origScaleX: hitObj.scaleX,
        origScaleY: hitObj.scaleY,
        origRot: hitObj.rotation,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else {
      onSelectObject(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPlaying || !dragRef.current.handle) return;
    const pos = clientToWorld(e.clientX, e.clientY);
    const d = dragRef.current;

    if (d.handle === "paint") {
      const col = Math.floor(pos.x / 40);
      const row = Math.floor(pos.y / 40);
      onToggleTile(col, row, tileErase || e.buttons === 2, tileColor, tileLayer, false);
      return;
    }

    if (!d.objId) return;
    if (d.handle === "move") {
      let nx = d.origX + (pos.x - d.startX);
      let ny = d.origY + (pos.y - d.startY);
      if (settings.snapToGrid) {
        const gs = settings.gridSize || 20;
        nx = Math.round(nx / gs) * gs;
        ny = Math.round(ny / gs) * gs;
      }
      onUpdateObject(d.objId, { x: Math.round(nx), y: Math.round(ny) }, false);
    } else if (d.handle === "scale") {
      const dx = pos.x - d.startX;
      const dy = pos.y - d.startY;
      const nsx = Math.max(0.3, Math.min(4, +(d.origScaleX + dx / 60).toFixed(2)));
      const nsy = Math.max(0.3, Math.min(4, +(d.origScaleY + dy / 60).toFixed(2)));
      onUpdateObject(d.objId, { scaleX: nsx, scaleY: nsy }, false);
    } else if (d.handle === "rotate") {
      const angle = (Math.atan2(pos.y - d.origY, pos.x - d.origX) * 180) / Math.PI + 90;
      onUpdateObject(d.objId, { rotation: Math.round(angle) }, false);
    }
  };

  const handlePointerUp = () => {
    if (dragRef.current.objId && dragRef.current.handle) {
      const obj = scene.objects.find((o) => o.id === dragRef.current.objId);
      if (obj) {
        onUpdateObject(obj.id, { x: obj.x, y: obj.y, scaleX: obj.scaleX, scaleY: obj.scaleY, rotation: obj.rotation }, true);
      }
    }
    dragRef.current.handle = null;
    dragRef.current.objId = null;
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (isPlaying) return;
    const paletteId = e.dataTransfer.getData("application/sparkforge-asset");
    if (!paletteId) return;
    const pos = clientToWorld(e.clientX, e.clientY);
    onDropPaletteItem(paletteId, Math.round(pos.x), Math.round(pos.y), 0);
  };

  return (
    <div className="relative w-full h-full flex items-center justify-center bg-slate-950/50 dark:bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        data-testid="scene-canvas-2d"
        width={worldWidth}
        height={worldHeight}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="w-full h-full object-contain touch-none select-none cursor-crosshair outline-none"
        style={{
          maxWidth: "100%",
          maxHeight: "100%",
          imageRendering: scene.pixelArt2D ? "pixelated" : "auto",
        }}
      />

      {/* Empty Scene Prompt */}
      {!isPlaying && scene.objects.length === 0 && scene.tiles.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-6">
          <div className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 rounded-xl px-6 py-4 shadow-lg">
            <p className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
              Drag something here to start
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Drop a Hero, Platform, Coin, or Goal from the Asset Browser below.
            </p>
          </div>
        </div>
      )}

      {/* Play Mode HUD */}
      {isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 bg-slate-950/85 text-white px-3.5 py-2 rounded-lg border border-slate-700/80 shadow-md">
              {project.hud.showScore && (
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span className="text-xs uppercase tracking-wide text-slate-400">Score</span>
                  <span className="font-display font-bold text-lg tabular-nums" data-testid="hud-score">
                    {hudState.score}
                  </span>
                </div>
              )}
              {project.hud.showHealth && (
                <div className="flex items-center gap-1.5" data-testid="hud-health">
                  <span className="text-xs uppercase tracking-wide text-slate-400">HP</span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: hudState.maxHealth }).map((_, idx) => (
                      <Heart
                        key={idx}
                        className={`w-4 h-4 ${
                          idx < hudState.health ? "text-rose-500 fill-rose-500" : "text-slate-600"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
              {project.hud.showLives && (
                <div className="text-xs font-medium text-slate-300 tabular-nums">
                  Lives: {hudState.lives}
                </div>
              )}
              {project.hud.showTimer && project.hud.timerSeconds > 0 && (
                <div className="text-xs font-semibold text-amber-300 tabular-nums">
                  Time: {Math.ceil(hudState.timeRemaining)}s
                </div>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                title={hudState.phase === "paused" ? "Resume game (P)" : "Pause game (P)"}
                aria-label={hudState.phase === "paused" ? "Resume game" : "Pause game"}
                className="p-2 rounded-lg bg-slate-950/85 text-slate-100 border border-slate-700 hover:bg-slate-800 transition-colors"
              >
                {hudState.phase === "paused" ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  restartPlay();
                }}
                title="Restart level (R)"
                aria-label="Restart level"
                className="p-2 rounded-lg bg-slate-950/85 text-slate-100 border border-slate-700 hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {hudState.scriptError && (
            <div className="pointer-events-auto mx-auto bg-rose-950/95 border border-rose-500/60 text-rose-100 px-4 py-2 rounded-lg text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Custom script paused: {hudState.scriptError}</span>
            </div>
          )}

          {hudState.dialogue && hudState.phase === "playing" && (
            <div className="pointer-events-auto mx-auto max-w-xl w-full bg-slate-950/95 border border-amber-500/60 text-slate-100 rounded-xl p-4 shadow-2xl">
              <div className="text-xs font-semibold text-amber-400">{hudState.dialogue.speaker}</div>
              <p className="text-sm mt-1 leading-relaxed">{hudState.dialogue.text}</p>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (runtimeRef.current) {
                      runtimeRef.current.activeDialogue = null;
                      setHudState((p) => ({ ...p, dialogue: null }));
                    }
                  }}
                  className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-bold hover:bg-amber-400"
                >
                  Continue (Space)
                </button>
              </div>
            </div>
          )}

          {project.mobileControls && hudState.phase === "playing" && !hudState.dialogue && (
            <div className="flex items-end justify-between px-2 pb-1">
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.left = true; }}
                  onPointerUp={() => { inputRef.current.left = false; }}
                  onPointerLeave={() => { inputRef.current.left = false; }}
                  className="w-12 h-12 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-bold text-lg active:bg-amber-500 active:text-slate-950"
                >
                  &larr;
                </button>
                {project.mode2d === "topdown" && (
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onPointerDown={() => { inputRef.current.up = true; }}
                      onPointerUp={() => { inputRef.current.up = false; }}
                      onPointerLeave={() => { inputRef.current.up = false; }}
                      className="w-12 h-10 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-bold"
                    >
                      &uarr;
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => { inputRef.current.down = true; }}
                      onPointerUp={() => { inputRef.current.down = false; }}
                      onPointerLeave={() => { inputRef.current.down = false; }}
                      className="w-12 h-10 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-bold"
                    >
                      &darr;
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.right = true; }}
                  onPointerUp={() => { inputRef.current.right = false; }}
                  onPointerLeave={() => { inputRef.current.right = false; }}
                  className="w-12 h-12 rounded-xl bg-slate-900/85 border border-slate-600 text-white font-bold text-lg active:bg-amber-500 active:text-slate-950"
                >
                  &rarr;
                </button>
              </div>
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.actionJustPressed = true; }}
                  className="px-4 h-12 rounded-xl bg-sky-600/90 border border-sky-400 text-white font-bold text-sm"
                >
                  Action
                </button>
                <button
                  type="button"
                  onPointerDown={() => {
                    inputRef.current.jumpJustPressed = true;
                    inputRef.current.jumpHeld = true;
                  }}
                  onPointerUp={() => { inputRef.current.jumpHeld = false; }}
                  className="px-4 h-12 rounded-xl bg-amber-500 border border-amber-300 text-slate-950 font-bold text-sm"
                >
                  Jump
                </button>
              </div>
            </div>
          )}

          {!project.mobileControls && hudState.phase === "playing" && !hudState.dialogue && (
            <div className="text-center text-xs text-slate-300/85 bg-slate-950/60 mx-auto px-3 py-1 rounded-md">
              WASD / Arrows Move · Space Jump · E Action · P Pause · R Restart
            </div>
          )}
        </div>
      )}

      {/* Pause / Victory / Game Over Modal */}
      {isPlaying && hudState.phase !== "playing" && (
        <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-20">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-xl bg-amber-500/15 flex items-center justify-center mb-3">
              <Trophy className={`w-6 h-6 ${hudState.phase === "victory" ? "text-emerald-400" : "text-amber-400"}`} />
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              {hudState.phase === "victory" ? "Level Complete!" : hudState.phase === "paused" ? "Game Paused" : "Game Over"}
            </h3>
            <p className="text-sm text-slate-300 mt-1">{hudState.statusMessage || "Ready for another run?"}</p>
            <div className="grid grid-cols-2 gap-3 my-4 text-left bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div>
                <div className="text-xs text-slate-400">Score</div>
                <div className="font-display font-bold text-lg text-white tabular-nums">{hudState.score}</div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Best</div>
                <div className="font-display font-bold text-lg text-amber-400 tabular-nums">{hudState.bestScore}</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2">
              {hudState.phase === "paused" && (
                <button
                  type="button"
                  onClick={togglePause}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm hover:bg-emerald-400"
                >
                  Resume
                </button>
              )}
              <button
                type="button"
                onClick={restartPlay}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onStopPlay}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 font-semibold text-sm hover:bg-slate-700"
              >
                Back to Editor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
