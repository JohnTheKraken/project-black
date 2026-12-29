import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import chromeSkeletonUrl from '../assets/models/chrome_skeleton.glb';

export type ModelAssetId = 'chrome_skeleton';

const MODEL_URLS: Record<ModelAssetId, string> = {
  chrome_skeleton: chromeSkeletonUrl,
};

/**
 * Reusable glTF 2.0 / GLB asset registry for Project Black.
 * Preloads Blender-exported .glb models once and creates lightweight
 * deep-cloned instances with independent materials for per-entity VFX.
 */
export class AssetLoader {
  private readonly loader = new GLTFLoader();
  private readonly templates = new Map<ModelAssetId, THREE.Group>();
  private readonly inflight = new Map<ModelAssetId, Promise<THREE.Group | null>>();

  public preloadAll(): Promise<void> {
    const ids = Object.keys(MODEL_URLS) as ModelAssetId[];
    return Promise.all(ids.map((id) => this.load(id))).then(() => undefined);
  }

  public load(id: ModelAssetId): Promise<THREE.Group | null> {
    const cached = this.templates.get(id);
    if (cached) return Promise.resolve(cached);

    const existing = this.inflight.get(id);
    if (existing) return existing;

    const url = MODEL_URLS[id];
    const loadPromise = url.startsWith('data:')
      ? this.loadFromDataUri(url)
      : this.loader.loadAsync(url);

    const promise = loadPromise
      .then((gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        this.templates.set(id, root);
        return root;
      })
      .catch((err) => {
        console.warn(`[AssetLoader] Failed to load model "${id}" from ${url.slice(0, 64)}:`, err);
        return null;
      })
      .finally(() => {
        this.inflight.delete(id);
      });

    this.inflight.set(id, promise);
    return promise;
  }

  private loadFromDataUri(dataUri: string) {
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return this.loader.parseAsync(bytes.buffer, '');
  }

  public hasModel(id: ModelAssetId): boolean {
    return this.templates.has(id);
  }

  /**
   * Returns a fresh clone of a preloaded GLB model with cloned StandardMaterials
   * so per-enemy hit-flash and status tinting never affect other instances.
   */
  public instantiate(id: ModelAssetId): THREE.Group | null {
    const template = this.templates.get(id);
    if (!template) return null;

    const clone = template.clone(true);
    const clonedMats = new Map<THREE.Material, THREE.Material>();

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => this.cloneMaterialCached(m, clonedMats));
      } else if (obj.material) {
        obj.material = this.cloneMaterialCached(obj.material, clonedMats);
      }
    });

    return clone;
  }

  private cloneMaterialCached(
    mat: THREE.Material,
    cache: Map<THREE.Material, THREE.Material>,
  ): THREE.Material {
    let next = cache.get(mat);
    if (!next) {
      next = mat.clone();
      cache.set(mat, next);
    }
    return next;
  }
}
