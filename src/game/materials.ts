import * as THREE from 'three';

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

export interface ForestGroundMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates paired stylized exoplanet forest floor maps (Albedo + Bump + Wet-Moss Roughness):
 * dark wet volcanic loam, moss cushions, basalt pebbles, and subtle damp twilight sheen.
 */
export function createForestGroundMaps(): ForestGroundMaps | null {
  const albedoPair = createCanvas(512);
  const bumpPair = createCanvas(512);
  const roughPair = createCanvas(512);
  if (!albedoPair || !bumpPair || !roughPair) return null;

  const [canvas, ctx] = albedoPair;
  const [bCan, bCtx] = bumpPair;
  const [rCan, rCtx] = roughPair;

  // Deep damp obsidian-moss soil base
  ctx.fillStyle = '#0e1616';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, 512, 512);
  rCtx.fillStyle = '#c2c2c2';
  rCtx.fillRect(0, 0, 512, 512);

  // Layered organic moss, wet puddles, & rich earth patches
  for (let i = 0; i < 48; i++) {
    const x = (i * 137 + 41) % 512;
    const y = (i * 223 + 73) % 512;
    const r = 28 + ((i * 29) % 58);
    const kind = i % 4;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    if (kind === 0) {
      // Wet dark basalt puddle (glossier in roughness map!)
      grad.addColorStop(0, 'rgba(8, 16, 20, 0.52)');
      grad.addColorStop(1, 'rgba(14, 22, 22, 0)');
      rCtx.fillStyle = 'rgba(55, 55, 55, 0.65)';
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      rCtx.fill();
    } else if (kind === 1 || kind === 2) {
      // Lush dark exoplanet moss cushion (higher bump)
      grad.addColorStop(0, 'rgba(18, 52, 42, 0.52)');
      grad.addColorStop(1, 'rgba(14, 22, 22, 0)');
      bCtx.fillStyle = 'rgba(175, 175, 175, 0.35)';
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.65, 0, Math.PI * 2);
      bCtx.fill();
    } else {
      grad.addColorStop(0, 'rgba(30, 24, 21, 0.44)');
      grad.addColorStop(1, 'rgba(14, 22, 22, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Basalt gravel pebbles & pine needles (with matching bump micro-relief)
  for (let i = 0; i < 1100; i++) {
    const x = (i * 89 + 17) % 512;
    const y = (i * 173 + 53) % 512;
    const size = 1 + (i % 3);
    ctx.fillStyle =
      i % 8 === 0
        ? 'rgba(0, 225, 185, 0.065)'
        : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.035)'
          : 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x, y, size, size);

    bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#4a4a4a';
    bCtx.fillRect(x, y, size, size);
  }

  // Fine bioluminescent forest mycelium veins
  ctx.strokeStyle = 'rgba(0, 225, 185, 0.08)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 8; i++) {
    const sx = (i * 93 + 20) % 512;
    const sy = (i * 131 + 40) % 512;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 65, sy + 28, sx + 125, sy - 18);
    ctx.stroke();
  }

  const wrap = (c: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(14, 14);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };

  return {
    map: wrap(canvas, true),
    bumpMap: wrap(bCan, false),
    roughnessMap: wrap(rCan, false),
  };
}

export function createForestGroundTexture(): THREE.CanvasTexture | null {
  return createForestGroundMaps()?.map ?? null;
}

/**
 * Charred thruster impact scorch & landing ring beneath the Orbital Drop Pod.
 */
export function createImpactCraterTexture(): THREE.CanvasTexture | null {
  const pair = createCanvas(512);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Charred carbon blast scorch
  const scorch = ctx.createRadialGradient(cx, cy, 24, cx, cy, 240);
  scorch.addColorStop(0, 'rgba(6, 7, 9, 0.94)');
  scorch.addColorStop(0.55, 'rgba(14, 12, 10, 0.72)');
  scorch.addColorStop(0.82, 'rgba(30, 18, 10, 0.25)');
  scorch.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = scorch;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.fill();

  // Warm residual thruster heat ember ring
  const ember = ctx.createRadialGradient(cx, cy, 62, cx, cy, 138);
  ember.addColorStop(0, 'rgba(255, 110, 20, 0)');
  ember.addColorStop(0.5, 'rgba(255, 120, 24, 0.22)');
  ember.addColorStop(1, 'rgba(255, 110, 20, 0)');
  ctx.fillStyle = ember;
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.fill();

  // Subtle holographic power-dock perimeter ring around the pod
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.42)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Subtle packed forest trail decal guiding the player north from the Drop Pod.
 */
export function createTrailPatchTexture(): THREE.CanvasTexture | null {
  const pair = createCanvas(256);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
  grad.addColorStop(0, 'rgba(46, 40, 34, 0.56)');
  grad.addColorStop(0.6, 'rgba(34, 30, 26, 0.32)');
  grad.addColorStop(1, 'rgba(20, 24, 22, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
