import * as THREE from 'three';

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function createWhiteBoardCanvasTexture(): THREE.CanvasTexture {
  // Matches Cube020_3 physical ratio: width 5.974m / height 4.358m ≈ 1.371
  const width = 1404;
  const height = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Clean ceramic dry-erase surface gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.55, '#f1f5f9');
  bg.addColorStop(1, '#e8eff7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid dots
  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  const gridStep = 36;
  for (let gx = 48; gx < width - 32; gx += gridStep) {
    for (let gy = 48; gy < height - 32; gy += gridStep) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer technical border (inset slightly so rounded bevel corners stay crisp)
  const pad = 54;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 24);
  ctx.stroke();

  // Top accent bar (cyan + amber matching lab & board frame)
  const headerGrad = ctx.createLinearGradient(pad, 0, width - pad, 0);
  headerGrad.addColorStop(0, '#0284c7');
  headerGrad.addColorStop(0.65, '#0ea5e9');
  headerGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = headerGrad;
  ctx.fillRect(pad + 24, pad + 22, width - (pad + 24) * 2, 8);

  // Eyebrow badge
  ctx.fillStyle = '#0369a1';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('PERFIL DEL CREADOR // IDENTIDAD TÉCNICA', pad + 32, pad + 68);

  // Top-right 60 FPS telemetry stamp
  const badgeW = 278;
  const badgeH = 52;
  const badgeX = width - pad - 32 - badgeW;
  const badgeY = pad + 42;
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 10);
  ctx.fill();
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(badgeX + 24, badgeY + badgeH / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('TARGET: 60 FPS', badgeX + 44, badgeY + 34);

  // Creator Name
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 50px "Orbitron", "Rajdhani", sans-serif';
  ctx.fillText('Luis A. O’Neill Echevarría', pad + 32, pad + 138);

  // Role & Affinities Row
  ctx.fillStyle = '#334155';
  ctx.font = '700 31px "Rajdhani", sans-serif';
  ctx.fillText('Artista y Diseñador 3D', pad + 32, pad + 184);

  // Affinity Chips: SGX Spark + SGX System
  const drawChip = (x: number, y: number, label: string, bgCol: string, borderCol: string, textCol: string) => {
    ctx.font = '700 20px "JetBrains Mono", monospace';
    const tw = ctx.measureText(label).width;
    const cw = tw + 32;
    const ch = 40;
    ctx.fillStyle = bgCol;
    drawRoundedRect(ctx, x, y, cw, ch, 8);
    ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = textCol;
    ctx.fillText(label, x + 16, y + 27);
    return cw;
  };

  let chipX = pad + 360;
  chipX += drawChip(chipX, pad + 153, '⚡ SGX Spark', '#fef3c7', '#d97706', '#92400e') + 14;
  drawChip(chipX, pad + 153, '◈ SGX System', '#e0f2fe', '#0284c7', '#075985');

  // Divider line
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad + 32, pad + 216);
  ctx.lineTo(width - pad - 32, pad + 216);
  ctx.stroke();

  // Paragraph 1 Card: Mission & Performance Goal
  const card1Y = pad + 236;
  const card1H = 258;
  const innerW = width - (pad + 32) * 2;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, pad + 32, card1Y, innerW, card1H, 14);
  ctx.fill();
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Left vertical accent stripe
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(pad + 32, card1Y + 18, 8, card1H - 36);

  ctx.fillStyle = '#0369a1';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('MISIÓN DE RENDIMIENTO // WEB & MÓVIL', pad + 60, card1Y + 40);

  ctx.fillStyle = '#1e293b';
  const missionText =
    "Soy Luis O'Neill, Resuelvo el colapso de rendimiento en los motores gráficos a través de los pilares Spark y System, en un laboratorio de experimentación interactivo donde el usuario es el sujeto de pruebas que valida el rendimiento absoluto de assets 3D, a través de juegos accesibles a través de cualquier móvil o navegador.";
  let missionFontSize = 26;
  ctx.font = `600 ${missionFontSize}px "Rajdhani", -apple-system, sans-serif`;
  let missionLines = wrapTextLines(ctx, missionText, innerW - 92);
  if (missionLines.length > 4) {
    missionFontSize = 24;
    ctx.font = `600 ${missionFontSize}px "Rajdhani", -apple-system, sans-serif`;
    missionLines = wrapTextLines(ctx, missionText, innerW - 92);
  }
  if (missionLines.length > 5) {
    missionFontSize = 22;
    ctx.font = `600 ${missionFontSize}px "Rajdhani", -apple-system, sans-serif`;
    missionLines = wrapTextLines(ctx, missionText, innerW - 92);
  }
  const missionLineHeight = missionLines.length > 5 ? 28 : missionLines.length > 4 ? 32 : 37;
  missionLines.forEach((line, i) => {
    ctx.fillText(line, pad + 60, card1Y + 80 + i * missionLineHeight);
  });

  // Paragraph 2 Card: Technical Mastery & Specialties
  const card2Y = card1Y + card1H + 16;
  const card2H = 198;

  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, pad + 32, card2Y, innerW, card2H, 14);
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.fillRect(pad + 32, card2Y + 18, 8, card2H - 36);

  ctx.fillStyle = '#b45309';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('DOMINIO TÉCNICO & PRODUCCIÓN 3D', pad + 60, card2Y + 40);

  ctx.fillStyle = '#1e293b';
  ctx.font = '600 28px "Rajdhani", -apple-system, sans-serif';
  const craftText =
    'Con dominio técnico en Maya, Blender, Unreal Engine y con espacio para aprender más, desarrollo desde unidades robóticas y maquinaria hasta criaturas y armas modulares.';
  const craftLines = wrapTextLines(ctx, craftText, innerW - 92);
  craftLines.forEach((line, i) => {
    ctx.fillText(line, pad + 60, card2Y + 82 + i * 38);
  });

  // Bottom Pipeline & Specialty Strip
  const footerY = card2Y + card2H + 18;
  const tags = [
    { label: 'MAYA', bg: '#e0f2fe', border: '#0284c7', fg: '#0c4a6e' },
    { label: 'BLENDER', bg: '#ffedd5', border: '#ea580c', fg: '#7c2d12' },
    { label: 'UNREAL ENGINE', bg: '#ede9fe', border: '#7c3aed', fg: '#4c1d95' },
    { label: 'UNIDADES ROBÓTICAS', bg: '#0f172a', border: '#38BDF8', fg: '#38BDF8' },
    { label: 'MAQUINARIA', bg: '#f1f5f9', border: '#475569', fg: '#0f172a' },
    { label: 'CRIATURAS', bg: '#fae8ff', border: '#c026d3', fg: '#701a75' },
    { label: 'ARMAS MODULARES', bg: '#fef3c7', border: '#d97706', fg: '#78350f' },
  ];

  let tx = pad + 32;
  let ty = footerY;
  for (const tag of tags) {
    ctx.font = '700 18px "JetBrains Mono", monospace';
    const w = ctx.measureText(tag.label).width + 28;
    if (tx + w > width - pad - 32) {
      tx = pad + 32;
      ty += 46;
    }
    drawChip(tx, ty, tag.label, tag.bg, tag.border, tag.fg);
    tx += w + 10;
  }

  // Subtle marker-style corner signature flourish
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width - pad - 210, height - pad - 18);
  ctx.quadraticCurveTo(width - pad - 120, height - pad - 32, width - pad - 44, height - pad - 20);
  ctx.stroke();

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  return map;
}

/**
 * Applies the personal portfolio whiteboard texture onto the "white" material faces
 * of white board.glb (Cube020_2). Splits triangles by normal so only the flat front/back
 * display planes receive planar [0..1] UVs while beveled edges stay clean matte ceramic.
 */
export function applyWhiteBoardTexturesAndUVs(boardRoot: THREE.Object3D): void {
  const map = createWhiteBoardCanvasTexture();

  const whiteCeramicMat = new THREE.MeshStandardMaterial({
    name: 'WhiteBoardCeramicEdgeMat',
    color: new THREE.Color('#dfe6ee'),
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });

  // Anti-glare matte display material eliminates all specular reflection/glint from scene lights and flashlight
  const boardFaceMat = new THREE.MeshBasicMaterial({
    name: 'WhiteBoardPortfolioMat',
    map,
    color: new THREE.Color('#dfe6ee'),
    side: THREE.DoubleSide,
  });

  boardRoot.updateMatrixWorld(true);

  boardRoot.traverse((obj) => {
    const lower = (obj.name || '').toLowerCase();

    if (
      obj !== boardRoot &&
      !lower.endsWith('_spawned_model') &&
      /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(lower)
    ) {
      obj.visible = false;
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }

    obj.userData.isWhiteBoard = true;

    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const hasWhiteMat = mats.some((m) => (m?.name || '').trim().toLowerCase() === 'white');

    if (hasWhiteMat) {
      // Expand to non-indexed triangles so flat +X / -X faces get crisp independent planar UVs
      // without stretching across shared bevel vertices.
      const srcGeom = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      const srcPos = srcGeom.attributes.position;
      const srcNorm = srcGeom.attributes.normal;
      const triCount = Math.floor(srcPos.count / 3);

      interface TriBucketItem {
        ax: number; ay: number; az: number;
        bx: number; by: number; bz: number;
        cx: number; cy: number; cz: number;
        nax: number; nay: number; naz: number;
        nbx: number; nby: number; nbz: number;
        ncx: number; ncy: number; ncz: number;
      }

      const sideTris: TriBucketItem[] = [];
      const frontTris: TriBucketItem[] = [];
      const backTris: TriBucketItem[] = [];

      let fMinY = Infinity, fMaxY = -Infinity, fMinZ = Infinity, fMaxZ = -Infinity;
      let bMinY = Infinity, bMaxY = -Infinity, bMinZ = Infinity, bMaxZ = -Infinity;

      const vA = new THREE.Vector3();
      const vB = new THREE.Vector3();
      const vC = new THREE.Vector3();
      const e1 = new THREE.Vector3();
      const e2 = new THREE.Vector3();
      const fn = new THREE.Vector3();

      for (let t = 0; t < triCount; t++) {
        const i0 = t * 3;
        const i1 = i0 + 1;
        const i2 = i0 + 2;

        vA.fromBufferAttribute(srcPos, i0);
        vB.fromBufferAttribute(srcPos, i1);
        vC.fromBufferAttribute(srcPos, i2);

        e1.subVectors(vB, vA);
        e2.subVectors(vC, vA);
        fn.crossVectors(e1, e2).normalize();

        const item: TriBucketItem = {
          ax: vA.x, ay: vA.y, az: vA.z,
          bx: vB.x, by: vB.y, bz: vB.z,
          cx: vC.x, cy: vC.y, cz: vC.z,
          nax: srcNorm ? srcNorm.getX(i0) : fn.x,
          nay: srcNorm ? srcNorm.getY(i0) : fn.y,
          naz: srcNorm ? srcNorm.getZ(i0) : fn.z,
          nbx: srcNorm ? srcNorm.getX(i1) : fn.x,
          nby: srcNorm ? srcNorm.getY(i1) : fn.y,
          nbz: srcNorm ? srcNorm.getZ(i1) : fn.z,
          ncx: srcNorm ? srcNorm.getX(i2) : fn.x,
          ncy: srcNorm ? srcNorm.getY(i2) : fn.y,
          ncz: srcNorm ? srcNorm.getZ(i2) : fn.z,
        };

        if (fn.x > 0.9) {
          frontTris.push(item);
          fMinY = Math.min(fMinY, vA.y, vB.y, vC.y);
          fMaxY = Math.max(fMaxY, vA.y, vB.y, vC.y);
          fMinZ = Math.min(fMinZ, vA.z, vB.z, vC.z);
          fMaxZ = Math.max(fMaxZ, vA.z, vB.z, vC.z);
        } else if (fn.x < -0.9) {
          backTris.push(item);
          bMinY = Math.min(bMinY, vA.y, vB.y, vC.y);
          bMaxY = Math.max(bMaxY, vA.y, vB.y, vC.y);
          bMinZ = Math.min(bMinZ, vA.z, vB.z, vC.z);
          bMaxZ = Math.max(bMaxZ, vA.z, vB.z, vC.z);
        } else {
          sideTris.push(item);
        }
      }

      const totalVerts = (sideTris.length + frontTris.length + backTris.length) * 3;
      const newPos = new Float32Array(totalVerts * 3);
      const newNorm = new Float32Array(totalVerts * 3);
      const newUv = new Float32Array(totalVerts * 2);

      let cursor = 0;
      const writeTri = (tri: TriBucketItem, u0: number, v0: number, u1: number, v1: number, u2: number, v2: number) => {
        const pOff = cursor * 3;
        newPos[pOff] = tri.ax; newPos[pOff + 1] = tri.ay; newPos[pOff + 2] = tri.az;
        newPos[pOff + 3] = tri.bx; newPos[pOff + 4] = tri.by; newPos[pOff + 5] = tri.bz;
        newPos[pOff + 6] = tri.cx; newPos[pOff + 7] = tri.cy; newPos[pOff + 8] = tri.cz;

        newNorm[pOff] = tri.nax; newNorm[pOff + 1] = tri.nay; newNorm[pOff + 2] = tri.naz;
        newNorm[pOff + 3] = tri.nbx; newNorm[pOff + 4] = tri.nby; newNorm[pOff + 5] = tri.nbz;
        newNorm[pOff + 6] = tri.ncx; newNorm[pOff + 7] = tri.ncy; newNorm[pOff + 8] = tri.ncz;

        const uvOff = cursor * 2;
        newUv[uvOff] = u0; newUv[uvOff + 1] = v0;
        newUv[uvOff + 2] = u1; newUv[uvOff + 3] = v1;
        newUv[uvOff + 4] = u2; newUv[uvOff + 5] = v2;

        cursor += 3;
      };

      for (const tri of sideTris) {
        writeTri(tri, 0, 0, 0, 0, 0, 0);
      }

      const fSpanY = Math.max(0.001, fMaxY - fMinY);
      const fSpanZ = Math.max(0.001, fMaxZ - fMinZ);
      for (const tri of frontTris) {
        // Looking from +X toward -X: +Z is left (u=0), -Z is right (u=1)
        writeTri(
          tri,
          (fMaxZ - tri.az) / fSpanZ, (tri.ay - fMinY) / fSpanY,
          (fMaxZ - tri.bz) / fSpanZ, (tri.by - fMinY) / fSpanY,
          (fMaxZ - tri.cz) / fSpanZ, (tri.cy - fMinY) / fSpanY
        );
      }

      const bSpanY = Math.max(0.001, bMaxY - bMinY);
      const bSpanZ = Math.max(0.001, bMaxZ - bMinZ);
      for (const tri of backTris) {
        // Looking from -X toward +X: -Z is left (u=0), +Z is right (u=1)
        writeTri(
          tri,
          (tri.az - bMinZ) / bSpanZ, (tri.ay - bMinY) / bSpanY,
          (tri.bz - bMinZ) / bSpanZ, (tri.by - bMinY) / bSpanY,
          (tri.cz - bMinZ) / bSpanZ, (tri.cy - bMinY) / bSpanY
        );
      }

      const rebuilt = new THREE.BufferGeometry();
      rebuilt.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
      rebuilt.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
      rebuilt.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
      rebuilt.clearGroups();

      const sideVertCount = sideTris.length * 3;
      const faceVertCount = (frontTris.length + backTris.length) * 3;
      if (sideVertCount > 0) rebuilt.addGroup(0, sideVertCount, 0);
      if (faceVertCount > 0) rebuilt.addGroup(sideVertCount, faceVertCount, 1);

      obj.geometry.dispose();
      obj.geometry = rebuilt;
      obj.material = [whiteCeramicMat, boardFaceMat];
      obj.castShadow = true;
      obj.receiveShadow = true;
    } else {
      // Polish frame, accent trim (Material.013 -> #38BDF8 blue), and bumper PBR appearance
      // Clone materials so mutations stay isolated to this White Board instance
      let hasAccentTrim = false;
      const updatedMats = mats.map((origMat) => {
        if (!origMat) return origMat;
        const mName = (origMat.name || '').toLowerCase();
        if (origMat instanceof THREE.MeshStandardMaterial) {
          const m = origMat.clone();
          if (mName === 'base') {
            m.roughness = 0.72;
            m.metalness = 0.3;
          } else if (mName === 'material.005') {
            m.roughness = 0.68;
            m.metalness = 0.15;
            // Prevent coplanar Z-fighting with Cube020 base trim
            m.polygonOffset = true;
            m.polygonOffsetFactor = -1;
            m.polygonOffsetUnits = -1;
          } else if (mName === 'material.013' || mName === 'material.020') {
            hasAccentTrim = true;
            m.color.set('#38BDF8');
            m.emissive.set('#38BDF8');
            m.emissiveIntensity = 0.75;
            m.roughness = 0.55;
            m.metalness = 0.1;
            m.transparent = false;
            m.opacity = 1;
            m.side = THREE.FrontSide;
            m.polygonOffset = true;
            m.polygonOffsetFactor = -2;
            m.polygonOffsetUnits = -2;
            if (m instanceof THREE.MeshPhysicalMaterial) {
              m.transmission = 0;
              m.attenuationColor.set('#38BDF8');
            }
            m.needsUpdate = true;
          }
          m.envMapIntensity = 0.35;
          return m;
        }
        return origMat;
      });
      obj.material = Array.isArray(obj.material) ? updatedMats : updatedMats[0];

      // Offset coplanar accent bezel (Cube020_3) ~5mm forward along +X so it never Z-fights with Cube020_2
      if (hasAccentTrim && !obj.userData.accentOffsetApplied) {
        obj.position.x += 0.025;
        obj.userData.accentOffsetApplied = true;
      }
    }
  });

  // Remove any legacy front reading light that could create specular glare on the board
  const existingLight = boardRoot.getObjectByName('white-board-reading-light');
  if (existingLight) {
    boardRoot.remove(existingLight);
  }
}
