import test from "node:test";
import assert from "node:assert/strict";
import { createRuntimeState, stepSimulation } from "./simulation";
import { ASSET_PALETTE, createBlank2DProject, createBlank3DProject, createObjectFromPalette, GAME_TEMPLATES } from "../templates/presets";
import { buildPlayableHtmlExport, decodeProjectShareHash, encodeProjectShareHash } from "./exporter";
import { computeAutoTileNeighbors } from "../graphics/autotile";
import {
  applyLightingPresetToScene,
  computeTimeOfDayAtmosphere,
  resetSceneLighting,
  sampleTerrainHeight,
} from "../graphics/terrain";
import { InputState, TileCell } from "../types/game";
import {
  computeTutorialSummary,
  markTutorialCompleted,
  mergeTutorialIds,
  toggleTutorialCompletion,
} from "./tutorials";
import {
  BLUEPRINT_LIMITS,
  sanitizeFirestoreId,
  sanitizeProfilePayload,
  sanitizeProjectForFirestore,
  stripUndefinedDeep,
} from "../firebase/projectSync";
import { slugifyProjectTitle } from "./exporter";
import { duplicateProjectInStorage, loadProjects, renameProjectInStorage, saveProjectToStorage } from "./storage";

const idleInput: InputState = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpHeld: false,
  jumpJustPressed: false,
  actionJustPressed: false,
};

test("2D player jumps when Space rule triggers while grounded", () => {
  const proj = createBlank2DProject("Jump Test");
  const state = createRuntimeState(proj);
  for (let i = 0; i < 40; i++) {
    stepSimulation(state, idleInput, 0.016, proj);
  }
  const player = state.actors.find((a) => a.behavior === "player")!;
  assert.equal(player.grounded, true);

  stepSimulation(state, { ...idleInput, jumpJustPressed: true, jumpHeld: true }, 0.016, proj);
  assert.ok(player.vy < 0, "Expected upward velocity after jumping");
});

test("Touching a coin adds 1 score and removes the coin", () => {
  const proj = createBlank2DProject("Coin Test");
  const state = createRuntimeState(proj);
  const player = state.actors.find((a) => a.behavior === "player")!;
  const coin = state.actors.find((a) => a.behavior === "collectible")!;
  player.x = coin.x;
  player.y = coin.y;

  stepSimulation(state, idleInput, 0.016, proj);
  assert.equal(state.score, 1);
  assert.equal(coin.alive, false);
});

test("Health reaching 0 transitions to Game Over when lives = 1", () => {
  const proj = createBlank2DProject("GameOver Test");
  proj.hud.startLives = 1;
  proj.hud.startHealth = 1;
  const state = createRuntimeState(proj);
  state.health = 0;

  stepSimulation(state, idleInput, 0.016, proj);
  assert.equal(state.phase, "gameover");
});

test("3D project simulation clamps player to floor y >= 0 and supports jumping", () => {
  const proj = createBlank3DProject("3D Test");
  const state = createRuntimeState(proj);
  const player = state.actors.find((a) => a.behavior === "player")!;
  stepSimulation(state, idleInput, 0.016, proj);
  assert.equal(player.y, 0);
  assert.equal(player.grounded, true);

  stepSimulation(state, { ...idleInput, jumpJustPressed: true, jumpHeld: true }, 0.016, proj);
  assert.ok(player.vy > 0, "Expected positive Y velocity in 3D jump");
});

test("All 8 game templates build valid projects and export cleanly to HTML and share hashes", () => {
  assert.equal(GAME_TEMPLATES.length, 8);
  for (const tpl of GAME_TEMPLATES) {
    const p = tpl.create();
    assert.ok(p.scenes.length >= 1);
    const html = buildPlayableHtmlExport(p);
    assert.ok(html.includes("<!DOCTYPE html>"));
    assert.ok(html.includes(p.title));
    assert.ok(html.includes("_isTileProxy") && html.includes("enemy_chase") && html.includes("score_target"));
    const encoded = encodeProjectShareHash(p);
    const decoded = decodeProjectShareHash(`#project=${encoded}`);
    assert.equal(decoded?.title, p.title);
  }
});

test("computeAutoTileNeighbors returns 4-bit mask per layer", () => {
  const tiles: TileCell[] = [
    { col: 5, row: 5, color: "#334155", solid: true, layer: "ground" },
    { col: 5, row: 4, color: "#334155", solid: true, layer: "ground" }, // top
    { col: 6, row: 5, color: "#334155", solid: true, layer: "ground" }, // right
    { col: 5, row: 6, color: "#334155", solid: true, layer: "ground" }, // bottom
    { col: 4, row: 5, color: "#334155", solid: true, layer: "ground" }, // left
    { col: 10, row: 10, color: "#1e293b", solid: false, layer: "background" },
  ];
  const center = computeAutoTileNeighbors(tiles, 5, 5, "ground");
  assert.equal(center.mask, 15);
  assert.equal(center.top && center.right && center.bottom && center.left, true);

  const isolated = computeAutoTileNeighbors(tiles, 10, 10, "background");
  assert.equal(isolated.mask, 0);
});

test("2D background tile layer does not collide with player while ground layer does", () => {
  const proj = createBlank2DProject("Tile Layer Test");
  const sc = proj.scenes[0];
  sc.objects = sc.objects.filter((o) => o.behavior === "player");
  const player = sc.objects[0];
  player.x = 220;
  player.y = 200;

  // Place a background tile right under player (non-solid)
  sc.tiles = [{ col: 5, row: 6, color: "#475569", solid: false, layer: "background" }];
  const stateBg = createRuntimeState(proj);
  const pBg = stateBg.actors[0];
  for (let i = 0; i < 30; i++) {
    stepSimulation(stateBg, idleInput, 0.016, proj);
  }
  assert.ok(pBg.y > 240, "Player should fall past background-layer tiles");

  // Replace with solid ground tile
  sc.tiles = [{ col: 5, row: 6, color: "#475569", solid: true, layer: "ground" }];
  const stateGround = createRuntimeState(proj);
  const pGround = stateGround.actors[0];
  for (let i = 0; i < 30; i++) {
    stepSimulation(stateGround, idleInput, 0.016, proj);
  }
  assert.equal(pGround.grounded, true);
  assert.ok(pGround.y <= 240, "Player should land cleanly on ground-layer tile");
});

test("computeTimeOfDayAtmosphere distinguishes night, noon, and sunset", () => {
  const midnight = computeTimeOfDayAtmosphere(0);
  const noon = computeTimeOfDayAtmosphere(12);
  const sunset = computeTimeOfDayAtmosphere(18);
  assert.equal(midnight.isNight, true);
  assert.equal(noon.isNight, false);
  assert.ok(noon.sunIntensity > midnight.sunIntensity);
  assert.notEqual(sunset.sunColor, noon.sunColor);
});

test("applyLightingPresetToScene updates timeOfDay, skyColor, fogColor, and light intensities", () => {
  const proj = createBlank3DProject("Lighting Preset Test");
  const base = proj.scenes[0];
  const sunset = applyLightingPresetToScene(base, "sunset");
  const moonlight = applyLightingPresetToScene(base, "moonlight");
  const studio = applyLightingPresetToScene(base, "studio");
  const daylight = applyLightingPresetToScene(moonlight, "daylight");

  assert.equal(sunset.timeOfDay, 17.5);
  assert.equal(moonlight.timeOfDay, 22);
  assert.equal(studio.lightingPreset, "studio");
  assert.ok((studio.ambientIntensity ?? 0) > (moonlight.ambientIntensity ?? 0));
  assert.notEqual(sunset.skyColor, moonlight.skyColor);
  assert.equal(daylight.timeOfDay, 13.5);
});

test("3D solid boulder does not deal obstacle damage and 3D mover carries player horizontally", () => {
  const proj = createBlank3DProject("3D Physics Regression");
  const sc = proj.scenes[0];
  const rockItem = ASSET_PALETTE.find((p) => p.id === "rock")!;
  const rock = createObjectFromPalette(rockItem, "3d", 0, 0, 9);
  assert.equal(rock.kind, "platform");
  assert.equal(rock.behavior, "platform");

  const moverItem = ASSET_PALETTE.find((p) => p.id === "mover")!;
  const mover = createObjectFromPalette(moverItem, "3d", 0, 0, 0);
  mover.speed = 3;
  mover.patrolRange = 6;
  sc.objects = [
    sc.objects.find((o) => o.behavior === "player")!,
    rock,
    mover,
  ];
  sc.objects[0].x = 0;
  sc.objects[0].y = mover.height;
  sc.objects[0].z = 0;

  const rt = createRuntimeState(proj);
  const startHealth = rt.health;
  stepSimulation(rt, idleInput, 0.02, proj);
  const p = rt.actors.find((a) => a.behavior === "player")!;
  assert.equal(rt.health, startHealth);
  assert.equal(p.grounded, true);
  // Mover moved right -> player was carried along X
  assert.ok(p.x > 0, "Expected 3D moving platform to carry grounded player");
});

test("sampleTerrainHeight rolls down to 0 at edges and forms hills near center", () => {
  const edgeHeight = sampleTerrainHeight(7, 0, 14, 14, 2.5);
  const centerHeight = sampleTerrainHeight(0, 0, 14, 14, 2.5);
  assert.equal(edgeHeight, 0);
  assert.ok(centerHeight > 0);
});

test("2D player moves smoothly horizontally in both platformer and overlapped topdown", () => {
  const plat = createBlank2DProject("2D Platformer Move");
  const rtPlat = createRuntimeState(plat);
  const pPlat = rtPlat.actors.find((a) => a.behavior === "player")!;
  const startX = pPlat.x;
  for (let i = 0; i < 20; i++) {
    stepSimulation(rtPlat, { ...idleInput, right: true }, 0.016, plat);
  }
  assert.ok(pPlat.x > startX + 30, `Expected 2D platformer player to move right, got ${pPlat.x} from ${startX}`);

  const topdown = GAME_TEMPLATES.find((t) => t.id === "topdown")!.create();
  const rtTop = createRuntimeState(topdown);
  const pTop = rtTop.actors.find((a) => a.behavior === "player")!;
  const wall = rtTop.actors.find((a) => a.behavior === "platform")!;
  // Deliberately overlap player with a wall at spawn to verify anti-lockup guard
  pTop.x = wall.x;
  pTop.y = wall.y;
  const tx0 = pTop.x;
  for (let i = 0; i < 15; i++) {
    stepSimulation(rtTop, { ...idleInput, right: true }, 0.016, topdown);
  }
  assert.ok(pTop.x > tx0 + 15, "Expected topdown player not to freeze if overlapping wall");
});

test("3D Meadow keeps fog off by default, supports cloudy lighting preset and resetSceneLighting", () => {
  const meadow = createBlank3DProject("Meadow Test");
  const sc = meadow.scenes[0];
  assert.equal(sc.fogEnabled, false);
  assert.equal(sc.exposure, 0.88);

  const cloudy = applyLightingPresetToScene(sc, "cloudy");
  assert.equal(cloudy.lightingPreset, "cloudy");
  assert.ok((cloudy.shadowSoftness ?? 0) > (sc.shadowSoftness ?? 0));

  const reset = resetSceneLighting({ ...cloudy, fogEnabled: true, fogDensity: 0.03 }, false);
  assert.equal(reset.lightingPreset, "daylight");
  assert.equal(reset.fogEnabled, false);
  assert.equal(reset.exposure, 0.88);

  const story = GAME_TEMPLATES.find((t) => t.id === "story")!.create();
  story.activeSceneId = story.scenes[1].id;
  const rtStory = createRuntimeState(story);
  assert.equal(rtStory.sceneId, story.scenes[1].id);
  assert.equal(rtStory.sceneIndex, 1);
});

test("sanitizeProjectForFirestore enforces blueprint bounds, valid IDs, and removes undefined fields", () => {
  const proj = createBlank2DProject("   ");
  proj.id = "bad id!!@@";
  proj.description = "A".repeat(900);
  (proj.scenes[0].objects[0] as unknown as Record<string, unknown>).extraUndefined = undefined;

  const doc = sanitizeProjectForFirestore(proj, "user_abc-123");
  assert.match(doc.id, BLUEPRINT_LIMITS.idPattern);
  assert.equal(doc.title, "Untitled Game");
  assert.equal(doc.description.length, BLUEPRINT_LIMITS.descriptionMax);
  assert.equal(doc.projectData.id, doc.id);
  assert.equal("extraUndefined" in (doc.projectData.scenes[0].objects[0] as unknown as Record<string, unknown>), false);
  assert.equal(doc.sceneCount, doc.projectData.scenes.length);

  const stripped = stripUndefinedDeep({ a: 1, b: undefined, nested: { c: 2, d: undefined } });
  assert.deepEqual(stripped, { a: 1, nested: { c: 2 } });
  assert.match(sanitizeFirestoreId("x"), BLUEPRINT_LIMITS.idPattern);
});

test("sanitizeProfilePayload clamps lengths and omits blank photoUrl", () => {
  const profile = sanitizeProfilePayload({
    uid: "uid_999",
    displayName: "   ",
    email: "maker@sparkforge.dev",
    photoUrl: "   ",
    completedTutorialIds: ["first_2d", "not_a_real_id", "first_2d"],
    walkthroughStep: 99,
    achievementsUnlocked: ["first_game", "first_game"],
  });
  assert.equal(profile.displayName, "maker");
  assert.equal("photoUrl" in profile, false);
  assert.deepEqual(profile.completedTutorialIds, ["first_2d"]);
  assert.equal(profile.walkthroughStep, BLUEPRINT_LIMITS.maxWalkthroughStep);
  assert.deepEqual(profile.achievementsUnlocked, ["first_game"]);
});

test("Tutorial progress helpers toggle, mark, merge, and calculate percentages", () => {
  let ids = toggleTutorialCompletion([], "first_2d");
  assert.deepEqual(ids, ["first_2d"]);
  ids = markTutorialCompleted(ids, "first_3d");
  assert.deepEqual(ids, ["first_2d", "first_3d"]);
  ids = toggleTutorialCompletion(ids, "first_2d");
  assert.deepEqual(ids, ["first_3d"]);

  const merged = mergeTutorialIds(["when_then"], ["first_3d", "when_then"]);
  assert.deepEqual(merged, ["first_3d", "when_then"]);
  const summary = computeTutorialSummary(merged);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.totalCount, 6);
  assert.equal(summary.percent, 33);
});

test("slugifyProjectTitle and local storage rename/duplicate work cleanly", () => {
  assert.equal(slugifyProjectTitle("My Cool 3D World!!"), "my-cool-3d-world");
  assert.equal(slugifyProjectTitle("   "), "sparkforge-game");

  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, String(v)); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); },
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    get length() { return mem.size; },
  };

  const p = createBlank2DProject("Alpha Game");
  saveProjectToStorage(p);
  renameProjectInStorage(p.id, "Beta Quest");
  const afterRename = loadProjects();
  assert.equal(afterRename[0].title, "Beta Quest");

  const { list, duplicated } = duplicateProjectInStorage(p.id, () => "proj_copy_123");
  assert.equal(list.length, 2);
  assert.equal(duplicated?.id, "proj_copy_123");
  assert.equal(duplicated?.title, "Beta Quest Copy");
});
