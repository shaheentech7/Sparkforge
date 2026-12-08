import * as THREE from "three";
import React, { useEffect, useRef, useState } from "react";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import {
  DialogueNode,
  EditorSettings,
  GameScene,
  GraphicsQuality,
  InputState,
  PlayPhase,
  RuntimeActor,
  RuntimeState,
  SceneObject,
  SparkProject,
} from "../types/game";
import { createRuntimeState, stepSimulation } from "../engine/simulation";
import { audioEngine } from "../engine/audio";
import { computeTimeOfDayAtmosphere } from "../graphics/terrain";
import {
  createGridTexture,
  createProceduralSkyDome,
  ProceduralSkyDome,
  SparkColorVignetteShader,
} from "../graphics/threeMaterials";
import { animateCharacterRig, buildCompositeMesh, updateWaterUniforms } from "../graphics/threeModels";
import { Focus, Heart, Pause, Play, RotateCcw, Trophy } from "lucide-react";

export type ToolMode3D = "translate" | "rotate" | "scale";

interface SceneViewport3DProps {
  project: SparkProject;
  scene: GameScene;
  isPlaying: boolean;
  selectedId: string | null;
  focusTick?: number;
  frameAllTick?: number;
  toolMode: ToolMode3D;
  settings: EditorSettings;
  onSelectObject: (id: string | null) => void;
  onUpdateObject: (id: string, patch: Partial<SceneObject>, recordHistory?: boolean) => void;
  onDropPaletteItem: (paletteId: string, x: number, y: number, z: number) => void;
  onAutoLowerQuality?: (next: GraphicsQuality) => void;
  onStopPlay: () => void;
}

const isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export const SceneViewport3D: React.FC<SceneViewport3DProps> = ({
  project,
  scene,
  isPlaying,
  selectedId,
  focusTick = 0,
  frameAllTick = 0,
  toolMode,
  settings,
  onSelectObject,
  onUpdateObject,
  onDropPaletteItem,
  onAutoLowerQuality,
  onStopPlay,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<RuntimeState | null>(null);
  const [fps, setFps] = useState<number>(60);
  const inputRef = useRef<InputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    jumpHeld: false,
    jumpJustPressed: false,
    actionJustPressed: false,
  });

  const latestRef = useRef({
    project,
    scene,
    isPlaying,
    selectedId,
    toolMode,
    settings,
    onSelectObject,
    onUpdateObject,
    onAutoLowerQuality,
  });
  latestRef.current = {
    project,
    scene,
    isPlaying,
    selectedId,
    toolMode,
    settings,
    onSelectObject,
    onUpdateObject,
    onAutoLowerQuality,
  };

  const sceneCtxRef = useRef<{
    threeScene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    composer: EffectComposer | null;
    bloomPass: UnrealBloomPass | null;
    gradePass: ShaderPass | null;
    skyDome: ProceduralSkyDome;
    orbit: OrbitControls;
    transform: TransformControls;
    meshMap: Map<string, THREE.Group>;
    projGroup: THREE.Group;
    particleGroup: THREE.Group;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    ambientLight: THREE.AmbientLight;
    rimLight: THREE.DirectionalLight;
    requestRender: () => void;
    renderFrame: () => void;
    frameAllObjects: () => void;
    startPlayLoop?: () => void;
  } | null>(null);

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
  });

  function restartPlay() {
    const rt = createRuntimeState(latestRef.current.project);
    runtimeRef.current = rt;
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
    });
  }

  function togglePause() {
    const rt = runtimeRef.current;
    if (!rt) return;
    rt.phase = rt.phase === "playing" ? "paused" : "playing";
    document.body.dataset.state = rt.phase;
    setHudState((p) => ({ ...p, phase: rt.phase }));
  }

  // Mount Three.js renderer + HDR Sky + EffectComposer ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const w0 = container.clientWidth || 800;
    const h0 = container.clientHeight || 500;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(w0, h0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const threeScene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(54, w0 / h0, 0.2, 260);
    camera.position.set(14, 10, 20);

    // Calibrated Procedural Sky Dome (replaces over-bright HDR Sky + RoomEnvironment washout)
    const skyDome = createProceduralSkyDome();
    threeScene.add(skyDome.mesh);

    // 4-Light Balanced Rig: Hemisphere + Soft Ambient Fill + Warm Key Sun + Cool Rim
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.2);
    threeScene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x334155, 0.72);
    threeScene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4dc, 1.35);
    keyLight.position.set(14, 22, 12);
    keyLight.target.position.set(0, 0, 0);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 90;
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 2.5;
    threeScene.add(keyLight);
    threeScene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.32);
    rimLight.position.set(-14, 10, -14);
    threeScene.add(rimLight);

    // Extended Ground Floor + Grid
    const groundTex = createGridTexture(renderer.capabilities.getMaxAnisotropy());
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.9,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = !isSoftwareGl;
    threeScene.add(ground);

    const meshMap = new Map<string, THREE.Group>();
    const projGroup = new THREE.Group();
    const particleGroup = new THREE.Group();
    threeScene.add(projGroup);
    threeScene.add(particleGroup);

    // Post-Processing Composer (bloom threshold > 1.0 so sky/ground never bloom)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let gradePass: ShaderPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(threeScene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.32, 0.4, 1.04);
      composer.addPass(bloomPass);
      gradePass = new ShaderPass(SparkColorVignetteShader);
      composer.addPass(gradePass);
      composer.addPass(new OutputPass());
    }

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.maxPolarAngle = Math.PI / 2 - 0.04;
    orbit.minDistance = 4;
    orbit.maxDistance = 75;

    const transform = new TransformControls(camera, renderer.domElement);
    transform.addEventListener("dragging-changed", (ev) => {
      orbit.enabled = !ev.value;
      if (!ev.value && transform.object) {
        const id = transform.object.userData.objectId as string | undefined;
        if (id) {
          latestRef.current.onUpdateObject(
            id,
            {
              x: +transform.object.position.x.toFixed(2),
              y: +Math.max(0, transform.object.position.y).toFixed(2),
              z: +transform.object.position.z.toFixed(2),
              rotation: Math.round((transform.object.rotation.y * 180) / Math.PI),
              scaleX: +transform.object.scale.x.toFixed(2),
              scaleY: +transform.object.scale.y.toFixed(2),
              scaleZ: +transform.object.scale.z.toFixed(2),
            },
            true,
          );
        }
      }
    });
    threeScene.add(transform.getHelper());

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    function renderFrame() {
      const { settings: st, scene: sc } = latestRef.current;
      const pp = sc.postProcessing;
      const useComposer =
        !isSoftwareGl &&
        st.qualityPreset !== "low" &&
        Boolean(pp?.bloom || pp?.colorGrading || pp?.vignette || pp?.ao);

      if (useComposer && composer && bloomPass && gradePass) {
        bloomPass.enabled = Boolean(pp?.bloom);
        bloomPass.strength = pp?.bloomStrength ?? 0.35;
        gradePass.uniforms["uGrading"].value = pp?.colorGrading ? 1.0 : 0.0;
        gradePass.uniforms["uVignette"].value = pp?.vignette ? 1.0 : 0.0;
        gradePass.uniforms["uAoBoost"].value = pp?.ao ? 1.0 : 0.0;
        composer.render();
      } else {
        renderer.render(threeScene, camera);
      }
    }

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed || latestRef.current.isPlaying) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        orbit.update();
        renderFrame();
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    orbit.addEventListener("change", requestRender);
    transform.addEventListener("change", requestRender);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    function frameAllObjects() {
      const box = new THREE.Box3();
      let hasObj = false;
      for (const grp of meshMap.values()) {
        if (!grp.visible) continue;
        box.expandByObject(grp);
        hasObj = true;
      }
      if (!hasObj || box.isEmpty()) {
        orbit.target.set(0, 1, 0);
        camera.position.set(13, 9.5, 19);
      } else {
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);
        const radius = Math.max(8, size.length() * 0.48);
        orbit.target.set(center.x, Math.max(1.4, center.y * 0.65), center.z);
        camera.position.set(
          center.x + radius * 0.85,
          Math.max(4.4, center.y + radius * 0.36),
          center.z + radius * 1.18,
        );
      }
      orbit.update();
      requestRender();
    }

    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      container.focus({ preventScroll: true });
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (latestRef.current.isPlaying) return;
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = Array.from(meshMap.values());
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let cur: THREE.Object3D | null = hits[0].object;
        while (cur && !cur.userData.objectId) cur = cur.parent;
        if (cur?.userData.objectId) {
          latestRef.current.onSelectObject(cur.userData.objectId);
          return;
        }
      }
      latestRef.current.onSelectObject(null);
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      bloomPass?.resolution.set(w, h);
      requestRender();
    });
    ro.observe(container);

    sceneCtxRef.current = {
      threeScene,
      camera,
      renderer,
      composer,
      bloomPass,
      gradePass,
      skyDome,
      orbit,
      transform,
      meshMap,
      projGroup,
      particleGroup,
      keyLight,
      hemiLight,
      ambientLight,
      rimLight,
      requestRender,
      renderFrame,
      frameAllObjects,
    };

    let lastTick = performance.now();
    let hudAccum = 0;
    let fpsFrames = 0;
    let fpsWindowStart = performance.now();
    let lowFpsStreak = 0;
    const _targetVec = new THREE.Vector3();
    const _camGoal = new THREE.Vector3();

    function playTick() {
      if (disposed || !latestRef.current.isPlaying) return;
      const now = performance.now();
      const rawDt = (now - lastTick) / 1000;
      lastTick = now;

      const rt = runtimeRef.current;
      if (rt) {
        const proj = latestRef.current.project;
        stepSimulation(rt, inputRef.current, rawDt, proj);
        inputRef.current.jumpJustPressed = false;
        inputRef.current.actionJustPressed = false;

        for (const ev of rt.events) {
          if (ev.type === "sound" && ev.sound) audioEngine.playPreset(ev.sound, proj.soundOverrides);
        }

        let playerActor: RuntimeActor | undefined;
        for (const actor of rt.actors) {
          if (actor.behavior === "player") playerActor = actor;
          const mesh = meshMap.get(actor.id);
          if (!mesh) continue;
          mesh.visible = actor.alive && actor.visible !== false;
          const bob = actor.animStyle === "bob" ? Math.sin(rt.elapsed * 3.5 + actor.x) * 0.16 : 0;
          mesh.position.set(actor.x, actor.y + bob, actor.z);
          mesh.rotation.y = (actor.rotation * Math.PI) / 180;
          mesh.scale.set(actor.scaleX, actor.scaleY, actor.scaleZ);
          if (actor.kind === "water") {
            updateWaterUniforms(mesh, rt.elapsed);
          }
          if (actor.shape === "sprite_hero") {
            const horizSpeed = Math.hypot(actor.vx, actor.vz);
            animateCharacterRig(mesh, horizSpeed, actor.grounded, rt.elapsed);
          }
        }

        projGroup.clear();
        const pGeo = new THREE.SphereGeometry(0.22, 8, 8);
        for (const p of rt.projectiles) {
          const m = new THREE.Mesh(pGeo, new THREE.MeshBasicMaterial({ color: p.color }));
          m.position.set(p.x, p.y, p.z);
          projGroup.add(m);
        }

        particleGroup.clear();
        const ptGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        for (const pt of rt.particles) {
          const m = new THREE.Mesh(ptGeo, new THREE.MeshBasicMaterial({ color: pt.color }));
          m.position.set(pt.x, pt.y, pt.z);
          particleGroup.add(m);
        }

        if (playerActor) {
          const alpha = 1 - Math.exp(-8 * Math.min(rawDt, 0.05));
          const shakeAmp = rt.shakeTrauma > 0 ? rt.shakeTrauma * rt.shakeTrauma * 0.45 : 0;
          const sx = shakeAmp ? (Math.random() * 2 - 1) * shakeAmp : 0;
          const sy = shakeAmp ? (Math.random() * 2 - 1) * shakeAmp : 0;
          if (proj.cameraMode === "first-person") {
            _camGoal.set(playerActor.x + sx, playerActor.y + 1.45 + sy, playerActor.z);
            camera.position.lerp(_camGoal, alpha);
            _targetVec.set(
              playerActor.x + playerActor.facingX * 6,
              playerActor.y + 1.35,
              playerActor.z + playerActor.facingZ * 6,
            );
            camera.lookAt(_targetVec);
          } else if (proj.cameraMode === "fixed") {
            _camGoal.set(sx, 14 + sy, 18);
            camera.position.lerp(_camGoal, alpha);
            camera.lookAt(0, 0, 0);
          } else {
            _camGoal.set(playerActor.x + sx, playerActor.y + 6.5 + sy, playerActor.z + 10.5);
            camera.position.lerp(_camGoal, alpha);
            _targetVec.set(playerActor.x, playerActor.y + 1, playerActor.z);
            camera.lookAt(_targetVec);
          }
        }

        hudAccum += rawDt;
        if (hudAccum >= 0.08 || rt.phase !== "playing" || rt.activeDialogue !== null) {
          hudAccum = 0;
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
          });
        }
      }

      renderFrame();

      fpsFrames += 1;
      const fpsElapsed = now - fpsWindowStart;
      if (fpsElapsed >= 900) {
        const currentFps = Math.max(1, Math.round((fpsFrames * 1000) / fpsElapsed));
        setFps(currentFps);
        fpsFrames = 0;
        fpsWindowStart = now;

        if (!isSoftwareGl && currentFps < 24) {
          lowFpsStreak += 1;
          const qNow = latestRef.current.settings.qualityPreset;
          if (lowFpsStreak >= 2 && qNow !== "low") {
            lowFpsStreak = 0;
            const nextQ: GraphicsQuality =
              qNow === "ultra" ? "high" : qNow === "high" ? "medium" : "low";
            latestRef.current.onAutoLowerQuality?.(nextQ);
          }
        } else {
          lowFpsStreak = 0;
        }
      }

      if (isSoftwareGl) afterDraw(playTick);
      else frameId = requestAnimationFrame(playTick);
    }

    sceneCtxRef.current.startPlayLoop = () => {
      lastTick = performance.now();
      fpsFrames = 0;
      fpsWindowStart = lastTick;
      lowFpsStreak = 0;
      playTick();
    };

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      orbit.dispose();
      transform.dispose();
      composer?.dispose();
      renderer.dispose();
    };
  }, []);

  // Sync Quality preset & scene atmosphere / 3D lighting (fast, no mesh teardown)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    const q = settings.qualityPreset;
    if (!isSoftwareGl) {
      const ratio = q === "low" ? 1 : q === "medium" ? 1.25 : q === "high" ? Math.min(window.devicePixelRatio, 1.75) : Math.min(window.devicePixelRatio, 2);
      ctx.renderer.setPixelRatio(ratio);
      ctx.renderer.shadowMap.enabled = q !== "low";
      const mapSize = q === "ultra" ? 2048 : q === "high" ? 1024 : 512;
      if (ctx.keyLight.shadow.mapSize.width !== mapSize) {
        ctx.keyLight.shadow.mapSize.set(mapSize, mapSize);
        ctx.keyLight.shadow.map?.dispose();
        ctx.keyLight.shadow.map = null;
      }
    }

    ctx.renderer.toneMappingExposure = scene.exposure ?? 0.88;
    ctx.keyLight.shadow.radius = scene.shadowSoftness ?? 2.5;

    const isStudio = scene.lightingPreset === "studio";
    const isCloudy = scene.lightingPreset === "cloudy";
    const defaultTod =
      scene.lightingPreset === "moonlight"
        ? 22
        : scene.lightingPreset === "sunset"
          ? 17.5
          : isCloudy
            ? 14
            : 13.5;
    const tod = scene.timeOfDay ?? defaultTod;
    const atm = computeTimeOfDayAtmosphere(tod);

    const elevDeg = isStudio ? 42 : isCloudy ? 26 : atm.sunElevationDeg;
    const azimDeg = isStudio ? -145 : atm.sunAzimuthDeg;
    const phi = THREE.MathUtils.degToRad(90 - elevDeg);
    const theta = THREE.MathUtils.degToRad(azimDeg);
    const sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();

    // Update calibrated Procedural Sky Dome
    ctx.skyDome.mesh.visible = !isStudio;
    const skyHorizonHex = isCloudy ? "#cbd5e1" : scene.skyColor || atm.skyHorizon;
    const skyTopHex = isCloudy ? "#64748b" : atm.skyTop;
    ctx.skyDome.uniforms.uSkyTop.value.set(skyTopHex);
    ctx.skyDome.uniforms.uSkyHorizon.value.set(atm.isNight ? atm.skyHorizon : skyHorizonHex);
    ctx.skyDome.uniforms.uSunDir.value.copy(sunDir);
    ctx.skyDome.uniforms.uSunColor.value.set(isCloudy ? "#f1f5f9" : atm.sunColor);
    ctx.skyDome.uniforms.uSkyBrightness.value = scene.skyBrightness ?? (isCloudy ? 0.95 : 1.0);
    ctx.skyDome.uniforms.uCloudiness.value = isCloudy ? 0.85 : atm.isNight ? 0.14 : 0.28;
    ctx.skyDome.uniforms.uIsNight.value = atm.isNight ? 1.0 : 0.0;

    // Keep shadow directional light slightly elevated for crisp readable ground shadows
    const shadowElevPhi = THREE.MathUtils.degToRad(90 - Math.max(28, elevDeg + 14));
    const shadowDir = new THREE.Vector3().setFromSphericalCoords(1, shadowElevPhi, theta).normalize();
    ctx.keyLight.position.copy(shadowDir).multiplyScalar(28);
    if (isStudio) {
      ctx.keyLight.color.set("#ffffff");
      ctx.keyLight.intensity = scene.sunIntensity ?? 1.35;
      ctx.hemiLight.color.set("#f8fafc");
      ctx.hemiLight.groundColor.set("#475569");
      ctx.hemiLight.intensity = scene.ambientIntensity ?? 0.85;
      ctx.ambientLight.color.set("#ffffff");
      ctx.ambientLight.intensity = (scene.ambientIntensity ?? 0.85) * 0.28;
      ctx.rimLight.color.set("#e2e8f0");
      ctx.rimLight.intensity = 0.42;
    } else if (isCloudy) {
      ctx.keyLight.color.set("#f1f5f9");
      ctx.keyLight.intensity = scene.sunIntensity ?? 0.85;
      ctx.hemiLight.color.set("#cbd5e1");
      ctx.hemiLight.groundColor.set("#334155");
      ctx.hemiLight.intensity = scene.ambientIntensity ?? 0.92;
      ctx.ambientLight.color.set("#cbd5e1");
      ctx.ambientLight.intensity = (scene.ambientIntensity ?? 0.92) * 0.34;
      ctx.rimLight.color.set("#94a3b8");
      ctx.rimLight.intensity = 0.28;
    } else {
      ctx.keyLight.color.set(atm.sunColor);
      ctx.keyLight.intensity = scene.sunIntensity ?? atm.sunIntensity;
      ctx.hemiLight.color.set(atm.hemiSky);
      ctx.hemiLight.groundColor.set(atm.hemiGround);
      ctx.hemiLight.intensity = scene.ambientIntensity ?? atm.hemiIntensity;
      ctx.ambientLight.color.set(atm.isNight ? "#6366f1" : atm.hemiSky);
      ctx.ambientLight.intensity = (scene.ambientIntensity ?? atm.hemiIntensity) * (atm.isNight ? 0.38 : 0.24);
      ctx.rimLight.color.set(atm.isNight ? "#818cf8" : atm.sunColor);
      ctx.rimLight.intensity = atm.isNight ? 0.48 : 0.32;
    }

    const fallbackBg = isStudio ? "#94a3b8" : isCloudy ? "#cbd5e1" : atm.isNight ? atm.skyTop : atm.skyHorizon;
    const bgHex = scene.skyColor || fallbackBg;
    ctx.threeScene.background = new THREE.Color(bgHex);

    // Distance fog keeps play area clear and only softens distant horizon
    if (scene.fogEnabled) {
      const d = scene.fogDensity ?? 0.012;
      const near = Math.max(22, 85 - d * 1200);
      const far = Math.max(64, 210 - d * 2400);
      ctx.threeScene.fog = new THREE.Fog(scene.fogColor || bgHex, near, far);
    } else {
      ctx.threeScene.fog = null;
    }

    if (!isPlaying) {
      ctx.requestRender();
    }
  }, [
    scene.lightingPreset,
    scene.timeOfDay,
    scene.ambientIntensity,
    scene.sunIntensity,
    scene.skyBrightness,
    scene.exposure,
    scene.shadowSoftness,
    scene.skyColor,
    scene.fogEnabled,
    scene.fogColor,
    scene.fogDensity,
    scene.postProcessing,
    settings.qualityPreset,
    isPlaying,
  ]);

  // Sync 3D Object Meshes & Transform Gizmo in Edit mode (disposes removed geometries/materials)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx) return;

    if (!isPlaying) {
      ctx.projGroup.clear();
      ctx.particleGroup.clear();
      ctx.transform.detach();
      for (const m of ctx.meshMap.values()) {
        ctx.threeScene.remove(m);
        m.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((mat) => mat.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        });
      }
      ctx.meshMap.clear();

      for (const obj of scene.objects) {
        const grp = buildCompositeMesh(obj, isSoftwareGl);
        ctx.threeScene.add(grp);
        ctx.meshMap.set(obj.id, grp);
      }

      if (selectedId) {
        const target = ctx.meshMap.get(selectedId);
        if (target) {
          ctx.transform.attach(target);
          ctx.transform.setMode(toolMode);
        }
      }
      ctx.orbit.enabled = true;
      ctx.requestRender();
    } else {
      // Hide edit-only light gizmo meshes during Play
      for (const grp of ctx.meshMap.values()) {
        grp.traverse((child) => {
          if (child.userData.editorOnly) child.visible = false;
        });
      }
    }
  }, [scene.objects, selectedId, toolMode, isPlaying]);

  // Auto-frame all objects when switching scenes/projects in Edit mode
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || isPlaying) return;
    ctx.frameAllObjects();
  }, [scene.id]);

  // Frame All when requested via toolbar button or Frame All button
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || isPlaying || frameAllTick === 0) return;
    ctx.frameAllObjects();
  }, [frameAllTick]);

  // Focus selected object (or frame all if nothing is selected) when `F` is pressed (`focusTick` increments)
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!ctx || isPlaying || focusTick === 0) return;
    if (!selectedId) {
      ctx.frameAllObjects();
      return;
    }
    const obj = scene.objects.find((o) => o.id === selectedId);
    if (!obj) {
      ctx.frameAllObjects();
      return;
    }
    const span = Math.max(obj.width * obj.scaleX, obj.height * obj.scaleY, obj.depth * obj.scaleZ, 3);
    ctx.orbit.target.set(obj.x, obj.y + obj.height * 0.4, obj.z);
    ctx.camera.position.set(obj.x + span * 1.4, Math.max(4.5, obj.y + span * 1.05), obj.z + span * 1.8);
    ctx.orbit.update();
    ctx.requestRender();
  }, [focusTick]);

  // Handle entering/exiting Play mode
  useEffect(() => {
    const ctx = sceneCtxRef.current;
    if (!isPlaying) {
      runtimeRef.current = null;
      document.body.dataset.state = "editor";
      if (ctx) {
        ctx.frameAllObjects();
      }
      return;
    }

    if (ctx) {
      ctx.transform.detach();
      ctx.orbit.enabled = false;
      for (const grp of ctx.meshMap.values()) {
        grp.traverse((child) => {
          if (child.userData.editorOnly) child.visible = false;
        });
      }
    }
    mountRef.current?.focus({ preventScroll: true });
    restartPlay();
    ctx?.startPlayLoop?.();

    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      const inp = inputRef.current;
      const k = e.key.toLowerCase();
      if (e.code === "ArrowLeft" || e.code === "KeyA" || k === "a" || e.key === "ArrowLeft") inp.left = true;
      if (e.code === "ArrowRight" || e.code === "KeyD" || k === "d" || e.key === "ArrowRight") inp.right = true;
      if (e.code === "ArrowUp" || e.code === "KeyW" || k === "w" || e.key === "ArrowUp") inp.up = true;
      if (e.code === "ArrowDown" || e.code === "KeyS" || k === "s" || e.key === "ArrowDown") inp.down = true;
      if (e.code === "Space" || e.key === " ") {
        if (!inp.jumpHeld) inp.jumpJustPressed = true;
        inp.jumpHeld = true;
      }
      if (e.code === "KeyE" || k === "e" || e.code === "Enter") inp.actionJustPressed = true;
      if (e.code === "Escape" || e.code === "KeyP" || k === "p") togglePause();
      if (e.code === "KeyR" || k === "r") restartPlay();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const inp = inputRef.current;
      const k = e.key.toLowerCase();
      if (e.code === "ArrowLeft" || e.code === "KeyA" || k === "a" || e.key === "ArrowLeft") inp.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD" || k === "d" || e.key === "ArrowRight") inp.right = false;
      if (e.code === "ArrowUp" || e.code === "KeyW" || k === "w" || e.key === "ArrowUp") inp.up = false;
      if (e.code === "ArrowDown" || e.code === "KeyS" || k === "s" || e.key === "ArrowDown") inp.down = false;
      if (e.code === "Space" || e.key === " ") inp.jumpHeld = false;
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

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isPlaying || !sceneCtxRef.current || !mountRef.current) return;
    const paletteId = e.dataTransfer.getData("application/sparkforge-asset");
    if (!paletteId) return;

    const rect = mountRef.current.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(mouse, sceneCtxRef.current.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    ray.ray.intersectPlane(plane, pt);
    onDropPaletteItem(
      paletteId,
      Math.max(-18, Math.min(18, +pt.x.toFixed(1))),
      0,
      Math.max(-18, Math.min(18, +pt.z.toFixed(1))),
    );
  };

  return (
    <div
      className="relative w-full h-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div ref={mountRef} tabIndex={0} data-testid="scene-canvas-3d" className="w-full h-full outline-none" />

      {/* Top-Left Performance FPS & Frame All Overlay */}
      {!isPlaying && (
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
          <div
            data-testid="fps-counter"
            title="Live 3D frame rate & graphics preset"
            className="pointer-events-none bg-slate-950/75 text-emerald-300 text-[11px] font-mono font-semibold px-2.5 py-1 rounded-lg border border-slate-800 tabular-nums"
          >
            {fps} FPS · {settings.qualityPreset.toUpperCase()}
          </div>
          <button
            type="button"
            data-testid="frame-all-btn"
            onClick={() => sceneCtxRef.current?.frameAllObjects()}
            title="Frame every object in the scene (F)"
            className="inline-flex items-center gap-1 bg-slate-950/80 hover:bg-slate-800 text-slate-100 text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-slate-700 transition-colors"
          >
            <Focus className="w-3 h-3 text-amber-400" />
            Frame All (F)
          </button>
        </div>
      )}

      {!isPlaying && scene.objects.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="bg-slate-900/95 border border-slate-700 rounded-xl px-6 py-4 text-center shadow-lg">
            <p className="font-display font-semibold text-base text-white">Drag something here to start</p>
            <p className="text-sm text-slate-300 mt-1">
              Drop a 3D shape, terrain hills, animated water, tree, light, or hero onto the ground.
            </p>
          </div>
        </div>
      )}

      {!isPlaying && (
        <div className="pointer-events-none absolute bottom-3 left-3 bg-slate-950/80 text-slate-200 text-xs px-3 py-1.5 rounded-lg border border-slate-800">
          Drag to orbit · Scroll to zoom · W/E/R Move/Rotate/Scale · F Frame All
        </div>
      )}

      {/* Play Mode HUD */}
      {isPlaying && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 bg-slate-950/85 text-white px-3.5 py-2 rounded-lg border border-slate-700">
              {project.hud.showScore && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs uppercase text-slate-400">Score</span>
                  <span className="font-display font-bold text-lg tabular-nums">{hudState.score}</span>
                </div>
              )}
              {project.hud.showHealth && (
                <div className="flex items-center gap-1">
                  <span className="text-xs uppercase text-slate-400 mr-1">HP</span>
                  {Array.from({ length: hudState.maxHealth }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={`w-4 h-4 ${idx < hudState.health ? "text-rose-500 fill-rose-500" : "text-slate-600"}`}
                    />
                  ))}
                </div>
              )}
              {project.hud.showLives && (
                <span className="text-xs text-slate-300 tabular-nums">Lives: {hudState.lives}</span>
              )}
              {project.hud.showTimer && project.hud.timerSeconds > 0 && (
                <span className="text-xs font-semibold text-amber-300 tabular-nums">
                  Time: {Math.ceil(hudState.timeRemaining)}s
                </span>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5">
              <div
                data-testid="fps-counter"
                title="Live 3D frame rate & graphics preset"
                className="pointer-events-none bg-slate-950/85 text-emerald-300 text-[11px] font-mono font-semibold px-2.5 py-1.5 rounded-lg border border-slate-700 tabular-nums"
              >
                {fps} FPS · {settings.qualityPreset.toUpperCase()}
              </div>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                aria-label={hudState.phase === "paused" ? "Resume 3D game" : "Pause 3D game"}
                className="p-2 rounded-lg bg-slate-950/85 text-white border border-slate-700 hover:bg-slate-800"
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
                aria-label="Restart 3D game"
                className="p-2 rounded-lg bg-slate-950/85 text-white border border-slate-700 hover:bg-slate-800"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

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
                  className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-bold"
                >
                  Continue (Space)
                </button>
              </div>
            </div>
          )}

          {project.mobileControls && hudState.phase === "playing" && !hudState.dialogue && (
            <div className="flex items-end justify-between px-2 pb-1">
              <div className="pointer-events-auto grid grid-cols-3 gap-1">
                <div />
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.up = true; }}
                  onPointerUp={() => { inputRef.current.up = false; }}
                  className="w-11 h-11 rounded-lg bg-slate-900/85 border border-slate-600 text-white font-bold"
                >
                  &uarr;
                </button>
                <div />
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.left = true; }}
                  onPointerUp={() => { inputRef.current.left = false; }}
                  className="w-11 h-11 rounded-lg bg-slate-900/85 border border-slate-600 text-white font-bold"
                >
                  &larr;
                </button>
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.down = true; }}
                  onPointerUp={() => { inputRef.current.down = false; }}
                  className="w-11 h-11 rounded-lg bg-slate-900/85 border border-slate-600 text-white font-bold"
                >
                  &darr;
                </button>
                <button
                  type="button"
                  onPointerDown={() => { inputRef.current.right = true; }}
                  onPointerUp={() => { inputRef.current.right = false; }}
                  className="w-11 h-11 rounded-lg bg-slate-900/85 border border-slate-600 text-white font-bold"
                >
                  &rarr;
                </button>
              </div>
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={() => {
                    inputRef.current.jumpJustPressed = true;
                    inputRef.current.jumpHeld = true;
                  }}
                  onPointerUp={() => { inputRef.current.jumpHeld = false; }}
                  className="px-4 h-12 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
                >
                  Jump
                </button>
              </div>
            </div>
          )}

          {!project.mobileControls && hudState.phase === "playing" && !hudState.dialogue && (
            <div className="text-center text-xs text-slate-200 bg-slate-950/70 mx-auto px-3 py-1 rounded-md">
              WASD / Arrows Move · Space Jump · E Action · P Pause · R Restart
            </div>
          )}
        </div>
      )}

      {isPlaying && hudState.phase !== "playing" && (
        <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4 z-20">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full text-center shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-xl bg-amber-500/15 flex items-center justify-center mb-3">
              <Trophy className={`w-6 h-6 ${hudState.phase === "victory" ? "text-emerald-400" : "text-amber-400"}`} />
            </div>
            <h3 className="font-display text-2xl font-bold text-white">
              {hudState.phase === "victory" ? "Level Complete!" : hudState.phase === "paused" ? "Game Paused" : "Game Over"}
            </h3>
            <p className="text-sm text-slate-300 mt-1">{hudState.statusMessage}</p>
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
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm"
                >
                  Resume
                </button>
              )}
              <button
                type="button"
                onClick={restartPlay}
                className="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 font-semibold text-sm"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onStopPlay}
                className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 font-semibold text-sm"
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
