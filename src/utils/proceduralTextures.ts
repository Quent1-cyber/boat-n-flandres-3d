import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function disposePBRSet(set: PBRTextureSet | null | undefined): void {
  if (!set) return;
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function generateNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number
): THREE.CanvasTexture {
  const width = heightCanvas.width;
  const height = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d');

  if (!srcCtx || !outCtx) {
    const fallback = new THREE.CanvasTexture(outCanvas);
    fallback.wrapS = THREE.RepeatWrapping;
    fallback.wrapT = THREE.RepeatWrapping;
    return fallback;
  }

  const src = srcCtx.getImageData(0, 0, width, height).data;
  const out = outCtx.createImageData(width, height);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return src[(wy * width + wx) * 4] / 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dX;
      const ny = -dY;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const idx = (y * width + x) * 4;
      dst[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Light natural horizontal wood cladding matching Boat'n Flandres photos.
 * Uses fine shaded chamfers (never thick black lines) and matte natural roughness (0.80-0.88).
 */
export function createWoodCladdingPBR(tileSize = 512): PBRTextureSet {
  const rand = seededRandom(4207);
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = heightCanvas.width = roughCanvas.width = tileSize;
  colorCanvas.height = heightCanvas.height = roughCanvas.height = tileSize;

  const cCtx = colorCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const plankCount = 8;
  const plankH = tileSize / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const y0 = i * plankH;
    const toneShift = (rand() - 0.5) * 18;
    const baseR = Math.round(212 + toneShift);
    const baseG = Math.round(189 + toneShift * 0.85);
    const baseB = Math.round(158 + toneShift * 0.7);

    cCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
    cCtx.fillRect(0, y0, tileSize, plankH);

    hCtx.fillStyle = 'rgb(196,196,196)';
    hCtx.fillRect(0, y0, tileSize, plankH);

    const roughVal = Math.round(206 + (rand() - 0.5) * 16); // ~0.81 +/- 0.03
    rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.fillRect(0, y0, tileSize, plankH);

    // Subtle wood grain fibers
    for (let g = 0; g < 26; g++) {
      const gy = y0 + 2 + rand() * (plankH - 4);
      const alpha = 0.03 + rand() * 0.055;
      const dark = rand() > 0.38;
      cCtx.strokeStyle = dark
        ? `rgba(128,96,64,${alpha.toFixed(3)})`
        : `rgba(242,228,205,${(alpha * 0.8).toFixed(3)})`;
      cCtx.lineWidth = 0.7 + rand() * 1.4;
      cCtx.beginPath();
      cCtx.moveTo(0, gy);
      const wave = (rand() - 0.5) * 3.5;
      cCtx.bezierCurveTo(
        tileSize * 0.33,
        gy + wave,
        tileSize * 0.66,
        gy - wave,
        tileSize,
        gy
      );
      cCtx.stroke();

      hCtx.strokeStyle = dark ? 'rgba(150,150,150,0.18)' : 'rgba(220,220,220,0.16)';
      hCtx.lineWidth = 1;
      hCtx.beginPath();
      hCtx.moveTo(0, gy);
      hCtx.lineTo(tileSize, gy);
      hCtx.stroke();
    }

    // Fine shaded bevel chamfer at plank seam (soft shadow + subtle top highlight)
    const bevelGrad = cCtx.createLinearGradient(0, y0, 0, y0 + 5);
    bevelGrad.addColorStop(0, 'rgba(116,92,66,0.34)');
    bevelGrad.addColorStop(0.45, 'rgba(145,118,88,0.12)');
    bevelGrad.addColorStop(1, 'rgba(255,248,236,0.10)');
    cCtx.fillStyle = bevelGrad;
    cCtx.fillRect(0, y0, tileSize, 5);

    const hGrad = hCtx.createLinearGradient(0, y0, 0, y0 + 5);
    hGrad.addColorStop(0, 'rgb(112,112,112)');
    hGrad.addColorStop(0.5, 'rgb(168,168,168)');
    hGrad.addColorStop(1, 'rgb(200,200,200)');
    hCtx.fillStyle = hGrad;
    hCtx.fillRect(0, y0, tileSize, 5);

    rCtx.fillStyle = 'rgb(228,228,228)';
    rCtx.fillRect(0, y0, tileSize, 3);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = generateNormalMapFromHeight(heightCanvas, 1.8);
  return { map, normalMap, roughnessMap };
}

/**
 * Weathered maritime grey-brown wooden deck planks for bow terrace, stern deck & pontoon.
 */
export function createDeckPlanksPBR(tileSize = 512): PBRTextureSet {
  const rand = seededRandom(8123);
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = heightCanvas.width = roughCanvas.width = tileSize;
  colorCanvas.height = heightCanvas.height = roughCanvas.height = tileSize;

  const cCtx = colorCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const plankCount = 10;
  const plankW = tileSize / plankCount;

  for (let i = 0; i < plankCount; i++) {
    const x0 = i * plankW;
    const shift = (rand() - 0.5) * 20;
    const r = Math.round(145 + shift);
    const g = Math.round(138 + shift * 0.92);
    const b = Math.round(128 + shift * 0.85);

    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(x0, 0, plankW, tileSize);

    hCtx.fillStyle = 'rgb(198,198,198)';
    hCtx.fillRect(x0, 0, plankW, tileSize);

    const rv = Math.round(216 + (rand() - 0.5) * 18);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x0, 0, plankW, tileSize);

    // Subtle anti-slip deck grooves + wood streaks
    for (let s = 0; s < 16; s++) {
      const gx = x0 + 3 + rand() * (plankW - 6);
      cCtx.strokeStyle = `rgba(92,84,74,${(0.05 + rand() * 0.06).toFixed(3)})`;
      cCtx.lineWidth = 1;
      cCtx.beginPath();
      cCtx.moveTo(gx, 0);
      cCtx.lineTo(gx, tileSize);
      cCtx.stroke();
    }

    // Fine seam between planks
    cCtx.fillStyle = 'rgba(62,58,54,0.48)';
    cCtx.fillRect(x0, 0, 2.5, tileSize);
    hCtx.fillStyle = 'rgb(88,88,88)';
    hCtx.fillRect(x0, 0, 2.5, tileSize);
    rCtx.fillStyle = 'rgb(236,236,236)';
    rCtx.fillRect(x0, 0, 2.5, tileSize);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = generateNormalMapFromHeight(heightCanvas, 2.1);
  return { map, normalMap, roughnessMap };
}

/**
 * Artificial green turf for the rooftop terrace (and snow-dusted variant in snow mode).
 */
export function createTurfPBR(isSnow: boolean, tileSize = 256): PBRTextureSet {
  const rand = seededRandom(isSnow ? 9921 : 3317);
  const colorCanvas = document.createElement('canvas');
  const heightCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = heightCanvas.width = roughCanvas.width = tileSize;
  colorCanvas.height = heightCanvas.height = roughCanvas.height = tileSize;

  const cCtx = colorCanvas.getContext('2d')!;
  const hCtx = heightCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = isSnow ? '#d7e2ec' : '#538236';
  cCtx.fillRect(0, 0, tileSize, tileSize);
  hCtx.fillStyle = 'rgb(140,140,140)';
  hCtx.fillRect(0, 0, tileSize, tileSize);
  rCtx.fillStyle = isSnow ? 'rgb(230,230,230)' : 'rgb(224,224,224)';
  rCtx.fillRect(0, 0, tileSize, tileSize);

  // Subtle turf stripe seams like real artificial turf rolls
  if (!isSnow) {
    cCtx.fillStyle = 'rgba(255,255,255,0.035)';
    cCtx.fillRect(0, 0, tileSize * 0.5, tileSize);
  }

  for (let i = 0; i < 4200; i++) {
    const x = rand() * tileSize;
    const y = rand() * tileSize;
    const sz = 1 + rand() * 2.1;
    if (isSnow) {
      const snowBit = rand() > 0.2;
      cCtx.fillStyle = snowBit
        ? `rgba(244,249,255,${(0.35 + rand() * 0.45).toFixed(2)})`
        : `rgba(110,145,92,${(0.18 + rand() * 0.2).toFixed(2)})`;
    } else {
      const g = Math.round(115 + rand() * 48);
      const r = Math.round(68 + rand() * 34);
      const b = Math.round(40 + rand() * 22);
      cCtx.fillStyle = `rgb(${r},${g},${b})`;
    }
    cCtx.fillRect(x, y, sz, sz * 1.4);

    const hv = Math.round(115 + rand() * 90);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, sz, sz);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 5);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 5);

  const normalMap = generateNormalMapFromHeight(heightCanvas, 1.4);
  normalMap.repeat.set(3, 5);

  return { map, normalMap, roughnessMap };
}

/**
 * Clones a base PBR set and scales UV repeats proportionally to real panel size in meters,
 * guaranteeing uniform wood plank density on every pierced wall panel.
 */
export function clonePBRForPanel(
  base: PBRTextureSet,
  widthM: number,
  heightM: number,
  tileWidthM = 1.6,
  tileHeightM = 1.2
): PBRTextureSet {
  const rx = Math.max(0.05, widthM / tileWidthM);
  const ry = Math.max(0.05, heightM / tileHeightM);

  const map = base.map.clone();
  map.repeat.set(rx, ry);
  map.needsUpdate = true;

  const normalMap = base.normalMap.clone();
  normalMap.repeat.set(rx, ry);
  normalMap.needsUpdate = true;

  const roughnessMap = base.roughnessMap.clone();
  roughnessMap.repeat.set(rx, ry);
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
}

/**
 * Seamless multi-frequency ripple normal map for calm marina canal water.
 */
export function createWaterNormalMap(size = 256): THREE.CanvasTexture {
  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const ctx = heightCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Elongated gentle canal ripples (organic multi-angle harmonics, no dot grid)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const h =
        Math.sin(u * 1 + v * 3 + Math.sin(u * 2) * 0.4) * 0.28 +
        Math.cos(u * 2 - v * 5 + Math.cos(v * 2) * 0.35) * 0.2 +
        Math.sin(u * 3 + v * 7) * 0.14 +
        Math.cos(-u * 1 + v * 9) * 0.1 +
        Math.sin(u * 4 - v * 2) * 0.08;
      const val = Math.round((h * 0.5 + 0.5) * 255);
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const normal = generateNormalMapFromHeight(heightCanvas, 0.95);
  normal.repeat.set(7, 7);
  return normal;
}

/**
 * Subtle printed rooftop windbreak banner ("BOAT'N FLANDRES") seen on the port railing.
 */
export function createRooftopBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#2a3748');
  grad.addColorStop(0.5, '#3b4c63');
  grad.addColorStop(1, '#263343');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
  ctx.font = '600 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText("BOAT'N FLANDRES", 256, 54);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
  ctx.font = '500 13px -apple-system, sans-serif';
  ctx.fillText('HOUSEBOAT  •  EXPÉRIENCE', 256, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial sprite texture for snowflakes (THREE.Points).
 */
export function createSoftSnowSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(240,248,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
