import * as THREE from 'three';

function drawLeaflet(ctx, x, y, angle, length, width, hueShift, lightness) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, 0, -length);
  grad.addColorStop(0, `hsl(${98 + hueShift}, 58%, ${lightness - 8}%)`);
  grad.addColorStop(0.55, `hsl(${95 + hueShift}, 65%, ${lightness}%)`);
  grad.addColorStop(1, `hsl(${86 + hueShift}, 72%, ${lightness + 9}%)`);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width * 0.9, -length * 0.25, width * 0.72, -length * 0.78, 0, -length);
  ctx.bezierCurveTo(-width * 0.72, -length * 0.78, -width * 0.9, -length * 0.25, 0, 0);
  ctx.closePath();
  ctx.fill();

  // Subtle central vein
  ctx.strokeStyle = `hsla(${84 + hueShift}, 65%, ${Math.min(72, lightness + 14)}%, 0.45)`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -length * 0.85);
  ctx.stroke();

  ctx.restore();
}

export function createLeafClusterTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // Deterministic pseudo-random for consistent crisp foliage
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cx = size * 0.5;
  const cy = size * 0.54;

  // Draw small woody twig stems inside the cluster
  ctx.strokeStyle = 'rgba(72, 56, 34, 0.9)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const ang = -Math.PI * 0.5 + (i - 2) * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.14);
    ctx.lineTo(cx + Math.cos(ang) * size * 0.24, cy + Math.sin(ang) * size * 0.22);
    ctx.stroke();
  }

  // Back layer: darker interior leaves for depth
  for (let i = 0; i < 34; i++) {
    const r = (0.05 + rand() * 0.25) * size;
    const theta = rand() * Math.PI * 2;
    const lx = cx + Math.cos(theta) * r;
    const ly = cy + Math.sin(theta) * r * 0.85;
    const angle = theta + Math.PI * 0.5 + (rand() - 0.5) * 0.7;
    const len = size * (0.095 + rand() * 0.075);
    const wid = len * (0.34 + rand() * 0.12);
    drawLeaflet(ctx, lx, ly, angle, len, wid, (rand() - 0.5) * 14, 23 + rand() * 10);
  }

  // Mid & outer layer: vibrant sunlit leaflets
  for (let i = 0; i < 52; i++) {
    const r = (0.07 + rand() * 0.28) * size;
    const theta = rand() * Math.PI * 2;
    const lx = cx + Math.cos(theta) * r;
    const ly = cy + Math.sin(theta) * r * 0.82;
    const angle = theta + Math.PI * 0.5 + (rand() - 0.5) * 0.85;
    const len = size * (0.09 + rand() * 0.08);
    const wid = len * (0.32 + rand() * 0.12);
    drawLeaflet(ctx, lx, ly, angle, len, wid, (rand() - 0.5) * 16, 33 + rand() * 14);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
