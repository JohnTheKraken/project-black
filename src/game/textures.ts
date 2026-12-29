import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  bumpScale: number;
}

type TextureRecipeKey =
  | 'carbon_weave'
  | 'armor_plate'
  | 'ripstop'
  | 'brushed_metal'
  | 'pod_hull'
  | 'diamond_steel'
  | 'hazard_yellow'
  | 'chitin_scale'
  | 'alien_hide'
  | 'exo_bark'
  | 'exo_foliage'
  | 'volcanic_basalt'
  | 'forest_moss';

const textureCache = new Map<TextureRecipeKey, PbrTextureSet>();

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  return [c, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeat = 2,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function deterministicHash(i: number, salt: number): number {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates paired stylized Cyberpunk 2077 PBR maps (Albedo + Bump + Roughness)
 * designed to preserve clean silhouette readability while giving every surface
 * crisp, tactile micro-detail.
 */
function buildRecipe(key: TextureRecipeKey): PbrTextureSet | null {
  const size = 256;
  const albedoPair = makeCanvas(size);
  const bumpPair = makeCanvas(size);
  const roughPair = makeCanvas(size);
  if (!albedoPair || !bumpPair || !roughPair) return null;

  const [aCan, aCtx] = albedoPair;
  const [bCan, bCtx] = bumpPair;
  const [rCan, rCtx] = roughPair;

  // Neutral defaults (albedo multiplies with GLB baseColor!)
  aCtx.fillStyle = '#dcdcdc';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, size, size);

  let repeat = 2;
  let bumpScale = 0.035;

  switch (key) {
    case 'carbon_weave': {
      repeat = 4;
      bumpScale = 0.025;
      aCtx.fillStyle = '#cfd6df';
      aCtx.fillRect(0, 0, size, size);
      // Carbon-kevlar diagonal weave
      for (let y = 0; y < size; y += 16) {
        for (let x = 0; x < size; x += 16) {
          const alt = ((x + y) / 16) % 2 === 0;
          aCtx.fillStyle = alt ? '#e4ebf2' : '#aeb8c4';
          aCtx.fillRect(x + 1, y + 1, 14, 14);
          bCtx.fillStyle = alt ? '#a8a8a8' : '#646464';
          bCtx.fillRect(x + 1, y + 1, 14, 14);
          rCtx.fillStyle = alt ? '#787878' : '#b2b2b2';
          rCtx.fillRect(x + 1, y + 1, 14, 14);
        }
      }
      // Subtle stitched jacket seam line
      aCtx.strokeStyle = '#6c7682';
      aCtx.lineWidth = 3;
      aCtx.strokeRect(4, 4, size - 8, size - 8);
      bCtx.strokeStyle = '#303030';
      bCtx.lineWidth = 3;
      bCtx.strokeRect(4, 4, size - 8, size - 8);
      break;
    }

    case 'armor_plate': {
      repeat = 2;
      bumpScale = 0.03;
      aCtx.fillStyle = '#dadfe6';
      aCtx.fillRect(0, 0, size, size);
      // Brushed horizontal composite grain
      for (let i = 0; i < 180; i++) {
        const y = Math.floor(deterministicHash(i, 1) * size);
        aCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        aCtx.fillRect(0, y, size, 1);
      }
      // Recessed armor panel borders + bevel highlight
      aCtx.strokeStyle = '#5c6673';
      aCtx.lineWidth = 4;
      aCtx.strokeRect(6, 6, size - 12, size - 12);
      aCtx.beginPath();
      aCtx.moveTo(6, size / 2);
      aCtx.lineTo(size - 6, size / 2);
      aCtx.stroke();

      bCtx.strokeStyle = '#242424';
      bCtx.lineWidth = 5;
      bCtx.strokeRect(6, 6, size - 12, size - 12);
      bCtx.beginPath();
      bCtx.moveTo(6, size / 2);
      bCtx.lineTo(size - 6, size / 2);
      bCtx.stroke();

      // Edge wear specular highlight in roughness map (edges glossier/metallic)
      rCtx.fillStyle = '#848484';
      rCtx.fillRect(0, 0, size, size);
      rCtx.strokeStyle = '#3c3c3c';
      rCtx.lineWidth = 6;
      rCtx.strokeRect(10, 10, size - 20, size - 20);

      // Corner tactical rivets
      for (const rx of [20, size - 20]) {
        for (const ry of [20, size / 2 - 14, size / 2 + 14, size - 20]) {
          aCtx.fillStyle = '#9aa6b5';
          aCtx.beginPath();
          aCtx.arc(rx, ry, 4, 0, Math.PI * 2);
          aCtx.fill();
          bCtx.fillStyle = '#d4d4d4';
          bCtx.beginPath();
          bCtx.arc(rx, ry, 4, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
      break;
    }

    case 'ripstop': {
      repeat = 5;
      bumpScale = 0.022;
      aCtx.fillStyle = '#cfdae4';
      aCtx.fillRect(0, 0, size, size);
      aCtx.strokeStyle = 'rgba(0,0,0,0.16)';
      aCtx.lineWidth = 1;
      bCtx.strokeStyle = '#5a5a5a';
      bCtx.lineWidth = 1;
      for (let i = 0; i < size; i += 8) {
        aCtx.beginPath();
        aCtx.moveTo(i, 0);
        aCtx.lineTo(i, size);
        aCtx.moveTo(0, i);
        aCtx.lineTo(size, i);
        aCtx.stroke();

        bCtx.beginPath();
        bCtx.moveTo(i, 0);
        bCtx.lineTo(i, size);
        bCtx.moveTo(0, i);
        bCtx.lineTo(size, i);
        bCtx.stroke();
      }
      rCtx.fillStyle = '#c8c8c8';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'brushed_metal': {
      repeat = 3;
      bumpScale = 0.018;
      aCtx.fillStyle = '#e0e6ec';
      aCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#555555';
      rCtx.fillRect(0, 0, size, size);
      for (let i = 0; i < 320; i++) {
        const y = Math.floor(deterministicHash(i, 2) * size);
        const w = 40 + Math.floor(deterministicHash(i, 3) * 180);
        const x = Math.floor(deterministicHash(i, 4) * size);
        const bright = i % 2 === 0;
        aCtx.fillStyle = bright ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.11)';
        aCtx.fillRect(x, y, w, 1);
        bCtx.fillStyle = bright ? '#989898' : '#686868';
        bCtx.fillRect(x, y, w, 1);
        rCtx.fillStyle = bright ? '#3f3f3f' : '#707070';
        rCtx.fillRect(x, y, w, 1);
      }
      break;
    }

    case 'pod_hull': {
      repeat = 1.6;
      bumpScale = 0.04;
      aCtx.fillStyle = '#d4dbe2';
      aCtx.fillRect(0, 0, size, size);
      // Aerospace heat-shield tiles + atmospheric re-entry streaks
      for (let i = 0; i < 24; i++) {
        const x = deterministicHash(i, 5) * size;
        const grad = aCtx.createLinearGradient(x, 0, x, size);
        grad.addColorStop(0, 'rgba(20, 14, 10, 0.22)');
        grad.addColorStop(0.6, 'rgba(30, 22, 16, 0.06)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        aCtx.fillStyle = grad;
        aCtx.fillRect(x, 0, 12 + (i % 14), size);
      }
      // Heavy bolted armor seams
      aCtx.strokeStyle = '#4e5864';
      aCtx.lineWidth = 4;
      aCtx.strokeRect(4, 4, size - 8, size - 8);
      aCtx.beginPath();
      aCtx.moveTo(0, 128);
      aCtx.lineTo(size, 128);
      aCtx.moveTo(128, 0);
      aCtx.lineTo(128, size);
      aCtx.stroke();

      bCtx.strokeStyle = '#1e1e1e';
      bCtx.lineWidth = 5;
      bCtx.strokeRect(4, 4, size - 8, size - 8);
      bCtx.beginPath();
      bCtx.moveTo(0, 128);
      bCtx.lineTo(size, 128);
      bCtx.moveTo(128, 0);
      bCtx.lineTo(128, size);
      bCtx.stroke();

      // Panel bolts
      for (const bx of [16, 112, 144, 240]) {
        for (const by of [16, 112, 144, 240]) {
          aCtx.fillStyle = '#8b97a6';
          aCtx.fillRect(bx - 3, by - 3, 6, 6);
          bCtx.fillStyle = '#d8d8d8';
          bCtx.fillRect(bx - 3, by - 3, 6, 6);
        }
      }
      rCtx.fillStyle = '#787878';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'diamond_steel': {
      repeat = 4;
      bumpScale = 0.036;
      aCtx.fillStyle = '#bfc8d2';
      aCtx.fillRect(0, 0, size, size);
      rCtx.fillStyle = '#6c6c6c';
      rCtx.fillRect(0, 0, size, size);
      // Industrial diamond tread plate
      for (let y = 0; y < size; y += 24) {
        for (let x = 0; x < size; x += 24) {
          aCtx.save();
          aCtx.translate(x + 12, y + 12);
          aCtx.rotate(((x + y) / 24) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
          aCtx.fillStyle = '#e8eff6';
          aCtx.fillRect(-7, -2, 14, 4);
          aCtx.restore();

          bCtx.save();
          bCtx.translate(x + 12, y + 12);
          bCtx.rotate(((x + y) / 24) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
          bCtx.fillStyle = '#e0e0e0';
          bCtx.fillRect(-7, -2, 14, 4);
          bCtx.restore();
        }
      }
      break;
    }

    case 'hazard_yellow': {
      repeat = 1.8;
      bumpScale = 0.025;
      aCtx.fillStyle = '#f2f2f2';
      aCtx.fillRect(0, 0, size, size);
      // Crisp Cyberpunk 2077 diagonal caution stripes
      aCtx.fillStyle = '#2d3138';
      for (let x = -size; x < size * 2; x += 48) {
        aCtx.beginPath();
        aCtx.moveTo(x, size);
        aCtx.lineTo(x + 20, size);
        aCtx.lineTo(x + 20 + size, 0);
        aCtx.lineTo(x + size, 0);
        aCtx.closePath();
        aCtx.fill();
      }
      // Subtle industrial paint scuffing
      for (let i = 0; i < 90; i++) {
        const sx = deterministicHash(i, 7) * size;
        const sy = deterministicHash(i, 8) * size;
        aCtx.fillStyle = 'rgba(20, 24, 30, 0.25)';
        aCtx.fillRect(sx, sy, 3 + (i % 5), 2);
        bCtx.fillStyle = '#555555';
        bCtx.fillRect(sx, sy, 3 + (i % 5), 2);
      }
      rCtx.fillStyle = '#7e7e7e';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'chitin_scale': {
      repeat = 3.5;
      bumpScale = 0.042;
      aCtx.fillStyle = '#aebdc0';
      aCtx.fillRect(0, 0, size, size);
      // Overlapping dark-chitin armored predator scales
      const step = 28;
      for (let row = 0; row < size / step + 2; row++) {
        const offsetX = (row % 2) * (step / 2);
        for (let col = -1; col < size / step + 2; col++) {
          const cx = col * step + offsetX;
          const cy = row * step;
          aCtx.fillStyle = row % 2 === 0 ? '#dce8ea' : '#c6d6d9';
          aCtx.beginPath();
          aCtx.arc(cx, cy, step * 0.56, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.strokeStyle = '#40545a';
          aCtx.lineWidth = 2.5;
          aCtx.stroke();

          bCtx.fillStyle = '#b8b8b8';
          bCtx.beginPath();
          bCtx.arc(cx, cy, step * 0.54, 0, Math.PI * 2);
          bCtx.fill();
          bCtx.strokeStyle = '#262626';
          bCtx.lineWidth = 3;
          bCtx.stroke();
        }
      }
      rCtx.fillStyle = '#5c5c5c';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'alien_hide': {
      repeat = 3;
      bumpScale = 0.035;
      aCtx.fillStyle = '#c8d4d6';
      aCtx.fillRect(0, 0, size, size);
      // Organic mottled fibrous hide + subtle teal bio-pores
      for (let i = 0; i < 65; i++) {
        const x = deterministicHash(i, 10) * size;
        const y = deterministicHash(i, 11) * size;
        const rad = 10 + deterministicHash(i, 12) * 26;
        const grad = aCtx.createRadialGradient(x, y, 2, x, y, rad);
        grad.addColorStop(0, i % 5 === 0 ? 'rgba(60, 185, 165, 0.25)' : 'rgba(20, 30, 34, 0.26)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        aCtx.fillStyle = grad;
        aCtx.beginPath();
        aCtx.arc(x, y, rad, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = i % 2 === 0 ? '#9e9e9e' : '#646464';
        bCtx.beginPath();
        bCtx.arc(x, y, rad * 0.5, 0, Math.PI * 2);
        bCtx.fill();
      }
      rCtx.fillStyle = '#a4a4a4';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'exo_bark': {
      repeat = 2.5;
      bumpScale = 0.06;
      aCtx.fillStyle = '#c8bfb5';
      aCtx.fillRect(0, 0, size, size);
      // Deep vertical bark furrows + subtle alien teal sap seams
      for (let x = 0; x < size; x += 6) {
        const v = deterministicHash(x, 14);
        aCtx.fillStyle = v > 0.55 ? '#e2dad0' : v > 0.2 ? '#8f857b' : '#4a433c';
        aCtx.fillRect(x, 0, 5, size);
        bCtx.fillStyle = v > 0.55 ? '#cfcfcf' : v > 0.2 ? '#787878' : '#242424';
        bCtx.fillRect(x, 0, 5, size);
      }
      // Subtle knotted bark cross-cracks
      for (let i = 0; i < 45; i++) {
        const x = deterministicHash(i, 15) * size;
        const y = deterministicHash(i, 16) * size;
        aCtx.fillStyle = i % 9 === 0 ? 'rgba(0, 225, 195, 0.35)' : 'rgba(20, 16, 12, 0.45)';
        aCtx.fillRect(x, y, 4, 18 + (i % 24));
        bCtx.fillStyle = '#181818';
        bCtx.fillRect(x, y, 4, 18 + (i % 24));
      }
      rCtx.fillStyle = '#d4d4d4';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'exo_foliage': {
      repeat = 3;
      bumpScale = 0.045;
      aCtx.fillStyle = '#b6d8ce';
      aCtx.fillRect(0, 0, size, size);
      // Stylized directional evergreen pine-needle bough clusters
      for (let i = 0; i < 240; i++) {
        const x = deterministicHash(i, 17) * size;
        const y = deterministicHash(i, 18) * size;
        const len = 14 + deterministicHash(i, 19) * 24;
        const ang = (deterministicHash(i, 20) - 0.5) * 1.1 + Math.PI / 2;
        const light = i % 3 === 0;
        aCtx.strokeStyle = light ? '#e2fff4' : i % 3 === 1 ? '#9ec9bc' : '#5e887c';
        aCtx.lineWidth = 3;
        aCtx.beginPath();
        aCtx.moveTo(x, y);
        aCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        aCtx.stroke();

        bCtx.strokeStyle = light ? '#c4c4c4' : '#4a4a4a';
        bCtx.lineWidth = 3;
        bCtx.beginPath();
        bCtx.moveTo(x, y);
        bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        bCtx.stroke();
      }
      rCtx.fillStyle = '#b8b8b8';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'volcanic_basalt': {
      repeat = 2.2;
      bumpScale = 0.065;
      aCtx.fillStyle = '#c4ccd4';
      aCtx.fillRect(0, 0, size, size);
      // Stratified angular volcanic basalt fractures & mineral veins
      for (let i = 0; i < 55; i++) {
        const x = deterministicHash(i, 21) * size;
        const y = deterministicHash(i, 22) * size;
        const w = 22 + deterministicHash(i, 23) * 58;
        const h = 14 + deterministicHash(i, 24) * 34;
        const shade = Math.floor(145 + deterministicHash(i, 25) * 90);
        aCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
        aCtx.fillRect(x, y, w, h);
        bCtx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
        bCtx.fillRect(x, y, w, h);
      }
      // Sharp geological cracks
      aCtx.strokeStyle = '#3a424d';
      aCtx.lineWidth = 2.5;
      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 3.5;
      for (let i = 0; i < 14; i++) {
        const x1 = deterministicHash(i, 26) * size;
        const y1 = deterministicHash(i, 27) * size;
        const x2 = x1 + (deterministicHash(i, 28) - 0.5) * 110;
        const y2 = y1 + (deterministicHash(i, 29) - 0.5) * 110;
        aCtx.beginPath();
        aCtx.moveTo(x1, y1);
        aCtx.lineTo(x2, y2);
        aCtx.stroke();
        bCtx.beginPath();
        bCtx.moveTo(x1, y1);
        bCtx.lineTo(x2, y2);
        bCtx.stroke();
      }
      rCtx.fillStyle = '#c4c4c4';
      rCtx.fillRect(0, 0, size, size);
      break;
    }

    case 'forest_moss': {
      repeat = 3;
      bumpScale = 0.05;
      aCtx.fillStyle = '#a8d6c2';
      aCtx.fillRect(0, 0, size, size);
      for (let i = 0; i < 280; i++) {
        const x = deterministicHash(i, 30) * size;
        const y = deterministicHash(i, 31) * size;
        const r = 3 + deterministicHash(i, 32) * 8;
        const bright = i % 3 === 0;
        aCtx.fillStyle = bright ? '#d8f7e6' : i % 3 === 1 ? '#8ec4ad' : '#588c77';
        aCtx.beginPath();
        aCtx.arc(x, y, r, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = bright ? '#d0d0d0' : '#4c4c4c';
        bCtx.beginPath();
        bCtx.arc(x, y, r, 0, Math.PI * 2);
        bCtx.fill();
      }
      rCtx.fillStyle = '#d8d8d8';
      rCtx.fillRect(0, 0, size, size);
      break;
    }
  }

  return {
    map: toTexture(aCan, repeat, true),
    bumpMap: toTexture(bCan, repeat, false),
    roughnessMap: toTexture(rCan, repeat, false),
    bumpScale,
  };
}

function getTextureSet(key: TextureRecipeKey): PbrTextureSet | null {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const created = buildRecipe(key);
  if (created) textureCache.set(key, created);
  return created;
}

const MATERIAL_RECIPE_MAP: Record<string, TextureRecipeKey> = {
  Mat_RunnerJacket: 'carbon_weave',
  Mat_RunnerArmor: 'armor_plate',
  Mat_RunnerPants: 'ripstop',
  Mat_Gunmetal: 'brushed_metal',
  Mat_Chrome: 'brushed_metal',
  Mat_StalkerChitin: 'chitin_scale',
  Mat_StalkerHide: 'alien_hide',
  Mat_StalkerChrome: 'brushed_metal',
  Mat_PodHull: 'pod_hull',
  Mat_PodSteel: 'diamond_steel',
  Mat_PodYellow: 'hazard_yellow',
  Mat_ExoBark: 'exo_bark',
  Mat_ExoFoliageDeep: 'exo_foliage',
  Mat_ExoFoliageMid: 'exo_foliage',
  Mat_Basalt: 'volcanic_basalt',
  Mat_ForestMoss: 'forest_moss',
  Mat_BeaconSteel: 'pod_hull',
  Mat_BeaconDark: 'diamond_steel',
  Mat_BeaconYellow: 'hazard_yellow',
};

/**
 * Automatically applies stylized Cyberpunk 2077 PBR texture sets (albedo + bump +
 * roughness) to every non-emissive material inside a loaded Blender GLB scene.
 */
export function applyProceduralTexturesToScene(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      // Leave pure glowing emissive lights/blades/eyes vivid and unmuddy
      if (mat.emissive.getHex() !== 0x000000 && mat.emissiveIntensity > 0.5) continue;

      const recipeKey = MATERIAL_RECIPE_MAP[mat.name];
      if (!recipeKey) continue;

      const set = getTextureSet(recipeKey);
      if (!set) continue;

      mat.map = set.map;
      mat.bumpMap = set.bumpMap;
      mat.bumpScale = set.bumpScale;
      if (set.roughnessMap) {
        mat.roughnessMap = set.roughnessMap;
      }
      mat.needsUpdate = true;
    }
  });
}
