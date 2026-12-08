import * as THREE from 'three';

export interface ActiveWaterBalloon {
  group: THREE.Group;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
}

export interface ActiveWaterSplash {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  sphereMesh: THREE.Mesh;
  crownMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  sphereMat: THREE.MeshBasicMaterial;
  crownMat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

export interface TargetDummyState {
  root: THREE.Object3D;
  name: string;
  isMiddle: boolean;
  foldSign: 1 | -1; // +1 folds DOWN onto floor (left/right), -1 folds UP to ceiling (middle)
  restPos: THREE.Vector3;
  restQuat: THREE.Quaternion;
  pivotWorld: THREE.Vector3;
  hingeAxisWorld: THREE.Vector3;
  hp: number;
  maxHp: number;
  knocked: boolean;
  foldProgress: number; // 0 = upright/hanging, 1 = folded 85 deg
  downTimer: number; // seconds spent folded; resets back upright after 5s
  wobble: number;
}

// Shared lightweight geometries across projectiles & bursts
const BALLOON_OUTER_GEO = new THREE.SphereGeometry(0.36, 20, 16);
const BALLOON_INNER_GEO = new THREE.SphereGeometry(0.28, 16, 14);
const BALLOON_KNOT_GEO = new THREE.ConeGeometry(0.11, 0.14, 10);
const SPLASH_SPHERE_GEO = new THREE.SphereGeometry(0.72, 18, 14);
const SPLASH_DISC_GEO = new THREE.PlaneGeometry(2.6, 2.6);
SPLASH_DISC_GEO.rotateX(-Math.PI / 2);
const SPLASH_CROWN_GEO = new THREE.PlaneGeometry(2.4, 2.4);

interface SharedWaterTextures {
  balloonTex: THREE.CanvasTexture;
  splashDiscTex: THREE.CanvasTexture;
  splashFoamTex: THREE.CanvasTexture;
}
let cachedBalloonTextures: SharedWaterTextures | null = null;

function getSharedBalloonTextures(): SharedWaterTextures {
  if (cachedBalloonTextures) return cachedBalloonTextures;

  // 1. Swirling water + micro-bubbles texture for liquid core & latex shell
  const bSize = 128;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = bSize;
  bCanvas.height = bSize;
  const bCtx = bCanvas.getContext('2d');
  if (bCtx) {
    const grad = bCtx.createLinearGradient(0, 0, bSize, bSize);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(0.8, '#0ea5e9');
    grad.addColorStop(1, '#7dd3fc');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, bSize, bSize);

    for (let i = 0; i < 65; i++) {
      const x = Math.random() * bSize;
      const y = Math.random() * bSize;
      const r = 1.5 + Math.random() * 6;
      bCtx.fillStyle = `rgba(240, 249, 255, ${0.22 + Math.random() * 0.45})`;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const balloonTex = new THREE.CanvasTexture(bCanvas);
  balloonTex.wrapS = THREE.RepeatWrapping;
  balloonTex.wrapT = THREE.RepeatWrapping;
  balloonTex.needsUpdate = true;

  // 2. Irregular organic water splash splatter disc
  const dSize = 128;
  const dCanvas = document.createElement('canvas');
  dCanvas.width = dSize;
  dCanvas.height = dSize;
  const dCtx = dCanvas.getContext('2d');
  if (dCtx) {
    const cx = dSize / 2;
    const cy = dSize / 2;
    const grad = dCtx.createRadialGradient(cx, cy, 4, cx, cy, dSize * 0.48);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    grad.addColorStop(0.32, 'rgba(224, 242, 254, 0.8)');
    grad.addColorStop(0.68, 'rgba(56, 189, 248, 0.42)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    dCtx.fillStyle = grad;
    dCtx.fillRect(0, 0, dSize, dSize);

    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2 + Math.random() * 0.25;
      const dist = 20 + Math.random() * 36;
      const r = 2 + Math.random() * 6;
      dCtx.fillStyle = `rgba(240, 249, 255, ${0.42 + Math.random() * 0.5})`;
      dCtx.beginPath();
      dCtx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
      dCtx.fill();
    }
  }
  const splashDiscTex = new THREE.CanvasTexture(dCanvas);
  splashDiscTex.needsUpdate = true;

  // 3. Frothy water burst dome texture
  const fSize = 128;
  const fCanvas = document.createElement('canvas');
  fCanvas.width = fSize;
  fCanvas.height = fSize;
  const fCtx = fCanvas.getContext('2d');
  if (fCtx) {
    fCtx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    fCtx.fillRect(0, 0, fSize, fSize);
    for (let i = 0; i < 95; i++) {
      const x = Math.random() * fSize;
      const y = Math.random() * fSize;
      const r = 2 + Math.random() * 9;
      fCtx.fillStyle = Math.random() < 0.65 ? 'rgba(240, 249, 255, 0.58)' : 'rgba(125, 211, 252, 0.45)';
      fCtx.beginPath();
      fCtx.arc(x, y, r, 0, Math.PI * 2);
      fCtx.fill();
    }
  }
  const splashFoamTex = new THREE.CanvasTexture(fCanvas);
  splashFoamTex.wrapS = THREE.RepeatWrapping;
  splashFoamTex.wrapT = THREE.RepeatWrapping;
  splashFoamTex.needsUpdate = true;

  cachedBalloonTextures = { balloonTex, splashDiscTex, splashFoamTex };
  return cachedBalloonTextures;
}

export function createWaterBalloonMesh(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'water_balloon_projectile';
  const tex = getSharedBalloonTextures();

  // Inner sloshing water core visible through the wet latex shell
  const innerMat = new THREE.MeshStandardMaterial({
    map: tex.balloonTex,
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
  });
  const innerWater = new THREE.Mesh(BALLOON_INNER_GEO, innerMat);
  innerWater.scale.set(0.94, 1.08, 0.94);
  group.add(innerWater);

  // Outer glossy translucent wet-balloon membrane
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.06,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const body = new THREE.Mesh(BALLOON_OUTER_GEO, bodyMat);
  body.scale.set(0.95, 1.12, 0.95);
  body.castShadow = true;
  group.add(body);

  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.35,
    metalness: 0.05,
  });
  const knot = new THREE.Mesh(BALLOON_KNOT_GEO, knotMat);
  knot.position.y = 0.42;
  group.add(knot);

  return group;
}

export function createWaterSplashBurst(position: THREE.Vector3): ActiveWaterSplash {
  const group = new THREE.Group();
  group.position.copy(position);
  const tex = getSharedBalloonTextures();

  const sphereMat = new THREE.MeshBasicMaterial({
    map: tex.splashFoamTex,
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
  const sphereMesh = new THREE.Mesh(SPLASH_SPHERE_GEO, sphereMat);
  group.add(sphereMesh);

  const ringMat = new THREE.MeshBasicMaterial({
    map: tex.splashDiscTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const ringMesh = new THREE.Mesh(SPLASH_DISC_GEO, ringMat);
  group.add(ringMesh);

  const crownMat = new THREE.MeshBasicMaterial({
    map: tex.splashDiscTex,
    color: 0xf0f9ff,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  const crownMesh = new THREE.Mesh(SPLASH_CROWN_GEO, crownMat);
  crownMesh.rotation.y = Math.random() * Math.PI;
  group.add(crownMesh);

  return {
    group,
    ringMesh,
    sphereMesh,
    crownMesh,
    ringMat,
    sphereMat,
    crownMat,
    age: 0,
    duration: 0.48,
  };
}

export function disposeSplashBurst(splash: ActiveWaterSplash) {
  splash.group.parent?.remove(splash.group);
  splash.ringMat.dispose();
  splash.sphereMat.dispose();
  splash.crownMat.dispose();
}

export function disposeBalloonGroup(balloon: ActiveWaterBalloon) {
  balloon.group.parent?.remove(balloon.group);
  balloon.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
      else obj.material?.dispose();
    }
  });
}

/**
 * Computes world-space hinge point and fold direction for a water-bot-range target dummy.
 * - Left (`target-dummy`) and Right (`target-dummy.001`) are mounted at floor (y ~ 0.48), folding DOWN (+X rotation -> +Z).
 * - Middle (`target-dummy.002`) is ceiling-mounted (y ~ 8.47), folding UP (-X rotation -> +Z).
 */
export function buildTargetDummyState(root: THREE.Object3D): TargetDummyState {
  root.updateMatrix();
  root.updateMatrixWorld(true);
  const worldPos = new THREE.Vector3();
  root.getWorldPosition(worldPos);

  const lower = root.name.toLowerCase();
  // Middle dummy is target-dummy.002 (x ~ 10.53, hanging down from y ~ 8.47)
  const isMiddle =
    lower.includes('002') ||
    lower.includes('middle') ||
    (Math.abs(worldPos.x - 10.53) < 3.0 && worldPos.y > 4.4);

  // Hinge sits at local (0, 0, +1.85) in parent coordinates: floor mount for left/right, ceiling mount for middle
  const pivotWorld = new THREE.Vector3(0, 0, 1.85).applyMatrix4(root.matrix);
  // Local +X axis transformed by the dummy's rest orientation automatically matches both floor & ceiling mounts at any yaw
  const hingeAxisWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(root.quaternion).normalize();

  return {
    root,
    name: root.name,
    isMiddle,
    foldSign: 1,
    restPos: root.position.clone(),
    restQuat: root.quaternion.clone(),
    pivotWorld,
    hingeAxisWorld,
    hp: 100,
    maxHp: 100,
    knocked: false,
    foldProgress: 0,
    downTimer: 0,
    wobble: 0,
  };
}

/**
 * Applies either hit wobble or hinge fold transform around world X passing through pivotWorld.
 */
export function updateTargetDummyTransform(
  state: TargetDummyState,
  elapsedTime: number,
  tmpQuat: THREE.Quaternion,
  tmpVec: THREE.Vector3,
  worldXAxis: THREE.Vector3
) {
  let angleRad = 0;
  if (state.knocked || state.foldProgress > 0.001) {
    // Smooth cubic-out + tiny bounce settle around 85 deg when knocked down; smooth return when popping back up
    const t = Math.min(1, state.foldProgress);
    const eased = 1 - Math.pow(1 - t, 3);
    const bounce = state.knocked && t > 0.65 && t < 1 ? Math.sin((t - 0.65) * 26) * 0.05 * (1 - t) : 0;
    angleRad = state.foldSign * (THREE.MathUtils.degToRad(85) * eased + bounce);
  } else if (state.wobble > 0.005) {
    angleRad = Math.sin(elapsedTime * 30) * state.wobble * 0.18;
  }

  if (Math.abs(angleRad) < 0.0001) {
    state.root.position.copy(state.restPos);
    state.root.quaternion.copy(state.restQuat);
    return;
  }

  const axis = state.hingeAxisWorld ?? worldXAxis;
  tmpQuat.setFromAxisAngle(axis, angleRad);
  state.root.quaternion.copy(tmpQuat).multiply(state.restQuat);
  tmpVec.copy(state.restPos).sub(state.pivotWorld).applyQuaternion(tmpQuat).add(state.pivotWorld);
  state.root.position.copy(tmpVec);
}

export interface WaterHoseDropletSystem {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.PointsMaterial;
  texture: THREE.CanvasTexture;
  positions: Float32Array;
  velocities: Float32Array;
  ages: Float32Array;
  lifetimes: Float32Array;
  count: number;
}

function createDropletSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size * 0.44, size * 0.4, 2, size * 0.5, size * 0.5, size * 0.48);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(224, 242, 254, 0.92)');
    grad.addColorStop(0.7, 'rgba(56, 189, 248, 0.48)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * World-space particle droplets that peel off the high-pressure water jet and burst off impacts with gravity.
 */
export function createWaterHoseDropletSystem(count = 110): WaterHoseDropletSystem {
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const ages = new Float32Array(count);
  const lifetimes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] = -9999;
    ages[i] = 10;
    lifetimes[i] = 0.5;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const texture = createDropletSpriteTexture();
  const material = new THREE.PointsMaterial({
    map: texture,
    color: 0xf0f9ff,
    size: 0.48,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'water_hose_droplets';
  points.frustumCulled = false;
  points.visible = false;

  return {
    points,
    geometry,
    material,
    texture,
    positions,
    velocities,
    ages,
    lifetimes,
    count,
  };
}

export function updateWaterHoseDroplets(
  sys: WaterHoseDropletSystem,
  delta: number,
  isSpraying: boolean,
  originWorld: THREE.Vector3,
  endWorld: THREE.Vector3,
  aimDir: THREE.Vector3
) {
  const { positions, velocities, ages, lifetimes, count } = sys;
  let anyAlive = false;
  let spawnsLeft = isSpraying ? Math.min(10, Math.ceil(delta * 260)) : 0;

  for (let i = 0; i < count; i++) {
    const idx3 = i * 3;
    ages[i] += delta;

    if (ages[i] >= lifetimes[i]) {
      if (spawnsLeft > 0) {
        spawnsLeft--;
        ages[i] = 0;
        const isImpactBurst = Math.random() < 0.72;
        if (isImpactBurst) {
          lifetimes[i] = 0.35 + Math.random() * 0.45;
          positions[idx3] = endWorld.x + (Math.random() - 0.5) * 0.7;
          positions[idx3 + 1] = endWorld.y + (Math.random() - 0.5) * 0.7;
          positions[idx3 + 2] = endWorld.z + (Math.random() - 0.5) * 0.7;

          const backSpeed = 2.5 + Math.random() * 6.5;
          velocities[idx3] = -aimDir.x * backSpeed + (Math.random() - 0.5) * 11.5;
          velocities[idx3 + 1] = -aimDir.y * backSpeed + 1.8 + Math.random() * 6.8;
          velocities[idx3 + 2] = -aimDir.z * backSpeed + (Math.random() - 0.5) * 11.5;
        } else {
          // Mist / spray droplets shedding along the pressurized jet
          lifetimes[i] = 0.22 + Math.random() * 0.3;
          const t = 0.08 + Math.random() * 0.88;
          positions[idx3] = THREE.MathUtils.lerp(originWorld.x, endWorld.x, t) + (Math.random() - 0.5) * 0.35;
          positions[idx3 + 1] = THREE.MathUtils.lerp(originWorld.y, endWorld.y, t) + (Math.random() - 0.5) * 0.35;
          positions[idx3 + 2] = THREE.MathUtils.lerp(originWorld.z, endWorld.z, t) + (Math.random() - 0.5) * 0.35;

          const jetSpeed = 12 + Math.random() * 10;
          velocities[idx3] = aimDir.x * jetSpeed + (Math.random() - 0.5) * 4.5;
          velocities[idx3 + 1] = aimDir.y * jetSpeed + (Math.random() - 0.5) * 3.8;
          velocities[idx3 + 2] = aimDir.z * jetSpeed + (Math.random() - 0.5) * 4.5;
        }
        anyAlive = true;
      } else {
        positions[idx3 + 1] = -9999;
      }
      continue;
    }

    anyAlive = true;
    velocities[idx3 + 1] -= 15.0 * delta;
    positions[idx3] += velocities[idx3] * delta;
    positions[idx3 + 1] += velocities[idx3 + 1] * delta;
    positions[idx3 + 2] += velocities[idx3 + 2] * delta;

    // Gentle floor bounce for falling droplets
    if (positions[idx3 + 1] < 0.08) {
      positions[idx3 + 1] = 0.08;
      velocities[idx3 + 1] = Math.abs(velocities[idx3 + 1]) * 0.28;
      velocities[idx3] *= 0.65;
      velocities[idx3 + 2] *= 0.65;
    }
  }

  sys.points.visible = anyAlive;
  if (anyAlive) {
    (sys.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export function spawnWaterBalloonBurstDroplets(
  sys: WaterHoseDropletSystem,
  burstPos: THREE.Vector3,
  burstCount = 46
) {
  const { positions, velocities, ages, lifetimes, count } = sys;
  let spawned = 0;

  for (let i = 0; i < count && spawned < burstCount; i++) {
    if (ages[i] >= lifetimes[i]) {
      const idx3 = i * 3;
      ages[i] = 0;
      lifetimes[i] = 0.4 + Math.random() * 0.55;
      positions[idx3] = burstPos.x + (Math.random() - 0.5) * 0.55;
      positions[idx3 + 1] = burstPos.y + (Math.random() - 0.5) * 0.55;
      positions[idx3 + 2] = burstPos.z + (Math.random() - 0.5) * 0.55;

      const theta = Math.random() * Math.PI * 2;
      const horizSpeed = 3.5 + Math.random() * 9.5;
      velocities[idx3] = Math.cos(theta) * horizSpeed;
      velocities[idx3 + 1] = 2.5 + Math.random() * 7.8;
      velocities[idx3 + 2] = Math.sin(theta) * horizSpeed;
      spawned++;
    }
  }

  if (spawned > 0) {
    sys.points.visible = true;
    (sys.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

export function spawnWaterBalloonTrailDroplet(
  sys: WaterHoseDropletSystem,
  pos: THREE.Vector3,
  vel: THREE.Vector3
) {
  const { positions, velocities, ages, lifetimes, count } = sys;
  for (let i = 0; i < count; i++) {
    if (ages[i] >= lifetimes[i]) {
      const idx3 = i * 3;
      ages[i] = 0;
      lifetimes[i] = 0.25 + Math.random() * 0.25;
      positions[idx3] = pos.x + (Math.random() - 0.5) * 0.28;
      positions[idx3 + 1] = pos.y + (Math.random() - 0.5) * 0.28;
      positions[idx3 + 2] = pos.z + (Math.random() - 0.5) * 0.28;
      velocities[idx3] = vel.x * 0.25 + (Math.random() - 0.5) * 2.2;
      velocities[idx3 + 1] = vel.y * 0.25 + (Math.random() - 0.5) * 2.0;
      velocities[idx3 + 2] = vel.z * 0.25 + (Math.random() - 0.5) * 2.2;
      sys.points.visible = true;
      (sys.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      return;
    }
  }
}

export function disposeWaterHoseDroplets(sys: WaterHoseDropletSystem) {
  sys.points.parent?.remove(sys.points);
  sys.geometry.dispose();
  sys.material.dispose();
  sys.texture.dispose();
}
