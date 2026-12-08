import { SparkProject } from "../types/game";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function encodeProjectShareHash(project: SparkProject): string {
  const json = JSON.stringify(project);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeProjectShareHash(hash: string): SparkProject | null {
  try {
    const clean = hash.replace(/^#?project=/, "");
    if (!clean) return null;
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as SparkProject;
    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function slugifyProjectTitle(title: string): string {
  const slug = (title || "sparkforge-game")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "sparkforge-game";
}

export function downloadPlayableHtmlGame(project: SparkProject): string {
  const html = buildPlayableHtmlExport(project);
  const filename = `${slugifyProjectTitle(project.title)}.html`;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function buildPlayableHtmlExport(project: SparkProject): string {
  const safeJson = JSON.stringify(project).replace(/</g, "\\u003c");
  const title = escapeHtml(project.title || "SparkForge Game");
  const description = escapeHtml(project.description || "Made with SparkForge");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
<meta name="description" content="${description}" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b0e14; color: #f8fafc; font-family: system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; overflow: hidden; }
  #wrap { position: relative; width: 100%; max-width: ${project.resolution.width}px; aspect-ratio: ${project.resolution.width} / ${project.resolution.height}; background: ${project.scenes[0]?.backgroundColor || "#0f172a"}; border: 1px solid #1e293b; border-radius: 12px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
  canvas { width: 100%; height: 100%; display: block; }
  #hud { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; justify-content: space-between; pointer-events: none; font-weight: 700; font-size: 16px; text-shadow: 0 2px 6px rgba(0,0,0,0.75); }
  #overlay { position: absolute; inset: 0; background: rgba(11,14,20,0.82); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; text-align: center; padding: 24px; }
  #overlay.hidden { display: none; }
  button { background: #f59e0b; color: #0b0e14; border: none; padding: 12px 24px; border-radius: 8px; font-weight: 700; font-size: 16px; cursor: pointer; }
  button:hover { background: #fbbf24; }
  #mobile { position: absolute; bottom: 14px; left: 14px; right: 14px; display: ${project.mobileControls ? "flex" : "none"}; justify-content: space-between; pointer-events: none; }
  .pad { display: flex; gap: 8px; pointer-events: auto; }
  .pad button { width: 48px; height: 48px; padding: 0; background: rgba(15,23,42,0.75); color: #f8fafc; border: 1px solid rgba(255,255,255,0.25); }
</style>
</head>
<body>
<div id="wrap">
  <canvas id="game" width="${project.resolution.width}" height="${project.resolution.height}"></canvas>
  <div id="hud">
    <div id="hud-left">Score: 0</div>
    <div id="hud-right">HP: ${project.hud.startHealth}</div>
  </div>
  <div id="mobile">
    <div class="pad">
      <button id="m-left" aria-label="Left">&larr;</button>
      <button id="m-right" aria-label="Right">&rarr;</button>
    </div>
    <div class="pad">
      <button id="m-jump" aria-label="Jump">Jump</button>
    </div>
  </div>
  <div id="overlay">
    <h1 style="margin:0;font-size:32px;">${title}</h1>
    <p id="status-msg" style="margin:0;color:#cbd5e1;max-width:440px;">${description}</p>
    <p style="margin:0;font-size:13px;color:#94a3b8;">Controls: Arrow Keys / WASD to Move, Space to Jump, E for Action</p>
    <button id="start-btn">Play Game</button>
  </div>
</div>
<script>
const PROJECT = ${safeJson};
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const overlay = document.getElementById("overlay");
const startBtn = document.getElementById("start-btn");
const statusMsg = document.getElementById("status-msg");
const hudLeft = document.getElementById("hud-left");
const hudRight = document.getElementById("hud-right");

let audioCtx = null;
function beep(startF, endF, dur, type) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(startF, now);
    o.frequency.exponentialRampToValueAtTime(endF, now + dur);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(now); o.stop(now + dur + 0.02);
  } catch {}
}

let sceneIdx = 0;
let actors = [];
let tiles = [];
let projectiles = [];
let score = 0;
let health = PROJECT.hud.startHealth;
let lives = PROJECT.hud.startLives;
let timer = PROJECT.hud.timerSeconds;
let damageCd = 0;
let playing = false;
let paused = false;
const keys = {};

function loadScene(idx) {
  sceneIdx = idx;
  const sc = PROJECT.scenes[sceneIdx];
  projectiles = [];
  tiles = PROJECT.dimension === "2d" && Array.isArray(sc.tiles) ? sc.tiles : [];
  actors = sc.objects.filter(o => o.visible !== false).map(o => ({
    ...o,
    x: PROJECT.dimension === "3d" ? (o.x * 22 + PROJECT.resolution.width / 2) : o.x,
    y: PROJECT.dimension === "3d" ? (o.z * 14 + PROJECT.resolution.height / 2) : o.y,
    width: PROJECT.dimension === "3d" ? Math.max(24, o.width * 22) : o.width,
    height: PROJECT.dimension === "3d" ? Math.max(24, o.depth * 22) : o.height,
    vx: 0, vy: 0, grounded: false, alive: true, facingX: 1,
    originX: PROJECT.dimension === "3d" ? (o.x * 22 + PROJECT.resolution.width / 2) : o.x,
    patrolDir: 1,
    shootTimer: o.shootInterval > 0 ? o.shootInterval * 0.5 : 1.8
  }));
  if (PROJECT.dimension === "2d") {
    for (const t of tiles) {
      if (!t.solid || (t.layer && t.layer !== "ground")) continue;
      actors.push({
        id: "tile_" + t.col + "_" + t.row,
        kind: "platform", behavior: "platform", shape: "box",
        x: t.col * 40 + 20, y: t.row * 40 + 20, width: 40, height: 40,
        color: t.color, speed: 0, alive: true, _isTileProxy: true
      });
    }
  }
}

function startGame() {
  score = 0; health = PROJECT.hud.startHealth; lives = PROJECT.hud.startLives; timer = PROJECT.hud.timerSeconds;
  paused = false;
  loadScene(0);
  playing = true;
  overlay.classList.add("hidden");
}

function firePlayerShot() {
  const sc = PROJECT.scenes[sceneIdx];
  const hasShootRule = (sc.rules || []).some(r => r.enabled && r.when === "key_e" && r.then === "shoot");
  if (!hasShootRule) return;
  const player = actors.find(a => a.alive && (a.behavior === "player" || a.kind === "player"));
  if (!player) return;
  projectiles.push({ x: player.x, y: player.y, vx: (player.facingX || 1) * 420, vy: 0, fromPlayer: true, color: "#38bdf8", ttl: 2.0 });
  beep(540, 280, 0.1, "square");
}

startBtn.onclick = startGame;
window.addEventListener("keydown", e => {
  if (!keys[e.code] && (e.code === "KeyE" || e.code === "Enter") && playing && !paused) firePlayerShot();
  if (!keys[e.code] && e.code === "KeyP" && playing) {
    paused = !paused;
    statusMsg.textContent = paused ? "Paused (press P to resume)" : "";
    startBtn.textContent = paused ? "Resume / Restart" : "Play Game";
    overlay.classList.toggle("hidden", !paused);
  }
  if (!keys[e.code] && e.code === "KeyR" && playing) startGame();
  keys[e.code] = true;
  if (e.code === "Space" && !playing) startGame();
});
window.addEventListener("keyup", e => { keys[e.code] = false; });

["m-left","m-right","m-jump"].forEach(id => {
  const el = document.getElementById(id);
  if (!el) return;
  const code = id === "m-left" ? "ArrowLeft" : id === "m-right" ? "ArrowRight" : "Space";
  el.addEventListener("pointerdown", () => { keys[code] = true; });
  el.addEventListener("pointerup", () => { keys[code] = false; });
});

function overlap(a, b) {
  return Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < (a.height + b.height) / 2;
}

function hurtPlayer(dmg) {
  if (damageCd > 0) return;
  health = Math.max(0, health - dmg);
  damageCd = 0.7;
  beep(180, 75, 0.18, "sawtooth");
  if (health <= 0) {
    if (lives > 1) {
      lives -= 1; health = PROJECT.hud.startHealth; loadScene(sceneIdx);
    } else {
      playing = false; statusMsg.textContent = "Game Over! Score: " + score; startBtn.textContent = "Try Again"; overlay.classList.remove("hidden");
    }
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const sc = PROJECT.scenes[sceneIdx];
  if (playing && !paused) {
    if (damageCd > 0) damageCd -= dt;
    if (PROJECT.hud.showTimer && PROJECT.hud.timerSeconds > 0 && timer > 0) {
      timer = Math.max(0, timer - dt);
      if (timer <= 0) { playing = false; statusMsg.textContent = "Time is up! Final score: " + score; startBtn.textContent = "Play Again"; overlay.classList.remove("hidden"); }
    }
    const player = actors.find(a => a.alive && (a.behavior === "player" || a.kind === "player"));
    if (player) {
      const ix = (keys["ArrowRight"] || keys["KeyD"] ? 1 : 0) - (keys["ArrowLeft"] || keys["KeyA"] ? 1 : 0);
      const iy = (keys["ArrowDown"] || keys["KeyS"] ? 1 : 0) - (keys["ArrowUp"] || keys["KeyW"] ? 1 : 0);
      const spd = PROJECT.dimension === "3d" ? (player.speed || 7.5) * 26 : (player.speed || 240);
      if (ix !== 0) player.facingX = Math.sign(ix);
      if (PROJECT.mode2d === "topdown" || PROJECT.dimension === "3d") {
        const len = Math.hypot(ix, iy) || 1;
        player.x += (ix / len) * spd * dt;
        for (const p of actors) {
          if (!p.alive || p === player || (p.behavior !== "platform" && p.behavior !== "mover")) continue;
          if (overlap(player, p)) { player.x -= (ix / len) * spd * dt; break; }
        }
        player.y += (iy / len) * spd * dt;
        for (const p of actors) {
          if (!p.alive || p === player || (p.behavior !== "platform" && p.behavior !== "mover")) continue;
          if (overlap(player, p)) { player.y -= (iy / len) * spd * dt; break; }
        }
      } else {
        player.vx = PROJECT.mode2d === "runner" ? spd * 0.85 + ix * (spd * 0.45) : ix * spd;
        player.vy += (PROJECT.gravity || 980) * dt;
        if ((keys["Space"] || keys["ArrowUp"] || keys["KeyW"]) && player.grounded) {
          player.vy = -(player.jumpForce || 480);
          player.grounded = false;
          beep(240, 560, 0.14, "sine");
        }
        player.x += player.vx * dt;
        for (const p of actors) {
          if (!p.alive || p === player || (p.behavior !== "platform" && p.behavior !== "mover")) continue;
          if (overlap(player, p)) player.x -= player.vx * dt;
        }
        player.y += player.vy * dt;
        player.grounded = false;
        for (const p of actors) {
          if (!p.alive || p === player || (p.behavior !== "platform" && p.behavior !== "mover")) continue;
          if (overlap(player, p)) {
            if (player.vy >= 0) {
              player.y = p.y - p.height / 2 - player.height / 2;
              player.vy = 0; player.grounded = true;
            } else {
              player.y = p.y + p.height / 2 + player.height / 2;
              player.vy = 0;
            }
          }
        }
        if (player.y >= PROJECT.resolution.height - player.height / 2) {
          player.y = PROJECT.resolution.height - player.height / 2;
          player.vy = 0; player.grounded = true;
        }
      }
      player.x = Math.max(16, Math.min(PROJECT.resolution.width - 16, player.x));
      player.y = Math.max(16, Math.min(PROJECT.resolution.height - 16, player.y));

      for (const a of actors) {
        if (!a.alive || a === player || a._isTileProxy) continue;
        if (a.behavior === "enemy_patrol" || a.behavior === "mover") {
          a.x += a.patrolDir * (PROJECT.dimension === "3d" ? (a.speed || 2.5) * 22 : (a.speed || 90)) * dt;
          const rng = PROJECT.dimension === "3d" ? (a.patrolRange || 4.5) * 22 : (a.patrolRange || 80);
          if (Math.abs(a.x - a.originX) > rng) a.patrolDir *= -1;
        } else if (a.behavior === "enemy_chase") {
          const dx = player.x - a.x;
          const dy = (PROJECT.mode2d === "topdown" || PROJECT.dimension === "3d") ? player.y - a.y : 0;
          const d = Math.hypot(dx, dy);
          if (d > 4 && d < 360) {
            const cSpd = PROJECT.dimension === "3d" ? (a.speed || 2.5) * 22 : (a.speed || 85);
            a.x += (dx / d) * cSpd * dt; a.y += (dy / d) * cSpd * dt;
          }
        } else if (a.behavior === "shooter") {
          a.shootTimer -= dt;
          if (a.shootTimer <= 0) {
            a.shootTimer = a.shootInterval || 2;
            const dx = player.x - a.x; const dy = player.y - a.y; const d = Math.hypot(dx, dy) || 1;
            projectiles.push({ x: a.x, y: a.y, vx: (dx / d) * 220, vy: (dy / d) * 220, fromPlayer: false, color: "#f97316", ttl: 3 });
          }
        }

        if (!overlap(player, a)) continue;
        if (a.behavior === "collectible") {
          a.alive = false; score += a.points || 1; beep(660, 1120, 0.14, "triangle");
        } else if (a.behavior === "enemy_patrol" || a.behavior === "enemy_chase" || a.behavior === "shooter" || a.behavior === "obstacle") {
          hurtPlayer(1);
        } else if (a.behavior === "goal") {
          if (sceneIdx + 1 < PROJECT.scenes.length) {
            loadScene(sceneIdx + 1); beep(440, 880, 0.25, "triangle");
          } else {
            playing = false; statusMsg.textContent = "You Win! Final Score: " + score; startBtn.textContent = "Play Again"; overlay.classList.remove("hidden"); beep(440, 880, 0.4, "triangle");
          }
        }
      }

      for (let i = projectiles.length - 1; i >= 0; i--) {
        const pr = projectiles[i];
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.ttl -= dt;
        let hit = false;
        if (pr.fromPlayer) {
          for (const e of actors) {
            if (!e.alive || (e.behavior !== "enemy_patrol" && e.behavior !== "enemy_chase" && e.behavior !== "shooter")) continue;
            if (Math.hypot(pr.x - e.x, pr.y - e.y) < e.width / 2 + 8) {
              e.hp = (e.hp || 1) - 1; hit = true; beep(200, 120, 0.1, "sawtooth");
              if (e.hp <= 0) { e.alive = false; score += e.points || 2; }
              break;
            }
          }
        } else if (Math.hypot(pr.x - player.x, pr.y - player.y) < player.width / 2 + 6) {
          hurtPlayer(1); hit = true;
        }
        if (hit || pr.ttl <= 0) projectiles.splice(i, 1);
      }

      const targetRule = (sc.rules || []).find(r => r.enabled && r.when === "score_target" && r.then === "win_game");
      if (targetRule && score >= (targetRule.targetValue || PROJECT.hud.targetScore)) {
        playing = false; statusMsg.textContent = "You Win! Final Score: " + score; startBtn.textContent = "Play Again"; overlay.classList.remove("hidden"); beep(440, 880, 0.4, "triangle");
      }
    }
    hudLeft.textContent = "Score: " + score + (PROJECT.hud.showTimer && PROJECT.hud.timerSeconds > 0 ? "  ·  Time: " + Math.ceil(timer) + "s" : "");
    hudRight.textContent = "HP: " + health + "/" + PROJECT.hud.startHealth;
  }

  ctx.fillStyle = sc.backgroundColor || "#0f172a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const lyr of ["background", "ground"]) {
    for (const t of tiles) {
      if ((t.layer || "ground") !== lyr) continue;
      ctx.fillStyle = t.color;
      ctx.fillRect(t.col * 40, t.row * 40, 40, 40);
    }
  }
  for (const a of actors) {
    if (!a.alive || a._isTileProxy) continue;
    ctx.fillStyle = a.color;
    if (a.shape === "sphere" || a.kind === "coin") {
      ctx.beginPath(); ctx.arc(a.x, a.y, a.width / 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(a.x - a.width / 2, a.y - a.height / 2, a.width, a.height);
    }
  }
  for (const t of tiles) {
    if (t.layer !== "foreground") continue;
    ctx.fillStyle = t.color;
    ctx.fillRect(t.col * 40, t.row * 40, 40, 40);
  }
  for (const pr of projectiles) {
    ctx.fillStyle = pr.color;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 5, 0, Math.PI * 2); ctx.fill();
  }
  requestAnimationFrame(loop);
}
loadScene(0);
requestAnimationFrame(loop);
</script>
</body>
</html>`;
}
