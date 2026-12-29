import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import cyberPineUrl from '../assets/models/cyber_pine.glb';
import cyberRunnerUrl from '../assets/models/cyber_runner.glb';
import dropPodUrl from '../assets/models/drop_pod.glb';
import frontierBeaconUrl from '../assets/models/frontier_beacon.glb';
import mossRockUrl from '../assets/models/moss_rock.glb';
import stalkerUrl from '../assets/models/stalker.glb';
import { applyProceduralTexturesToScene } from './textures';

export type ModelAssetId =
  | 'cyber_runner'
  | 'stalker'
  | 'drop_pod'
  | 'cyber_pine'
  | 'moss_rock'
  | 'frontier_beacon';

const MODEL_URLS: Record<ModelAssetId, string> = {
  cyber_runner: cyberRunnerUrl,
  stalker: stalkerUrl,
  drop_pod: dropPodUrl,
  cyber_pine: cyberPineUrl,
  moss_rock: mossRockUrl,
  frontier_beacon: frontierBeaconUrl,
};

/**
 * Reusable glTF 2.0 / GLB asset registry for Project Black.
 * Loads all Blender-exported Area 1 models once (using pure-memory parseAsync
 * for embedded data-URI bundles), applies stylized PBR textures across all
 * materials, and returns clean instances with optional per-instance material cloning.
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
        applyProceduralTexturesToScene(root);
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

  public instantiate(id: ModelAssetId, cloneMaterials = true): THREE.Group | null {
    const template = this.templates.get(id);
    if (!template) return null;

    const clone = template.clone(true);
    const clonedMats = new Map<THREE.Material, THREE.Material>();

    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (!cloneMaterials) return;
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
