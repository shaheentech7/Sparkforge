import * as THREE from "three";
import { SceneObject } from "../types/game";
import { sampleTerrainHeight } from "./terrain";
import { createPbrMaterial, getStoneBumpTexture, getWoodBumpTexture } from "./threeMaterials";

export interface CharacterRig {
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  cape?: THREE.Object3D;
}

export function animateCharacterRig(
  group: THREE.Group,
  speed: number,
  grounded: boolean,
  elapsed: number,
) {
  const rig = group.userData.rig as CharacterRig | undefined;
  if (!rig) return;

  if (!grounded) {
    // Jump pose: tuck legs, raise arms
    rig.leftLeg.rotation.x = 0.55;
    rig.rightLeg.rotation.x = -0.35;
    rig.leftArm.rotation.x = -1.15;
    rig.rightArm.rotation.x = -1.15;
    rig.torso.rotation.x = 0.12;
    if (rig.cape) rig.cape.rotation.x = 0.45 + Math.sin(elapsed * 14) * 0.12;
    return;
  }

  if (speed > 0.4) {
    const isRunning = speed > 5.2;
    const freq = isRunning ? 13 : 8.5;
    const amp = isRunning ? 0.78 : 0.48;
    const phase = elapsed * freq;
    rig.leftLeg.rotation.x = Math.sin(phase) * amp;
    rig.rightLeg.rotation.x = -Math.sin(phase) * amp;
    rig.leftArm.rotation.x = -Math.sin(phase) * amp * 0.85;
    rig.rightArm.rotation.x = Math.sin(phase) * amp * 0.85;
    rig.torso.rotation.x = isRunning ? 0.18 : 0.06;
    rig.torso.position.y = Math.abs(Math.sin(phase)) * 0.045;
    if (rig.cape) rig.cape.rotation.x = (isRunning ? 0.35 : 0.16) + Math.sin(phase * 2) * 0.08;
  } else {
    // Idle breathing
    const breath = Math.sin(elapsed * 2.4);
    rig.leftLeg.rotation.x *= 0.82;
    rig.rightLeg.rotation.x *= 0.82;
    rig.leftArm.rotation.x = breath * 0.06;
    rig.rightArm.rotation.x = -breath * 0.06;
    rig.torso.rotation.x *= 0.85;
    rig.torso.position.y = breath * 0.025;
    rig.head.rotation.y = Math.sin(elapsed * 1.1) * 0.08;
    if (rig.cape) rig.cape.rotation.x = 0.06 + breath * 0.04;
  }
}

export function updateWaterUniforms(group: THREE.Group, elapsed: number) {
  const mat = group.userData.waterMaterial as THREE.MeshStandardMaterial | undefined;
  if (mat && mat.userData.uTime) {
    mat.userData.uTime.value = elapsed;
  }
}

export function buildCompositeMesh(obj: SceneObject, isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  group.userData.objectId = obj.id;
  group.visible = obj.visible !== false;

  const w = obj.width || 1.2;
  const h = obj.height || 1.4;
  const d = obj.depth || 1.2;
  const allowShadow = !isSoftwareGl && obj.castShadow !== false;

  const mainMat = createPbrMaterial(obj);
  const darkMat = createPbrMaterial(obj, { color: 0x0f172a, roughnessOffset: -0.1, metalnessOffset: 0.2 });
  const accentMat = createPbrMaterial(obj, { color: 0xf8fafc, roughnessOffset: -0.25, metalnessOffset: 0.25 });

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    parent: THREE.Object3D = group,
    cast = allowShadow,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = !isSoftwareGl;
    m.userData.objectId = obj.id;
    parent.add(m);
    return m;
  };

  // Contact shadow disc for grounded props/actors (skip terrain/water/lights)
  if (obj.kind !== "terrain" && obj.kind !== "water" && obj.kind !== "light") {
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(Math.max(w, d) * 0.54, 16), shadowMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.015;
    group.add(disc);
  }

  switch (obj.shape) {
    case "sprite_hero": {
      // Articulated Hero Rig for Idle/Walk/Run/Jump animations
      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 0, 0);
      group.add(torsoGroup);

      const leftLeg = new THREE.Group();
      leftLeg.position.set(-w * 0.2, h * 0.3, 0);
      addPart(new THREE.BoxGeometry(w * 0.26, h * 0.32, d * 0.28), darkMat, 0, -h * 0.15, 0, leftLeg);
      addPart(new THREE.BoxGeometry(w * 0.28, h * 0.09, d * 0.36), accentMat, 0, -h * 0.27, d * 0.05, leftLeg);
      group.add(leftLeg);

      const rightLeg = new THREE.Group();
      rightLeg.position.set(w * 0.2, h * 0.3, 0);
      addPart(new THREE.BoxGeometry(w * 0.26, h * 0.32, d * 0.28), darkMat, 0, -h * 0.15, 0, rightLeg);
      addPart(new THREE.BoxGeometry(w * 0.28, h * 0.09, d * 0.36), accentMat, 0, -h * 0.27, d * 0.05, rightLeg);
      group.add(rightLeg);

      addPart(new THREE.BoxGeometry(w * 0.68, h * 0.42, d * 0.5), mainMat, 0, h * 0.5, 0, torsoGroup);
      addPart(new THREE.BoxGeometry(w * 0.44, h * 0.28, d * 0.22), darkMat, 0, h * 0.54, -d * 0.32, torsoGroup);

      const leftArm = new THREE.Group();
      leftArm.position.set(-w * 0.45, h * 0.64, 0);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.34, d * 0.24), mainMat, 0, -h * 0.14, 0, leftArm);
      torsoGroup.add(leftArm);

      const rightArm = new THREE.Group();
      rightArm.position.set(w * 0.45, h * 0.64, 0);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.34, d * 0.24), mainMat, 0, -h * 0.14, 0, rightArm);
      torsoGroup.add(rightArm);

      const headGroup = new THREE.Group();
      headGroup.position.set(0, h * 0.72, 0);
      addPart(new THREE.BoxGeometry(w * 0.6, h * 0.34, d * 0.56), mainMat, 0, h * 0.16, 0, headGroup);
      const visorMat = createPbrMaterial(obj, { color: 0x0f172a, roughnessOffset: -0.35, metalnessOffset: 0.45 });
      addPart(new THREE.BoxGeometry(w * 0.48, h * 0.14, d * 0.12), visorMat, 0, h * 0.17, d * 0.28, headGroup);
      torsoGroup.add(headGroup);

      const capePivot = new THREE.Group();
      capePivot.position.set(0, h * 0.68, -d * 0.26);
      const capeMat = createPbrMaterial(obj, { color: 0xf59e0b, roughnessOffset: 0.3 });
      addPart(new THREE.BoxGeometry(w * 0.54, h * 0.44, 0.06), capeMat, 0, -h * 0.22, -0.04, capePivot);
      torsoGroup.add(capePivot);

      group.userData.rig = {
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        torso: torsoGroup,
        head: headGroup,
        cape: capePivot,
      } satisfies CharacterRig;
      break;
    }
    case "terrain": {
      const segs = isSoftwareGl ? 18 : 28;
      const geo = new THREE.PlaneGeometry(w, d, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      const grass = new THREE.Color(obj.color || "#22c55e");
      const lowSand = new THREE.Color("#c29b61");
      const alpineGreen = new THREE.Color("#15803d");
      const peakRock = new THREE.Color("#94a3b8");
      const tmpCol = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const vy = sampleTerrainHeight(vx, vz, w, d, h);
        pos.setY(i, vy);
        const normH = h > 0 ? vy / h : 0;
        if (normH < 0.18) {
          tmpCol.copy(lowSand).lerp(grass, normH / 0.18);
        } else if (normH < 0.52) {
          tmpCol.copy(grass).lerp(alpineGreen, (normH - 0.18) / 0.34);
        } else if (normH < 0.8) {
          tmpCol.copy(alpineGreen).lerp(peakRock, (normH - 0.52) / 0.28);
        } else {
          tmpCol.copy(peakRock).lerp(new THREE.Color("#e2e8f0"), (normH - 0.8) / 0.2);
        }
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const terrainMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: obj.material?.roughness ?? 0.86,
        metalness: obj.material?.metalness ?? 0.04,
        emissive: new THREE.Color(obj.material?.emissive ?? "#000000"),
        emissiveIntensity: obj.material?.emissiveIntensity ?? 0,
        bumpMap: getStoneBumpTexture(),
        bumpScale: 0.05,
      });
      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.position.y = 0.02;
      mesh.receiveShadow = !isSoftwareGl;
      mesh.castShadow = false;
      mesh.userData.objectId = obj.id;
      group.add(mesh);
      break;
    }
    case "water": {
      const segs = isSoftwareGl ? 16 : 28;
      const geo = new THREE.PlaneGeometry(w, d, segs, segs);
      geo.rotateX(-Math.PI / 2);
      const uTime = { value: 0 };
      const waterMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color || "#0ea5e9"),
        roughness: obj.material?.roughness ?? 0.12,
        metalness: obj.material?.metalness ?? 0.25,
        emissive: new THREE.Color(obj.material?.emissive || "#0369a1"),
        emissiveIntensity: obj.material?.emissiveIntensity ?? 0.12,
        transparent: true,
        opacity: 0.84,
      });
      waterMat.userData.uTime = uTime;
      waterMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uTime;
        shader.vertexShader = `uniform float uTime;\nvarying float vWaveCrest;\n${shader.vertexShader}`.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float wv = sin(transformed.x * 0.9 + uTime * 2.1) * 0.07 + cos(transformed.z * 1.1 + uTime * 1.7) * 0.05;
           transformed.y += wv;
           vWaveCrest = smoothstep(0.03, 0.11, wv);`,
        );
        shader.fragmentShader = `varying float vWaveCrest;\n${shader.fragmentShader}`.replace(
          "#include <dithering_fragment>",
          `float fres = pow(1.0 - clamp(abs(normal.z), 0.0, 1.0), 2.5) * 0.22;
           gl_FragColor.rgb += vec3(0.55, 0.85, 1.0) * (fres + vWaveCrest * 0.16);
           #include <dithering_fragment>`,
        );
      };
      const mesh = new THREE.Mesh(geo, waterMat);
      mesh.position.y = 0.16;
      mesh.receiveShadow = !isSoftwareGl;
      mesh.userData.objectId = obj.id;
      group.add(mesh);
      group.userData.waterMaterial = waterMat;
      break;
    }
    case "light_point":
    case "light_spot":
    case "light_sun": {
      const cfg = obj.light;
      const intensity = cfg?.intensity ?? 3.5;
      const distance = cfg?.distance ?? 18;
      const angleDeg = cfg?.angle ?? 42;
      const angleRad = THREE.MathUtils.degToRad(angleDeg);
      const col = new THREE.Color(obj.color || "#fde047");

      if (obj.shape === "light_spot") {
        const spot = new THREE.SpotLight(col, intensity * 12, distance, angleRad, 0.45, 1.0);
        spot.position.set(0, 0, 0);
        spot.target.position.set(0, -4, 0);
        group.add(spot);
        group.add(spot.target);
      } else if (obj.shape === "light_sun") {
        const sun = new THREE.DirectionalLight(col, Math.min(4, intensity * 0.75));
        sun.position.set(0, 0, 0);
        sun.target.position.set(0, -4, -2);
        group.add(sun);
        group.add(sun.target);
      } else {
        const pt = new THREE.PointLight(col, intensity * 6, distance, 1.0);
        group.add(pt);
      }

      // Edit-mode glowing gizmo bulb (hidden during Play)
      const gizmo = new THREE.Group();
      gizmo.userData.editorOnly = true;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 1.4,
        roughness: 0.2,
      });
      addPart(new THREE.SphereGeometry(0.32, 12, 12), bulbMat, 0, 0, 0, gizmo, false);
      if (obj.shape === "light_spot") {
        const coneLen = 1.05;
        const coneRadius = Math.max(0.25, Math.min(1.4, Math.tan(angleRad * 0.65) * coneLen));
        const coneMat = new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.55 });
        addPart(new THREE.ConeGeometry(coneRadius, coneLen, 12, 1, true), coneMat, 0, -0.6, 0, gizmo, false);
      }
      group.add(gizmo);
      break;
    }
    case "tree": {
      const trunkMat = createPbrMaterial(obj, { color: 0x78350f, roughnessOffset: 0.4, metalnessOffset: -0.1, bump: getWoodBumpTexture() });
      const rootMat = createPbrMaterial(obj, { color: 0x5c280b, roughnessOffset: 0.45, metalnessOffset: -0.1 });
      addPart(new THREE.CylinderGeometry(w * 0.24, w * 0.34, h * 0.08, 8), rootMat, 0, h * 0.04, 0);
      addPart(new THREE.CylinderGeometry(w * 0.13, w * 0.21, h * 0.36, 10), trunkMat, 0, h * 0.2, 0);
      addPart(new THREE.ConeGeometry(w * 0.6, h * 0.4, 9), mainMat, 0, h * 0.48, 0);
      const midMat = createPbrMaterial(obj, { roughnessOffset: 0.15 });
      addPart(new THREE.ConeGeometry(w * 0.47, h * 0.36, 9), midMat, 0, h * 0.7, 0);
      addPart(new THREE.ConeGeometry(w * 0.31, h * 0.3, 9), mainMat, 0, h * 0.89, 0);
      break;
    }
    case "house": {
      const roofMat = createPbrMaterial(obj, { color: 0xb91c1c, roughnessOffset: 0.2 });
      const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.65, roughness: 0.18 });
      const stoneMat = createPbrMaterial(obj, { color: 0x475569, roughnessOffset: 0.35, bump: getStoneBumpTexture() });
      const timberMat = createPbrMaterial(obj, { color: 0x78350f, roughnessOffset: 0.35, bump: getWoodBumpTexture() });
      addPart(new THREE.BoxGeometry(w * 1.08, h * 0.1, d * 1.08), stoneMat, 0, h * 0.05, 0);
      addPart(new THREE.BoxGeometry(w, h * 0.56, d), mainMat, 0, h * 0.35, 0);
      addPart(new THREE.ConeGeometry(Math.max(w, d) * 0.8, h * 0.44, 4), roofMat, 0, h * 0.84, 0).rotation.y = Math.PI / 4;
      addPart(new THREE.BoxGeometry(w * 0.14, h * 0.28, d * 0.14), stoneMat, w * 0.25, h * 0.87, -d * 0.2);
      addPart(new THREE.BoxGeometry(w * 0.24, h * 0.33, 0.12), timberMat, 0, h * 0.22, d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.36, h * 0.06, 0.24), roofMat, 0, h * 0.41, d * 0.54);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.18, 0.12), winMat, -w * 0.28, h * 0.42, d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.18, 0.12), winMat, w * 0.28, h * 0.42, d * 0.51);
      break;
    }
    case "car": {
      const wheelMat = createPbrMaterial(obj, { color: 0x1e293b, roughnessOffset: 0.4, metalnessOffset: -0.1 });
      const rimMat = createPbrMaterial(obj, { color: 0xcbd5e1, roughnessOffset: -0.25, metalnessOffset: 0.65 });
      const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.9 });
      const taillightMat = new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xef4444, emissiveIntensity: 0.75 });
      addPart(new THREE.BoxGeometry(w * 0.94, h * 0.36, d), mainMat, 0, h * 0.36, 0);
      addPart(new THREE.BoxGeometry(w * 0.98, h * 0.1, d * 0.12), darkMat, 0, h * 0.24, d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.68, h * 0.34, d * 0.52), accentMat, 0, h * 0.68, -d * 0.04);
      addPart(new THREE.BoxGeometry(w * 0.18, h * 0.11, 0.08), headlightMat, -w * 0.28, h * 0.38, d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.18, h * 0.11, 0.08), headlightMat, w * 0.28, h * 0.38, d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.1, 0.08), taillightMat, -w * 0.28, h * 0.38, -d * 0.51);
      addPart(new THREE.BoxGeometry(w * 0.2, h * 0.1, 0.08), taillightMat, w * 0.28, h * 0.38, -d * 0.51);
      const wheelGeo = new THREE.CylinderGeometry(h * 0.22, h * 0.22, 0.22, 14);
      wheelGeo.rotateZ(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(h * 0.11, h * 0.11, 0.24, 10);
      rimGeo.rotateZ(Math.PI / 2);
      for (const [wx, wz] of [[-w * 0.47, d * 0.3], [w * 0.47, d * 0.3], [-w * 0.47, -d * 0.3], [w * 0.47, -d * 0.3]]) {
        addPart(wheelGeo, wheelMat, wx, h * 0.22, wz);
        addPart(rimGeo, rimMat, wx, h * 0.22, wz);
      }
      break;
    }
    case "crystal":
    case "sprite_gem": {
      const gemMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color),
        emissive: new THREE.Color(obj.material?.emissive || obj.color),
        emissiveIntensity: obj.material?.emissiveIntensity ?? 0.38,
        roughness: obj.material?.roughness ?? 0.15,
        metalness: obj.material?.metalness ?? 0.72,
      });
      addPart(new THREE.OctahedronGeometry(Math.min(w, h) * 0.42, 0), gemMat, 0, h * 0.55, 0);
      const shardL = addPart(new THREE.OctahedronGeometry(Math.min(w, h) * 0.22, 0), gemMat, -w * 0.22, h * 0.36, 0.08);
      shardL.rotation.z = 0.4;
      const shardR = addPart(new THREE.OctahedronGeometry(Math.min(w, h) * 0.2, 0), gemMat, w * 0.22, h * 0.32, -0.08);
      shardR.rotation.z = -0.35;
      addPart(new THREE.CylinderGeometry(w * 0.34, w * 0.44, 0.14, 10), darkMat, 0, 0.07, 0);
      break;
    }
    case "sprite_flag": {
      const poleMat = createPbrMaterial(obj, { color: 0xe2e8f0, metalnessOffset: 0.6, roughnessOffset: -0.25 });
      addPart(new THREE.CylinderGeometry(0.45, 0.55, 0.24, 14), darkMat, 0, 0.12, 0);
      addPart(new THREE.CylinderGeometry(0.08, 0.08, h, 10), poleMat, 0, h * 0.5, 0);
      addPart(new THREE.BoxGeometry(w * 0.7, h * 0.28, 0.12), mainMat, w * 0.35, h * 0.82, 0);
      addPart(new THREE.SphereGeometry(0.16, 12, 12), accentMat, 0, h + 0.08, 0);
      break;
    }
    case "sprite_slime": {
      addPart(new THREE.SphereGeometry(w * 0.48, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), mainMat, 0, h * 0.2, 0);
      addPart(new THREE.SphereGeometry(0.11, 10, 10), accentMat, -w * 0.18, h * 0.46, d * 0.36);
      addPart(new THREE.SphereGeometry(0.11, 10, 10), accentMat, w * 0.18, h * 0.46, d * 0.36);
      addPart(new THREE.SphereGeometry(0.06, 8, 8), darkMat, -w * 0.18, h * 0.46, d * 0.44);
      addPart(new THREE.SphereGeometry(0.06, 8, 8), darkMat, w * 0.18, h * 0.46, d * 0.44);
      break;
    }
    case "rock": {
      const rockMat = createPbrMaterial(obj, { roughnessOffset: 0.35, bump: getStoneBumpTexture() });
      const mossMat = createPbrMaterial(obj, { color: 0x15803d, roughnessOffset: 0.45 });
      addPart(new THREE.DodecahedronGeometry(w * 0.46, 0), rockMat, 0, h * 0.42, 0);
      addPart(new THREE.DodecahedronGeometry(w * 0.28, 0), darkMat, w * 0.28, h * 0.22, d * 0.2);
      addPart(new THREE.DodecahedronGeometry(w * 0.22, 0), mossMat, -w * 0.18, h * 0.62, -d * 0.1);
      break;
    }
    case "sprite_crate": {
      const woodMat = createPbrMaterial(obj, { roughnessOffset: 0.3, bump: getWoodBumpTexture() });
      addPart(new THREE.BoxGeometry(w, h, d), woodMat, 0, h * 0.5, 0);
      addPart(new THREE.BoxGeometry(w * 1.03, h * 0.12, d * 1.03), darkMat, 0, h * 0.1, 0);
      addPart(new THREE.BoxGeometry(w * 1.03, h * 0.12, d * 1.03), darkMat, 0, h * 0.9, 0);
      break;
    }
    case "sphere": {
      addPart(new THREE.SphereGeometry(Math.min(w, h) * 0.5, 22, 16), mainMat, 0, h * 0.5, 0);
      break;
    }
    case "cylinder": {
      addPart(new THREE.CylinderGeometry(w * 0.45, w * 0.45, h, 16), mainMat, 0, h * 0.5, 0);
      addPart(new THREE.BoxGeometry(w * 0.25, h * 0.25, d * 0.7), darkMat, 0, h * 0.75, d * 0.35);
      break;
    }
    case "plane": {
      addPart(new THREE.BoxGeometry(w, 0.12, d), mainMat, 0, 0.06, 0);
      break;
    }
    default: {
      const boxMat = createPbrMaterial(obj, { bump: obj.kind === "platform" ? getStoneBumpTexture() : undefined });
      addPart(new THREE.BoxGeometry(w, h, d), boxMat, 0, h * 0.5, 0);
      break;
    }
  }

  group.position.set(obj.x, obj.y, obj.z);
  group.rotation.y = (obj.rotation * Math.PI) / 180;
  group.scale.set(obj.scaleX, obj.scaleY, obj.scaleZ);
  return group;
}
