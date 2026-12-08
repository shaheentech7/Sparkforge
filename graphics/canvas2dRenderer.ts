import {
  GameScene,
  GraphicsQuality,
  RuntimeActor,
  SceneObject,
  TileCell,
  TileLayerId,
} from "../types/game";
import { computeAutoTileNeighbors } from "./autotile";
import { computeTimeOfDayAtmosphere } from "./terrain";

export function drawParallaxBackdrop2D(
  ctx: CanvasRenderingContext2D,
  scene: GameScene,
  width: number,
  height: number,
  cameraOffsetX: number,
  quality: GraphicsQuality,
) {
  const tod = scene.timeOfDay ?? 13.5;
  const atm = computeTimeOfDayAtmosphere(tod);
  const bgBase = scene.backgroundColor || "#0f172a";

  // Sky / backdrop gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  if (scene.parallaxEnabled !== false) {
    grad.addColorStop(0, bgBase);
    grad.addColorStop(1, atm.isNight ? "#090d1f" : "#1e293b");
  } else {
    grad.addColorStop(0, bgBase);
    grad.addColorStop(1, bgBase);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (scene.parallaxEnabled === false || quality === "low") return;

  // Far Stars / Clouds
  ctx.save();
  if (atm.isNight || bgBase.startsWith("#0") || bgBase.startsWith("#1")) {
    ctx.fillStyle = "rgba(248, 250, 252, 0.35)";
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 97 - cameraOffsetX * 0.08) % width + width) % width;
      const sy = (i * 53) % (height * 0.55);
      ctx.fillRect(sx, sy, (i % 2) + 1.5, (i % 2) + 1.5);
    }
  }

  // Far mountain ridge (0.15x parallax)
  ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = -40; x <= width + 80; x += 60) {
    const worldX = x + cameraOffsetX * 0.15;
    const hOffset = Math.sin(worldX * 0.012) * 42 + Math.cos(worldX * 0.025) * 20;
    ctx.lineTo(x, height * 0.62 - hOffset);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();

  // Midground hills (0.35x parallax)
  if (quality === "high" || quality === "ultra") {
    ctx.fillStyle = "rgba(51, 65, 85, 0.38)";
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = -40; x <= width + 80; x += 48) {
      const worldX = x + cameraOffsetX * 0.35;
      const hOffset = Math.cos(worldX * 0.018) * 28 + Math.sin(worldX * 0.04) * 14;
      ctx.lineTo(x, height * 0.78 - hOffset);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawTileLayer2D(
  ctx: CanvasRenderingContext2D,
  tiles: TileCell[],
  layer: TileLayerId,
  tileSize = 40,
  autoTile = true,
) {
  const layerTiles = tiles.filter((t) => (t.layer ?? "ground") === layer);
  if (layerTiles.length === 0) return;

  ctx.save();
  if (layer === "background") ctx.globalAlpha = 0.45;
  if (layer === "foreground") ctx.globalAlpha = 0.85;

  for (const tile of layerTiles) {
    const x = tile.col * tileSize;
    const y = tile.row * tileSize;
    const nb = autoTile
      ? computeAutoTileNeighbors(tiles, tile.col, tile.row, layer)
      : { top: true, right: true, bottom: true, left: true, mask: 15 };

    ctx.fillStyle = tile.color;
    const rTL = !nb.top && !nb.left ? 7 : 0;
    const rTR = !nb.top && !nb.right ? 7 : 0;
    const rBR = !nb.bottom && !nb.right ? 7 : 0;
    const rBL = !nb.bottom && !nb.left ? 7 : 0;

    ctx.beginPath();
    ctx.roundRect(x, y, tileSize, tileSize, [rTL, rTR, rBR, rBL]);
    ctx.fill();

    // Auto-tile exposed top rim highlight + brick seam lines
    if (autoTile && !nb.top) {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(x + (rTL ? 3 : 0), y, tileSize - (rTL ? 3 : 0) - (rTR ? 3 : 0), 5);
    }
    ctx.strokeStyle = "rgba(15,23,42,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1);
  }
  ctx.restore();
}

export function drawActor2D(
  ctx: CanvasRenderingContext2D,
  obj: SceneObject | RuntimeActor,
  elapsed: number,
  colorBlindSafe: boolean,
  isPlaying: boolean,
) {
  if (obj.visible === false) return;
  const runtime = obj as Partial<RuntimeActor>;
  if (runtime.alive === false) return;

  // Hide light gizmos during Play mode (only their glow halo renders)
  if (obj.kind === "light" && isPlaying) return;

  const w = obj.width * obj.scaleX;
  const h = obj.height * obj.scaleY;
  const sx = runtime.squashX ?? 1;
  const sy = runtime.squashY ?? 1;
  const bob = obj.animStyle === "bob" ? Math.sin(elapsed * 4 + obj.x * 0.05) * 4 : 0;

  ctx.save();
  ctx.translate(obj.x, obj.y + bob);
  ctx.rotate((obj.rotation * Math.PI) / 180);
  ctx.scale(sx, sy);

  const fill = (runtime.hitFlashTimer ?? 0) > 0 ? "#ffffff" : obj.color;
  ctx.fillStyle = fill;
  ctx.strokeStyle = "rgba(15,23,42,0.75)";
  ctx.lineWidth = 2;

  switch (obj.shape) {
    case "light_point":
    case "light_spot": {
      ctx.fillStyle = obj.color;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case "sprite_hero": {
      const moving = Math.abs(runtime.vx ?? 0) > 12 || Math.abs(runtime.vy ?? 0) > 12;
      const walkSwing = moving ? Math.sin(elapsed * 14) * 3.5 : 0;
      // Legs
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(-w * 0.28, h * 0.32 + walkSwing * 0.5, w * 0.2, h * 0.2);
      ctx.fillRect(w * 0.08, h * 0.32 - walkSwing * 0.5, w * 0.2, h * 0.2);
      // Body
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h * 0.86, 8);
      ctx.fill();
      ctx.stroke();
      // Highlight bevel
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.fillRect(-w * 0.38, -h * 0.44, w * 0.76, 4);
      // Visor
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(-w * 0.34, -h * 0.28, w * 0.68, h * 0.26, 4);
      ctx.fill();
      // Eyes
      ctx.fillStyle = "#f8fafc";
      const dir = (runtime.facingX ?? 1) >= 0 ? 2 : -2;
      ctx.beginPath();
      ctx.arc(-w * 0.12 + dir, -h * 0.15, 2.5, 0, Math.PI * 2);
      ctx.arc(w * 0.14 + dir, -h * 0.15, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "sprite_slime": {
      ctx.beginPath();
      ctx.arc(0, h * 0.1, w * 0.48, Math.PI, 0);
      ctx.lineTo(w * 0.48, h * 0.48);
      ctx.lineTo(-w * 0.48, h * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(-w * 0.16, 0, 3.5, 0, Math.PI * 2);
      ctx.arc(w * 0.16, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(-w * 0.16, 0, 1.6, 0, Math.PI * 2);
      ctx.arc(w * 0.16, 0, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "sprite_gem":
    case "crystal": {
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(w / 2, 0);
      ctx.lineTo(0, h / 2);
      ctx.lineTo(-w / 2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.4)";
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(w * 0.25, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "sprite_flag": {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-3, -h / 2, 5, h);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(2, -h / 2 + 2);
      ctx.lineTo(w * 0.55, -h / 2 + 12);
      ctx.lineTo(2, -h / 2 + 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "sprite_crate": {
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, -h / 2 + 4);
      ctx.lineTo(w / 2 - 4, h / 2 - 4);
      ctx.moveTo(w / 2 - 4, -h / 2 + 4);
      ctx.lineTo(-w / 2 + 4, h / 2 - 4);
      ctx.stroke();
      break;
    }
    case "sphere": {
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 4);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }

  if (colorBlindSafe) {
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tag =
      obj.kind === "player"
        ? "P"
        : obj.kind === "enemy" || obj.kind === "shooter"
          ? "!"
          : obj.kind === "coin"
            ? "+"
            : obj.kind === "goal"
              ? "★"
              : "";
    if (tag) ctx.fillText(tag, 0, h * 0.25);
  }

  ctx.restore();
}

export function draw2DGlowPass(
  ctx: CanvasRenderingContext2D,
  actors: Array<SceneObject | RuntimeActor>,
  projectiles: Array<{ x: number; y: number; color: string }>,
  quality: GraphicsQuality,
) {
  if (quality === "low") return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const a of actors) {
    if (a.visible === false) continue;
    if ((a as Partial<RuntimeActor>).alive === false) continue;
    const isGlowTarget =
      a.kind === "light" ||
      a.kind === "coin" ||
      a.kind === "goal" ||
      a.kind === "player" ||
      (a.material?.emissiveIntensity ?? 0) > 0.35;
    if (!isGlowTarget) continue;

    const radius = a.kind === "light" ? 115 : a.kind === "player" ? 48 : 38;
    const alpha = a.kind === "light" ? 0.34 : 0.2;
    const grad = ctx.createRadialGradient(a.x, a.y, 2, a.x, a.y, radius);
    grad.addColorStop(0, `${a.color}66`);
    grad.addColorStop(0.5, `${a.color}22`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha * 2.2;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(a.x, a.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of projectiles) {
    const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 22);
    grad.addColorStop(0, `${p.color}88`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
