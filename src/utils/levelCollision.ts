import * as THREE from 'three';

export interface SolidBoxCollider {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export interface WalkableZone2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface DynamicCylinderObstacle {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
}

export interface LevelCollisionWorld {
  /** Packed vertical wall triangles: [ax, az, bx, bz, cx, cz, minY, maxY] * count */
  wallTris: Float32Array;
  wallTriCount: number;
  solidBoxes: SolidBoxCollider[];
  doorBarrier: SolidBoxCollider | null;
  walkableZones: WalkableZone2D[];
  ceilingY: number;
}

const WALL_TRI_STRIDE = 8;

function normalizeCollisionName(name: string): string {
  return name.toLowerCase().replace(/[.\s_-]+/g, '');
}

const ARCHITECTURAL_SHELL_COMPACT = new Set([
  'wall',
  'wall001',
  'wallrightdoor',
  'window',
  'doorframe',
  'cube003',
  'cube008',
  'cube009',
  'cube011',
  'plane',
  'plane001',
]);

const SOLID_PROP_COMPACT = new Set([
  'cube004',
  'cube012',
  'whiteboard',
]);

const EXACT_MESH_PROP_COMPACT = new Set([
  'controlpedestal',
  'dataslate',
]);

function isDeskName(name: string): boolean {
  const compact = normalizeCollisionName(name);
  return compact === 'desk' || compact === 'deskmirroredhalf';
}

function isLavaLampName(name: string): boolean {
  const compact = normalizeCollisionName(name);
  return compact.includes('lavalamp');
}

function isArchitecturalShellName(name: string): boolean {
  const compact = normalizeCollisionName(name);
  if (!compact) return false;
  if (ARCHITECTURAL_SHELL_COMPACT.has(compact)) return true;
  if (compact.startsWith('wall') && !compact.includes('door')) return true;
  if (compact.includes('window') && !compact.includes('trigger')) return true;
  return false;
}

function isExactMeshPropName(name: string): boolean {
  const compact = normalizeCollisionName(name);
  return compact.length > 0 && EXACT_MESH_PROP_COMPACT.has(compact);
}

function isSolidPropName(name: string): boolean {
  const compact = normalizeCollisionName(name);
  return compact.length > 0 && SOLID_PROP_COMPACT.has(compact);
}

/**
 * Builds a fast, zero-GC static collision world for the main laboratory level from its
 * real architectural meshes (walls, observation window, doorway frame, closed blast doors),
 * interior solid props (desk, pedestal, display cases, data slate, whiteboard), and
 * walkable floor containment zones so the player can never clip or walk out of the level.
 */
export function buildLevelCollisionWorld(
  root: THREE.Object3D,
  floorMeshes: THREE.Mesh[],
  doorPanels: Map<string, { mesh: THREE.Object3D; closedPos: THREE.Vector3; openOffset: THREE.Vector3 }>,
  excludedRoots: Set<THREE.Object3D>
): LevelCollisionWorld {
  root.updateMatrixWorld(true);

  const isUnderExcluded = (obj: THREE.Object3D): boolean => {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (excludedRoots.has(curr)) return true;
      curr = curr.parent;
    }
    return false;
  };

  const triFloats: number[] = [];
  const solidBoxes: SolidBoxCollider[] = [];
  const addedPropRoots = new Set<THREE.Object3D>();
  let deskColliderAdded = false;
  let ceilingY = 8.9;

  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const tmpBox = new THREE.Box3();

  const collectWallTrianglesFromMesh = (
    mesh: THREE.Mesh,
    minTopY: number = 0.25,
    skipDoorwayOpening: boolean = false
  ) => {
    const geom = mesh.geometry;
    if (!geom) return;
    const pos = geom.getAttribute('position');
    if (!pos) return;

    mesh.updateMatrixWorld(true);
    const matWorld = mesh.matrixWorld;
    const index = geom.index;
    const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = index ? index.getX(t * 3) : t * 3;
      const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

      v0.fromBufferAttribute(pos, i0).applyMatrix4(matWorld);
      v1.fromBufferAttribute(pos, i1).applyMatrix4(matWorld);
      v2.fromBufferAttribute(pos, i2).applyMatrix4(matWorld);

      const minY = Math.min(v0.y, v1.y, v2.y);
      const maxY = Math.max(v0.y, v1.y, v2.y);
      // Ignore pure floor/basement/low trim or high ceiling trims outside walking height band
      if (maxY < minTopY || minY > 8.4) continue;

      // Skip inner doorway frame trim / touch-screen bevels so walking through the open airlock never snags
      if (skipDoorwayOpening) {
        const cx = (v0.x + v1.x + v2.x) / 3;
        if (cx > -1.55 && cx < 3.85) continue;
      }

      e1.subVectors(v1, v0);
      e2.subVectors(v2, v0);
      nrm.crossVectors(e1, e2);
      const len = nrm.length();
      if (len < 1e-5) continue;

      // Only keep vertical / steep wall faces (exclude horizontal floors & ceilings)
      const absNy = Math.abs(nrm.y / len);
      if (absNy >= 0.65) continue;

      triFloats.push(v0.x, v0.z, v1.x, v1.z, v2.x, v2.z, minY, maxY);
    }
  };

  const hasHighlightOrHitboxAncestor = (obj: THREE.Object3D): boolean => {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (curr.userData?.isInvisibleHitbox || curr.userData?.isHighlightHelper) return true;
      curr = curr.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!obj.visible || isUnderExcluded(obj)) return;
    if (hasHighlightOrHitboxAncestor(obj)) return;

    const name = obj.name || '';
    const lower = name.toLowerCase();

    // Skip triggers, spawners, doors (handled separately), player model, and temporary caution kiosk
    if (
      lower.includes('trigger') ||
      lower.includes('spawner') ||
      lower.includes('player') ||
      lower.includes('caution-screen')
    ) {
      return;
    }

    // 0. Diagnostics Desk -> tight solid core box inset from the cantilevered tabletop overhang
    // so the player can walk snugly right up to the front console edge and buttons without an invisible gap
    if (isDeskName(name) && !deskColliderAdded) {
      obj.updateMatrixWorld(true);
      tmpBox.setFromObject(obj);
      if (!tmpBox.isEmpty()) {
        deskColliderAdded = true;
        addedPropRoots.add(obj);
        const sx = tmpBox.max.x - tmpBox.min.x;
        const sz = tmpBox.max.z - tmpBox.min.z;
        const frontInset = Math.min(1.65, sx * 0.28);
        const backInset = Math.min(0.35, sx * 0.08);
        const sideInset = Math.min(0.50, sz * 0.08);
        solidBoxes.push({
          name: 'desk-core',
          minX: tmpBox.min.x + frontInset,
          maxX: tmpBox.max.x - backInset,
          minZ: tmpBox.min.z + sideInset,
          maxZ: tmpBox.max.z - sideInset,
          minY: tmpBox.min.y,
          maxY: tmpBox.max.y,
        });
      }
      return;
    }

    // Skip child meshes of desk (already covered by tight desk-core collider above)
    if (
      isDeskName(obj.parent?.name || '') ||
      isDeskName(obj.parent?.parent?.name || '')
    ) {
      return;
    }

    // 1. Architectural shell & exact-silhouette props (pedestal, data slate, lava lamps) -> world-space vertical triangles
    if (obj instanceof THREE.Mesh) {
      const parentName = obj.parent?.name || '';
      const grandParentName = obj.parent?.parent?.name || '';
      if (
        isLavaLampName(name) ||
        isLavaLampName(parentName) ||
        isLavaLampName(grandParentName)
      ) {
        collectWallTrianglesFromMesh(obj, 0.2, false);
        return;
      }
      if (
        isExactMeshPropName(name) ||
        isExactMeshPropName(parentName) ||
        isExactMeshPropName(grandParentName)
      ) {
        // Ignore low floor base trim (< 0.65m) so the player can walk snugly up to the pedestal & data slate
        collectWallTrianglesFromMesh(obj, 0.65, false);
        return;
      }
      if (isArchitecturalShellName(name) || isArchitecturalShellName(parentName)) {
        const isDoorFrame =
          normalizeCollisionName(name) === 'doorframe' ||
          normalizeCollisionName(parentName) === 'doorframe';
        collectWallTrianglesFromMesh(obj, 0.25, isDoorFrame);
        return;
      }
    }

    // 2. Interior solid props -> tight world-space XZ bounding boxes
    if (isSolidPropName(name) && !addedPropRoots.has(obj)) {
      let ancestorAdded = false;
      let p = obj.parent;
      while (p) {
        if (addedPropRoots.has(p)) {
          ancestorAdded = true;
          break;
        }
        p = p.parent;
      }
      if (!ancestorAdded) {
        obj.updateMatrixWorld(true);
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          const sx = tmpBox.max.x - tmpBox.min.x;
          const sz = tmpBox.max.z - tmpBox.min.z;
          const sy = tmpBox.max.y - tmpBox.min.y;
          // Guard against huge misnamed containers
          if (sx > 0.2 && sx < 14 && sz > 0.2 && sz < 14 && sy > 0.35) {
            addedPropRoots.add(obj);
            const inset = 0.08;
            solidBoxes.push({
              name,
              minX: tmpBox.min.x + inset,
              maxX: tmpBox.max.x - inset,
              minZ: tmpBox.min.z + inset,
              maxZ: tmpBox.max.z - inset,
              minY: tmpBox.min.y,
              maxY: tmpBox.max.y,
            });
          }
        }
      }
    }
  });

  // 3. Build closed airlock blast-door barrier from the closed positions of door panels
  let doorBarrier: SolidBoxCollider | null = null;
  if (doorPanels.size > 0) {
    const doorBox = new THREE.Box3();
    const panelBox = new THREE.Box3();
    doorPanels.forEach(({ mesh, closedPos }) => {
      const savedPos = mesh.position.clone();
      mesh.position.copy(closedPos);
      mesh.updateMatrixWorld(true);
      panelBox.setFromObject(mesh);
      if (!panelBox.isEmpty()) {
        doorBox.union(panelBox);
      }
      mesh.position.copy(savedPos);
      mesh.updateMatrixWorld(true);
    });
    if (!doorBox.isEmpty()) {
      doorBarrier = {
        name: 'airlock-door-barrier',
        minX: doorBox.min.x - 0.45,
        maxX: doorBox.max.x + 0.45,
        minZ: doorBox.min.z,
        maxZ: doorBox.max.z,
        minY: 0,
        maxY: Math.max(7.5, doorBox.max.y),
      };
    }
  }

  // 4. Build walkable floor containment zones (unbreakable outer perimeter failsafe)
  // First collect raw floor slab bounds and merge adjacent slabs that touch along an interior seam
  // (e.g. `floor` and `Cube.002` meeting at X ~ 12.78 in the main hall) so applying the outer
  // perimeter margin never carves an invisible wall down the middle of the room.
  const rawFloorSlabs: WalkableZone2D[] = [];
  for (const floorMesh of floorMeshes) {
    if (!floorMesh.visible || isUnderExcluded(floorMesh)) continue;
    floorMesh.updateMatrixWorld(true);
    tmpBox.setFromObject(floorMesh);
    if (tmpBox.isEmpty()) continue;

    if (tmpBox.max.x - tmpBox.min.x > 0.6 && tmpBox.max.z - tmpBox.min.z > 0.6) {
      rawFloorSlabs.push({
        minX: tmpBox.min.x,
        maxX: tmpBox.max.x,
        minZ: tmpBox.min.z,
        maxZ: tmpBox.max.z,
      });
    }
  }

  const doorSeamZ = doorBarrier ? (doorBarrier.minZ + doorBarrier.maxZ) * 0.5 : 13.5;

  // Iteratively merge slabs that share matching orthogonal extents and touch/overlap within 0.5m
  const mergedSlabs: WalkableZone2D[] = rawFloorSlabs.map((s) => ({ ...s }));
  let didMerge = true;
  while (didMerge) {
    didMerge = false;
    for (let i = 0; i < mergedSlabs.length && !didMerge; i++) {
      for (let j = i + 1; j < mergedSlabs.length; j++) {
        const a = mergedSlabs[i];
        const b = mergedSlabs[j];
        const sameZSpan = Math.abs(a.minZ - b.minZ) < 0.65 && Math.abs(a.maxZ - b.maxZ) < 0.65;
        const touchX = a.minX <= b.maxX + 0.5 && b.minX <= a.maxX + 0.5;
        if (sameZSpan && touchX) {
          a.minX = Math.min(a.minX, b.minX);
          a.maxX = Math.max(a.maxX, b.maxX);
          a.minZ = Math.min(a.minZ, b.minZ);
          a.maxZ = Math.max(a.maxZ, b.maxZ);
          mergedSlabs.splice(j, 1);
          didMerge = true;
          break;
        }
        const sameXSpan = Math.abs(a.minX - b.minX) < 0.65 && Math.abs(a.maxX - b.maxX) < 0.65;
        const touchZ = a.minZ <= b.maxZ + 0.5 && b.minZ <= a.maxZ + 0.5;
        const crossesDoorSeam =
          (a.maxZ <= doorSeamZ + 0.5 && b.minZ >= doorSeamZ - 1.5) ||
          (b.maxZ <= doorSeamZ + 0.5 && a.minZ >= doorSeamZ - 1.5);
        if (sameXSpan && touchZ && !crossesDoorSeam) {
          a.minX = Math.min(a.minX, b.minX);
          a.maxX = Math.max(a.maxX, b.maxX);
          a.minZ = Math.min(a.minZ, b.minZ);
          a.maxZ = Math.max(a.maxZ, b.maxZ);
          mergedSlabs.splice(j, 1);
          didMerge = true;
          break;
        }
      }
    }
  }

  const walkableZones: WalkableZone2D[] = [];
  const margin = 0.28;
  for (const slab of mergedSlabs) {
    if (slab.maxX - slab.minX > margin * 2 && slab.maxZ - slab.minZ > margin * 2) {
      walkableZones.push({
        minX: slab.minX + margin,
        maxX: slab.maxX - margin,
        minZ: slab.minZ + margin,
        maxZ: slab.maxZ - margin,
      });
    }
  }

  // Bridge any remaining touching X-seam between partially overlapping slabs (e.g. L-shaped floor extensions)
  for (let i = 0; i < mergedSlabs.length; i++) {
    for (let j = i + 1; j < mergedSlabs.length; j++) {
      const a = mergedSlabs[i];
      const b = mergedSlabs[j];
      const touchX = a.minX <= b.maxX + 0.5 && b.minX <= a.maxX + 0.5;
      const overlapMinZ = Math.max(a.minZ, b.minZ);
      const overlapMaxZ = Math.min(a.maxZ, b.maxZ);
      if (touchX && overlapMaxZ - overlapMinZ > 2.0) {
        const seamX =
          Math.abs(a.maxX - b.minX) < Math.abs(b.maxX - a.minX)
            ? (a.maxX + b.minX) * 0.5
            : (b.maxX + a.minX) * 0.5;
        walkableZones.push({
          minX: seamX - 0.65,
          maxX: seamX + 0.65,
          minZ: overlapMinZ + margin,
          maxZ: overlapMaxZ - margin,
        });
      }
    }
  }

  // Add a clean overlap bridge across the doorway threshold if both hall & corridor zones exist
  if (walkableZones.length >= 2) {
    if (doorBarrier) {
      walkableZones.push({
        minX: doorBarrier.minX + 0.15,
        maxX: doorBarrier.maxX - 0.15,
        minZ: doorBarrier.minZ - 3.2,
        maxZ: doorBarrier.maxZ + 3.2,
      });
    } else {
      walkableZones.push({
        minX: -1.65,
        maxX: 3.95,
        minZ: 10.0,
        maxZ: 18.5,
      });
    }
  }

  return {
    wallTris: new Float32Array(triFloats),
    wallTriCount: triFloats.length / WALL_TRI_STRIDE,
    solidBoxes,
    doorBarrier,
    walkableZones,
    ceilingY,
  };
}

// Reusable scratch output to guarantee zero GC allocations per frame
const _closestOut = { x: 0, z: 0 };

function closestPointOnSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; distSq: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  let t = 0;
  if (lenSq > 1e-10) {
    t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const qx = ax + abx * t;
  const qz = az + abz * t;
  const dx = px - qx;
  const dz = pz - qz;
  return { x: qx, z: qz, distSq: dx * dx + dz * dz };
}

function closestPointOnTriangleXZ(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number
): boolean {
  // Check if (px, pz) lies inside non-degenerate 2D triangle
  const v0x = cx - ax;
  const v0z = cz - az;
  const v1x = bx - ax;
  const v1z = bz - az;
  const area2 = v1x * v0z - v1z * v0x;

  // Find closest point across all 3 edges (handles vertical wall segments cleanly without branching issues)
  const e1 = closestPointOnSegment2D(px, pz, ax, az, bx, bz);
  let bestX = e1.x;
  let bestZ = e1.z;
  let bestD = e1.distSq;

  const e2 = closestPointOnSegment2D(px, pz, bx, bz, cx, cz);
  if (e2.distSq < bestD) {
    bestX = e2.x;
    bestZ = e2.z;
    bestD = e2.distSq;
  }

  const e3 = closestPointOnSegment2D(px, pz, cx, cz, ax, az);
  if (e3.distSq < bestD) {
    bestX = e3.x;
    bestZ = e3.z;
    bestD = e3.distSq;
  }

  _closestOut.x = bestX;
  _closestOut.z = bestZ;

  // If strictly inside a slanted wall footprint, return true so caller pushes out via nearest edge
  if (Math.abs(area2) > 1e-5) {
    const v2x = px - ax;
    const v2z = pz - az;
    const dot00 = v0x * v0x + v0z * v0z;
    const dot01 = v0x * v1x + v0z * v1z;
    const dot02 = v0x * v2x + v0z * v2z;
    const dot11 = v1x * v1x + v1z * v1z;
    const dot12 = v1x * v2x + v1z * v2z;
    const invDenom = 1 / (dot00 * dot11 - dot01 * dot01);
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
    if (u >= 0 && v >= 0 && u + v <= 1) {
      return true;
    }
  }
  return false;
}

function pushCircleOutOfBox(
  pos: { x: number; z: number },
  radius: number,
  box: SolidBoxCollider
) {
  const nearX = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const nearZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  const dx = pos.x - nearX;
  const dz = pos.z - nearZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) return;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const scale = radius / dist;
    pos.x = nearX + dx * scale;
    pos.z = nearZ + dz * scale;
  } else {
    // Center is strictly inside box -> push out along shallowest axis
    const penLeft = pos.x - box.minX;
    const penRight = box.maxX - pos.x;
    const penBack = pos.z - box.minZ;
    const penFront = box.maxZ - pos.z;
    const minPen = Math.min(penLeft, penRight, penBack, penFront);
    if (minPen === penLeft) pos.x = box.minX - radius;
    else if (minPen === penRight) pos.x = box.maxX + radius;
    else if (minPen === penBack) pos.z = box.minZ - radius;
    else pos.z = box.maxZ + radius;
  }
}

const _solvePos = { x: 0, z: 0 };

/**
 * Moves `playerPos` horizontally by `(moveX, moveZ)` using sub-stepped smooth wall-sliding
 * against architectural wall triangles, closed blast doors, interior props, dynamic cylinders,
 * and walkable floor perimeter bounds so the player cannot accidentally leave the level.
 */
export function movePlayerWithCollisions(
  playerPos: THREE.Vector3,
  moveX: number,
  moveZ: number,
  world: LevelCollisionWorld,
  options: {
    radius?: number;
    playerHeight?: number;
    isDoorPassable: boolean;
    dynamicCylinders?: DynamicCylinderObstacle[];
  }
): void {
  const radius = options.radius ?? 0.38;
  const radiusSq = radius * radius;
  const playerHeight = options.playerHeight ?? 5.9;
  const feetY = playerPos.y;
  const bodyMinY = feetY + 0.35;
  const bodyMaxY = feetY + playerHeight;

  const totalDist = Math.hypot(moveX, moveZ);
  const maxStep = 0.3;
  const steps = Math.max(1, Math.ceil(totalDist / maxStep));
  const stepX = moveX / steps;
  const stepZ = moveZ / steps;

  const tris = world.wallTris;
  const triCount = world.wallTriCount;
  const boxes = world.solidBoxes;
  const doorBarrier = !options.isDoorPassable ? world.doorBarrier : null;
  const dynCyls = options.dynamicCylinders;
  const zones = world.walkableZones;

  _solvePos.x = playerPos.x;
  _solvePos.z = playerPos.z;

  for (let s = 0; s < steps; s++) {
    const prevX = _solvePos.x;
    const prevZ = _solvePos.z;
    _solvePos.x += stepX;
    _solvePos.z += stepZ;

    // 3 depenetration iterations ensure crisp corner sliding with zero snagging
    for (let iter = 0; iter < 3; iter++) {
      // 1. Architectural wall triangles (walls, observation glass, doorway frame)
      for (let i = 0; i < triCount; i++) {
        const base = i * WALL_TRI_STRIDE;
        const triMinY = tris[base + 6];
        const triMaxY = tris[base + 7];
        if (triMaxY < bodyMinY || triMinY > bodyMaxY) continue;

        const inside = closestPointOnTriangleXZ(
          _solvePos.x,
          _solvePos.z,
          tris[base],
          tris[base + 1],
          tris[base + 2],
          tris[base + 3],
          tris[base + 4],
          tris[base + 5]
        );

        const dx = _solvePos.x - _closestOut.x;
        const dz = _solvePos.z - _closestOut.z;
        const distSq = dx * dx + dz * dz;

        if (inside) {
          const dist = Math.sqrt(distSq);
          if (dist > 1e-5) {
            // Push across nearest edge to the outside
            _solvePos.x = _closestOut.x - (dx / dist) * radius;
            _solvePos.z = _closestOut.z - (dz / dist) * radius;
          } else {
            _solvePos.x = prevX;
            _solvePos.z = prevZ;
          }
        } else if (distSq < radiusSq) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = (radius - dist) / dist;
            _solvePos.x += dx * push;
            _solvePos.z += dz * push;
          } else {
            // Exactly on the plane -> nudge back toward previous valid position
            const bdx = prevX - _solvePos.x;
            const bdz = prevZ - _solvePos.z;
            const blen = Math.hypot(bdx, bdz);
            if (blen > 1e-5) {
              _solvePos.x += (bdx / blen) * radius;
              _solvePos.z += (bdz / blen) * radius;
            }
          }
        }
      }

      // 2. Closed airlock blast door barrier
      if (doorBarrier && doorBarrier.maxY >= bodyMinY && doorBarrier.minY <= bodyMaxY) {
        pushCircleOutOfBox(_solvePos, radius, doorBarrier);
      }

      // 3. Solid interior furniture & props (desk, pedestal, display cases, data slate, whiteboard)
      for (let b = 0; b < boxes.length; b++) {
        const box = boxes[b];
        if (box.maxY < bodyMinY || box.minY > bodyMaxY) continue;
        pushCircleOutOfBox(_solvePos, radius, box);
      }

      // 4. Dynamic cylinder obstacles (e.g. moving containment tubes along rail)
      if (dynCyls) {
        for (let c = 0; c < dynCyls.length; c++) {
          const cyl = dynCyls[c];
          if (cyl.maxY < bodyMinY || cyl.minY > bodyMaxY) continue;
          const dx = _solvePos.x - cyl.x;
          const dz = _solvePos.z - cyl.z;
          const minDist = radius + cyl.radius;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist) {
            if (dSq > 1e-8) {
              const d = Math.sqrt(dSq);
              const scale = minDist / d;
              _solvePos.x = cyl.x + dx * scale;
              _solvePos.z = cyl.z + dz * scale;
            } else {
              _solvePos.x = prevX;
              _solvePos.z = prevZ;
            }
          }
        }
      }
    }

    // 5. Walkable floor containment failsafe: guarantee player can NEVER leave the level footprint
    if (zones.length > 0) {
      let insideAny = false;
      let nearestX = _solvePos.x;
      let nearestZ = _solvePos.z;
      let bestDistSq = Infinity;

      for (let z = 0; z < zones.length; z++) {
        const zn = zones[z];
        const cx = Math.max(zn.minX, Math.min(_solvePos.x, zn.maxX));
        const cz = Math.max(zn.minZ, Math.min(_solvePos.z, zn.maxZ));
        const dx = _solvePos.x - cx;
        const dz = _solvePos.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq <= 1e-8) {
          insideAny = true;
          break;
        }
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearestX = cx;
          nearestZ = cz;
        }
      }

      if (!insideAny) {
        _solvePos.x = nearestX;
        _solvePos.z = nearestZ;
      }
    }
  }

  playerPos.x = _solvePos.x;
  playerPos.z = _solvePos.z;
}
