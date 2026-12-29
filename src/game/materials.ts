import * as THREE from 'three';

/**
 * Generates crisp, timeless procedural canvas textures for stylized cyberpunk
 * architecture (clean chamfered panels, satin-matte carbon slate, crisp
 * holographic pad decals) that stay sharp at any resolution and avoid muddy
 * photo-noise that dates quickly.
 */
function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return [canvas, ctx];
}

export function createArenaFloorTexture(): THREE.CanvasTexture | null {
  const pair = createCanvas(512);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  // Base deep obsidian-slate tile
  ctx.fillStyle = '#121821';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle alternating satin-matte composite panels (2x2 large industrial slabs)
  const slabs = [
    { x: 0, y: 0, color: '#141b26' },
    { x: 256, y: 0, color: '#111720' },
    { x: 0, y: 256, color: '#111720' },
    { x: 256, y: 256, color: '#141b26' },
  ];
  for (const s of slabs) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x + 4, s.y + 4, 248, 248);

    // Inner chamfer bevel highlight
    ctx.strokeStyle = 'rgba(130, 175, 215, 0.07)';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x + 10, s.y + 10, 236, 236);

    // Corner bolt/fastener ticks
    ctx.fillStyle = 'rgba(160, 200, 235, 0.14)';
    ctx.fillRect(s.x + 18, s.y + 18, 5, 5);
    ctx.fillRect(s.x + 233, s.y + 18, 5, 5);
    ctx.fillRect(s.x + 18, s.y + 233, 5, 5);
    ctx.fillRect(s.x + 233, s.y + 233, 5, 5);
  }

  // Deep crisp panel seams
  ctx.strokeStyle = '#070a0f';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, 512, 512);
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  // Hairline recessed conduit trace
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  // Micro architectural grain (very subtle, deterministic)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  for (let i = 0; i < 650; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    ctx.fillRect(x, y, 2, 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(9, 9);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createWallPanelTexture(): THREE.CanvasTexture | null {
  const pair = createCanvas(512);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  // Brutalist anodized steel/composite base
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal architectural armor plates
  ctx.fillStyle = '#19212e';
  ctx.fillRect(14, 18, 484, 175);
  ctx.fillRect(14, 212, 484, 190);

  // Lower caution trim band (Cyberpunk 2077 / Shadowrun industrial aesthetic)
  ctx.fillStyle = '#0c1016';
  ctx.fillRect(0, 424, 512, 88);

  // Subtle angled caution chevrons along lower curb
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 456, 512, 22);
  ctx.clip();
  ctx.fillStyle = 'rgba(252, 238, 10, 0.24)';
  for (let x = -64; x < 576; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 478);
    ctx.lineTo(x + 22, 456);
    ctx.lineTo(x + 42, 456);
    ctx.lineTo(x + 20, 478);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sharp panel grooves & highlights
  ctx.strokeStyle = '#070a0f';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 18, 484, 175);
  ctx.strokeRect(14, 212, 484, 190);

  ctx.strokeStyle = 'rgba(170, 210, 240, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 20);
  ctx.lineTo(496, 20);
  ctx.moveTo(16, 214);
  ctx.lineTo(496, 214);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.repeat.set(6, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createPadDecalTexture(accentHex: string, label: string): THREE.CanvasTexture | null {
  const pair = createCanvas(512);
  if (!pair) return null;
  const [canvas, ctx] = pair;

  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Soft radial glow core
  const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 236);
  grad.addColorStop(0, `${accentHex}38`);
  grad.addColorStop(0.6, `${accentHex}14`);
  grad.addColorStop(1, `${accentHex}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 236, 0, Math.PI * 2);
  ctx.fill();

  // Outer tactical segmented ring
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    const start = i * (Math.PI / 2) + 0.16;
    const end = (i + 1) * (Math.PI / 2) - 0.16;
    ctx.beginPath();
    ctx.arc(cx, cy, 210, start, end);
    ctx.stroke();
  }

  // Inner thin ring + calibration ticks
  ctx.strokeStyle = `${accentHex}aa`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const inner = i % 6 === 0 ? 142 : 154;
    const outer = 168;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
    ctx.stroke();
  }

  // Center directional chevron
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy + 16);
  ctx.lineTo(cx, cy - 18);
  ctx.lineTo(cx + 26, cy + 16);
  ctx.stroke();

  // Crisp stencil label
  ctx.fillStyle = accentHex;
  ctx.font = '700 26px "JetBrains Mono", "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 92);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
