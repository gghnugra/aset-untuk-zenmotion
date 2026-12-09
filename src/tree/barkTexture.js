import * as THREE from 'three';

function hash2D(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(x, y, periodX, periodY) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const x0 = ((xi % periodX) + periodX) % periodX;
  const x1 = (x0 + 1) % periodX;
  const y0 = ((yi % periodY) + periodY) % periodY;
  const y1 = (y0 + 1) % periodY;

  const a = hash2D(x0, y0);
  const b = hash2D(x1, y0);
  const c = hash2D(x0, y1);
  const d = hash2D(x1, y1);

  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbmBark(u, v) {
  let value = 0;
  let amp = 0.5;
  let freqX = 14;
  let freqY = 4;

  for (let i = 0; i < 5; i++) {
    value += amp * tileableNoise(u * freqX, v * freqY, freqX, freqY);
    freqX *= 2;
    freqY *= 2;
    amp *= 0.5;
  }
  return value;
}

export function createBarkTextures(size = 512) {
  const heightField = new Float32Array(size * size);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const colorCtx = colorCanvas.getContext('2d');
  const colorImg = colorCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = fbmBark(u, v);
      const ridge = Math.abs(n1 - 0.5) * 2.0;
      const fissure = Math.pow(1.0 - ridge, 1.8);
      const fine = tileableNoise(u * 48, v * 20, 48, 20);
      const h = Math.min(1, Math.max(0, fissure * 0.78 + fine * 0.22));

      const idx = y * size + x;
      heightField[idx] = h;

      // Deep umber-grey bark ridges with darker crevices & subtle moss tint
      const moss = Math.max(0, tileableNoise(u * 6, v * 6, 6, 6) - 0.62) * 2.2;
      const r = Math.round(42 + h * 58 - moss * 10);
      const g = Math.round(34 + h * 48 + moss * 18);
      const b = Math.round(28 + h * 36 - moss * 8);

      const p = idx * 4;
      colorImg.data[p] = Math.max(0, Math.min(255, r));
      colorImg.data[p + 1] = Math.max(0, Math.min(255, g));
      colorImg.data[p + 2] = Math.max(0, Math.min(255, b));
      colorImg.data[p + 3] = 255;

      const roughVal = Math.round(215 - h * 45);
      roughImg.data[p] = roughVal;
      roughImg.data[p + 1] = roughVal;
      roughImg.data[p + 2] = roughVal;
      roughImg.data[p + 3] = 255;
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  // Normal map from height field
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const normalCtx = normalCanvas.getContext('2d');
  const normalImg = normalCtx.createImageData(size, size);
  const strength = 3.2;

  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;

      const dX = (heightField[y * size + xNext] - heightField[y * size + xPrev]) * strength;
      const dY = (heightField[yNext * size + x] - heightField[yPrev * size + x]) * strength;

      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const p = (y * size + x) * 4;
      normalImg.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;
    }
  }
  normalCtx.putImageData(normalImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 4);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 4);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 4);

  return { map, normalMap, roughnessMap };
}
