import * as THREE from 'three';
import {
  CERTIFIABLE_UNITS,
  CERTIFIABLE_UNIT_MAP,
  CertifiableUnitId,
  LabCertificationState,
  getLabRankInfo,
} from './certificationProgress';

// Reusable scratch vectors (zero per-frame GC allocations)
const _dirVec = new THREE.Vector3();
const _midVec = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tmpColor = new THREE.Color();
const _goldColor = new THREE.Color(0xfacc15);
const _goldEmissive = new THREE.Color(0xd97706);
const _amberColor = new THREE.Color(0xf59e0b);
const _cyanColor = new THREE.Color(0x06b6d4);
const _idleSlate = new THREE.Color(0x1e293b);
const _whiteHot = new THREE.Color(0xf0f9ff);

const noopRaycast = () => {};

function disableRaycastRecursive(root: THREE.Object3D): void {
  root.traverse((obj) => {
    obj.userData.ignoreRaycast = true;
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.raycast = noopRaycast;
    }
  });
}

function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      if (obj.geometry) geometries.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) materials.add(m);
      }
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

// ============================================================================
// 1. DESK CALIBRATION SCANNER RIG (Alignment Ring + Charge Arc + Scan Beam)
// ============================================================================
export interface DeskCalibrationRig {
  group: THREE.Group;
  update: (params: {
    alignmentScore: number; // 0..1 proximity to desk center
    chargeProgress: number; // 0..1 hold calibration progress
    isCalibrating: boolean;
    isSelectedActive: boolean;
    accentHex: number;
    targetWorldPos: THREE.Vector3 | null;
    elapsedTime: number;
    delta: number;
  }) => void;
  dispose: () => void;
}

export function createDeskCalibrationRig(buttonWorldPos: THREE.Vector3): DeskCalibrationRig {
  const group = new THREE.Group();
  group.name = 'desk_calibration_rig';

  // Local anchor centered at the desk select-button
  const anchorGroup = new THREE.Group();
  anchorGroup.position.copy(buttonWorldPos);
  group.add(anchorGroup);

  // A. 32-segment radial charge arc encircling the desk select-button flush above desk
  const segCount = 32;
  const chargeSegments: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }> = [];
  const segGeo = new THREE.BoxGeometry(0.068, 0.022, 0.032);
  const chargeRadius = 0.56;

  for (let i = 0; i < segCount; i++) {
    const angle = (i / segCount) * Math.PI * 2 - Math.PI / 2;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.12,
      roughness: 0.25,
      metalness: 0.45,
      transparent: true,
      opacity: 0.72,
    });
    const mesh = new THREE.Mesh(segGeo, mat);
    mesh.position.set(Math.cos(angle) * chargeRadius, 0.04, Math.sin(angle) * chargeRadius);
    mesh.rotation.y = -angle;
    anchorGroup.add(mesh);
    chargeSegments.push({ mesh, mat });
  }

  // B. Hovering 4-bracket alignment reticle above the button (contracts & snaps cyan when aligned)
  const reticleGroup = new THREE.Group();
  reticleGroup.position.set(0, 0.42, 0);
  anchorGroup.add(reticleGroup);

  const bracketGeo = new THREE.TorusGeometry(0.36, 0.014, 8, 16, Math.PI * 0.28);
  bracketGeo.rotateX(Math.PI / 2);
  const bracketMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.85,
  });

  const brackets: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(bracketGeo, bracketMat);
    b.rotation.y = (i * Math.PI) / 2;
    reticleGroup.add(b);
    brackets.push(b);
  }

  // Inner lock-on diamond ring
  const lockRingGeo = new THREE.TorusGeometry(0.24, 0.011, 8, 24);
  lockRingGeo.rotateX(Math.PI / 2);
  const lockRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.2,
    roughness: 0.2,
    metalness: 0.3,
    transparent: true,
    opacity: 0.3,
  });
  const lockRing = new THREE.Mesh(lockRingGeo, lockRingMat);
  reticleGroup.add(lockRing);

  // C. Laser projection beam from desk reticle -> front specimen in rail showcase
  const beamGeo = new THREE.CylinderGeometry(0.016, 0.028, 1, 10, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);
  beamMesh.visible = false;
  group.add(beamMesh);

  // D. Sweeping horizontal scan ring that wraps the target specimen during calibration
  const scanRingGroup = new THREE.Group();
  scanRingGroup.visible = false;
  const scanTorusGeo = new THREE.TorusGeometry(1.45, 0.045, 10, 40);
  scanTorusGeo.rotateX(Math.PI / 2);
  const scanRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const scanRingMain = new THREE.Mesh(scanTorusGeo, scanRingMat);
  scanRingGroup.add(scanRingMain);

  const scanInnerGeo = new THREE.TorusGeometry(1.18, 0.022, 8, 32);
  scanInnerGeo.rotateX(Math.PI / 2);
  const scanInnerMesh = new THREE.Mesh(scanInnerGeo, scanRingMat);
  scanRingGroup.add(scanInnerMesh);
  group.add(scanRingGroup);

  const beamOrigin = new THREE.Vector3(buttonWorldPos.x, buttonWorldPos.y + 0.44, buttonWorldPos.z);
  let smoothedAlign = 0;
  let smoothedCharge = 0;

  const update: DeskCalibrationRig['update'] = ({
    alignmentScore,
    chargeProgress,
    isCalibrating,
    isSelectedActive,
    accentHex,
    targetWorldPos,
    elapsedTime,
    delta,
  }) => {
    smoothedAlign = THREE.MathUtils.damp(smoothedAlign, alignmentScore, 10, delta);
    smoothedCharge = THREE.MathUtils.damp(smoothedCharge, chargeProgress, 18, delta);

    _tmpColor.setHex(accentHex);

    // Reticle contracts smoothly as alignment nears 1.0 and tightens further while charging
    const targetScale = 1.24 - smoothedAlign * 0.28 - smoothedCharge * 0.14;
    reticleGroup.scale.setScalar(targetScale);
    reticleGroup.position.y = 0.36 + Math.sin(elapsedTime * 2.6) * 0.022 + smoothedCharge * 0.14;
    reticleGroup.rotation.y += delta * (0.45 + smoothedAlign * 0.9 + smoothedCharge * 4.2);

    // Bracket color transitions amber (searching) -> unit accent/cyan (aligned) -> white-hot (charging)
    if (smoothedCharge > 0.04) {
      bracketMat.color.copy(_tmpColor).lerp(_whiteHot, smoothedCharge * 0.55);
      bracketMat.emissive.copy(_tmpColor);
      bracketMat.emissiveIntensity = 1.1 + smoothedCharge * 1.9;
    } else if (smoothedAlign > 0.65) {
      bracketMat.color.copy(_tmpColor);
      bracketMat.emissive.copy(_tmpColor);
      bracketMat.emissiveIntensity = isSelectedActive ? 1.55 : 1.05 + Math.sin(elapsedTime * 4.5) * 0.2;
    } else {
      bracketMat.color.copy(_amberColor);
      bracketMat.emissive.copy(_amberColor);
      bracketMat.emissiveIntensity = 0.5 + 0.2 * Math.sin(elapsedTime * 3.0);
    }

    lockRing.rotation.y -= delta * (1.2 + smoothedCharge * 3.5);
    lockRingMat.color.copy(_tmpColor);
    lockRingMat.emissive.copy(_tmpColor);
    lockRingMat.opacity = 0.18 + smoothedAlign * 0.45 + smoothedCharge * 0.37;
    lockRingMat.emissiveIntensity = 0.35 + smoothedAlign * 0.8 + smoothedCharge * 1.6;

    // Update the 32 radial charge segments around the desk button
    const litFloat = smoothedCharge * segCount;
    for (let i = 0; i < segCount; i++) {
      const seg = chargeSegments[i];
      const segActive = i < litFloat;
      const isEdge = Math.abs(i - litFloat) < 1.2 && isCalibrating;
      if (segActive) {
        seg.mat.color.copy(_tmpColor).lerp(_whiteHot, isEdge ? 0.65 : 0.2);
        seg.mat.emissive.copy(_tmpColor);
        seg.mat.emissiveIntensity = isEdge ? 2.4 : 1.45;
        seg.mat.opacity = 0.96;
        seg.mesh.scale.y = 1.6 + (isEdge ? 0.65 : 0);
      } else if (isSelectedActive && smoothedCharge < 0.02) {
        // Subtle breathing accent ring when a unit is already routed
        const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 3.2 - i * 0.35);
        seg.mat.color.copy(_tmpColor);
        seg.mat.emissive.copy(_tmpColor);
        seg.mat.emissiveIntensity = 0.45 + wave * 0.65;
        seg.mat.opacity = 0.78;
        seg.mesh.scale.y = 1.0 + wave * 0.28;
      } else {
        // Subtle idle alignment indicator dots
        const pulse = smoothedAlign > 0.65 ? 0.28 + 0.15 * Math.sin(elapsedTime * 4.0 + i * 0.4) : 0.08;
        seg.mat.color.copy(_idleSlate);
        seg.mat.emissive.copy(smoothedAlign > 0.65 ? _cyanColor : _amberColor);
        seg.mat.emissiveIntensity = pulse;
        seg.mat.opacity = 0.52;
        seg.mesh.scale.y = 1.0;
      }
    }

    // Laser beam & specimen sweep ring
    const showBeam = Boolean(targetWorldPos && (smoothedAlign > 0.62 || smoothedCharge > 0.04));
    if (showBeam && targetWorldPos) {
      beamMesh.visible = true;
      _dirVec.subVectors(targetWorldPos, beamOrigin);
      const dist = _dirVec.length();
      _midVec.addVectors(beamOrigin, targetWorldPos).multiplyScalar(0.5);
      beamMesh.position.copy(_midVec);
      beamMesh.scale.set(1 + smoothedCharge * 1.4, dist, 1 + smoothedCharge * 1.4);
      _dirVec.normalize();
      beamMesh.quaternion.setFromUnitVectors(_upVec, _dirVec);

      beamMat.color.copy(_tmpColor).lerp(_whiteHot, smoothedCharge * 0.45);
      beamMat.opacity = isCalibrating
        ? 0.22 + smoothedCharge * 0.52
        : 0.09 + smoothedAlign * 0.12;

      // Sweeping scan ring around the aligned specimen
      scanRingGroup.visible = true;
      const sweepOffset = isCalibrating
        ? Math.sin(smoothedCharge * Math.PI * 3.0) * 1.65
        : Math.sin(elapsedTime * 1.8) * 0.55;
      scanRingGroup.position.set(
        targetWorldPos.x,
        targetWorldPos.y + sweepOffset,
        targetWorldPos.z
      );
      scanRingGroup.rotation.y += delta * (isCalibrating ? 3.8 : 1.0);
      scanRingMat.color.copy(_tmpColor);
      scanRingMat.opacity = isCalibrating
        ? 0.35 + smoothedCharge * 0.58
        : 0.14 + smoothedAlign * 0.18;
    } else {
      beamMesh.visible = false;
      scanRingGroup.visible = false;
    }
  };

  disableRaycastRecursive(group);

  return {
    group,
    update,
    dispose: () => disposeObject3D(group),
  };
}

// ============================================================================
// 2. FLOOR ENERGY CONDUIT (Desk -> Control Pedestal Guiding Chevron Track)
// ============================================================================
export interface FloorEnergyConduitRig {
  group: THREE.Group;
  triggerSurge: () => void;
  update: (params: {
    active: boolean;
    accentHex: number;
    isMaster: boolean;
    elapsedTime: number;
    delta: number;
  }) => void;
  dispose: () => void;
}

export function createFloorEnergyConduit(
  deskAnchor: THREE.Vector3,
  pedestalAnchor: THREE.Vector3,
  floorY: number
): FloorEnergyConduitRig {
  const group = new THREE.Group();
  group.name = 'floor_energy_conduit';

  // Smooth curve hugging the open lab walkway from desk front to pedestal front (in local Y=0 plane)
  const midPoint = new THREE.Vector3(
    (deskAnchor.x + pedestalAnchor.x) * 0.5 - 1.4,
    0,
    (deskAnchor.z + pedestalAnchor.z) * 0.5 + 1.2
  );
  const start = new THREE.Vector3(deskAnchor.x, 0, deskAnchor.z);
  const end = new THREE.Vector3(pedestalAnchor.x, 0, pedestalAnchor.z);
  const curve = new THREE.QuadraticBezierCurve3(start, midPoint, end);

  // Subtle recessed conduit rail strip lying flush on the floor underneath the arrows
  const railTubeGeo = new THREE.TubeGeometry(curve, 36, 0.045, 6, false);
  railTubeGeo.scale(1, 0.22, 1);
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.18,
    roughness: 0.55,
    metalness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const railMesh = new THREE.Mesh(railTubeGeo, railMat);
  railMesh.position.y = floorY + 0.022;
  group.add(railMesh);

  // Sculpted directional chevron arrow: tip at y = -0.34 so rotateX(-PI/2) maps tip to +Z (forward toward pedestal)
  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, -0.34);
  chevShape.lineTo(0.36, 0.14);
  chevShape.lineTo(0.20, 0.24);
  chevShape.lineTo(0, -0.02);
  chevShape.lineTo(-0.20, 0.24);
  chevShape.lineTo(-0.36, 0.14);
  chevShape.closePath();

  const chevGeo = new THREE.ShapeGeometry(chevShape);
  chevGeo.rotateX(-Math.PI / 2);

  const chevronCount = 14;
  const chevrons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; u: number }> = [];
  const tangent = new THREE.Vector3();

  for (let i = 0; i < chevronCount; i++) {
    const u = (i + 0.5) / chevronCount;
    const pt = curve.getPointAt(u);
    curve.getTangentAt(u, tangent);

    const mat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.12,
      roughness: 0.35,
      metalness: 0.5,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(chevGeo, mat);
    mesh.position.set(pt.x, floorY + 0.042, pt.z);
    mesh.rotation.y = Math.atan2(tangent.x, tangent.z);
    group.add(mesh);
    chevrons.push({ mesh, mat, u });
  }

  let surgeProgress = -1; // -1 inactive, 0..1.35 traveling burst
  let activeBlend = 0;

  const triggerSurge = () => {
    surgeProgress = 0;
  };

  const update: FloorEnergyConduitRig['update'] = ({
    active,
    accentHex,
    isMaster,
    elapsedTime,
    delta,
  }) => {
    activeBlend = THREE.MathUtils.damp(activeBlend, active ? 1 : 0, 6.5, delta);
    if (surgeProgress >= 0) {
      surgeProgress += delta * 1.45;
      if (surgeProgress > 1.35) surgeProgress = -1;
    }

    _tmpColor.setHex(accentHex);
    if (isMaster && !active) {
      _tmpColor.copy(_goldColor);
    }

    railMat.emissive.copy(_tmpColor);
    railMat.emissiveIntensity = 0.08 + activeBlend * 0.55 + (isMaster ? 0.22 : 0);

    for (let i = 0; i < chevronCount; i++) {
      const c = chevrons[i];
      // Continuous directional wave flowing from desk (u=0) -> pedestal (u=1)
      const wavePhase = (c.u * 3.0 - elapsedTime * 1.85) * Math.PI * 2;
      const wave = 0.5 + 0.5 * Math.sin(wavePhase);

      let surgeBoost = 0;
      if (surgeProgress >= 0) {
        const dist = Math.abs(c.u - surgeProgress);
        surgeBoost = Math.max(0, 1 - dist / 0.16);
      }

      if (activeBlend > 0.03 || surgeBoost > 0.01) {
        const power = Math.max(activeBlend * (0.35 + wave * 0.95), surgeBoost * 1.8);
        c.mat.color.copy(_tmpColor).lerp(_whiteHot, Math.min(1, surgeBoost * 0.7 + wave * 0.2));
        c.mat.emissive.copy(_tmpColor);
        c.mat.emissiveIntensity = 0.35 + power * 1.65;
        c.mat.opacity = Math.min(0.96, 0.35 + power * 0.62);
        const s = 1.0 + surgeBoost * 0.32 + activeBlend * wave * 0.1;
        c.mesh.scale.set(s, 1, s);
      } else {
        c.mat.color.copy(_idleSlate);
        c.mat.emissive.copy(isMaster ? _goldColor : _cyanColor);
        c.mat.emissiveIntensity = isMaster ? 0.24 + wave * 0.18 : 0.05;
        c.mat.opacity = isMaster ? 0.52 : 0.26;
        c.mesh.scale.set(1, 1, 1);
      }
    }
  };

  disableRaycastRecursive(group);

  return {
    group,
    triggerSurge,
    update,
    dispose: () => disposeObject3D(group),
  };
}

// ============================================================================
// 3. 4-EMBLEM DIEGETIC CERTIFICATION TROPHY RACK (Mounted on Lab Desk Rear)
// ============================================================================
interface EmblemSlotRig {
  unitId: CertifiableUnitId;
  emblemGroup: THREE.Group;
  socketRingMat: THREE.MeshStandardMaterial;
  solidMeshes: THREE.Mesh[];
  solidMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  wireMeshes: THREE.Mesh[];
  wireMat: THREE.MeshBasicMaterial;
  certifiedBlend: number;
  baseY: number;
}

export interface CertificationTrophyRackRig {
  group: THREE.Group;
  update: (state: LabCertificationState, elapsedTime: number, delta: number) => void;
  dispose: () => void;
}

function buildCompositeEmblemGeometry(
  unitId: CertifiableUnitId,
  solidMat: THREE.Material,
  accentMat: THREE.Material,
  wireMat: THREE.Material
): { group: THREE.Group; solidMeshes: THREE.Mesh[]; wireMeshes: THREE.Mesh[] } {
  const g = new THREE.Group();
  const solidMeshes: THREE.Mesh[] = [];
  const wireMeshes: THREE.Mesh[] = [];

  const addPart = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0]
  ) => {
    const solid = new THREE.Mesh(geo, mat);
    solid.position.set(pos[0], pos[1], pos[2]);
    solid.rotation.set(rot[0], rot[1], rot[2]);
    g.add(solid);
    solidMeshes.push(solid);

    const wire = new THREE.Mesh(geo, wireMat);
    wire.position.set(pos[0], pos[1], pos[2]);
    wire.rotation.set(rot[0], rot[1], rot[2]);
    wire.scale.setScalar(1.01);
    g.add(wire);
    wireMeshes.push(wire);
  };

  if (unitId === 'watering-bot') {
    // Hydro crystal droplet + tilted nozzle ring + rotor cross
    addPart(new THREE.OctahedronGeometry(0.11, 0), solidMat, [0, 0, 0]);
    addPart(new THREE.ConeGeometry(0.085, 0.16, 8), solidMat, [0, 0.12, 0]);
    addPart(new THREE.TorusGeometry(0.16, 0.016, 8, 24), accentMat, [0, -0.01, 0], [Math.PI * 0.38, 0.25, 0]);
    addPart(new THREE.BoxGeometry(0.24, 0.018, 0.028), accentMat, [0, 0.19, 0]);
  } else if (unitId === 'minotaur') {
    // Heavy beveled core + twin curved horns + brow bar
    addPart(new THREE.DodecahedronGeometry(0.11, 0), solidMat, [0, -0.02, 0]);
    addPart(new THREE.BoxGeometry(0.18, 0.045, 0.08), accentMat, [0, 0.05, 0]);
    addPart(new THREE.ConeGeometry(0.036, 0.18, 8), accentMat, [-0.12, 0.13, 0], [0, 0, 0.55]);
    addPart(new THREE.ConeGeometry(0.036, 0.18, 8), accentMat, [0.12, 0.13, 0], [0, 0, -0.55]);
  } else if (unitId === 'trash-man') {
    // Hexagonal compactor core + twin grabber arcs + top lid cap
    addPart(new THREE.CylinderGeometry(0.105, 0.095, 0.18, 6), solidMat, [0, -0.01, 0]);
    addPart(new THREE.CylinderGeometry(0.12, 0.12, 0.032, 6), accentMat, [0, 0.1, 0]);
    addPart(new THREE.TorusGeometry(0.16, 0.018, 8, 18, Math.PI * 0.72), accentMat, [0, 0, 0], [0, 0, 0.45]);
    addPart(new THREE.TorusGeometry(0.16, 0.018, 8, 18, Math.PI * 0.72), accentMat, [0, 0, 0], [0, 0, Math.PI + 0.45]);
  } else {
    // Ball Bot: faceted speed sphere + twin angled gyro racing rings
    addPart(new THREE.IcosahedronGeometry(0.105, 0), solidMat, [0, 0, 0]);
    addPart(new THREE.TorusGeometry(0.16, 0.016, 8, 28), accentMat, [0, 0, 0], [Math.PI * 0.35, 0.3, 0]);
    addPart(new THREE.TorusGeometry(0.175, 0.014, 8, 28), accentMat, [0, 0, 0], [-Math.PI * 0.35, -0.3, Math.PI * 0.25]);
  }

  return { group: g, solidMeshes, wireMeshes };
}

export function createCertificationTrophyRack(position: THREE.Vector3): CertificationTrophyRackRig {
  const group = new THREE.Group();
  group.name = 'certification_trophy_rack';
  group.position.copy(position);
  // Orient facing -X (toward the player standing in front of the desk console)
  group.rotation.y = -Math.PI / 2;

  // 1. Sleek machined titanium plinth bar (4 sockets spaced along local X)
  const baseGeo = new THREE.BoxGeometry(2.35, 0.11, 0.34);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.32,
    envMapIntensity: 1.5,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.055;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // Subtle front bevel rail trim
  const trimGeo = new THREE.BoxGeometry(2.26, 0.025, 0.04);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    metalness: 0.88,
    roughness: 0.22,
  });
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.position.set(0, 0.06, 0.17);
  group.add(trimMesh);

  // 2. Four composite holographic emblem sockets
  const slots: EmblemSlotRig[] = [];
  const spacing = 0.56;
  const startX = -((CERTIFIABLE_UNITS.length - 1) * spacing) * 0.5;

  CERTIFIABLE_UNITS.forEach((spec, idx) => {
    const sx = startX + idx * spacing;

    const socketGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.055, 20);
    const socketMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.86,
      roughness: 0.26,
    });
    const socketMesh = new THREE.Mesh(socketGeo, socketMat);
    socketMesh.position.set(sx, 0.135, 0);
    group.add(socketMesh);

    const ringGeo = new THREE.TorusGeometry(0.165, 0.015, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const socketRingMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: spec.accentHex,
      emissiveIntensity: 0.15,
      roughness: 0.22,
      metalness: 0.4,
    });
    const ringMesh = new THREE.Mesh(ringGeo, socketRingMat);
    ringMesh.position.set(sx, 0.168, 0);
    group.add(ringMesh);

    const solidMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.18,
      envMapIntensity: 1.8,
    });

    const accentMat = new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.18,
    });

    const wireMat = new THREE.MeshBasicMaterial({
      color: spec.accentHex,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
    });

    const built = buildCompositeEmblemGeometry(spec.id, solidMat, accentMat, wireMat);
    const baseY = 0.42;
    built.group.position.set(sx, baseY, 0);
    group.add(built.group);

    slots.push({
      unitId: spec.id,
      emblemGroup: built.group,
      socketRingMat,
      solidMeshes: built.solidMeshes,
      solidMat,
      accentMat,
      wireMeshes: built.wireMeshes,
      wireMat,
      certifiedBlend: 0,
      baseY,
    });
  });

  // 3. Master Rank Golden Arch (illuminates & unfolds when 4/4 units are certified)
  const masterArchGroup = new THREE.Group();
  const archGeo = new THREE.TorusGeometry(1.16, 0.022, 10, 48, Math.PI);
  const archMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.6,
    metalness: 0.8,
    roughness: 0.18,
    transparent: true,
    opacity: 0,
  });
  const archMesh = new THREE.Mesh(archGeo, archMat);
  archMesh.position.set(0, 0.12, -0.06);
  masterArchGroup.add(archMesh);

  // Sculpted apex star crystal at top of Master Arch
  const apexGeo = new THREE.OctahedronGeometry(0.11, 0);
  const apexMesh = new THREE.Mesh(apexGeo, archMat);
  apexMesh.position.set(0, 1.32, -0.06);
  masterArchGroup.add(apexMesh);

  masterArchGroup.visible = false;
  group.add(masterArchGroup);

  let masterBlend = 0;

  const update: CertificationTrophyRackRig['update'] = (state, elapsedTime, delta) => {
    const rank = getLabRankInfo(state);
    masterBlend = THREE.MathUtils.damp(masterBlend, rank.isMaster ? 1 : 0, 5, delta);

    trimMat.emissive.copy(rank.isMaster ? _goldColor : _cyanColor);
    trimMat.emissiveIntensity = rank.isMaster ? 1.15 : 0.25 + rank.certifiedCount * 0.18;

    slots.forEach((slot, idx) => {
      const isCert = state.units[slot.unitId].certified;
      slot.certifiedBlend = THREE.MathUtils.damp(slot.certifiedBlend, isCert ? 1 : 0, 6.5, delta);
      const b = slot.certifiedBlend;

      const bob = Math.sin(elapsedTime * (isCert ? 2.4 : 1.1) + idx * 1.3) * (isCert ? 0.045 : 0.015);
      slot.emblemGroup.position.y = slot.baseY + b * 0.14 + bob;
      slot.emblemGroup.rotation.y += delta * (0.35 + b * (rank.isMaster ? 1.65 : 1.05));
      const scale = 0.84 + b * 0.28;
      slot.emblemGroup.scale.setScalar(scale);

      const showSolid = b > 0.15;
      slot.solidMeshes.forEach((m) => {
        m.visible = showSolid;
      });
      slot.wireMeshes.forEach((m) => {
        m.visible = b < 0.88;
      });

      slot.wireMat.opacity = Math.max(0, (1 - b) * 0.34);
      slot.solidMat.emissiveIntensity = 0.45 + b * (rank.isMaster ? 0.85 : 0.5);
      slot.accentMat.emissiveIntensity = 0.75 + b * 0.75;

      const spec = CERTIFIABLE_UNIT_MAP[slot.unitId];
      slot.socketRingMat.color.setHex(isCert ? 0xfacc15 : 0x334155);
      slot.socketRingMat.emissive.setHex(isCert ? (rank.isMaster ? 0xfacc15 : spec.accentHex) : spec.accentHex);
      slot.socketRingMat.emissiveIntensity = isCert ? 1.35 + Math.sin(elapsedTime * 3.5 + idx) * 0.25 : 0.14;
    });

    masterArchGroup.visible = masterBlend > 0.02;
    if (masterArchGroup.visible) {
      archMat.opacity = masterBlend * 0.92;
      archMat.emissiveIntensity = 1.2 + Math.sin(elapsedTime * 3.2) * 0.35;
      masterArchGroup.scale.setScalar(0.85 + masterBlend * 0.15);
      apexMesh.rotation.y += delta * 2.2;
      apexMesh.rotation.x = Math.sin(elapsedTime * 1.8) * 0.25;
    }
  };

  disableRaycastRecursive(group);

  return {
    group,
    update,
    dispose: () => disposeObject3D(group),
  };
}

// ============================================================================
// 4. RAIL CERTIFIED HALO RINGS (Golden floating double-ring per rail carrier)
// ============================================================================
export interface RailCertifiedHalosRig {
  attachToCarrier: (unitId: CertifiableUnitId, carrierMesh: THREE.Object3D, radius?: number, yOffset?: number) => void;
  update: (state: LabCertificationState, elapsedTime: number, delta: number) => void;
  dispose: () => void;
}

export function createRailCertifiedHalos(): RailCertifiedHalosRig {
  const entries: Array<{
    unitId: CertifiableUnitId;
    group: THREE.Group;
    outerRing: THREE.Mesh;
    innerRing: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    blend: number;
  }> = [];

  const attachToCarrier: RailCertifiedHalosRig['attachToCarrier'] = (
    unitId,
    carrierMesh,
    radius = 1.6,
    yOffset = 0.0
  ) => {
    // Avoid duplicating on the same unit
    if (entries.some((e) => e.unitId === unitId)) return;

    const group = new THREE.Group();
    group.name = `rail_certified_halo_${unitId}`;
    group.position.set(0, yOffset, 0);
    group.visible = false;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.45,
      metalness: 0.78,
      roughness: 0.18,
      transparent: true,
      opacity: 0.0,
    });

    const outerGeo = new THREE.TorusGeometry(radius, 0.055, 8, 36);
    outerGeo.rotateX(Math.PI / 2);
    const outerRing = new THREE.Mesh(outerGeo, mat);
    group.add(outerRing);

    const innerGeo = new THREE.TorusGeometry(radius * 0.84, 0.028, 8, 32);
    innerGeo.rotateX(Math.PI / 2);
    const innerRing = new THREE.Mesh(innerGeo, mat);
    innerRing.position.y = 0.14;
    group.add(innerRing);

    disableRaycastRecursive(group);
    carrierMesh.add(group);
    entries.push({ unitId, group, outerRing, innerRing, mat, blend: 0 });
  };

  const update: RailCertifiedHalosRig['update'] = (state, elapsedTime, delta) => {
    for (const e of entries) {
      const isCert = state.units[e.unitId].certified;
      e.blend = THREE.MathUtils.damp(e.blend, isCert ? 1 : 0, 5.5, delta);
      e.group.visible = e.blend > 0.02;
      if (e.group.visible) {
        e.mat.opacity = e.blend * 0.88;
        e.mat.emissiveIntensity = 1.25 + Math.sin(elapsedTime * 3.0) * 0.3;
        e.outerRing.rotation.z += delta * 0.75;
        e.innerRing.rotation.z -= delta * 1.2;
        const s = 0.75 + e.blend * 0.25;
        e.group.scale.setScalar(s);
      }
    }
  };

  const dispose = () => {
    for (const e of entries) {
      if (e.group.parent) e.group.parent.remove(e.group);
      disposeObject3D(e.group);
    }
    entries.length = 0;
  };

  return {
    attachToCarrier,
    update,
    dispose,
  };
}

// ============================================================================
// 5. DESK GUIDE ARROWS (Entrance -> Experiment Desk Floor Arrows + Floating Marker)
// ============================================================================

export interface DeskGuideArrowsRig {
  group: THREE.Group;
  update: (params: {
    highlight: boolean;
    elapsedTime: number;
    delta: number;
  }) => void;
  dispose: () => void;
}

export function createDeskGuideArrows(
  entryAnchor: THREE.Vector3,
  deskFloorAnchor: THREE.Vector3,
  deskTopAnchor: THREE.Vector3,
  floorY: number
): DeskGuideArrowsRig {
  const group = new THREE.Group();
  group.name = 'desk_guide_arrows';

  const start = new THREE.Vector3(entryAnchor.x, 0, entryAnchor.z);
  const end = new THREE.Vector3(deskFloorAnchor.x, 0, deskFloorAnchor.z);
  const mid = new THREE.Vector3(
    (start.x + end.x) * 0.5 - 1.2,
    0,
    (start.z + end.z) * 0.5 - 0.6
  );
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

  // Glowing floor guide runner strip connecting the doorway straight to the desk
  const runnerTubeGeo = new THREE.TubeGeometry(curve, 44, 0.11, 6, false);
  runnerTubeGeo.scale(1, 0.14, 1);
  const runnerMat = new THREE.MeshBasicMaterial({
    color: 0x0ea5e9,
    transparent: true,
    opacity: 0.42,
    toneMapped: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const runnerMesh = new THREE.Mesh(runnerTubeGeo, runnerMat);
  runnerMesh.position.y = floorY + 0.024;
  group.add(runnerMesh);

  // Larger, bold directional floor arrow silhouette:
  // tip at y = -0.68 so rotateX(-PI/2) maps tip to +Z (forward toward desk) and normal to +Y (up)
  const outerArrowShape = new THREE.Shape();
  outerArrowShape.moveTo(0, -0.72);
  outerArrowShape.lineTo(0.66, -0.02);
  outerArrowShape.lineTo(0.38, 0.10);
  outerArrowShape.lineTo(0.22, -0.06);
  outerArrowShape.lineTo(0.22, 0.52);
  outerArrowShape.lineTo(-0.22, 0.52);
  outerArrowShape.lineTo(-0.22, -0.06);
  outerArrowShape.lineTo(-0.38, 0.10);
  outerArrowShape.lineTo(-0.66, -0.02);
  outerArrowShape.closePath();

  const outerArrowGeo = new THREE.ShapeGeometry(outerArrowShape);
  outerArrowGeo.rotateX(-Math.PI / 2);

  // Crisp inner bright core chevron for layered sci-fi contrast against the dark floor
  const innerArrowShape = new THREE.Shape();
  innerArrowShape.moveTo(0, -0.52);
  innerArrowShape.lineTo(0.42, -0.04);
  innerArrowShape.lineTo(0.26, 0.03);
  innerArrowShape.lineTo(0.11, -0.10);
  innerArrowShape.lineTo(0.11, 0.36);
  innerArrowShape.lineTo(-0.11, 0.36);
  innerArrowShape.lineTo(-0.11, -0.10);
  innerArrowShape.lineTo(-0.26, 0.03);
  innerArrowShape.lineTo(-0.42, -0.04);
  innerArrowShape.closePath();

  const innerArrowGeo = new THREE.ShapeGeometry(innerArrowShape);
  innerArrowGeo.rotateX(-Math.PI / 2);

  const arrowCount = 12;
  const arrows: Array<{
    pivot: THREE.Group;
    outerMat: THREE.MeshBasicMaterial;
    innerMat: THREE.MeshBasicMaterial;
    u: number;
  }> = [];
  const tangent = new THREE.Vector3();

  for (let i = 0; i < arrowCount; i++) {
    const u = (i + 0.45) / arrowCount;
    const pt = curve.getPointAt(u);
    curve.getTangentAt(u, tangent);

    const pivot = new THREE.Group();
    pivot.position.set(pt.x, floorY + 0.045, pt.z);
    pivot.rotation.y = Math.atan2(tangent.x, tangent.z);

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const outerMesh = new THREE.Mesh(outerArrowGeo, outerMat);
    pivot.add(outerMesh);

    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const innerMesh = new THREE.Mesh(innerArrowGeo, innerMat);
    innerMesh.position.y = 0.008;
    pivot.add(innerMesh);

    group.add(pivot);
    arrows.push({ pivot, outerMat, innerMat, u });
  }

  // Prominent hovering downward double-chevron beacon above the experiment desk so the player spots it immediately
  const deskBeaconGroup = new THREE.Group();
  deskBeaconGroup.position.set(deskTopAnchor.x - 0.55, deskTopAnchor.y + 1.85, deskTopAnchor.z);
  deskBeaconGroup.rotation.y = -Math.PI / 2; // Face -X toward the open lab hall
  group.add(deskBeaconGroup);

  const downChevShape = new THREE.Shape();
  downChevShape.moveTo(0, -0.46);
  downChevShape.lineTo(0.62, 0.18);
  downChevShape.lineTo(0.42, 0.36);
  downChevShape.lineTo(0, -0.08);
  downChevShape.lineTo(-0.42, 0.36);
  downChevShape.lineTo(-0.62, 0.18);
  downChevShape.closePath();

  const downChevGeo = new THREE.ShapeGeometry(downChevShape);
  const beaconChevs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseY: number; idx: number }> = [];
  for (let i = 0; i < 2; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(downChevGeo, mat);
    const baseY = i * 0.58;
    mesh.position.set(0, baseY, 0);
    deskBeaconGroup.add(mesh);
    beaconChevs.push({ mesh, mat, baseY, idx: i });
  }

  let highlightBlend = 1;
  const _brightCyan = new THREE.Color(0x22d3ee);
  const _deepCyan = new THREE.Color(0x0284c7);

  const update: DeskGuideArrowsRig['update'] = ({ highlight, elapsedTime, delta }) => {
    highlightBlend = THREE.MathUtils.damp(highlightBlend, highlight ? 1 : 0.42, 5.0, delta);

    const runnerPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.2);
    runnerMat.opacity = (0.30 + runnerPulse * 0.22) * highlightBlend;

    for (let i = 0; i < arrowCount; i++) {
      const a = arrows[i];
      // Crisp chasing luminous wave flowing from the blast door (u=0) straight to the desk (u=1)
      const wavePhase = (a.u * 2.2 - elapsedTime * 1.45) * Math.PI * 2;
      const wave = Math.pow(0.5 + 0.5 * Math.sin(wavePhase), 1.4);

      a.outerMat.color.copy(_deepCyan).lerp(_brightCyan, 0.35 + wave * 0.65);
      a.outerMat.opacity = Math.min(0.96, (0.48 + wave * 0.48) * highlightBlend);

      a.innerMat.color.copy(_brightCyan).lerp(_whiteHot, 0.35 + wave * 0.65);
      a.innerMat.opacity = Math.min(1.0, (0.55 + wave * 0.45) * highlightBlend);

      const s = 0.96 + wave * 0.18 * highlightBlend;
      a.pivot.scale.set(s, 1, s);
    }

    const bob = Math.sin(elapsedTime * 3.2) * 0.18;
    deskBeaconGroup.position.y = deskTopAnchor.y + 1.85 + bob;
    for (let i = 0; i < beaconChevs.length; i++) {
      const bc = beaconChevs[i];
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 4.4 - bc.idx * 1.15);
      bc.mat.color.copy(_brightCyan).lerp(_whiteHot, pulse * 0.55);
      bc.mat.opacity = Math.min(0.98, (0.45 + pulse * 0.53) * highlightBlend);
    }
  };

  const dispose = () => {
    if (group.parent) group.parent.remove(group);
    disposeObject3D(group);
  };

  disableRaycastRecursive(group);

  return {
    group,
    update,
    dispose,
  };
}
