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

/**
 * Generates a timeless stylized exoplanet forest floor texture: dark wet volcanic
 * loam, moss clusters, subtle basalt pebbles, and bioluminescent mycelium veins.
 */
export function createForestGroundTexture(): THREE.CanvasTexture | null {
  const pair = createCanvas(512);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  // Deep damp obsidian-moss soil base
  ctx.fillStyle = '#0e1616';
  ctx.fillRect(0, 0, 512, 512);

  // Layered organic moss & wet earth patches (deterministic pseudo-random)
  for (let i = 0; i < 42; i++) {
    const x = (i * 137 + 41) % 512;
    const y = (i * 223 + 73) % 512;
    const r = 28 + ((i * 29) % 58);
    const isMoss = i % 3 !== 0;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    grad.addColorStop(0, isMoss ? 'rgba(18, 46, 38, 0.42)' : 'rgba(26, 22, 20, 0.38)');
    grad.addColorStop(1, 'rgba(14, 22, 22, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark pebble & pine-needle texture
  for (let i = 0; i < 950; i++) {
    const x = (i * 89 + 17) % 512;
    const y = (i * 173 + 53) % 512;
    const size = 1 + (i % 3);
    ctx.fillStyle =
      i % 7 === 0
        ? 'rgba(0, 220, 180, 0.055)'
        : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.025)'
          : 'rgba(0, 0, 0, 0.16)';
    ctx.fillRect(x, y, size, size);
  }

  // Fine bioluminescent forest root veins
  ctx.strokeStyle = 'rgba(0, 215, 175, 0.055)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const sx = (i * 93 + 20) % 512;
    const sy = (i * 131 + 40) % 512;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 65, sy + 28, sx + 125, sy - 18);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 14);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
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
