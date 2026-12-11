import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Enable Three.js built-in FileLoader memory cache across the whole app
THREE.Cache.enabled = true;

let sharedLoader: GLTFLoader | null = null;
let sharedDraco: DRACOLoader | null = null;

/**
 * Returns a single shared GLTFLoader configured with Meshopt and lazy Draco support.
 * Reusing one instance prevents spinning up duplicate Draco WASM workers and allows
 * HTTP + THREE.Cache hits across all room and robot loads.
 */
export function getSharedGltfLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;

  sharedDraco = new DRACOLoader();
  sharedDraco.setDecoderPath('/draco/gltf/');
  sharedDraco.setWorkerLimit(2);
  // Note: intentionally NOT calling sharedDraco.preload() eagerly — Draco WASM only
  // downloads on demand if a GLB actually declares KHR_draco_mesh_compression.

  sharedLoader = new GLTFLoader();
  sharedLoader.setCrossOrigin('anonymous');
  sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  sharedLoader.setDRACOLoader(sharedDraco);
  return sharedLoader;
}

export interface LoadedGlbResult {
  gltf: GLTF;
  url: string;
}

const resolvedGlbCache = new Map<string, LoadedGlbResult>();
const inFlightGlbLoads = new Map<string, Promise<LoadedGlbResult>>();

function normalizeUrlForKey(url: string): string {
  return url.split('?')[0].trim();
}

/**
 * Loads a GLB from an ordered list of fallback candidate URLs using the shared loader,
 * deduplicating concurrent requests and caching parsed GLTF results in memory.
 */
export function loadGlbCached(
  candidateUrls: string[],
  options?: {
    onProgress?: (loaded: number, total: number) => void;
    bypassMemoryCache?: boolean;
  }
): Promise<LoadedGlbResult> {
  const uniqueUrls = Array.from(new Set(candidateUrls.filter(Boolean)));
  if (uniqueUrls.length === 0) {
    return Promise.reject(new Error('No candidate GLB URLs provided'));
  }

  const cacheKey = normalizeUrlForKey(uniqueUrls[0]);
  if (!options?.bypassMemoryCache) {
    const cached = resolvedGlbCache.get(cacheKey);
    if (cached) {
      return Promise.resolve(cached);
    }
    const existing = inFlightGlbLoads.get(cacheKey);
    if (existing) {
      return existing;
    }
  }

  const loader = getSharedGltfLoader();

  const promise = new Promise<LoadedGlbResult>((resolve, reject) => {
    let idx = 0;
    let lastError: unknown = null;

    const tryNext = () => {
      if (idx >= uniqueUrls.length) {
        inFlightGlbLoads.delete(cacheKey);
        reject(lastError ?? new Error(`Failed to load GLB from candidates: ${uniqueUrls.join(', ')}`));
        return;
      }

      const url = uniqueUrls[idx++];
      loader.load(
        url,
        (gltf) => {
          const result: LoadedGlbResult = { gltf, url };
          if (!options?.bypassMemoryCache) {
            resolvedGlbCache.set(cacheKey, result);
            resolvedGlbCache.set(normalizeUrlForKey(url), result);
          }
          inFlightGlbLoads.delete(cacheKey);
          resolve(result);
        },
        (xhr) => {
          if (options?.onProgress && xhr.lengthComputable && xhr.total > 0) {
            options.onProgress(xhr.loaded, xhr.total);
          }
        },
        (err) => {
          lastError = err;
          tryNext();
        }
      );
    };

    tryNext();
  });

  if (!options?.bypassMemoryCache) {
    inFlightGlbLoads.set(cacheKey, promise);
  }
  return promise;
}

/**
 * Fires a non-blocking background prefetch into the shared GLB cache.
 */
export function prefetchGlb(candidateUrls: string[]): void {
  loadGlbCached(candidateUrls).catch(() => {
    // Silent best-effort prefetch
  });
}
