import {
  GameScene,
  InputState,
  ParticleStyle,
  RuntimeActor,
  RuntimeParticle,
  RuntimeState,
  SceneObject,
  SparkProject,
  ThenAction,
  WhenThenRule,
} from "../types/game";
import { sampleTerrainHeight } from "../graphics/terrain";

const MAX_PARTICLES = 180;

export function getActiveScene(project: SparkProject, sceneId?: string): GameScene {
  const id = sceneId ?? project.activeSceneId;
  return project.scenes.find((s) => s.id === id) ?? project.scenes[0];
}

function toRuntimeActor(obj: SceneObject): RuntimeActor {
  return {
    ...obj,
    vx: 0,
    vy: 0,
    vz: 0,
    originX: obj.x,
    originY: obj.y,
    originZ: obj.z,
    grounded: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    facingX: 1,
    facingZ: -1,
    shootTimer: obj.shootInterval > 0 ? obj.shootInterval * 0.5 : 1.5,
    hitFlashTimer: 0,
    squashX: 1,
    squashY: 1,
    alive: true,
    patrolDir: 1,
  };
}

export function createRuntimeState(
  project: SparkProject,
  sceneIndex?: number,
  carryStats?: { score: number; bestScore: number; health: number; lives: number },
): RuntimeState {
  const activeIdx = project.scenes.findIndex((s) => s.id === project.activeSceneId);
  const resolvedIdx = sceneIndex ?? (activeIdx >= 0 ? activeIdx : 0);
  const safeIndex = Math.max(0, Math.min(resolvedIdx, project.scenes.length - 1));
  const scene = project.scenes[safeIndex];
  const actors = scene.objects.filter((o) => o.visible !== false).map(toRuntimeActor);

  // Add solid tilemap cells (ground layer) as static platforms in 2D
  if (project.dimension === "2d" && scene.tiles.length > 0) {
    const tileSize = 40;
    for (const tile of scene.tiles) {
      if (!tile.solid || (tile.layer && tile.layer !== "ground")) continue;
      actors.push(
        toRuntimeActor({
          id: `tile_${tile.col}_${tile.row}`,
          name: "Tile",
          kind: "platform",
          shape: "box",
          x: tile.col * tileSize + tileSize / 2,
          y: tile.row * tileSize + tileSize / 2,
          z: 0,
          width: tileSize,
          height: tileSize,
          depth: tileSize,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          scaleZ: 1,
          color: tile.color,
          behavior: "platform",
          speed: 0,
          jumpForce: 0,
          hp: 1,
          points: 0,
          patrolRange: 0,
          shootInterval: 0,
          particleEffect: "none",
          animStyle: "none",
        }),
      );
    }
  }

  const startDialogue = scene.dialogues.find((d) => d.trigger === "on_start") ?? null;

  return {
    phase: "playing",
    sceneIndex: safeIndex,
    sceneId: scene.id,
    actors,
    projectiles: [],
    particles: [],
    popups: [],
    score: carryStats?.score ?? 0,
    bestScore: carryStats?.bestScore ?? 0,
    health: carryStats?.health ?? project.hud.startHealth,
    maxHealth: project.hud.startHealth,
    lives: carryStats?.lives ?? project.hud.startLives,
    timeRemaining: project.hud.timerSeconds,
    elapsed: 0,
    every2sAccum: 0,
    damageCooldown: 0,
    shakeTrauma: 0,
    hitstopTimer: 0,
    activeDialogue: startDialogue,
    shownDialogueIds: startDialogue ? [startDialogue.id] : [],
    events: [],
    scriptError: null,
    statusMessage: "",
  };
}

export function spawnParticles(
  state: RuntimeState,
  x: number,
  y: number,
  z: number,
  style: ParticleStyle,
  baseColor: string,
  dimension: "2d" | "3d",
) {
  if (style === "none") return;
  const count = style === "explosion" ? 18 : style === "sparkles" ? 12 : 8;
  const speedScale = dimension === "3d" ? 4.5 : 140;

  for (let i = 0; i < count; i++) {
    if (state.particles.length >= MAX_PARTICLES) {
      state.particles.shift();
    }
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const speed = (0.4 + Math.random() * 0.8) * speedScale;
    const color =
      style === "smoke"
        ? "#94a3b8"
        : style === "explosion"
          ? i % 2 === 0
            ? "#f97316"
            : "#facc15"
          : baseColor;

    const p: RuntimeParticle = {
      x,
      y,
      z,
      vx: Math.cos(angle) * speed,
      vy:
        dimension === "3d"
          ? style === "smoke"
            ? 1.5 + Math.random() * 2
            : 2 + Math.random() * 4
          : style === "smoke"
            ? -40 - Math.random() * 50
            : Math.sin(angle) * speed - 40,
      vz: dimension === "3d" ? Math.sin(angle) * speed : 0,
      size: style === "smoke" ? (dimension === "3d" ? 0.32 : 8) : dimension === "3d" ? 0.18 : 5,
      color,
      life: style === "smoke" ? 0.7 : 0.48,
      maxLife: style === "smoke" ? 0.7 : 0.48,
    };
    state.particles.push(p);
  }
}

function addPopup(state: RuntimeState, x: number, y: number, z: number, text: string, color: string) {
  state.popups.push({
    id: `pop_${Math.random().toString(36).slice(2, 8)}`,
    x,
    y,
    z,
    text,
    color,
    life: 0.75,
  });
}

function overlaps2D(a: RuntimeActor, b: RuntimeActor): boolean {
  const aw = (a.width * a.scaleX) / 2;
  const ah = (a.height * a.scaleY) / 2;
  const bw = (b.width * b.scaleX) / 2;
  const bh = (b.height * b.scaleY) / 2;
  return (
    Math.abs(a.x - b.x) < aw + bw &&
    Math.abs(a.y - b.y) < ah + bh
  );
}

function overlaps3D(a: RuntimeActor, b: RuntimeActor): boolean {
  const aw = (a.width * a.scaleX) / 2;
  const ah = (a.height * a.scaleY) / 2;
  const ad = (a.depth * a.scaleZ) / 2;
  const bw = (b.width * b.scaleX) / 2;
  const bh = (b.height * b.scaleY) / 2;
  const bd = (b.depth * b.scaleZ) / 2;
  const ay = a.y + ah;
  const by = b.y + bh;
  return (
    Math.abs(a.x - b.x) < aw + bw &&
    Math.abs(ay - by) < ah + bh &&
    Math.abs(a.z - b.z) < ad + bd
  );
}

function executeAction(
  state: RuntimeState,
  project: SparkProject,
  scene: GameScene,
  player: RuntimeActor | undefined,
  action: ThenAction,
  rule: WhenThenRule,
  otherActor?: RuntimeActor,
) {
  if (rule.sound && rule.sound !== "none") {
    state.events.push({ type: "sound", sound: rule.sound });
  }
  if (player && rule.particles && rule.particles !== "none") {
    const target = otherActor ?? player;
    spawnParticles(state, target.x, target.y, target.z, rule.particles, target.color, project.dimension);
  }

  switch (action) {
    case "jump": {
      if (!player) return;
      if (project.dimension === "2d") {
        if (project.mode2d === "topdown") return;
        if (player.grounded || player.coyoteTimer > 0) {
          player.vy = -(player.jumpForce || 480);
          player.grounded = false;
          player.coyoteTimer = 0;
          player.squashX = 0.84;
          player.squashY = 1.2;
        }
      } else {
        if (player.grounded || player.coyoteTimer > 0) {
          player.vy = player.jumpForce || 9.5;
          player.grounded = false;
          player.coyoteTimer = 0;
        }
      }
      break;
    }
    case "add_score_remove": {
      const pts = Number(rule.param) || otherActor?.points || 1;
      state.score += pts;
      state.bestScore = Math.max(state.bestScore, state.score);
      if (otherActor && otherActor.alive) {
        otherActor.alive = false;
        addPopup(state, otherActor.x, otherActor.y, otherActor.z, `+${pts}`, "#facc15");
      }
      break;
    }
    case "take_damage": {
      if (!player || state.damageCooldown > 0) return;
      const dmg = Number(rule.param) || 1;
      state.health = Math.max(0, state.health - dmg);
      state.damageCooldown = 0.75;
      player.hitFlashTimer = 0.18;
      if (project.cameraShake) {
        state.shakeTrauma = Math.min(1, state.shakeTrauma + 0.55);
      }
      state.hitstopTimer = 0.04;
      addPopup(state, player.x, player.y, player.z, `-${dmg} HP`, "#ef4444");
      break;
    }
    case "heal": {
      const amt = Number(rule.param) || 1;
      state.health = Math.min(state.maxHealth, state.health + amt);
      if (player) addPopup(state, player.x, player.y, player.z, `+${amt} HP`, "#10b981");
      break;
    }
    case "win_game": {
      state.phase = "victory";
      state.bestScore = Math.max(state.bestScore, state.score);
      state.statusMessage = "You reached the goal!";
      state.events.push({ type: "sound", sound: "win" });
      break;
    }
    case "game_over": {
      if (state.lives > 1) {
        state.lives -= 1;
        state.health = state.maxHealth;
        if (player) {
          player.x = player.originX;
          player.y = player.originY;
          player.z = player.originZ;
          player.vx = 0;
          player.vy = 0;
          player.vz = 0;
        }
        addPopup(state, player?.x ?? 200, player?.y ?? 200, player?.z ?? 0, "Respawn!", "#f59e0b");
      } else {
        state.lives = 0;
        state.phase = "gameover";
        state.statusMessage = "Game Over — Try again!";
        state.events.push({ type: "sound", sound: "lose" });
      }
      break;
    }
    case "next_scene": {
      if (state.sceneIndex + 1 < project.scenes.length) {
        const nextState = createRuntimeState(project, state.sceneIndex + 1, {
          score: state.score,
          bestScore: state.bestScore,
          health: state.health,
          lives: state.lives,
        });
        Object.assign(state, nextState);
      } else {
        state.phase = "victory";
        state.bestScore = Math.max(state.bestScore, state.score);
        state.statusMessage = "All levels cleared!";
        state.events.push({ type: "sound", sound: "win" });
      }
      break;
    }
    case "play_sound": {
      break;
    }
    case "spawn_particles": {
      break;
    }
    case "show_dialogue": {
      const dlg = scene.dialogues.find(
        (d) => !state.shownDialogueIds.includes(d.id) && (d.trigger === "on_interact" || d.trigger === "on_goal"),
      );
      if (dlg) {
        state.activeDialogue = dlg;
        state.shownDialogueIds.push(dlg.id);
      }
      break;
    }
    case "shoot": {
      if (!player) return;
      const speed = project.dimension === "3d" ? 18 : 440;
      state.projectiles.push({
        id: `proj_${Math.random().toString(36).slice(2, 8)}`,
        x: player.x,
        y: project.dimension === "3d" ? player.y + (player.height * player.scaleY) / 2 : player.y,
        z: player.z,
        vx: project.dimension === "3d" ? player.facingX * speed : (player.facingX || 1) * speed,
        vy: 0,
        vz: project.dimension === "3d" ? player.facingZ * speed : 0,
        fromPlayer: true,
        color: "#38bdf8",
        ttl: 2.0,
      });
      state.events.push({ type: "sound", sound: "shoot" });
      break;
    }
  }
}

export function stepSimulation(
  state: RuntimeState,
  input: InputState,
  rawDt: number,
  project: SparkProject,
): RuntimeState {
  state.events = [];
  if (state.phase !== "playing") return state;

  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

  // Decay trauma & hit flash even during brief hitstop
  state.shakeTrauma = Math.max(0, state.shakeTrauma - dt * 1.8);
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return state;
  }

  // Pause simulation while reading dialogue
  if (state.activeDialogue) {
    if (input.jumpJustPressed || input.actionJustPressed) {
      state.activeDialogue = null;
    }
    return state;
  }

  const scene = getActiveScene(project, state.sceneId);
  state.elapsed += dt;
  state.every2sAccum += dt;
  if (state.damageCooldown > 0) state.damageCooldown = Math.max(0, state.damageCooldown - dt);

  if (project.hud.showTimer && project.hud.timerSeconds > 0) {
    state.timeRemaining = Math.max(0, state.timeRemaining - dt);
  }

  const player = state.actors.find((a) => a.alive && (a.behavior === "player" || a.kind === "player"));
  const is2D = project.dimension === "2d";

  // Player Movement & Physics
  if (player) {
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);
    if (input.jumpJustPressed) {
      player.jumpBufferTimer = 0.12;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    const moveSpeed = player.speed || (is2D ? 240 : 7.5);
    const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    if (is2D) {
      if (project.mode2d === "topdown") {
        const len = Math.hypot(ix, iy) || 1;
        player.vx = (ix / len) * moveSpeed;
        player.vy = (iy / len) * moveSpeed;
        if (ix !== 0 || iy !== 0) {
          player.facingX = ix !== 0 ? Math.sign(ix) : player.facingX;
        }
        // Horizontal move + collision (never lock player if overlapping at spawn)
        const prevTopOverlapX = state.actors.filter(
          (solid) => solid.alive && solid !== player && (solid.behavior === "platform" || solid.behavior === "obstacle") && overlaps2D(player, solid),
        );
        player.x += player.vx * dt;
        player.x = Math.max(20, Math.min(project.resolution.width - 20, player.x));
        for (const solid of state.actors) {
          if (!solid.alive || solid === player) continue;
          if (solid.behavior !== "platform" && solid.behavior !== "obstacle") continue;
          if (prevTopOverlapX.includes(solid)) continue;
          if (overlaps2D(player, solid)) {
            player.x -= player.vx * dt;
            break;
          }
        }
        // Vertical move + collision
        const prevTopOverlapY = state.actors.filter(
          (solid) => solid.alive && solid !== player && (solid.behavior === "platform" || solid.behavior === "obstacle") && overlaps2D(player, solid),
        );
        player.y += player.vy * dt;
        player.y = Math.max(20, Math.min(project.resolution.height - 20, player.y));
        for (const solid of state.actors) {
          if (!solid.alive || solid === player) continue;
          if (solid.behavior !== "platform" && solid.behavior !== "obstacle") continue;
          if (prevTopOverlapY.includes(solid)) continue;
          if (overlaps2D(player, solid)) {
            player.y -= player.vy * dt;
            break;
          }
        }
      } else {
        // Platformer or Runner
        if (project.mode2d === "runner") {
          player.vx = moveSpeed * 0.85 + ix * (moveSpeed * 0.45);
        } else {
          player.vx = ix * moveSpeed;
        }
        if (ix !== 0) player.facingX = Math.sign(ix);

        const gravity = project.gravity || 980;
        player.vy += gravity * dt;

        // Variable jump cut
        if (!input.jumpHeld && player.vy < -120) {
          player.vy *= 0.65;
        }

        const wasGrounded = player.grounded;
        if (wasGrounded) {
          player.coyoteTimer = 0.1;
        } else {
          player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
        }

        // Move X (use 3px Y foot margin so standing on top of ground never triggers wall-snap)
        const aw = (player.width * player.scaleX) / 2;
        const ah = (player.height * player.scaleY) / 2;
        const alreadyInsideX = state.actors.filter(
          (plat) => plat.alive && plat !== player && (plat.behavior === "platform" || plat.behavior === "mover") && overlaps2D(player, plat),
        );
        player.x += player.vx * dt;
        for (const plat of state.actors) {
          if (!plat.alive || plat === player) continue;
          if (plat.behavior !== "platform" && plat.behavior !== "mover") continue;
          if (alreadyInsideX.includes(plat)) continue;
          const bw = (plat.width * plat.scaleX) / 2;
          const bh = (plat.height * plat.scaleY) / 2;
          if (Math.abs(player.x - plat.x) < aw + bw && Math.abs(player.y - plat.y) < Math.max(1, ah + bh - 3)) {
            if (player.vx > 0) {
              player.x = plat.x - bw - aw;
            } else if (player.vx < 0) {
              player.x = plat.x + bw + aw;
            }
          }
        }

        // Move Y
        player.y += player.vy * dt;
        player.grounded = false;

        for (const plat of state.actors) {
          if (!plat.alive || plat === player) continue;
          if (plat.behavior !== "platform" && plat.behavior !== "mover") continue;
          if (overlaps2D(player, plat)) {
            if (player.vy >= 0) {
              player.y = plat.y - (plat.height * plat.scaleY) / 2 - (player.height * player.scaleY) / 2;
              if (!wasGrounded && player.vy > 180) {
                player.squashX = 1.22;
                player.squashY = 0.78;
              }
              player.vy = 0;
              player.grounded = true;
            } else {
              player.y = plat.y + (plat.height * plat.scaleY) / 2 + (player.height * player.scaleY) / 2;
              player.vy = 0;
            }
          }
        }

        // Floor boundary safety at bottom of world
        const floorY = project.resolution.height - (player.height * player.scaleY) / 2;
        if (player.y >= floorY) {
          if (!wasGrounded && player.vy > 180) {
            player.squashX = 1.22;
            player.squashY = 0.78;
          }
          player.y = floorY;
          player.vy = 0;
          player.grounded = true;
        }
        player.x = Math.max(20, Math.min(project.resolution.width - 20, player.x));
      }
    } else {
      // 3D Physics (Y-up, ground at y = 0)
      // Carry player if standing atop a moving platform before computing new step
      const playerW = (player.width * player.scaleX) / 2;
      const playerH = player.height * player.scaleY;
      const playerD = (player.depth * player.scaleZ) / 2;

      const moveX = ix;
      const moveZ = iy;
      const len = Math.hypot(moveX, moveZ) || 1;
      player.vx = (moveX / len) * moveSpeed;
      player.vz = (moveZ / len) * moveSpeed;
      if (moveX !== 0 || moveZ !== 0) {
        player.facingX = moveX / len;
        player.facingZ = moveZ / len;
        player.rotation = (Math.atan2(player.facingX, player.facingZ) * 180) / Math.PI;
      }

      const gravity3D = (project.gravity || 980) / 42;
      player.vy -= gravity3D * dt;

      if (player.grounded) {
        player.coyoteTimer = 0.1;
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }

      // Separate X movement + wall resolution
      player.x = Math.max(-22, Math.min(22, player.x + player.vx * dt));
      for (const plat of state.actors) {
        if (!plat.alive || plat === player || plat.kind === "terrain") continue;
        if (plat.behavior !== "platform" && plat.behavior !== "mover") continue;
        const bw = (plat.width * plat.scaleX) / 2;
        const bh = plat.height * plat.scaleY;
        const bd = (plat.depth * plat.scaleZ) / 2;
        const platTop = plat.y + bh;
        if (
          player.y < platTop - 0.35 &&
          player.y + playerH > plat.y + 0.05 &&
          Math.abs(player.x - plat.x) < playerW + bw &&
          Math.abs(player.z - plat.z) < playerD + bd
        ) {
          if (player.vx > 0) player.x = plat.x - bw - playerW;
          else if (player.vx < 0) player.x = plat.x + bw + playerW;
        }
      }

      // Separate Z movement + wall resolution
      player.z = Math.max(-22, Math.min(22, player.z + player.vz * dt));
      for (const plat of state.actors) {
        if (!plat.alive || plat === player || plat.kind === "terrain") continue;
        if (plat.behavior !== "platform" && plat.behavior !== "mover") continue;
        const bw = (plat.width * plat.scaleX) / 2;
        const bh = plat.height * plat.scaleY;
        const bd = (plat.depth * plat.scaleZ) / 2;
        const platTop = plat.y + bh;
        if (
          player.y < platTop - 0.35 &&
          player.y + playerH > plat.y + 0.05 &&
          Math.abs(player.x - plat.x) < playerW + bw &&
          Math.abs(player.z - plat.z) < playerD + bd
        ) {
          if (player.vz > 0) player.z = plat.z - bd - playerD;
          else if (player.vz < 0) player.z = plat.z + bd + playerD;
        }
      }

      // Vertical Y movement + terrain + platform landing
      player.y += player.vy * dt;
      player.grounded = false;
      let groundLevel = 0;
      for (const terrain of state.actors) {
        if (!terrain.alive || terrain.kind !== "terrain") continue;
        const tw = terrain.width * terrain.scaleX;
        const td = terrain.depth * terrain.scaleZ;
        const lx = player.x - terrain.x;
        const lz = player.z - terrain.z;
        if (Math.abs(lx) <= tw / 2 && Math.abs(lz) <= td / 2) {
          const th = terrain.y + sampleTerrainHeight(lx, lz, tw, td, terrain.height * terrain.scaleY);
          if (th > groundLevel) groundLevel = th;
        }
      }

      if (player.y <= groundLevel) {
        player.y = groundLevel;
        player.vy = 0;
        player.grounded = true;
      }

      for (const plat of state.actors) {
        if (!plat.alive || plat === player || plat.kind === "terrain") continue;
        if (plat.behavior !== "platform" && plat.behavior !== "mover") continue;
        if (overlaps3D(player, plat)) {
          const platTop = plat.y + plat.height * plat.scaleY;
          if (player.vy <= 0 && player.y >= platTop - 0.95) {
            player.y = platTop;
            player.vy = 0;
            player.grounded = true;
          } else if (player.vy > 0 && player.y < plat.y) {
            player.y = Math.max(groundLevel, plat.y - playerH);
            player.vy = 0;
          }
        }
      }
    }
  }

  // Non-player behaviors (Patrol, Chase, Mover, Shooter)
  for (const actor of state.actors) {
    if (!actor.alive || actor === player) continue;
    actor.hitFlashTimer = Math.max(0, actor.hitFlashTimer - dt);

    if (actor.behavior === "enemy_patrol") {
      const spd = actor.speed || (is2D ? 95 : 2.8);
      const range = actor.patrolRange || (is2D ? 90 : 4.5);
      actor.x += actor.patrolDir * spd * dt;
      if (actor.x > actor.originX + range) {
        actor.x = actor.originX + range;
        actor.patrolDir = -1;
      } else if (actor.x < actor.originX - range) {
        actor.x = actor.originX - range;
        actor.patrolDir = 1;
      }
    } else if (actor.behavior === "enemy_chase" && player) {
      const spd = actor.speed || (is2D ? 85 : 2.6);
      const dx = player.x - actor.x;
      const dy = is2D && project.mode2d === "topdown" ? player.y - actor.y : 0;
      const dz = is2D ? 0 : player.z - actor.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 0.2 && dist < (is2D ? 360 : 18)) {
        actor.x += (dx / dist) * spd * dt;
        actor.y += (dy / dist) * spd * dt;
        actor.z += (dz / dist) * spd * dt;
      }
    } else if (actor.behavior === "mover") {
      const prevX = actor.x;
      const spd = actor.speed || (is2D ? 80 : 2.2);
      const range = actor.patrolRange || (is2D ? 110 : 5);
      actor.x += actor.patrolDir * spd * dt;
      if (actor.x > actor.originX + range) {
        actor.x = actor.originX + range;
        actor.patrolDir = -1;
      } else if (actor.x < actor.originX - range) {
        actor.x = actor.originX - range;
        actor.patrolDir = 1;
      }
      // Carry player smoothly when standing atop moving platform
      if (player && player.grounded) {
        const moveDelta = actor.x - prevX;
        if (is2D && project.mode2d !== "topdown") {
          const pw = (player.width * player.scaleX) / 2;
          const bw = (actor.width * actor.scaleX) / 2;
          const playerBottom = player.y + (player.height * player.scaleY) / 2;
          const platTop = actor.y - (actor.height * actor.scaleY) / 2;
          if (Math.abs(playerBottom - platTop) < 4 && Math.abs(player.x - actor.x) <= pw + bw + 4) {
            player.x += moveDelta;
          }
        } else if (!is2D) {
          const pw = (player.width * player.scaleX) / 2;
          const pd = (player.depth * player.scaleZ) / 2;
          const bw = (actor.width * actor.scaleX) / 2;
          const bd = (actor.depth * actor.scaleZ) / 2;
          const platTop = actor.y + actor.height * actor.scaleY;
          if (
            Math.abs(player.y - platTop) < 0.15 &&
            Math.abs(player.x - actor.x) <= pw + bw + 0.1 &&
            Math.abs(player.z - actor.z) <= pd + bd + 0.1
          ) {
            player.x += moveDelta;
          }
        }
      }
    } else if (actor.behavior === "shooter" && player) {
      actor.shootTimer -= dt;
      if (actor.shootTimer <= 0) {
        actor.shootTimer = actor.shootInterval || 2.0;
        const dx = player.x - actor.x;
        const dy = is2D ? player.y - actor.y : 0;
        const dz = is2D ? 0 : player.z - actor.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const spd = is2D ? 220 : 8;
        state.projectiles.push({
          id: `proj_${Math.random().toString(36).slice(2, 8)}`,
          x: actor.x,
          y: is2D ? actor.y : actor.y + (actor.height * actor.scaleY) / 2,
          z: actor.z,
          vx: (dx / dist) * spd,
          vy: (dy / dist) * spd,
          vz: (dz / dist) * spd,
          fromPlayer: false,
          color: "#f97316",
          ttl: 3.0,
        });
        state.events.push({ type: "sound", sound: "shoot" });
      }
    }
  }

  // Update projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.ttl -= dt;

    let hit = false;
    if (p.fromPlayer) {
      for (const actor of state.actors) {
        if (!actor.alive) continue;
        if (actor.behavior !== "enemy_patrol" && actor.behavior !== "enemy_chase" && actor.behavior !== "shooter") {
          continue;
        }
        const radius = is2D ? (actor.width * actor.scaleX) / 2 + 8 : (actor.width * actor.scaleX) / 2 + 0.5;
        const dist = is2D
          ? Math.hypot(p.x - actor.x, p.y - actor.y)
          : Math.hypot(p.x - actor.x, p.z - actor.z);
        if (dist < radius) {
          actor.hp -= 1;
          actor.hitFlashTimer = 0.14;
          spawnParticles(state, actor.x, actor.y, actor.z, "explosion", actor.color, project.dimension);
          if (actor.hp <= 0) {
            actor.alive = false;
            state.score += actor.points || 2;
            state.bestScore = Math.max(state.bestScore, state.score);
            addPopup(state, actor.x, actor.y, actor.z, `+${actor.points || 2}`, "#38bdf8");
          }
          state.events.push({ type: "sound", sound: "hit" });
          hit = true;
          break;
        }
      }
    } else if (player) {
      const radius = is2D ? (player.width * player.scaleX) / 2 + 6 : (player.width * player.scaleX) / 2 + 0.45;
      const dist = is2D
        ? Math.hypot(p.x - player.x, p.y - player.y)
        : Math.hypot(p.x - player.x, p.z - player.z);
      if (dist < radius && state.damageCooldown <= 0) {
        state.health = Math.max(0, state.health - 1);
        state.damageCooldown = 0.7;
        player.hitFlashTimer = 0.18;
        state.events.push({ type: "sound", sound: "hit" });
        addPopup(state, player.x, player.y, player.z, "-1 HP", "#ef4444");
        hit = true;
      }
    }

    if (hit || p.ttl <= 0) {
      state.projectiles.splice(i, 1);
    }
  }

  // Detect collisions for When/Then rules
  let touchedCoin: RuntimeActor | undefined;
  let touchedEnemy: RuntimeActor | undefined;
  let touchedGoal: RuntimeActor | undefined;
  let touchedObstacle: RuntimeActor | undefined;

  if (player) {
    for (const actor of state.actors) {
      if (!actor.alive || actor === player) continue;
      const hit = is2D ? overlaps2D(player, actor) : overlaps3D(player, actor);
      if (!hit) continue;
      if (actor.behavior === "collectible") {
        touchedCoin = actor;
      } else if (
        actor.behavior === "enemy_patrol" ||
        actor.behavior === "enemy_chase" ||
        actor.behavior === "shooter"
      ) {
        touchedEnemy = actor;
      } else if (actor.behavior === "goal") {
        touchedGoal = actor;
      } else if (actor.behavior === "obstacle") {
        touchedObstacle = actor;
      }
    }
  }

  const triggerEvery2s = state.every2sAccum >= 2.0;
  if (triggerEvery2s) state.every2sAccum -= 2.0;

  // Evaluate visual "When / Then" rules
  for (const rule of scene.rules) {
    if (!rule.enabled) continue;
    let fired = false;
    let targetActor: RuntimeActor | undefined;

    switch (rule.when) {
      case "key_space":
        if (input.jumpJustPressed || (player && player.jumpBufferTimer > 0 && player.grounded)) {
          fired = true;
          if (player) player.jumpBufferTimer = 0;
        }
        break;
      case "key_e":
        if (input.actionJustPressed) fired = true;
        break;
      case "touch_coin":
        if (touchedCoin) {
          fired = true;
          targetActor = touchedCoin;
        }
        break;
      case "touch_enemy":
        if (touchedEnemy && state.damageCooldown <= 0) {
          fired = true;
          targetActor = touchedEnemy;
        }
        break;
      case "touch_goal":
        if (touchedGoal) {
          fired = true;
          targetActor = touchedGoal;
        }
        break;
      case "touch_obstacle":
        if (touchedObstacle && state.damageCooldown <= 0) {
          fired = true;
          targetActor = touchedObstacle;
        }
        break;
      case "health_zero":
        if (state.health <= 0) fired = true;
        break;
      case "timer_zero":
        if (project.hud.showTimer && project.hud.timerSeconds > 0 && state.timeRemaining <= 0) fired = true;
        break;
      case "score_target":
        if (state.score >= (rule.targetValue ?? project.hud.targetScore)) fired = true;
        break;
      case "every_2s":
        if (triggerEvery2s) fired = true;
        break;
    }

    if (fired) {
      executeAction(state, project, scene, player, rule.then, rule, targetActor);
      if (state.phase !== "playing") break;
    }
  }

  // Fallback implicit health zero safeguard if user didn't add a rule
  if (state.phase === "playing" && state.health <= 0) {
    if (state.lives > 1) {
      state.lives -= 1;
      state.health = state.maxHealth;
      if (player) {
        player.x = player.originX;
        player.y = player.originY;
        player.z = player.originZ;
      }
    } else {
      state.lives = 0;
      state.phase = "gameover";
      state.statusMessage = "Out of health!";
      state.events.push({ type: "sound", sound: "lose" });
    }
  }

  // Optional Advanced JavaScript Hook
  if (state.phase === "playing" && scene.customScript.trim().length > 0 && !state.scriptError) {
    try {
      const fn = new Function(
        "api",
        `"use strict";\n${scene.customScript}`,
      );
      fn({
        dt,
        score: state.score,
        setScore: (v: number) => {
          state.score = v;
        },
        health: state.health,
        setHealth: (v: number) => {
          state.health = v;
        },
        player: player ?? null,
        actors: state.actors,
        win: () => {
          state.phase = "victory";
          state.statusMessage = "Victory!";
        },
        lose: () => {
          state.phase = "gameover";
          state.statusMessage = "Game Over!";
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Script error";
      state.scriptError = msg;
      state.events.push({ type: "error", message: msg });
    }
  }

  // Update particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (is2D) {
      p.vy += 180 * dt;
    } else {
      p.vy -= 5 * dt;
    }
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
    }
  }

  // Update floating popups
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.y += is2D ? -36 * dt : 1.4 * dt;
    pop.life -= dt;
    if (pop.life <= 0) {
      state.popups.splice(i, 1);
    }
  }

  return state;
}
