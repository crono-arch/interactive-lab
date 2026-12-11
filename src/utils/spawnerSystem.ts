import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyDataSlateTexturesAndUVs } from './dataSlateTextures';
import { applyWhiteBoardTexturesAndUVs } from './whiteBoardTextures';
import { loadGlbCached } from './fastGltfLoader';

export interface SpawnerEntry {
  spawnerName: string;
  baseName: string;
  counterpartName: string;
  source: 'in-scene' | 'external-glb' | 'unmatched';
  worldPosition: [number, number, number];
  spawnerObject: THREE.Object3D;
  counterpartObject: THREE.Object3D | null;
}

interface ExternalModelMapping {
  keys: string[];
  url: string;
  label: string;
}

const EXTERNAL_MODEL_CATALOG: ExternalModelMapping[] = [
  { keys: ['room', 'waterbotrange', 'range', 'shootingrange'], url: '/models/water-bot-range.glb', label: 'water-bot-range.glb' },
  { keys: ['slate', 'dataslate'], url: '/models/data slate.glb', label: 'data slate.glb' },
  { keys: ['shardbox', 'shard', 'shardstorage', 'shardstorage2'], url: '/models/shard-storage2.glb', label: 'shard-storage2.glb' },
  { keys: ['ballbot', 'ball'], url: '/models/ball bot.glb', label: 'ball bot.glb' },
  { keys: ['wateringbot', 'waterbot', 'watering'], url: '/models/watering bot.glb', label: 'watering bot.glb' },
  { keys: ['trashman', 'trash'], url: '/models/trash man.glb', label: 'trash man.glb' },
  { keys: ['minitaur4', 'minitaur', 'minotaur'], url: '/models/minitaur4.glb', label: 'minitaur4.glb' },
  { keys: ['manaengine', 'mana'], url: '/models/mana_engine.glb', label: 'mana_engine.glb' },
  { keys: ['guardianspire', 'guardian', 'spire'], url: '/models/guardian_spire.glb', label: 'guardian_spire.glb' },
  { keys: ['weapons2', 'weapons', 'weapon', 'saber'], url: '/models/weapons2.glb', label: 'weapons2.glb' },
  { keys: ['labtube2', 'tube2'], url: '/models/LAB-TUBE2.glb', label: 'LAB-TUBE2.glb' },
  { keys: ['labtube', 'tube'], url: '/models/lab-tube.glb', label: 'lab-tube.glb' },
  { keys: ['desk'], url: '/models/desk.glb', label: 'desk.glb' },
  { keys: ['pulli', 'pulley', 'pulli1'], url: '/models/pulli.glb', label: 'pulli.glb' },
  { keys: ['pulli2'], url: '/models/pulli-2.glb', label: 'pulli-2.glb' },
  { keys: ['scifidoor', 'door'], url: '/models/sci-fi_door.glb', label: 'sci-fi_door.glb' },
  { keys: ['whiteboard', 'board'], url: '/models/white board.glb', label: 'white board.glb' },
];

export function normalizeKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function stripTrailingDigits(str: string): string {
  return str.replace(/\d+$/, '');
}

interface ParsedSpawner {
  rawPrefix: string;
  compactBase: string;
  suffix: string;
}

export function parseSpawnerName(name: string): ParsedSpawner | null {
  // Match "<something> spawner", "<something>-spawner", "<something>_spawner", optional trailing digits (.001 -> 001)
  const endMatch = name.match(/^(.*?)[_\s.-]*spawner(?:[._-]?(\d+))?$/i);
  if (endMatch && endMatch[1].trim().length > 0) {
    const rawPrefix = endMatch[1].trim();
    return {
      rawPrefix,
      compactBase: normalizeKey(rawPrefix),
      suffix: endMatch[2] || '',
    };
  }

  // Also handle "spawner <something>" or "spawner_<something>"
  const startMatch = name.match(/^spawner[_\s.-]+(.*?)(?:[._-]?(\d+))?$/i);
  if (startMatch && startMatch[1].trim().length > 0) {
    const rawPrefix = startMatch[1].trim();
    return {
      rawPrefix,
      compactBase: normalizeKey(rawPrefix),
      suffix: startMatch[2] || '',
    };
  }

  return null;
}

function isDescendantOf(node: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = node.parent;
  while (curr) {
    if (curr === ancestor) return true;
    curr = curr.parent;
  }
  return false;
}

function isRailCarouselObjectName(name: string): boolean {
  return (
    /lab[-_]?tube[._]?(?:00)?\d+/i.test(name) ||
    /pulli[-_.]?\d+/i.test(name)
  );
}

function findInSceneCounterpart(
  root: THREE.Object3D,
  spawner: THREE.Object3D,
  parsed: ParsedSpawner,
  claimedCounterparts: Set<THREE.Object3D>
): THREE.Object3D | null {
  const base = parsed.compactBase;
  const baseNoDigits = stripTrailingDigits(base);
  const suffix = parsed.suffix;

  const spawnerWorldPos = new THREE.Vector3();
  spawner.getWorldPosition(spawnerWorldPos);

  const candidates: Array<{ obj: THREE.Object3D; score: number }> = [];

  const isSpawnedSubtree = (node: THREE.Object3D): boolean => {
    let curr: THREE.Object3D | null = node;
    while (curr) {
      if (curr.userData?.isSpawnedExternalModel || curr.name.endsWith('_spawned_model')) {
        return true;
      }
      curr = curr.parent;
    }
    return false;
  };

  root.traverse((candidate) => {
    if (candidate === root || candidate === spawner) return;
    if (claimedCounterparts.has(candidate)) return;
    if (isSpawnedSubtree(candidate)) return;
    if (parseSpawnerName(candidate.name)) return; // Another spawner is not a counterpart

    const cName = candidate.name;
    const cNorm = normalizeKey(cName);
    if (!cNorm) return;

    let score = 0;

    // Candidate ends with "spawn", "model", or "hold"
    const spawnOrModelMatch = cName.match(/^(.*?)[_\s.-]*(spawn|model|hold)(?:[._-]?(\d+))?$/i);
    if (spawnOrModelMatch) {
      const candBase = normalizeKey(spawnOrModelMatch[1]);
      const candRole = spawnOrModelMatch[2].toLowerCase();
      const candSuffix = spawnOrModelMatch[3] || '';

      if (candBase === base) {
        score = candRole === 'model' ? 100 : candRole === 'spawn' ? 95 : 90;
        if (suffix && candSuffix === suffix) score += 20;
        else if (!suffix && !candSuffix) score += 10;
      } else if (baseNoDigits && stripTrailingDigits(candBase) === baseNoDigits) {
        score = 70;
      }
    }

    // Direct object counterpart matching "<something>" (e.g. "pulli-spawner" -> "pulli-2")
    if (score === 0) {
      const candSuffixMatch = cName.match(/^(.*?)(?:[._-]?(\d+))?$/);
      const candBaseRaw = candSuffixMatch ? candSuffixMatch[1] : cName;
      const candSuffix = candSuffixMatch?.[2] || '';
      const candBase = normalizeKey(candBaseRaw);

      if (cNorm === base + suffix) {
        score = 90;
      } else if (candBase === base) {
        score = 80 + (suffix && candSuffix === suffix ? 15 : 0);
      } else if (baseNoDigits && stripTrailingDigits(candBase) === baseNoDigits) {
        score = 60;
      } else if (cNorm.includes(base) && base.length >= 4) {
        score = 50;
      }
    }

    if (score > 0) {
      // Prefer candidate closest in XZ / 3D space to this spawner
      const candPos = new THREE.Vector3();
      candidate.getWorldPosition(candPos);
      const xzDist = Math.hypot(candPos.x - spawnerWorldPos.x, candPos.z - spawnerWorldPos.z);
      if (xzDist < 1.5) score += 25;
      else if (xzDist < 5.0) score += 8;

      if (candidate.children.length > 0) score += 5;
      if (isDescendantOf(candidate, spawner)) score += 3;
      candidates.push({ obj: candidate, score });
    }
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].obj;
}

function findAnchorInsideExternalTemplate(
  templateRoot: THREE.Object3D,
  parsed: ParsedSpawner
): THREE.Object3D | null {
  const base = parsed.compactBase;
  let best: { obj: THREE.Object3D; score: number } | null = null;

  templateRoot.traverse((child) => {
    if (child === templateRoot || !child.name) return;
    const cName = child.name;
    const cNorm = normalizeKey(cName);
    let score = 0;

    const roleMatch = cName.match(/^(.*?)[_\s.-]*(spawn|model|hold)(?:[._-]?(\d+))?$/i);
    if (roleMatch) {
      const candBase = normalizeKey(roleMatch[1]);
      if (candBase === base) score = 100;
      else if (candBase.length >= 4 && (base.includes(candBase) || candBase.includes(base))) score = 90;
      else if (candBase === 'model' || cNorm === 'model' || cNorm === 'modelhold') score = 70;
    } else if (cNorm === 'model') {
      score = 75;
    } else if (cNorm.startsWith(base)) {
      score = 40;
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { obj: child, score };
    }
  });

  return best ? (best as { obj: THREE.Object3D; score: number }).obj : null;
}

function collectOriginalSceneNames(root: THREE.Object3D): Set<string> {
  const existingNames = new Set<string>();
  const walk = (obj: THREE.Object3D) => {
    if (obj !== root && (obj.userData?.isSpawnedExternalModel || obj.name.endsWith('_spawned_model'))) {
      return;
    }
    if (obj.name) existingNames.add(normalizeKey(obj.name));
    for (const child of obj.children) {
      walk(child);
    }
  };
  walk(root);
  return existingNames;
}

function hasInSceneVisualCounterpart(
  existingNames: Set<string>,
  parsed: ParsedSpawner
): boolean {
  const base = parsed.compactBase;
  const baseNoDigits = stripTrailingDigits(base);
  // Modular testing rooms always load from external GLBs even if anchor nodes ("room spawn") exist
  if (
    base === 'room' ||
    base === 'waterbotrange' ||
    base === 'range' ||
    base === 'shootingrange'
  ) {
    return false;
  }

  const aliases: Record<string, string[]> = {
    slate: ['dataslate', 'slate'],
    dataslate: ['dataslate', 'slate'],
    tube: ['labtube', 'tube'],
    labtube: ['labtube', 'tube'],
    pulli: ['pulli'],
    whiteboard: ['whiteboard'],
    board: ['whiteboard'],
    desk: ['desk'],
  };

  const keysToCheck = aliases[base] || aliases[baseNoDigits] || [];
  if (keysToCheck.length === 0) return false;

  for (const existing of existingNames) {
    if (existing.endsWith('spawner') || existing.endsWith('spawn') || existing.endsWith('hold')) {
      continue;
    }
    const existingNoDigits = stripTrailingDigits(existing);
    for (const key of keysToCheck) {
      if (existing === key || existingNoDigits === key) {
        return true;
      }
    }
  }
  return false;
}

function isExternalTemplateAlreadyInScene(
  existingNames: Set<string>,
  templateRoot: THREE.Object3D,
  parsed: ParsedSpawner
): boolean {
  const base = parsed.compactBase;
  const baseNoDigits = stripTrailingDigits(base);
  const templateDistinctNodes: string[] = [];

  templateRoot.traverse((obj) => {
    if (obj === templateRoot || !obj.name) return;
    const norm = normalizeKey(obj.name);
    if (!norm || norm === 'scene' || /^cube\d*$/.test(norm) || norm === 'model' || norm === 'modelhold') return;
    // Only ignore pure spawn/model/hold anchor boxes (NOT numbered mesh parts like pulli-1 or lab-tube.3)
    if (new RegExp(`^${base}(spawn|model|hold)\\d*$`).test(norm)) return;
    templateDistinctNodes.push(norm);
  });

  if (templateDistinctNodes.length === 0) {
    // Check if numbered instances of this base already exist in scene (e.g. pulli1, pulli2)
    for (const existing of existingNames) {
      if (new RegExp(`^${baseNoDigits}\\d+$`).test(existing)) return true;
    }
    return false;
  }

  let matchedCount = 0;
  for (const norm of templateDistinctNodes) {
    if (existingNames.has(norm)) {
      matchedCount++;
    } else {
      // Only match numbered variants (e.g. pulli1/pulli2, labtube1/3/4) when the node relates to the spawner base,
      // NOT generic Blender primitives/architecture (cube, floor, roof, wall, plane) like Cube.012/floor.005 in water-bot-range.glb
      const normRoot = stripTrailingDigits(norm);
      const isBaseVariant =
        baseNoDigits.length >= 4 &&
        (normRoot === baseNoDigits || normRoot.includes(baseNoDigits));
      if (isBaseVariant) {
        for (const existing of existingNames) {
          if (stripTrailingDigits(existing) === normRoot) {
            matchedCount++;
            break;
          }
        }
      }
    }
  }

  return matchedCount / templateDistinctNodes.length >= 0.5;
}

function findExternalModelUrl(parsed: ParsedSpawner): ExternalModelMapping | null {
  const base = parsed.compactBase;
  const baseNoDigits = stripTrailingDigits(base);

  for (const entry of EXTERNAL_MODEL_CATALOG) {
    if (entry.keys.includes(base)) return entry;
  }
  if (baseNoDigits) {
    for (const entry of EXTERNAL_MODEL_CATALOG) {
      if (entry.keys.includes(baseNoDigits)) return entry;
    }
  }
  return null;
}

export function alignObjectToWorldPosition(
  object: THREE.Object3D,
  targetWorldPos: THREE.Vector3
): void {
  object.updateMatrixWorld(true);
  if (object.parent) {
    const localPos = targetWorldPos.clone();
    object.parent.worldToLocal(localPos);
    object.position.copy(localPos);
  } else {
    object.position.copy(targetWorldPos);
  }
  object.updateMatrixWorld(true);
}

export async function resolveAndPairSpawners(
  root: THREE.Object3D,
  _loader: GLTFLoader,
  options?: {
    onExternalMeshCreated?: (mesh: THREE.Mesh) => void;
    isCancelled?: () => boolean;
    /** Normalized spawner bases (e.g. 'shardbox', 'room') to mount asynchronously in the background without blocking startup */
    deferExternalBases?: string[];
    onDeferredSpawnerResolved?: (entry: SpawnerEntry) => void;
  }
): Promise<SpawnerEntry[]> {
  root.updateMatrixWorld(true);

  const spawners: Array<{ node: THREE.Object3D; parsed: ParsedSpawner }> = [];
  root.traverse((child) => {
    const parsed = parseSpawnerName(child.name);
    if (parsed) {
      // Ignore removed lab-entry room spawners (corridor is part of laboratoy3.glb directly)
      if (parsed.compactBase === 'entry' || parsed.compactBase === 'labentry') {
        return;
      }
      spawners.push({ node: child, parsed });
    }
  });

  const existingSceneNames = collectOriginalSceneNames(root);
  const deferredSet = new Set((options?.deferExternalBases || []).map((k) => normalizeKey(k)));
  const claimedCounterparts = new Set<THREE.Object3D>();
  const results: SpawnerEntry[] = [];
  const externalModelPromiseCache = new Map<string, Promise<THREE.Group | null>>();

  const loadExternalTemplate = (rawUrl: string): Promise<THREE.Group | null> => {
    const normalizedUrl = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    const existingPromise = externalModelPromiseCache.get(normalizedUrl);
    if (existingPromise) return existingPromise;

    const fileName = normalizedUrl.split('/').pop() || normalizedUrl;
    const candidateFetchUrls = Array.from(
      new Set([
        encodeURI(normalizedUrl),
        encodeURI(`/models/${fileName}`),
        encodeURI(`/${fileName}`),
      ])
    );

    const p = loadGlbCached(candidateFetchUrls)
      .then(({ gltf }) => gltf.scene)
      .catch(() => null);

    externalModelPromiseCache.set(normalizedUrl, p);
    return p;
  };

  const resolveExternalCandidates = (parsed: ParsedSpawner): Array<{ url: string; label: string }> => {
    const mapped = findExternalModelUrl(parsed);
    if (mapped) {
      return [{ url: mapped.url, label: mapped.label }];
    }
    const spaceName = parsed.rawPrefix.replace(/[_-]+/g, ' ').trim();
    return [
      { url: `/models/${parsed.rawPrefix}.glb`, label: `${parsed.rawPrefix}.glb` },
      { url: `/models/${spaceName}.glb`, label: `${spaceName}.glb` },
    ];
  };

  const loadFirstMatchingExternal = async (
    parsed: ParsedSpawner
  ): Promise<{ template: THREE.Group | null; label: string }> => {
    // Skip network requests completely when visual counterparts are already authored inside laboratoy3.glb
    if (hasInSceneVisualCounterpart(existingSceneNames, parsed)) {
      return { template: null, label: '' };
    }
    const candidateUrls = resolveExternalCandidates(parsed);
    for (const candidate of candidateUrls) {
      const tpl = await loadExternalTemplate(candidate.url);
      if (tpl) {
        return { template: tpl, label: candidate.label };
      }
    }
    return { template: null, label: '' };
  };

  const spawnerBaseCounts = new Map<string, number>();
  for (const { parsed } of spawners) {
    spawnerBaseCounts.set(parsed.compactBase, (spawnerBaseCounts.get(parsed.compactBase) || 0) + 1);
  }

  // Partition spawners into immediate vs deferred background loads so heavy decorative props
  // (e.g. shard-storage2.glb) and hidden testing rooms do not block initial walking readiness
  const immediateSpawners: Array<{ node: THREE.Object3D; parsed: ParsedSpawner }> = [];
  const deferredSpawners: Array<{ node: THREE.Object3D; parsed: ParsedSpawner }> = [];

  for (const item of spawners) {
    const base = item.parsed.compactBase;
    const baseNoDigits = stripTrailingDigits(base);
    if (deferredSet.has(base) || deferredSet.has(baseNoDigits)) {
      deferredSpawners.push(item);
    } else {
      immediateSpawners.push(item);
    }
  }

  // Pre-fetch all immediate external GLBs in parallel instead of a sequential waterfall
  const immediateExternalResults = await Promise.all(
    immediateSpawners.map(({ parsed }) => loadFirstMatchingExternal(parsed))
  );

  const groundDataSlateAboveFloor = (slateObj: THREE.Object3D, floorY = 0.02) => {
    slateObj.updateMatrixWorld(true);
    const box = new THREE.Box3();
    slateObj.traverse((child) => {
      if (child instanceof THREE.Mesh && child.visible && !child.userData?.isHighlightHelper) {
        const ln = (child.name || '').toLowerCase();
        if (!ln.endsWith('_spawned_model') && /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(ln)) {
          return;
        }
        box.expandByObject(child);
      }
    });
    if (!box.isEmpty() && (box.min.y < floorY || box.min.y > floorY + 0.5)) {
      slateObj.position.y += floorY - box.min.y;
      slateObj.updateMatrixWorld(true);
    }
  };

  const mountExternalSpawner = (
    spawnerNode: THREE.Object3D,
    parsed: ParsedSpawner,
    loadedTemplate: THREE.Group,
    loadedLabel: string,
    spawnerWorldPos: THREE.Vector3,
    spawnerWorldQuat: THREE.Quaternion
  ): SpawnerEntry => {
    const isDataSlate =
      parsed.compactBase === 'slate' ||
      parsed.compactBase === 'dataslate' ||
      loadedLabel.toLowerCase().includes('data slate');

    const isWhiteBoard =
      parsed.compactBase === 'whiteboard' ||
      parsed.compactBase === 'board' ||
      loadedLabel.toLowerCase().includes('white board');

    const isShardStorage =
      parsed.compactBase === 'shardbox' ||
      parsed.compactBase === 'shard' ||
      parsed.compactBase === 'shardstorage' ||
      parsed.compactBase === 'shardstorage2' ||
      loadedLabel.toLowerCase().includes('shard-storage');

    if (isWhiteBoard) {
      const existingBoards: THREE.Object3D[] = [];
      for (const child of root.children) {
        if (
          child.userData?.isWhiteBoard ||
          (child.userData?.isSpawnedExternalModel && /white[_\s-]*board/i.test(child.name))
        ) {
          existingBoards.push(child);
        }
      }
      existingBoards.forEach((stale) => root.remove(stale));
    }

    const spawnedInstance = loadedTemplate.clone(true);
    spawnedInstance.name = `${parsed.rawPrefix}${parsed.suffix ? `_${parsed.suffix}` : ''}_spawned_model`;
    spawnedInstance.userData.isSpawnedExternalModel = true;

    spawnedInstance.updateMatrixWorld(true);

    const anchor = findAnchorInsideExternalTemplate(spawnedInstance, parsed);
    const rootLocalPos = spawnerWorldPos.clone();
    root.worldToLocal(rootLocalPos);

    const isModularRoom =
      parsed.compactBase === 'room' ||
      parsed.compactBase === 'waterbotrange' ||
      parsed.compactBase === 'range' ||
      parsed.compactBase === 'shootingrange' ||
      loadedLabel.toLowerCase().includes('water-bot-range');

    if (anchor) {
      const anchorWorldPos = new THREE.Vector3();
      anchor.getWorldPosition(anchorWorldPos);
      const offset = rootLocalPos.clone().sub(anchorWorldPos);
      spawnedInstance.position.add(offset);
    } else if (isModularRoom) {
      spawnedInstance.position.set(0, 0, 0);
      spawnedInstance.quaternion.identity();
    } else {
      spawnedInstance.position.copy(rootLocalPos);
      const rootWorldQuat = new THREE.Quaternion();
      root.getWorldQuaternion(rootWorldQuat);
      spawnedInstance.quaternion.copy(rootWorldQuat.invert().multiply(spawnerWorldQuat));
    }

    if (isDataSlate) {
      spawnerNode.visible = false;
      groundDataSlateAboveFloor(spawnedInstance, 0.02);
      applyDataSlateTexturesAndUVs(spawnedInstance);
    } else if (isWhiteBoard) {
      spawnerNode.visible = false;
      spawnerNode.castShadow = false;
      spawnerNode.receiveShadow = false;
      if (anchor && /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(anchor.name.toLowerCase())) {
        anchor.visible = false;
        anchor.castShadow = false;
        anchor.receiveShadow = false;
      }
      applyWhiteBoardTexturesAndUVs(spawnedInstance);
    } else if (isShardStorage) {
      spawnerNode.visible = false;
      spawnerNode.castShadow = false;
      spawnerNode.receiveShadow = false;
      if (anchor && /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(anchor.name.toLowerCase())) {
        anchor.visible = false;
        anchor.castShadow = false;
        anchor.receiveShadow = false;
      }
    }

    spawnedInstance.traverse((obj) => {
      if (obj.userData?.isHighlightHelper) return;
      if (obj instanceof THREE.Mesh && obj.visible) {
        const mats = obj.material ? (Array.isArray(obj.material) ? obj.material : [obj.material]) : [];
        const isGlassMesh =
          isShardStorage &&
          mats.some((m) => (m.name || '').toLowerCase().includes('glass'));

        obj.castShadow = !isGlassMesh;
        obj.receiveShadow = true;

        mats.forEach((m) => {
          if ('envMapIntensity' in m) m.envMapIntensity = 1.3;
          if (isShardStorage && (m.name || '').toLowerCase().includes('glass')) {
            const phys = m as THREE.MeshPhysicalMaterial;
            if ('transmission' in phys) phys.transmission = 0;
            phys.transparent = true;
            phys.opacity = 0.22;
            phys.depthWrite = false;
            phys.roughness = 0.08;
          }
        });
        options?.onExternalMeshCreated?.(obj);
      }
    });

    root.add(spawnedInstance);
    spawnedInstance.updateMatrixWorld(true);

    return {
      spawnerName: spawnerNode.name,
      baseName: parsed.rawPrefix,
      counterpartName: loadedLabel,
      source: 'external-glb',
      worldPosition: [spawnerWorldPos.x, spawnerWorldPos.y, spawnerWorldPos.z],
      spawnerObject: spawnerNode,
      counterpartObject: spawnedInstance,
    };
  };

  // Launch deferred spawner downloads in parallel without awaiting them before walking starts
  for (const { node: spawnerNode, parsed } of deferredSpawners) {
    const spawnerWorldPos = new THREE.Vector3();
    const spawnerWorldQuat = new THREE.Quaternion();
    spawnerNode.getWorldPosition(spawnerWorldPos);
    spawnerNode.getWorldQuaternion(spawnerWorldQuat);

    // Hide the placeholder spawner box immediately while its external model streams in
    if (
      parsed.compactBase === 'shardbox' ||
      parsed.compactBase === 'shard' ||
      parsed.compactBase === 'shardstorage' ||
      parsed.compactBase === 'shardstorage2'
    ) {
      spawnerNode.visible = false;
      spawnerNode.castShadow = false;
      spawnerNode.receiveShadow = false;
    }

    loadFirstMatchingExternal(parsed).then(({ template, label }) => {
      if (options?.isCancelled?.() || !template) return;
      if (isExternalTemplateAlreadyInScene(existingSceneNames, template, parsed)) return;
      const entry = mountExternalSpawner(
        spawnerNode,
        parsed,
        template,
        label,
        spawnerWorldPos,
        spawnerWorldQuat
      );
      options?.onDeferredSpawnerResolved?.(entry);
    });
  }

  for (let i = 0; i < immediateSpawners.length; i++) {
    if (options?.isCancelled?.()) break;
    const { node: spawnerNode, parsed } = immediateSpawners[i];
    const { template: loadedTemplate, label: loadedLabel } = immediateExternalResults[i];

    const spawnerWorldPos = new THREE.Vector3();
    const spawnerWorldQuat = new THREE.Quaternion();
    spawnerNode.getWorldPosition(spawnerWorldPos);
    spawnerNode.getWorldQuaternion(spawnerWorldQuat);

    const isDataSlate =
      parsed.compactBase === 'slate' ||
      parsed.compactBase === 'dataslate' ||
      loadedLabel.toLowerCase().includes('data slate');

    const isWhiteBoard =
      parsed.compactBase === 'whiteboard' ||
      parsed.compactBase === 'board' ||
      loadedLabel.toLowerCase().includes('white board');

    // 2. If external GLB has new geometry NOT already present in the loaded scene, spawn & align it
    if (loadedTemplate && !isExternalTemplateAlreadyInScene(existingSceneNames, loadedTemplate, parsed)) {
      results.push(
        mountExternalSpawner(
          spawnerNode,
          parsed,
          loadedTemplate,
          loadedLabel,
          spawnerWorldPos,
          spawnerWorldQuat
        )
      );
      continue;
    }

    // 3. Otherwise pair with counterpart(s) already inside the loaded GLB scene
    const allowMultipleForSingleSpawner = (spawnerBaseCounts.get(parsed.compactBase) || 0) === 1;
    const matchedInScene: THREE.Object3D[] = [];

    while (true) {
      const nextMatch = findInSceneCounterpart(
        root,
        spawnerNode,
        parsed,
        claimedCounterparts
      );
      if (!nextMatch) break;
      claimedCounterparts.add(nextMatch);
      matchedInScene.push(nextMatch);
      if (!allowMultipleForSingleSpawner) break;
    }

    if (matchedInScene.length > 0) {
      if (isDataSlate) {
        spawnerNode.visible = false;
        const spawnAnchors = matchedInScene.filter((m) => /(?:^|[\s_-])spawn(?:er)?(?:[._-]?\d+)?$/i.test(m.name.toLowerCase()));
        const visualSlates = matchedInScene.filter((m) => !spawnAnchors.includes(m));
        const primaryAnchor = spawnAnchors[0];
        const anchorBeforePos = new THREE.Vector3();
        if (primaryAnchor) {
          primaryAnchor.getWorldPosition(anchorBeforePos);
          alignObjectToWorldPosition(primaryAnchor, spawnerWorldPos);
          spawnAnchors.forEach((a) => {
            a.visible = false;
            a.castShadow = false;
            a.receiveShadow = false;
          });
        }

        for (const slateObj of visualSlates) {
          if (primaryAnchor) {
            // Shift only XZ to track slate spawner while preserving floor-grounded height
            slateObj.position.x += spawnerWorldPos.x - anchorBeforePos.x;
            slateObj.position.z += spawnerWorldPos.z - anchorBeforePos.z;
          }
          groundDataSlateAboveFloor(slateObj, 0.02);
          applyDataSlateTexturesAndUVs(slateObj);
        }

        const primaryCounterpart = visualSlates[0] ?? matchedInScene[0];
        results.push({
          spawnerName: spawnerNode.name,
          baseName: parsed.rawPrefix,
          counterpartName: primaryCounterpart.name || 'data slate',
          source: 'in-scene',
          worldPosition: [spawnerWorldPos.x, spawnerWorldPos.y, spawnerWorldPos.z],
          spawnerObject: spawnerNode,
          counterpartObject: primaryCounterpart,
        });
      } else {
        for (const inSceneCounterpart of matchedInScene) {
          // Do not yank active rail carousel objects off their rail stations
          if (isRailCarouselObjectName(inSceneCounterpart.name)) {
            continue;
          }
          if (isDescendantOf(inSceneCounterpart, spawnerNode)) {
            inSceneCounterpart.position.set(0, 0, 0);
            inSceneCounterpart.updateMatrixWorld(true);
          } else {
            alignObjectToWorldPosition(inSceneCounterpart, spawnerWorldPos);
          }
          if (isWhiteBoard) {
            spawnerNode.visible = false;
            applyWhiteBoardTexturesAndUVs(inSceneCounterpart);
          }
        }

        results.push({
          spawnerName: spawnerNode.name,
          baseName: parsed.rawPrefix,
          counterpartName: matchedInScene.map((m) => m.name).join(' + '),
          source: 'in-scene',
          worldPosition: [spawnerWorldPos.x, spawnerWorldPos.y, spawnerWorldPos.z],
          spawnerObject: spawnerNode,
          counterpartObject: matchedInScene[0],
        });
      }
    } else {
      results.push({
        spawnerName: spawnerNode.name,
        baseName: parsed.rawPrefix,
        counterpartName: 'Not found',
        source: 'unmatched',
        worldPosition: [spawnerWorldPos.x, spawnerWorldPos.y, spawnerWorldPos.z],
        spawnerObject: spawnerNode,
        counterpartObject: null,
      });
    }
  }

  return results;
}
