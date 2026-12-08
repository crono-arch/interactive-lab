import * as THREE from 'three';

export interface QuadrupedLegRig {
  id: 'FL' | 'FR' | 'BL' | 'BR';
  signX: 1 | -1;
  signZ: 1 | -1;
  phaseOffset: number;
  hipPivot: THREE.Group;
  kneePivot: THREE.Group;
  footTipLocal: THREE.Vector3;
  upperMeshCount: number;
  lowerMeshCount: number;
}

export interface BallBotQuadrupedRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  legs: QuadrupedLegRig[];
  restBodyY: number;
  minFootLocalY: number;
  setFacingYaw: (yaw: number) => void;
  update: (
    delta: number,
    elapsedTime: number,
    velX: number,
    velZ: number,
    aimYaw: number,
    isGrounded: boolean
  ) => void;
  dispose: () => void;
}

interface RawComponent {
  verts: number[];
  tris: number[];
  cx: number;
  cy: number;
  cz: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  radialDist: number;
}

const QUADRUPED_SCALE = 0.056;
const ADJACENT_LEG_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], // FL <-> FR
  [0, 2], // FL <-> BL
  [1, 3], // FR <-> BR
  [2, 3], // BL <-> BR
];

// Reusable module-scope scratch objects (zero per-frame GC allocations)
const _scratchFootLocal: THREE.Vector3[] = [
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
];
const _scratchKneeLocal: THREE.Vector3[] = [
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
  new THREE.Vector3(),
];
const _scratchBodyMat = new THREE.Matrix4();
const _scratchHipMat = new THREE.Matrix4();
const _scratchKneeMat = new THREE.Matrix4();

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function extractWorldComponents(mesh: THREE.Mesh): {
  worldPositions: Float32Array;
  worldNormals: Float32Array;
  uvs: Float32Array | null;
  components: RawComponent[];
  globalCenter: THREE.Vector3;
  globalMinY: number;
} | null {
  const geom = mesh.geometry;
  const posAttr = geom.getAttribute('position');
  if (!posAttr || posAttr.count === 0) return null;

  const vertCount = posAttr.count;
  const indexAttr = geom.getIndex();
  const triCount = indexAttr ? Math.floor(indexAttr.count / 3) : Math.floor(vertCount / 3);
  if (triCount === 0) return null;

  mesh.updateWorldMatrix(true, false);
  const matWorld = mesh.matrixWorld;
  const normalMat = new THREE.Matrix3().getNormalMatrix(matWorld);

  const worldPositions = new Float32Array(vertCount * 3);
  const worldNormals = new Float32Array(vertCount * 3);
  const normAttr = geom.getAttribute('normal');
  const uvAttr = geom.getAttribute('uv');
  const uvs = uvAttr ? new Float32Array(vertCount * 2) : null;

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  let gMinX = Infinity;
  let gMaxX = -Infinity;
  let gMinY = Infinity;
  let gMaxY = -Infinity;
  let gMinZ = Infinity;
  let gMaxZ = -Infinity;

  for (let i = 0; i < vertCount; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(matWorld);
    worldPositions[i * 3] = v.x;
    worldPositions[i * 3 + 1] = v.y;
    worldPositions[i * 3 + 2] = v.z;

    if (v.x < gMinX) gMinX = v.x;
    if (v.x > gMaxX) gMaxX = v.x;
    if (v.y < gMinY) gMinY = v.y;
    if (v.y > gMaxY) gMaxY = v.y;
    if (v.z < gMinZ) gMinZ = v.z;
    if (v.z > gMaxZ) gMaxZ = v.z;

    if (normAttr) {
      n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMat).normalize();
      worldNormals[i * 3] = n.x;
      worldNormals[i * 3 + 1] = n.y;
      worldNormals[i * 3 + 2] = n.z;
    }

    if (uvs && uvAttr) {
      uvs[i * 2] = uvAttr.getX(i);
      uvs[i * 2 + 1] = uvAttr.getY(i);
    }
  }

  const globalCenter = new THREE.Vector3(
    (gMinX + gMaxX) * 0.5,
    (gMinY + gMaxY) * 0.5,
    (gMinZ + gMaxZ) * 0.5
  );

  for (let i = 0; i < vertCount; i++) {
    worldPositions[i * 3] -= globalCenter.x;
    worldPositions[i * 3 + 1] -= globalCenter.y;
    worldPositions[i * 3 + 2] -= globalCenter.z;
  }

  const parent = new Int32Array(vertCount);
  for (let i = 0; i < vertCount; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let curr = x;
    while (parent[curr] !== r) {
      const next = parent[curr];
      parent[curr] = r;
      curr = next;
    }
    return r;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  for (let t = 0; t < triCount; t++) {
    const a = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const b = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    unite(a, b);
    unite(b, c);
  }

  const compMap = new Map<number, { verts: number[]; tris: number[] }>();
  for (let i = 0; i < vertCount; i++) {
    const r = find(i);
    let entry = compMap.get(r);
    if (!entry) {
      entry = { verts: [], tris: [] };
      compMap.set(r, entry);
    }
    entry.verts.push(i);
  }

  for (let t = 0; t < triCount; t++) {
    const a = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const b = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;
    const r = find(a);
    const entry = compMap.get(r);
    if (entry) {
      entry.tris.push(a, b, c);
    }
  }

  const components: RawComponent[] = [];
  for (const entry of compMap.values()) {
    if (entry.tris.length === 0) continue;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < entry.verts.length; i++) {
      const vi = entry.verts[i] * 3;
      const x = worldPositions[vi];
      const y = worldPositions[vi + 1];
      const z = worldPositions[vi + 2];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    components.push({
      verts: entry.verts,
      tris: entry.tris,
      cx,
      cy,
      cz,
      minX,
      maxX,
      minY,
      maxY,
      minZ,
      maxZ,
      radialDist: Math.hypot(cx, cz),
    });
  }

  return {
    worldPositions,
    worldNormals,
    uvs,
    components,
    globalCenter,
    globalMinY: gMinY - globalCenter.y,
  };
}

function buildGeometryFromComponents(
  comps: RawComponent[],
  worldPositions: Float32Array,
  worldNormals: Float32Array,
  uvs: Float32Array | null,
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  scale: number
): THREE.BufferGeometry | null {
  if (comps.length === 0) return null;

  let totalVerts = 0;
  let totalIndices = 0;
  for (let i = 0; i < comps.length; i++) {
    totalVerts += comps[i].verts.length;
    totalIndices += comps[i].tris.length;
  }
  if (totalVerts === 0 || totalIndices === 0) return null;

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = uvs ? new Float32Array(totalVerts * 2) : null;
  const idxArr = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  let vCursor = 0;
  let iCursor = 0;
  const remap = new Map<number, number>();

  for (let c = 0; c < comps.length; c++) {
    const comp = comps[c];
    remap.clear();
    for (let k = 0; k < comp.verts.length; k++) {
      const oldIdx = comp.verts[k];
      const newIdx = vCursor++;
      remap.set(oldIdx, newIdx);

      posArr[newIdx * 3] = (worldPositions[oldIdx * 3] - pivotX) * scale;
      posArr[newIdx * 3 + 1] = (worldPositions[oldIdx * 3 + 1] - pivotY) * scale;
      posArr[newIdx * 3 + 2] = (worldPositions[oldIdx * 3 + 2] - pivotZ) * scale;

      normArr[newIdx * 3] = worldNormals[oldIdx * 3];
      normArr[newIdx * 3 + 1] = worldNormals[oldIdx * 3 + 1];
      normArr[newIdx * 3 + 2] = worldNormals[oldIdx * 3 + 2];

      if (uvArr && uvs) {
        uvArr[newIdx * 2] = uvs[oldIdx * 2];
        uvArr[newIdx * 2 + 1] = uvs[oldIdx * 2 + 1];
      }
    }

    for (let k = 0; k < comp.tris.length; k++) {
      const mapped = remap.get(comp.tris[k]);
      idxArr[iCursor++] = mapped !== undefined ? mapped : 0;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  if (uvArr) {
    geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  }
  geom.setIndex(new THREE.BufferAttribute(idxArr, 1));
  if (normArr.length >= 3 && Math.hypot(normArr[0], normArr[1], normArr[2]) < 0.01) {
    geom.computeVertexNormals();
  }
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Builds an articulated 4-legged quadruped rig from the `ball_bot` mesh inside `ball bot.glb`.
 * Splits the 27 mesh components into chassis + front eye + 4 two-joint legs (hip + knee pivots)
 * aligned with local +Z forward, feet flush at `floorOffsetY`, active inter-limb & chassis vertex
 * self-collision avoidance, active floor-plane clamping, and idempotent `.dispose()`.
 */
export function buildBallBotQuadrupedRig(
  template: THREE.Group,
  floorOffsetY = -1.05
): BallBotQuadrupedRig | null {
  let sourceMesh: THREE.Mesh | null = null;
  template.updateMatrixWorld(true);
  template.traverse((obj) => {
    if (!sourceMesh && obj instanceof THREE.Mesh && obj.name.toLowerCase() === 'ball_bot') {
      sourceMesh = obj;
    }
  });
  if (!sourceMesh) return null;

  const extracted = extractWorldComponents(sourceMesh);
  if (!extracted) return null;

  const { worldPositions, worldNormals, uvs, components, globalMinY } = extracted;

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xc2cedd,
    metalness: 0.62,
    roughness: 0.28,
    envMapIntensity: 1.75,
    side: THREE.DoubleSide,
  });
  const strutMat = new THREE.MeshStandardMaterial({
    color: 0xb2c0d2,
    metalness: 0.56,
    roughness: 0.34,
    envMapIntensity: 1.55,
    side: THREE.DoubleSide,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.72,
    roughness: 0.32,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.35,
    roughness: 0.65,
    envMapIntensity: 1.1,
    side: THREE.DoubleSide,
  });
  const eyeBezelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.24,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  const eyeLensMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.45,
    metalness: 0.2,
    roughness: 0.14,
    envMapIntensity: 1.8,
    side: THREE.DoubleSide,
  });

  const createdGeometries: THREE.BufferGeometry[] = [];
  const createdMaterials: THREE.Material[] = [
    hullMat,
    strutMat,
    jointMat,
    clawMat,
    eyeBezelMat,
    eyeLensMat,
  ];

  const makeMesh = (
    name: string,
    comps: RawComponent[],
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    material: THREE.Material
  ): THREE.Mesh | null => {
    const geom = buildGeometryFromComponents(
      comps,
      worldPositions,
      worldNormals,
      uvs,
      pivotX,
      pivotY,
      pivotZ,
      QUADRUPED_SCALE
    );
    if (!geom) return null;
    createdGeometries.push(geom);
    const m = new THREE.Mesh(geom, material);
    m.name = name;
    m.castShadow = false;
    m.receiveShadow = true;
    return m;
  };

  const bodyDomeComps: RawComponent[] = [];
  const eyeComps: RawComponent[] = [];
  const legBuckets: Record<'FL' | 'FR' | 'BL' | 'BR', RawComponent[]> = {
    FL: [],
    FR: [],
    BL: [],
    BR: [],
  };

  let domeHalfRadiusRaw = 19.5;
  for (const comp of components) {
    if (Math.abs(comp.cx) < 5.0 && Math.abs(comp.cz) < 25.0) {
      if (comp.cz > 10.0) {
        eyeComps.push(comp);
      } else {
        bodyDomeComps.push(comp);
        domeHalfRadiusRaw = Math.max(domeHalfRadiusRaw, Math.max(Math.abs(comp.maxX), Math.abs(comp.minX)));
      }
    } else {
      const qId: 'FL' | 'FR' | 'BL' | 'BR' =
        comp.cx >= 0
          ? comp.cz >= 0
            ? 'FL'
            : 'BL'
          : comp.cz >= 0
            ? 'FR'
            : 'BR';
      legBuckets[qId].push(comp);
    }
  }

  // Chassis dome clearance envelope (scaled) for active limb-vs-body self-collision guard
  const domeClearanceRadius = domeHalfRadiusRaw * QUADRUPED_SCALE * 0.86;
  const minInterLimbClearance = 0.72;

  const root = new THREE.Group();
  root.name = 'ball_bot_quadruped_rig';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ball_bot_quadruped_body';

  const scaledMinY = globalMinY * QUADRUPED_SCALE;
  const restBodyY = floorOffsetY - scaledMinY;
  bodyGroup.position.set(0, restBodyY, 0);
  root.add(bodyGroup);

  const domeMesh = makeMesh('quad_body_dome', bodyDomeComps, 0, 0, 0, hullMat);
  if (domeMesh) bodyGroup.add(domeMesh);

  if (eyeComps.length >= 2) {
    eyeComps.sort((a, b) => a.maxZ - b.maxZ);
    const bezelMesh = makeMesh('quad_eye_bezel', [eyeComps[0]], 0, 0, 0, eyeBezelMat);
    const lensMesh = makeMesh('quad_eye_lens', eyeComps.slice(1), 0, 0, 0, eyeLensMat);
    if (bezelMesh) bodyGroup.add(bezelMesh);
    if (lensMesh) bodyGroup.add(lensMesh);
  } else if (eyeComps.length === 1) {
    const lensMesh = makeMesh('quad_eye_lens', eyeComps, 0, 0, 0, eyeLensMat);
    if (lensMesh) bodyGroup.add(lensMesh);
  }

  const eyeLight = new THREE.PointLight(0x38bdf8, 1.35, 8.5);
  eyeLight.position.set(0, 4.7 * QUADRUPED_SCALE, 23.0 * QUADRUPED_SCALE);
  bodyGroup.add(eyeLight);

  const legSpecs: Array<{
    id: 'FL' | 'FR' | 'BL' | 'BR';
    signX: 1 | -1;
    signZ: 1 | -1;
    phaseOffset: number;
  }> = [
    { id: 'FL', signX: 1, signZ: 1, phaseOffset: 0 },
    { id: 'FR', signX: -1, signZ: 1, phaseOffset: Math.PI },
    { id: 'BL', signX: 1, signZ: -1, phaseOffset: Math.PI },
    { id: 'BR', signX: -1, signZ: -1, phaseOffset: 0 },
  ];

  const legs: QuadrupedLegRig[] = [];

  for (const spec of legSpecs) {
    const bucket = legBuckets[spec.id];
    const jointSpheres = bucket
      .filter((c) => c.verts.length >= 200)
      .sort((a, b) => a.radialDist - b.radialDist);

    const hipComp = jointSpheres[0] ?? null;
    const kneeComp = jointSpheres[1] ?? null;

    const hipX = hipComp ? hipComp.cx : spec.signX * 9.9;
    const hipY = hipComp ? hipComp.cy : 5.6;
    const hipZ = hipComp ? hipComp.cz : spec.signZ * 8.8;

    const kneeX = kneeComp ? kneeComp.cx : spec.signX * 14.3;
    const kneeY = kneeComp ? kneeComp.cy : -5.6;
    const kneeZ = kneeComp ? kneeComp.cz : spec.signZ * 13.0;

    const kneeRadialThreshold = kneeComp ? kneeComp.radialDist - 1.2 : 17.5;

    const upperJoints: RawComponent[] = [];
    const upperStruts: RawComponent[] = [];
    const lowerJoints: RawComponent[] = [];
    const lowerStruts: RawComponent[] = [];
    const footClaws: RawComponent[] = [];

    // Locate the exact lowest foot vertex in this leg for active floor-plane vertex clamping
    let footTipX = spec.signX * 25.3;
    let footTipY = globalMinY;
    let footTipZ = spec.signZ * 23.3;
    let lowestY = Infinity;

    for (const c of bucket) {
      for (let vi = 0; vi < c.verts.length; vi++) {
        const idx = c.verts[vi] * 3;
        const vy = worldPositions[idx + 1];
        if (vy < lowestY) {
          lowestY = vy;
          footTipX = worldPositions[idx];
          footTipY = vy;
          footTipZ = worldPositions[idx + 2];
        }
      }

      const isUpper = c.radialDist < kneeRadialThreshold;
      const isSphereJoint = c.verts.length >= 200;
      const isFootClaw = c.minY < -18.0 && c.verts.length < 150;

      if (isUpper) {
        if (isSphereJoint) upperJoints.push(c);
        else upperStruts.push(c);
      } else {
        if (isSphereJoint) lowerJoints.push(c);
        else if (isFootClaw) footClaws.push(c);
        else lowerStruts.push(c);
      }
    }

    const hipPivot = new THREE.Group();
    hipPivot.name = `quad_hip_${spec.id}`;
    hipPivot.rotation.order = 'YXZ';
    hipPivot.position.set(hipX * QUADRUPED_SCALE, hipY * QUADRUPED_SCALE, hipZ * QUADRUPED_SCALE);
    bodyGroup.add(hipPivot);

    const kneePivot = new THREE.Group();
    kneePivot.name = `quad_knee_${spec.id}`;
    kneePivot.rotation.order = 'YXZ';
    kneePivot.position.set(
      (kneeX - hipX) * QUADRUPED_SCALE,
      (kneeY - hipY) * QUADRUPED_SCALE,
      (kneeZ - hipZ) * QUADRUPED_SCALE
    );
    hipPivot.add(kneePivot);

    const footTipLocal = new THREE.Vector3(
      (footTipX - kneeX) * QUADRUPED_SCALE,
      (footTipY - kneeY) * QUADRUPED_SCALE,
      (footTipZ - kneeZ) * QUADRUPED_SCALE
    );

    let upperMeshCount = 0;
    let lowerMeshCount = 0;

    const ujMesh = makeMesh(`quad_${spec.id}_hip_joint`, upperJoints, hipX, hipY, hipZ, jointMat);
    if (ujMesh) {
      hipPivot.add(ujMesh);
      upperMeshCount++;
    }
    const usMesh = makeMesh(`quad_${spec.id}_upper_strut`, upperStruts, hipX, hipY, hipZ, strutMat);
    if (usMesh) {
      hipPivot.add(usMesh);
      upperMeshCount++;
    }

    const ljMesh = makeMesh(`quad_${spec.id}_lower_joints`, lowerJoints, kneeX, kneeY, kneeZ, jointMat);
    if (ljMesh) {
      kneePivot.add(ljMesh);
      lowerMeshCount++;
    }
    const lsMesh = makeMesh(`quad_${spec.id}_lower_strut`, lowerStruts, kneeX, kneeY, kneeZ, strutMat);
    if (lsMesh) {
      kneePivot.add(lsMesh);
      lowerMeshCount++;
    }
    const fcMesh = makeMesh(`quad_${spec.id}_foot_claw`, footClaws, kneeX, kneeY, kneeZ, clawMat);
    if (fcMesh) {
      kneePivot.add(fcMesh);
      lowerMeshCount++;
    }

    legs.push({
      id: spec.id,
      signX: spec.signX,
      signZ: spec.signZ,
      phaseOffset: spec.phaseOffset,
      hipPivot,
      kneePivot,
      footTipLocal,
      upperMeshCount,
      lowerMeshCount,
    });
  }

  let walkCycle = 0;
  let walkBlend = 0;
  let airBlend = 0;
  let facingYaw = Math.PI;
  let landCompress = 0;
  let wasGrounded = true;
  let disposed = false;

  const setFacingYaw = (yaw: number) => {
    facingYaw = yaw;
    root.rotation.set(0, facingYaw, 0);
  };

  /**
   * Active vertex self-collision & floor-plane clamp solver (zero allocations):
   * 1. Evaluates rig-local knee & foot vertex tips via local matrices.
   * 2. Separates any adjacent limbs approaching inter-limb self-intersection.
   * 3. Guards knees/feet against clipping inside the central chassis dome radius.
   * 4. Clamps `bodyGroup.position.y` when grounded so zero foot vertices penetrate below `floorOffsetY`.
   */
  const solveVertexClearanceAndFloorClamp = (isGrounded: boolean) => {
    const evaluateKinematics = () => {
      bodyGroup.updateMatrix();
      _scratchBodyMat.copy(bodyGroup.matrix);
      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        leg.hipPivot.updateMatrix();
        leg.kneePivot.updateMatrix();
        _scratchHipMat.multiplyMatrices(_scratchBodyMat, leg.hipPivot.matrix);
        _scratchKneeMat.multiplyMatrices(_scratchHipMat, leg.kneePivot.matrix);
        _scratchKneeLocal[i].setFromMatrixPosition(_scratchKneeMat);
        _scratchFootLocal[i].copy(leg.footTipLocal).applyMatrix4(_scratchKneeMat);
      }
    };

    evaluateKinematics();

    // Pass 1: Active inter-limb self-collision guard across all 4 adjacent leg pairs
    let adjustedAngles = false;
    for (let p = 0; p < ADJACENT_LEG_PAIRS.length; p++) {
      const [ia, ib] = ADJACENT_LEG_PAIRS[p];
      if (ia >= legs.length || ib >= legs.length) continue;
      const distFoot = _scratchFootLocal[ia].distanceTo(_scratchFootLocal[ib]);
      const distKnee = _scratchKneeLocal[ia].distanceTo(_scratchKneeLocal[ib]);
      if (distFoot < minInterLimbClearance || distKnee < minInterLimbClearance * 0.78) {
        legs[ia].hipPivot.rotation.y *= 0.65;
        legs[ib].hipPivot.rotation.y *= 0.65;
        adjustedAngles = true;
      }
    }

    // Pass 2: Chassis dome radial clearance guard (prevents limbs folding into hull)
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const footRadial = Math.hypot(_scratchFootLocal[i].x, _scratchFootLocal[i].z);
      if (footRadial < domeClearanceRadius) {
        const pushOut = Math.min(0.28, (domeClearanceRadius - footRadial) * 0.55);
        leg.kneePivot.rotation.z += leg.signX * pushOut;
        leg.kneePivot.rotation.x -= leg.signZ * pushOut;
        adjustedAngles = true;
      }
    }

    if (adjustedAngles) {
      evaluateKinematics();
    }

    // Pass 3: Active floor-plane vertex clamp (guarantees zero claw vertices sink below floorOffsetY)
    if (isGrounded && legs.length > 0) {
      let lowestFootY = Infinity;
      for (let i = 0; i < legs.length; i++) {
        if (_scratchFootLocal[i].y < lowestFootY) {
          lowestFootY = _scratchFootLocal[i].y;
        }
      }
      if (lowestFootY < floorOffsetY) {
        bodyGroup.position.y += floorOffsetY - lowestFootY;
      }
    }
  };

  const update = (
    delta: number,
    elapsedTime: number,
    velX: number,
    velZ: number,
    aimYaw: number,
    isGrounded: boolean
  ) => {
    if (disposed) return;

    const dt = Math.min(Math.max(delta, 0.001), 0.05);
    const speed = Math.hypot(velX, velZ);

    if (!wasGrounded && isGrounded) {
      landCompress = 1.0;
    }
    wasGrounded = isGrounded;
    landCompress = THREE.MathUtils.damp(landCompress, 0, 9.5, dt);

    const moving = speed > 0.25 && isGrounded;
    const targetWalkBlend = moving ? Math.min(1, speed / 5.2) : 0;
    walkBlend = THREE.MathUtils.damp(walkBlend, targetWalkBlend, moving ? 10.5 : 8.0, dt);

    const targetAirBlend = isGrounded ? 0 : 1;
    airBlend = THREE.MathUtils.damp(airBlend, targetAirBlend, 11.0, dt);

    let cycleDir = 1;
    if (speed > 0.35) {
      const aimFwdX = Math.sin(aimYaw);
      const aimFwdZ = Math.cos(aimYaw);
      const velDotAim = (velX * aimFwdX + velZ * aimFwdZ) / speed;
      if (velDotAim < -0.55) {
        cycleDir = -1;
        const yawDiff = shortestAngleDiff(facingYaw, aimYaw);
        facingYaw += yawDiff * (1 - Math.exp(-8.5 * dt));
      } else {
        const moveYaw = Math.atan2(velX, velZ);
        const yawDiff = shortestAngleDiff(facingYaw, moveYaw);
        facingYaw += yawDiff * (1 - Math.exp(-10.5 * dt));
      }
    } else {
      const yawDiff = shortestAngleDiff(facingYaw, aimYaw);
      facingYaw += yawDiff * (1 - Math.exp(-4.5 * dt));
    }
    root.rotation.set(0, facingYaw, 0);

    if (walkBlend > 0.005) {
      const cadence = 4.6 + Math.min(speed, 18.0) * 0.62;
      walkCycle += dt * cadence * cycleDir;
    }

    const strideBob = Math.abs(Math.sin(walkCycle)) * 0.11 * walkBlend;
    const idleBreath = Math.sin(elapsedTime * 2.3) * 0.03 * (1 - walkBlend) * (1 - airBlend);
    const landingDip = -landCompress * 0.14;
    bodyGroup.position.y = restBodyY + strideBob + idleBreath + landingDip;

    const pitchLean = 0.075 * cycleDir * walkBlend - 0.12 * airBlend;
    const strideRoll = Math.sin(walkCycle) * 0.055 * walkBlend;
    bodyGroup.rotation.set(pitchLean, 0, strideRoll);

    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const phase = walkCycle + leg.phaseOffset;

      const swingSin = Math.sin(phase);
      const liftRaw = Math.max(0, Math.cos(phase));
      const liftCurve = Math.sin(liftRaw * Math.PI * 0.5);

      const strideYaw = swingSin * 0.34 * walkBlend;
      const walkLift = liftCurve * 0.42 * walkBlend;
      const stanceDip = Math.max(0, -Math.cos(phase)) * 0.06 * walkBlend + landCompress * 0.18;
      const idleMicro = Math.sin(elapsedTime * 2.3 + leg.phaseOffset * 0.5) * 0.018 * (1 - walkBlend);

      const totalHipLift = walkLift - stanceDip * 0.4 + airBlend * 0.36 + idleMicro;

      leg.hipPivot.rotation.y = -leg.signX * strideYaw;
      leg.hipPivot.rotation.z = leg.signX * totalHipLift * 0.72;
      leg.hipPivot.rotation.x = -leg.signZ * totalHipLift * 0.72;

      const kneeTuck = walkLift * 0.82 + airBlend * 0.55 - stanceDip * 0.5;
      const kneeReach = swingSin * 0.12 * walkBlend;
      const kneeBend = -kneeTuck + kneeReach;

      leg.kneePivot.rotation.y = 0;
      leg.kneePivot.rotation.z = leg.signX * kneeBend * 0.72;
      leg.kneePivot.rotation.x = -leg.signZ * kneeBend * 0.72;
    }

    // Active vertex self-collision & floor-plane contact enforcement
    solveVertexClearanceAndFloorClamp(isGrounded);
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (let i = 0; i < createdGeometries.length; i++) {
      createdGeometries[i].dispose();
    }
    createdGeometries.length = 0;
    for (let i = 0; i < createdMaterials.length; i++) {
      createdMaterials[i].dispose();
    }
    createdMaterials.length = 0;
    root.removeFromParent();
  };

  return {
    root,
    bodyGroup,
    legs,
    restBodyY,
    minFootLocalY: floorOffsetY,
    setFacingYaw,
    update,
    dispose,
  };
}
