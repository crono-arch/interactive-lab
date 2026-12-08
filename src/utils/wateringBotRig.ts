import * as THREE from 'three';

export interface WateringBotRotorRig {
  leftNacellePivot: THREE.Group;
  rightNacellePivot: THREE.Group;
  leftPropellerPivot: THREE.Group;
  rightPropellerPivot: THREE.Group;
  leftSpin: number;
  rightSpin: number;
  smoothForward: number;
  smoothStrafe: number;
  smoothVertical: number;
  smoothYawRate: number;
}

export interface WateringBotFlightInput {
  forward: number; // +1 forward (W), -1 backward (S)
  strafe: number; // +1 right (D), -1 left (A)
  vertical: number; // +1 ascend (Space/Q), -1 descend (Shift/Z)
  yawRate: number; // rad/s (+left, -right)
  isSpraying?: boolean;
  isDockedIdle?: boolean;
}

interface ComponentStats {
  triIndices: number[];
  min: THREE.Vector3;
  max: THREE.Vector3;
  center: THREE.Vector3;
  size: THREE.Vector3;
}

function buildCompactGeometry(
  src: THREE.BufferGeometry,
  triIndices: number[],
  bakeMatrix?: THREE.Matrix4,
  pivotOffset?: THREE.Vector3
): THREE.BufferGeometry {
  const sub = new THREE.BufferGeometry();
  const vertMap = new Map<number, number>();
  const uniqueOldVerts: number[] = [];
  const newIndices = new Uint32Array(triIndices.length);

  for (let i = 0; i < triIndices.length; i++) {
    const oldIdx = triIndices[i];
    let mapped = vertMap.get(oldIdx);
    if (mapped === undefined) {
      mapped = uniqueOldVerts.length;
      vertMap.set(oldIdx, mapped);
      uniqueOldVerts.push(oldIdx);
    }
    newIndices[i] = mapped;
  }

  const normalMatrix = bakeMatrix ? new THREE.Matrix3().getNormalMatrix(bakeMatrix) : null;
  const tmpVec = new THREE.Vector3();

  for (const attrName of Object.keys(src.attributes)) {
    const srcAttr = src.getAttribute(attrName);
    if (!(srcAttr instanceof THREE.BufferAttribute)) continue;
    const itemSize = srcAttr.itemSize;
    const out = new Float32Array(uniqueOldVerts.length * itemSize);

    if (attrName === 'position' && bakeMatrix) {
      for (let i = 0; i < uniqueOldVerts.length; i++) {
        const oldV = uniqueOldVerts[i];
        tmpVec.fromBufferAttribute(srcAttr, oldV).applyMatrix4(bakeMatrix);
        if (pivotOffset) tmpVec.sub(pivotOffset);
        out[i * 3] = tmpVec.x;
        out[i * 3 + 1] = tmpVec.y;
        out[i * 3 + 2] = tmpVec.z;
      }
    } else if (attrName === 'normal' && normalMatrix) {
      for (let i = 0; i < uniqueOldVerts.length; i++) {
        const oldV = uniqueOldVerts[i];
        tmpVec.fromBufferAttribute(srcAttr, oldV).applyMatrix3(normalMatrix).normalize();
        out[i * 3] = tmpVec.x;
        out[i * 3 + 1] = tmpVec.y;
        out[i * 3 + 2] = tmpVec.z;
      }
    } else {
      for (let i = 0; i < uniqueOldVerts.length; i++) {
        const oldV = uniqueOldVerts[i];
        for (let k = 0; k < itemSize; k++) {
          out[i * itemSize + k] = srcAttr.array[oldV * itemSize + k];
        }
      }
    }

    sub.setAttribute(attrName, new THREE.BufferAttribute(out, itemSize, srcAttr.normalized));
  }

  if (uniqueOldVerts.length <= 65535) {
    sub.setIndex(new THREE.BufferAttribute(new Uint16Array(newIndices), 1));
  } else {
    sub.setIndex(new THREE.BufferAttribute(newIndices, 1));
  }
  sub.computeBoundingBox();
  sub.computeBoundingSphere();
  return sub;
}

/**
 * Extracts the Watering Bot's two ducted wing pods and two circular rotor blades from the
 * non-uniformly scaled GLB body mesh, bakes their transform into the uniform instance space
 * (preventing oval shearing when spinning), and mounts them on directional tilt-rotor pivots.
 */
export function rigWateringBotRotors(botInstance: THREE.Group): WateringBotRotorRig | null {
  let bodyMesh: THREE.Mesh | null = null;
  let maxVerts = 0;

  botInstance.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.visible || !obj.geometry) return;
    const pos = obj.geometry.getAttribute('position');
    if (pos && pos.count > maxVerts) {
      maxVerts = pos.count;
      bodyMesh = obj;
    }
  });

  if (!bodyMesh || maxVerts < 1000) return null;
  const targetMesh = bodyMesh as THREE.Mesh;
  const srcGeom = targetMesh.geometry;
  const posAttr = srcGeom.getAttribute('position');
  if (!posAttr) return null;

  botInstance.updateMatrixWorld(true);
  const invInstance = botInstance.matrixWorld.clone().invert();
  const meshToInstance = invInstance.multiply(targetMesh.matrixWorld);

  const vertCount = posAttr.count;
  const botPositions = new Float32Array(vertCount * 3);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < vertCount; i++) {
    tmp.fromBufferAttribute(posAttr, i).applyMatrix4(meshToInstance);
    botPositions[i * 3] = tmp.x;
    botPositions[i * 3 + 1] = tmp.y;
    botPositions[i * 3 + 2] = tmp.z;
  }

  // Union-Find connected components with position welding so ducts & propellers separate with 100% precision
  const parent = new Int32Array(vertCount).fill(-1);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] >= 0) r = parent[r];
    let cur = x;
    while (cur !== r) {
      const nxt = parent[cur];
      parent[cur] = r;
      cur = nxt;
    }
    return r;
  };
  const union = (a: number, b: number) => {
    let ra = find(a);
    let rb = find(b);
    if (ra === rb) return;
    if (parent[ra] > parent[rb]) {
      const t = ra;
      ra = rb;
      rb = t;
    }
    parent[ra] += parent[rb];
    parent[rb] = ra;
  };

  const weldMap = new Map<string, number>();
  for (let i = 0; i < vertCount; i++) {
    const kx = Math.round(botPositions[i * 3] * 250);
    const ky = Math.round(botPositions[i * 3 + 1] * 250);
    const kz = Math.round(botPositions[i * 3 + 2] * 250);
    const key = `${kx},${ky},${kz}`;
    const prev = weldMap.get(key);
    if (prev !== undefined) union(i, prev);
    else weldMap.set(key, i);
  }

  const idxAttr = srcGeom.index;
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(vertCount / 3);
  for (let t = 0; t < triCount; t++) {
    const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    union(a, b);
    union(b, c);
  }

  const compMap = new Map<number, ComponentStats>();
  for (let t = 0; t < triCount; t++) {
    const a = idxAttr ? idxAttr.getX(t * 3) : t * 3;
    const b = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
    const c = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
    const root = find(a);
    let stats = compMap.get(root);
    if (!stats) {
      stats = {
        triIndices: [],
        min: new THREE.Vector3(Infinity, Infinity, Infinity),
        max: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
        center: new THREE.Vector3(),
        size: new THREE.Vector3(),
      };
      compMap.set(root, stats);
    }
    stats.triIndices.push(a, b, c);
    for (const vi of [a, b, c]) {
      const vx = botPositions[vi * 3];
      const vy = botPositions[vi * 3 + 1];
      const vz = botPositions[vi * 3 + 2];
      if (vx < stats.min.x) stats.min.x = vx;
      if (vy < stats.min.y) stats.min.y = vy;
      if (vz < stats.min.z) stats.min.z = vz;
      if (vx > stats.max.x) stats.max.x = vx;
      if (vy > stats.max.y) stats.max.y = vy;
      if (vz > stats.max.z) stats.max.z = vz;
    }
  }

  let leftPropComp: ComponentStats | null = null;
  let rightPropComp: ComponentStats | null = null;
  let leftDuctComp: ComponentStats | null = null;
  let rightDuctComp: ComponentStats | null = null;
  const hullTris: number[] = [];

  for (const stats of compMap.values()) {
    stats.center.addVectors(stats.min, stats.max).multiplyScalar(0.5);
    stats.size.subVectors(stats.max, stats.min);

    // Side pods sit at |X| > 4.0 in botSpace; rotor blades are flat horizontal discs (sizeY < 0.8)
    if (stats.center.x > 4.0 && stats.size.y < 0.8) {
      leftPropComp = stats;
    } else if (stats.center.x < -4.0 && stats.size.y < 0.8) {
      rightPropComp = stats;
    } else if (stats.center.x > 4.0 && stats.size.y >= 0.8) {
      leftDuctComp = stats;
    } else if (stats.center.x < -4.0 && stats.size.y >= 0.8) {
      rightDuctComp = stats;
    } else {
      for (let i = 0; i < stats.triIndices.length; i++) {
        hullTris.push(stats.triIndices[i]);
      }
    }
  }

  if (!leftPropComp || !rightPropComp || !leftDuctComp || !rightDuctComp || hullTris.length === 0) {
    return null;
  }

  // Keep original template geometry untouched; replace this instance's hull geometry with central body only
  targetMesh.geometry = buildCompactGeometry(srcGeom, hullTris);

  const cloneMat = (): THREE.Material | THREE.Material[] =>
    Array.isArray(targetMesh.material)
      ? targetMesh.material.map((m) => m.clone())
      : targetMesh.material.clone();

  // Build Left & Right tilt-rotor nacelles directly under uniform-scale botInstance
  const mountSideRotor = (
    side: 'left' | 'right',
    duct: ComponentStats,
    prop: ComponentStats
  ): { nacellePivot: THREE.Group; propPivot: THREE.Group } => {
    const axleX = side === 'left' ? duct.min.x + 0.52 : duct.max.x - 0.52;
    const axlePos = new THREE.Vector3(axleX, duct.center.y + 0.15, duct.center.z);

    const nacellePivot = new THREE.Group();
    nacellePivot.name = `watering_bot_${side}_nacelle_pivot`;
    nacellePivot.rotation.order = 'YXZ';
    nacellePivot.position.copy(axlePos);

    const ductGeom = buildCompactGeometry(srcGeom, duct.triIndices, meshToInstance, axlePos);
    const ductMesh = new THREE.Mesh(ductGeom, cloneMat());
    ductMesh.name = `watering_bot_${side}_duct_mesh`;
    ductMesh.castShadow = true;
    ductMesh.receiveShadow = true;
    nacellePivot.add(ductMesh);

    const propPivot = new THREE.Group();
    propPivot.name = `watering_bot_${side}_propeller_pivot`;
    propPivot.rotation.order = 'YXZ';
    propPivot.position.copy(prop.center).sub(axlePos);

    const propGeom = buildCompactGeometry(srcGeom, prop.triIndices, meshToInstance, prop.center);
    const propMesh = new THREE.Mesh(propGeom, cloneMat());
    propMesh.name = `watering_bot_${side}_propeller_mesh`;
    propMesh.castShadow = true;
    propMesh.receiveShadow = true;
    propPivot.add(propMesh);

    nacellePivot.add(propPivot);
    botInstance.add(nacellePivot);
    return { nacellePivot, propPivot };
  };

  const leftSide = mountSideRotor('left', leftDuctComp, leftPropComp);
  const rightSide = mountSideRotor('right', rightDuctComp, rightPropComp);

  return {
    leftNacellePivot: leftSide.nacellePivot,
    rightNacellePivot: rightSide.nacellePivot,
    leftPropellerPivot: leftSide.propPivot,
    rightPropellerPivot: rightSide.propPivot,
    leftSpin: 0,
    rightSpin: 0,
    smoothForward: 0,
    smoothStrafe: 0,
    smoothVertical: 0,
    smoothYawRate: 0,
  };
}

/**
 * Animates the Watering Bot's counter-rotating propellers and directional tilt-rotor pods
 * based on live flight direction (W/A/S/D, Space/Shift, yaw turn, and hose recoil).
 * Returns subtle hull pitch/roll offsets for aerodynamic body banking.
 */
export function updateWateringBotRotors(
  rig: WateringBotRotorRig,
  input: WateringBotFlightInput,
  delta: number
): { hullPitchTilt: number; hullRollTilt: number } {
  const clampedDelta = Math.min(delta, 0.08);
  const dampSpeed = input.isDockedIdle ? 5.0 : 9.5;

  rig.smoothForward = THREE.MathUtils.damp(rig.smoothForward, input.forward, dampSpeed, clampedDelta);
  rig.smoothStrafe = THREE.MathUtils.damp(rig.smoothStrafe, input.strafe, dampSpeed, clampedDelta);
  rig.smoothVertical = THREE.MathUtils.damp(rig.smoothVertical, input.vertical, dampSpeed, clampedDelta);
  rig.smoothYawRate = THREE.MathUtils.damp(
    rig.smoothYawRate,
    THREE.MathUtils.clamp(input.yawRate, -2.5, 2.5),
    10.0,
    clampedDelta
  );

  // Directional nacelle tilt:
  // +rotX tilts top forward (+Z) -> thrusts backward -> propels forward (W)
  // -rotX tilts top backward (-Z) -> thrusts forward -> brakes/reverses (S)
  // Differential yaw vectoring: turning right (yawRate < 0) tilts left pod forward & right pod back
  const sprayRecoil = input.isSpraying ? -0.09 : 0;
  const basePitchTilt = rig.smoothForward * 0.46 + sprayRecoil;
  const yawDiffTilt = -rig.smoothYawRate * 0.16;
  const strafeRollTilt = rig.smoothStrafe * 0.24;

  const targetLeftPitch = THREE.MathUtils.clamp(basePitchTilt + yawDiffTilt, -0.58, 0.62);
  const targetRightPitch = THREE.MathUtils.clamp(basePitchTilt - yawDiffTilt, -0.58, 0.62);

  rig.leftNacellePivot.rotation.x = THREE.MathUtils.damp(
    rig.leftNacellePivot.rotation.x,
    targetLeftPitch,
    12.0,
    clampedDelta
  );
  rig.rightNacellePivot.rotation.x = THREE.MathUtils.damp(
    rig.rightNacellePivot.rotation.x,
    targetRightPitch,
    12.0,
    clampedDelta
  );
  rig.leftNacellePivot.rotation.z = THREE.MathUtils.damp(
    rig.leftNacellePivot.rotation.z,
    strafeRollTilt,
    10.0,
    clampedDelta
  );
  rig.rightNacellePivot.rotation.z = THREE.MathUtils.damp(
    rig.rightNacellePivot.rotation.z,
    strafeRollTilt,
    10.0,
    clampedDelta
  );

  // Velocity-reactive counter-rotating propeller RPMs
  const baseRpm = input.isDockedIdle ? 9.5 : 18.0;
  const horizMag = Math.min(1, Math.hypot(rig.smoothForward, rig.smoothStrafe));
  const vertBoost = rig.smoothVertical >= 0 ? rig.smoothVertical * 16.0 : rig.smoothVertical * 9.5;
  const thrustBoost = horizMag * 8.5 + (input.isSpraying ? 4.0 : 0);

  // Differential thrust during strafe: left rotor speeds up when pushing right (+strafe), right speeds up when pushing left
  const leftRpm = Math.max(6.5, baseRpm + vertBoost + thrustBoost + rig.smoothStrafe * 6.5 - rig.smoothYawRate * 2.5);
  const rightRpm = Math.max(6.5, baseRpm + vertBoost + thrustBoost - rig.smoothStrafe * 6.5 + rig.smoothYawRate * 2.5);

  rig.leftSpin = (rig.leftSpin + leftRpm * clampedDelta) % (Math.PI * 2);
  rig.rightSpin = (rig.rightSpin - rightRpm * clampedDelta) % (Math.PI * 2);

  rig.leftPropellerPivot.rotation.y = rig.leftSpin;
  rig.rightPropellerPivot.rotation.y = rig.rightSpin;

  return {
    hullPitchTilt: rig.smoothForward * 0.13 + (input.isSpraying ? -0.04 : 0),
    hullRollTilt: rig.smoothStrafe * 0.17 - rig.smoothYawRate * 0.045,
  };
}
