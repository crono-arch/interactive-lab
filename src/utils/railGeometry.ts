import * as THREE from 'three';

/**
 * Sweeps a closed 2D cross-section profile [across, yOffset] smoothly along a horizontal
 * CatmullRomCurve3 using twist-free horizontal frames (side = (-tz, 0, tx), up = (0, 1, 0)).
 */
export function createSweptRailGeometry(
  curve: THREE.CatmullRomCurve3,
  profile: Array<[number, number]>,
  steps: number = 128,
  elevationY: number = 9.279
): THREE.BufferGeometry {
  const numPts = profile.length;
  const ringCount = steps + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, pt);
    curve.getTangentAt(t, tan);
    tan.y = 0;
    if (tan.lengthSq() < 1e-6) {
      tan.set(0, 0, 1);
    } else {
      tan.normalize();
    }
    // Twist-free perpendicular axis in XZ plane
    side.set(-tan.z, 0, tan.x);

    for (let j = 0; j < numPts; j++) {
      const [across, yOff] = profile[j];
      const vx = pt.x + side.x * across;
      const vy = elevationY + yOff;
      const vz = pt.z + side.z * across;
      positions.push(vx, vy, vz);
      uvs.push(j / numPts, t * 12);
    }
  }

  // Side quad strips between consecutive rings
  for (let i = 0; i < steps; i++) {
    const rowA = i * numPts;
    const rowB = (i + 1) * numPts;
    for (let j = 0; j < numPts; j++) {
      const jNext = (j + 1) % numPts;
      const a = rowA + j;
      const b = rowA + jNext;
      const c = rowB + jNext;
      const d = rowB + j;
      indices.push(a, b, c);
      indices.push(a, c, d);
    }
  }

  // Start & end caps (fan triangulation around profile centroid)
  const addCap = (ringStartIdx: number, flip: boolean) => {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < numPts; j++) {
      const idx = (ringStartIdx + j) * 3;
      cx += positions[idx];
      cy += positions[idx + 1];
      cz += positions[idx + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / numPts, cy / numPts, cz / numPts);
    uvs.push(0.5, flip ? 1 : 0);

    for (let j = 0; j < numPts; j++) {
      const jNext = (j + 1) % numPts;
      const a = ringStartIdx + j;
      const b = ringStartIdx + jNext;
      if (flip) {
        indices.push(centerIdx, a, b);
      } else {
        indices.push(centerIdx, b, a);
      }
    }
  };

  addCap(0, false);
  addCap((ringCount - 1) * numPts, true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Builds a clean multi-part industrial overhead monorail assembly along the given rail curve.
 */
export function buildOverheadRailAssembly(
  curve: THREE.CatmullRomCurve3,
  elevationY: number = 9.279,
  steps: number = 128
): {
  group: THREE.Group;
  meshes: Array<{ mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }>;
} {
  const group = new THREE.Group();
  group.name = 'rails-array-group';

  // 1. Outer steel gantry shroud (inverted U-channel matching Blender's rails silhouette)
  const shroudProfile: Array<[number, number]> = [
    [-0.56, -0.40],
    [-0.42, -0.40],
    [-0.42,  0.10],
    [ 0.42,  0.10],
    [ 0.42, -0.40],
    [ 0.56, -0.40],
    [ 0.62,  0.18],
    [ 0.34,  0.50],
    [-0.34,  0.50],
    [-0.62,  0.18],
  ];
  const shroudGeo = createSweptRailGeometry(curve, shroudProfile, steps, elevationY);
  const shroudMat = new THREE.MeshStandardMaterial({
    color: 0x3b4859,
    metalness: 0.78,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  shroudMat.envMapIntensity = 1.8;
  const shroudMesh = new THREE.Mesh(shroudGeo, shroudMat);
  shroudMesh.name = 'rails-swept-shroud';
  shroudMesh.castShadow = true;
  shroudMesh.receiveShadow = true;
  group.add(shroudMesh);

  // 2. Inner gunmetal T-rail track core
  const trackProfile: Array<[number, number]> = [
    [-0.14, -0.50],
    [ 0.14, -0.50],
    [ 0.14, -0.34],
    [ 0.055, -0.30],
    [ 0.055,  0.12],
    [-0.055,  0.12],
    [-0.055, -0.30],
    [-0.14, -0.34],
  ];
  const trackGeo = createSweptRailGeometry(curve, trackProfile, steps, elevationY);
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x161f2c,
    metalness: 0.88,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });
  trackMat.envMapIntensity = 1.6;
  const trackMesh = new THREE.Mesh(trackGeo, trackMat);
  trackMesh.name = 'rails-swept-track';
  trackMesh.castShadow = true;
  trackMesh.receiveShadow = true;
  group.add(trackMesh);

  // 3. Subtle cyan underside guide strip indicating the active monorail trajectory
  const stripProfile: Array<[number, number]> = [
    [-0.032, -0.525],
    [ 0.032, -0.525],
    [ 0.032, -0.495],
    [-0.032, -0.495],
  ];
  const stripGeo = createSweptRailGeometry(curve, stripProfile, steps, elevationY);
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.75,
    metalness: 0.4,
    roughness: 0.25,
    side: THREE.DoubleSide,
  });
  const stripMesh = new THREE.Mesh(stripGeo, stripMat);
  stripMesh.name = 'rails-swept-guide';
  group.add(stripMesh);

  return {
    group,
    meshes: [
      { mesh: shroudMesh, material: shroudMat },
      { mesh: trackMesh, material: trackMat },
      { mesh: stripMesh, material: stripMat },
    ],
  };
}
