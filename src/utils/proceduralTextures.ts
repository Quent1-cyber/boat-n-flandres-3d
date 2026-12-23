import * as THREE from 'three';
import type { Ambiance } from '../types/scene';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function disposePBRSet(set: PBRTextureSet | null | undefined): void {
  if (!set) return;
  set.map.dispose();
  set.normalMap.dispose();
  set.bumpMap.dispose();
  set.roughnessMap.dispose();
}

/** Deterministic PRNG (Mulberry32) */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seamless smooth 2D periodic Perlin/value noise (zero allocations per lookup) */
function createPeriodicNoise(gridSize: number, seed: number): (u: number, v: number) => number {
  const rng = createRng(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rng();
  }

  return (u: number, v: number) => {
    const ux = u - Math.floor(u);
    const vy = v - Math.floor(v);
    const x = ux * gridSize;
    const y = vy * gridSize;
    const x0 = x | 0;
    const y0 = y | 0;
    const x1 = x0 + 1 < gridSize ? x0 + 1 : 0;
    const y1 = y0 + 1 < gridSize ? y0 + 1 : 0;
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

    const row0 = y0 * gridSize;
    const row1 = y1 * gridSize;
    const n00 = grid[row0 + x0];
    const n10 = grid[row0 + x1];
    const n01 = grid[row1 + x0];
    const n11 = grid[row1 + x1];

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };
}

/** Seamless tangent-space Sobel normalMap generator */
function heightCanvasToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = w;
  nCanvas.height = h;
  const nCtx = nCanvas.getContext('2d')!;
  const dst = nCtx.createImageData(w, h);
  const out = dst.data;

  const inv255 = 1 / 255;
  const wm1 = w - 1;
  const hm1 = h - 1;
  const isPow2 = (w & wm1) === 0 && (h & hm1) === 0;

  for (let y = 0; y < h; y++) {
    const ym = isPow2 ? (y - 1) & hm1 : y === 0 ? hm1 : y - 1;
    const yp = isPow2 ? (y + 1) & hm1 : y === hm1 ? 0 : y + 1;
    const rowM = ym * w;
    const row0 = y * w;
    const rowP = yp * w;

    for (let x = 0; x < w; x++) {
      const xm = isPow2 ? (x - 1) & wm1 : x === 0 ? wm1 : x - 1;
      const xp = isPow2 ? (x + 1) & wm1 : x === wm1 ? 0 : x + 1;

      const tl = src[(rowM + xm) << 2] * inv255;
      const t = src[(rowM + x) << 2] * inv255;
      const tr = src[(rowM + xp) << 2] * inv255;
      const l = src[(row0 + xm) << 2] * inv255;
      const r = src[(row0 + xp) << 2] * inv255;
      const bl = src[(rowP + xm) << 2] * inv255;
      const b = src[(rowP + x) << 2] * inv255;
      const br = src[(rowP + xp) << 2] * inv255;

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1.0);

      const idx = (row0 + x) << 2;
      out[idx] = ((-dx * invLen * 0.5 + 0.5) * 255) | 0;
      out[idx + 1] = ((-dy * invLen * 0.5 + 0.5) * 255) | 0;
      out[idx + 2] = ((invLen * 0.5 + 0.5) * 255) | 0;
      out[idx + 3] = 255;
    }
  }

  nCtx.putImageData(dst, 0, 0);
  return nCanvas;
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  clampY = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildPBRSet(
  colorCanvas: HTMLCanvasElement,
  heightCanvas: HTMLCanvasElement,
  roughCanvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  normalStrength = 2.2
): PBRTextureSet {
  const normalCanvas = heightCanvasToNormalCanvas(heightCanvas, normalStrength);
  return {
    map: makeCanvasTexture(colorCanvas, repeatX, repeatY, true),
    normalMap: makeCanvasTexture(normalCanvas, repeatX, repeatY, false),
    bumpMap: makeCanvasTexture(heightCanvas, repeatX, repeatY, false),
    roughnessMap: makeCanvasTexture(roughCanvas, repeatX, repeatY, false),
  };
}

/**
 * Clones a base PBR set and scales UV repeats proportionally to real panel size in meters,
 * guaranteeing uniform wood plank density across every pierced wall panel.
 */
export function clonePBRForPanel(
  base: PBRTextureSet,
  widthM: number,
  heightM: number,
  tileWidthM = 2.1,
  tileHeightM = 1.28
): PBRTextureSet {
  const rx = Math.max(0.05, widthM / tileWidthM);
  const ry = Math.max(0.05, heightM / tileHeightM);

  const cloneTex = (src: THREE.CanvasTexture) => {
    const t = src.clone();
    t.repeat.set(rx, ry);
    t.needsUpdate = true;
    return t;
  };

  return {
    map: cloneTex(base.map),
    normalMap: cloneTex(base.normalMap),
    bumpMap: cloneTex(base.bumpMap),
    roughnessMap: cloneTex(base.roughnessMap),
  };
}

/**
 * 1. Pale natural horizontal wood cladding PBR (Boat'n Flandres spruce/cedar planks).
 */
export function createWoodCladdingPBR(size = 1024): PBRTextureSet {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const nLow = createPeriodicNoise(8, 461);
  const nMid = createPeriodicNoise(26, 462);
  const nFine = createPeriodicNoise(64, 464);
  const rng = createRng(463);

  const plankCount = 7;
  const plankH = size / plankCount;

  const palette = [
    [216, 193, 162],
    [206, 182, 150],
    [222, 200, 170],
    [196, 175, 146],
    [212, 188, 158],
    [202, 181, 154],
    [218, 195, 164],
  ];

  const plankStyles = Array.from({ length: plankCount }, () => {
    const base = palette[Math.floor(rng() * palette.length)];
    const tint = (rng() - 0.5) * 16;
    return {
      r: base[0] + tint,
      g: base[1] + tint * 0.92,
      b: base[2] + tint * 0.85,
      phase: rng() * 14,
      freq: 6.5 + rng() * 5.5,
      roughBase: 202 + rng() * 22,
      darkStreak: rng() < 0.38 ? 0.095 : 0.03,
      grainContrast: 0.14 + rng() * 0.075,
      buttX: 0.12 + rng() * 0.76,
    };
  });

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const pIdx = Math.min(plankCount - 1, Math.floor(y / plankH));
    const localY = (y - pIdx * plankH) / plankH;
    const ps = plankStyles[pIdx];

    const distEdge = Math.min(localY, 1 - localY);
    const grooveDepth =
      distEdge < 0.014
        ? 0.56 + (distEdge / 0.014) * 0.22
        : distEdge < 0.048
          ? 0.78 + ((distEdge - 0.014) / 0.034) * 0.22
          : 1.0;
    const topLipHighlight = localY > 0.022 && localY < 0.058 ? 1.035 : 1.0;
    const bevelH =
      distEdge < 0.014
        ? 46 + (distEdge / 0.014) * 58
        : distEdge < 0.048
          ? 104 + ((distEdge - 0.014) / 0.034) * 62
          : 166;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp =
        nLow(u * 0.45, v * 1.7 + ps.phase) * 0.62 +
        nMid(u * 0.95, v * 3.6) * 0.26 +
        nFine(u * 2.0, v * 7.5) * 0.12;
      const ring = Math.sin((localY * ps.freq + warp * 7.0) * Math.PI) * 0.5 + 0.5;
      const fiber = nFine(u * 3.2, v * 26) * 0.14 + nMid(u * 1.5, v * 11) * 0.24;
      const grain = Math.pow(ring, 1.55) * 0.62 + fiber;

      const buttDist = Math.abs(u - ps.buttX);
      const buttShade = buttDist < 0.002 ? 0.65 : buttDist < 0.005 ? 0.88 : 1.0;

      const streak = Math.max(0, nLow(u * 1.4 + ps.phase, v * 4.5) - 0.58) * ps.darkStreak * 2.0;
      const shade =
        (0.89 + (grain - 0.5) * ps.grainContrast * 2.0 - streak) *
        grooveDepth *
        topLipHighlight *
        buttShade;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, ps.r * shade));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, ps.g * shade));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, ps.b * shade));
      cImg.data[idx + 3] = 255;

      const hVal = Math.min(255, Math.max(0, Math.floor(bevelH + (grain - 0.5) * 70)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
      bImg.data[idx + 3] = 255;

      const rVal =
        distEdge < 0.016 ? 236 : Math.min(244, Math.floor(ps.roughBase + (1 - grain) * 20));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const scaleK = size / 1024;
  for (let p = 0; p < plankCount; p++) {
    const py = p * plankH;
    const knotCount = 1 + Math.floor(rng() * 3);
    for (let k = 0; k < knotCount; k++) {
      const kx = (60 + rng() * 900) * scaleK;
      const ky = py + 0.22 * plankH + rng() * (plankH * 0.56);
      const krx = (9 + rng() * 14) * scaleK;
      const kry = (3.5 + rng() * 5.0) * scaleK;

      const kGrad = cCtx.createRadialGradient(kx, ky, 1, kx, ky, krx);
      kGrad.addColorStop(0, 'rgba(98, 72, 46, 0.52)');
      kGrad.addColorStop(0.45, 'rgba(138, 106, 74, 0.24)');
      kGrad.addColorStop(1, 'rgba(138, 106, 74, 0)');

      cCtx.save();
      cCtx.translate(kx, ky);
      cCtx.scale(1, kry / krx);
      cCtx.fillStyle = kGrad;
      cCtx.beginPath();
      cCtx.arc(0, 0, krx, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();

      bCtx.fillStyle = 'rgba(84, 84, 84, 0.34)';
      bCtx.beginPath();
      bCtx.ellipse(kx, ky, krx * 0.72, kry, 0, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  return buildPBRSet(colorCanvas, bumpCanvas, roughCanvas, 1.0, 1.0, 2.3);
}

/**
 * 1b. Warm oak interior parquet planks visible behind panoramic glass bays.
 */
export function createInteriorParquetPBR(size = 512): PBRTextureSet {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const nLow = createPeriodicNoise(8, 511);
  const nMid = createPeriodicNoise(22, 512);
  const rng = createRng(513);

  const plankCount = 8;
  const plankW = size / plankCount;
  const palette = [
    [194, 152, 104],
    [182, 140, 96],
    [202, 160, 112],
    [176, 136, 92],
  ];

  const styles = Array.from({ length: plankCount }, () => {
    const base = palette[Math.floor(rng() * palette.length)];
    return {
      r: base[0],
      g: base[1],
      b: base[2],
      phase: rng() * 10,
      seamY: 0.15 + rng() * 0.7,
    };
  });

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pIdx = Math.min(plankCount - 1, Math.floor(x / plankW));
      const lx = (x - pIdx * plankW) / plankW;
      const st = styles[pIdx];
      const seam = Math.min(lx, 1 - lx) < 0.015 || Math.abs(v - st.seamY) < 0.004;
      const g = nLow(u * 2 + st.phase, v * 0.6) * 0.55 + nMid(u * 8, v * 2.5) * 0.45;
      const shade = seam ? 0.58 : 0.88 + (g - 0.5) * 0.24;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, st.r * shade));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, st.g * shade));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, st.b * shade));
      cImg.data[idx + 3] = 255;

      const hv = seam ? 75 : Math.floor(155 + g * 45);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hv;
      bImg.data[idx + 3] = 255;

      const rv = seam ? 225 : Math.floor(135 + (1 - g) * 28); // warm satin varnished oak
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return buildPBRSet(colorCanvas, bumpCanvas, roughCanvas, 2.2, 4.2, 1.8);
}

/**
 * 2. Weathered maritime timber deck planks (bow terrace, stern deck & pontoon).
 */
export function createDeckPlanksPBR(size = 1024): PBRTextureSet {
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const nLow = createPeriodicNoise(8, 521);
  const nMid = createPeriodicNoise(26, 522);
  const nFine = createPeriodicNoise(64, 524);
  const rng = createRng(523);

  const plankCount = 9;
  const plankW = size / plankCount;
  const palette = [
    [164, 156, 142],
    [152, 145, 134],
    [172, 162, 146],
    [144, 138, 128],
    [158, 150, 138],
    [148, 142, 132],
  ];

  const styles = Array.from({ length: plankCount }, () => {
    const base = palette[Math.floor(rng() * palette.length)];
    const shift = (rng() - 0.5) * 14;
    return {
      r: base[0] + shift,
      g: base[1] + shift * 0.96,
      b: base[2] + shift * 0.92,
      phase: rng() * 12,
      seamY: 0.14 + rng() * 0.72,
      roughBase: 208 + rng() * 22,
      silvering: 0.1 + rng() * 0.18,
    };
  });

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const pIdx = Math.min(plankCount - 1, Math.floor(x / plankW));
      const localX = (x - pIdx * plankW) / plankW;
      const st = styles[pIdx];
      const distEdge = Math.min(localX, 1 - localX);

      const isGap = distEdge < 0.022;
      const buttDist = Math.abs(v - st.seamY);
      const idx = (y * size + x) * 4;

      if (isGap || buttDist < 0.0022) {
        cImg.data[idx] = 52;
        cImg.data[idx + 1] = 48;
        cImg.data[idx + 2] = 44;
        cImg.data[idx + 3] = 255;
        bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 24;
        bImg.data[idx + 3] = 255;
        rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 244;
        rImg.data[idx + 3] = 255;
        continue;
      }

      const bevelShade =
        distEdge < 0.062 ? 0.78 + ((distEdge - 0.022) / 0.04) * 0.22 : 1.0;
      const bevelHeight =
        distEdge < 0.062 ? 84 + ((distEdge - 0.022) / 0.04) * 80 : 164;

      const warp =
        nLow(u * 2.6 + st.phase, v * 0.7) * 0.58 +
        nMid(u * 6.0, v * 1.9) * 0.26 +
        nFine(u * 14.0, v * 4.5) * 0.16;
      const ring = Math.sin((localX * 10.2 + warp * 6.4) * Math.PI) * 0.5 + 0.5;
      const grain =
        Math.pow(ring, 1.5) * 0.56 +
        nMid(u * 11, v * 5) * 0.28 +
        nFine(u * 26, v * 12) * 0.16;
      const silver = st.silvering * nLow(u * 2.2 + st.phase, v * 2.2);
      const shade = (0.89 + (grain - 0.5) * 0.28) * bevelShade;

      const br = st.r * (1 - silver) + 168 * silver;
      const bg = st.g * (1 - silver) + 166 * silver;
      const bb = st.b * (1 - silver) + 160 * silver;

      cImg.data[idx] = Math.min(255, Math.max(0, br * shade));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, bg * shade));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, bb * shade));
      cImg.data[idx + 3] = 255;

      const hVal = Math.min(255, Math.max(0, Math.floor(bevelHeight + (grain - 0.5) * 66)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
      bImg.data[idx + 3] = 255;

      const rVal = Math.min(244, Math.floor(st.roughBase + (1 - grain) * 20));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return buildPBRSet(colorCanvas, bumpCanvas, roughCanvas, 1.0, 1.0, 2.4);
}

/**
 * 3. Realistic fibrous artificial rooftop turf (grain, roll-seam shading, blade depth & matte roughness).
 */
export function createTurfPBR(ambiance: Ambiance, size = 512): PBRTextureSet {
  const isNight = ambiance === 'night';
  const isSunset = ambiance === 'sunset';

  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const n1 = createPeriodicNoise(6, 701);
  const n2 = createPeriodicNoise(20, 702);
  const n3 = createPeriodicNoise(56, 703);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const f = n1(u, v) * 0.42 + n2(u, v) * 0.34 + n3(u, v) * 0.24;
      const idx = (y * size + x) * 4;

      const rollBand = Math.sin(u * Math.PI * 2 * 2) > 0 ? 1.03 : 0.97;
      let r = (56 + f * 38) * rollBand;
      let g = (98 + f * 52) * rollBand;
      let b = (36 + f * 20) * rollBand;

      if (isNight) {
        r *= 0.36;
        g *= 0.44;
        b *= 0.54;
      } else if (isSunset) {
        r = r * 1.08 + 10;
        g = g * 0.94 + 3;
        b *= 0.82;
      }

      cImg.data[idx] = Math.min(255, Math.max(0, r));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      cImg.data[idx + 3] = 255;

      const hVal = Math.floor(85 + f * 150);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
      bImg.data[idx + 3] = 255;

      const rv = Math.floor(222 + (1 - f) * 28);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const rng = createRng(777);
  const bladeCount = size >= 512 ? 7800 : 3200;
  for (let i = 0; i < bladeCount; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 2.2 + rng() * 5.0;
    const ang = (rng() - 0.5) * 1.5 - Math.PI / 2;
    const dx = Math.cos(ang) * len;
    const dy = Math.sin(ang) * len;
    const tone = rng();

    if (isNight) {
      cCtx.strokeStyle =
        tone > 0.72
          ? 'rgba(42, 68, 42, 0.45)'
          : tone > 0.3
            ? 'rgba(26, 46, 30, 0.5)'
            : 'rgba(18, 28, 18, 0.52)';
    } else {
      cCtx.strokeStyle =
        tone > 0.86
          ? 'rgba(154, 166, 86, 0.42)'
          : tone > 0.42
            ? 'rgba(78, 126, 46, 0.52)'
            : 'rgba(44, 78, 28, 0.55)';
    }
    cCtx.lineWidth = 0.7 + rng() * 0.75;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + dx, y + dy);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(236, 236, 236, 0.24)';
    bCtx.lineWidth = 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + dx, y + dy);
    bCtx.stroke();
  }

  return buildPBRSet(colorCanvas, bumpCanvas, roughCanvas, 2.6, 4.2, 2.2);
}

/**
 * 4. Canal bank natural meadow grass (clover, sunlit patches, moss & micro-blades).
 */
export function createBankGrassPBR(ambiance: Ambiance, size = 512): PBRTextureSet {
  const isNight = ambiance === 'night';
  const isSunset = ambiance === 'sunset';

  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const n1 = createPeriodicNoise(6, 101);
  const n2 = createPeriodicNoise(18, 202);
  const n3 = createPeriodicNoise(48, 303);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const f = n1(u, v) * 0.48 + n2(u, v) * 0.32 + n3(u, v) * 0.2;
      const idx = (y * size + x) * 4;

      const clover = Math.max(0, n1(u + 0.41, v + 0.67) - 0.52) * 1.45;
      const moss = Math.max(0, 0.42 - n1(u + 0.72, v + 0.15)) * 1.15;
      let r = 64 + f * 44 + clover * 28 - moss * 14;
      let g = 98 + f * 54 + clover * 22 - moss * 12;
      let b = 40 + f * 20 - moss * 8;

      if (isNight) {
        r *= 0.28;
        g *= 0.36;
        b *= 0.48;
      } else if (isSunset) {
        r = r * 1.06 + 12;
        g = g * 0.92 + 4;
        b *= 0.78;
      }

      cImg.data[idx] = Math.min(255, Math.max(0, r));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, g));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, b));
      cImg.data[idx + 3] = 255;

      const hVal = Math.floor(82 + f * 150);
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
      bImg.data[idx + 3] = 255;
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = Math.floor(220 + (1 - f) * 30);
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const rng = createRng(909);
  const blades = size >= 512 ? 4800 : 1900;
  for (let i = 0; i < blades; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 3 + rng() * 6.5;
    const ang = (rng() - 0.5) * 1.2 - Math.PI / 2;
    cCtx.strokeStyle =
      rng() > 0.78 ? 'rgba(164, 170, 86, 0.46)' : 'rgba(66, 108, 42, 0.52)';
    cCtx.lineWidth = 0.8 + rng() * 0.8;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cCtx.stroke();
  }

  return buildPBRSet(colorCanvas, bumpCanvas, roughCanvas, 5, 8, 2.0);
}

/**
 * 5. High-res Perlin multi-octave canal water normalMap + bumpMap.
 */
export function createWaterNormalTextures(size = 512): {
  normalMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const n1 = createPeriodicNoise(8, 1201);
  const n2 = createPeriodicNoise(20, 1202);
  const n3 = createPeriodicNoise(44, 1203);
  const n4 = createPeriodicNoise(84, 1204);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const wave1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.09;
      const wave2 = Math.cos((u * 2 - v * 5) * Math.PI * 2) * 0.08;
      const val =
        n1(u, v) * 0.38 +
        n2(u, v) * 0.28 +
        n3(u, v) * 0.16 +
        n4(u, v) * 0.08 +
        wave1 +
        wave2;
      const c = Math.min(255, Math.max(0, Math.floor((val + 0.22) * 190)));
      const idx = (y * size + x) * 4;
      img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = c;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const normalCanvas = heightCanvasToNormalCanvas(canvas, 2.6);
  return {
    normalMap: makeCanvasTexture(normalCanvas, 8, 8, false),
    bumpMap: makeCanvasTexture(canvas, 8, 8, false),
  };
}

/**
 * 6. Deep canal bed texture underneath translucent water surface.
 */
export function createCanalBedTexture(ambiance: Ambiance, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const n1 = createPeriodicNoise(8, 1301);
  const n2 = createPeriodicNoise(24, 1302);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const f = n1(u, v) * 0.62 + n2(u, v) * 0.38;
      let r = 8 + f * 16;
      let g = 26 + f * 26;
      let b = 32 + f * 26;
      if (ambiance === 'night') {
        r *= 0.34;
        g *= 0.42;
        b *= 0.58;
      } else if (ambiance === 'sunset') {
        r = r * 1.15 + 5;
        g *= 0.86;
        b *= 0.84;
      }
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.min(255, Math.floor(r));
      img.data[idx + 1] = Math.min(255, Math.floor(g));
      img.data[idx + 2] = Math.min(255, Math.floor(b));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return makeCanvasTexture(canvas, 4, 4, true);
}

/**
 * 7. Tree bark PBR (fissures, vertical ridges, subtle lichen).
 */
export function createBarkPBR(size = 512): PBRTextureSet {
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  const nLow = createPeriodicNoise(10, 1401);
  const nMid = createPeriodicNoise(28, 1402);
  const nFine = createPeriodicNoise(64, 1403);
  const rng = createRng(1404);

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = nLow(u * 2, v * 0.8) * 0.12;
      const ridge = Math.sin((u * 18 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
      const f = ridge * 0.55 + nMid(u * 6, v * 1.4) * 0.3 + nFine(u * 14, v * 4) * 0.15;
      const fissure = f < 0.32 ? f / 0.32 : 1.0;
      const lichen = Math.max(0, nLow(u * 3 + 0.4, v * 3 + 0.2) - 0.68) * 2.2;

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.min(255, Math.max(0, (48 + f * 56) * (0.45 + fissure * 0.55) + lichen * 32));
      cImg.data[idx + 1] = Math.min(255, Math.max(0, (40 + f * 48) * (0.45 + fissure * 0.55) + lichen * 42));
      cImg.data[idx + 2] = Math.min(255, Math.max(0, (32 + f * 38) * (0.45 + fissure * 0.55) + lichen * 24));
      cImg.data[idx + 3] = 255;

      const hVal = Math.floor(Math.min(255, Math.max(0, f * fissure * 245)));
      bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = hVal;
      bImg.data[idx + 3] = 255;

      const rVal = Math.floor(212 + (1 - f) * 40);
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  for (let i = 0; i < 180; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 18 + rng() * 64;
    cCtx.strokeStyle = rng() > 0.45 ? 'rgba(26, 19, 14, 0.48)' : 'rgba(132, 114, 96, 0.28)';
    cCtx.lineWidth = 1.2 + rng() * 2.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + (rng() - 0.5) * 4, y + len);
    cCtx.stroke();
  }

  return buildPBRSet(cCanvas, bCanvas, rCanvas, 2, 2.5, 3.0);
}

/**
 * 8. Alpha-cutout deciduous branch & leaf cluster texture (512x512).
 */
export function createFoliageBranchTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(1601);

  ctx.clearRect(0, 0, size, size);

  const twigs: Array<[number, number, number, number, number]> = [
    [256, 488, 256, 78, 7],
    [256, 365, 112, 230, 4.5],
    [256, 340, 405, 220, 4.5],
    [256, 255, 118, 128, 3.8],
    [256, 240, 392, 120, 3.8],
    [256, 165, 182, 72, 2.8],
    [256, 160, 336, 74, 2.8],
    [172, 286, 86, 315, 2.6],
    [340, 275, 428, 304, 2.6],
  ];

  ctx.lineCap = 'round';
  for (const [x0, y0, x1, y1, w] of twigs) {
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + (rng() - 0.5) * 20, (y0 + y1) * 0.5, x1, y1);
    ctx.stroke();
  }

  const drawLeaf = (
    cx: number,
    cy: number,
    angle: number,
    len: number,
    wid: number,
    fillHex: string,
    edgeHex: string
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid * 0.85, -len * 0.25, wid * 0.95, -len * 0.72, 0, -len);
    ctx.bezierCurveTo(-wid * 0.95, -len * 0.72, -wid * 0.85, -len * 0.25, 0, 0);
    ctx.closePath();

    ctx.fillStyle = fillHex;
    ctx.fill();
    ctx.strokeStyle = edgeHex;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(218, 240, 178, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(0, -len * 0.84);
    ctx.stroke();
    ctx.restore();
  };

  const backLeaves = ['#4b6b38', '#54773e', '#436233', '#5a7e42'];
  const midLeaves = ['#68914a', '#749e52', '#5f8643', '#7fa858'];
  const tipLeaves = ['#8db860', '#9cc66b', '#83ae58', '#a6cf74'];

  for (let pass = 0; pass < 3; pass++) {
    const pal = pass === 0 ? backLeaves : pass === 1 ? midLeaves : tipLeaves;
    const count = pass === 0 ? 38 : pass === 1 ? 36 : 26;
    for (let i = 0; i < count; i++) {
      const [x0, y0, x1, y1] = twigs[Math.floor(rng() * twigs.length)];
      const t = 0.12 + rng() * 0.92;
      const bx = x0 + (x1 - x0) * t + (rng() - 0.5) * 58;
      const by = y0 + (y1 - y0) * t + (rng() - 0.5) * 52;
      const clampedX = Math.min(size - 48, Math.max(48, bx));
      const clampedY = Math.min(size - 46, Math.max(46, by));

      const dirAngle = Math.atan2(y1 - y0, x1 - x0) + Math.PI / 2 + (rng() - 0.5) * 2.1;
      const leafLen = (36 + rng() * 34) * (pass === 2 ? 0.86 : 1.0);
      const leafWid = leafLen * (0.42 + rng() * 0.16);
      const fill = pal[Math.floor(rng() * pal.length)];
      drawLeaf(clampedX, clampedY, dirAngle, leafLen, leafWid, fill, 'rgba(34, 52, 24, 0.45)');
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 9. Smooth painterly distant treeline silhouette ring (1024x512, zero checker/seam artifacts).
 */
export function createTreelineRingTexture(ambiance: Ambiance): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const rng = createRng(1988);

  ctx.clearRect(0, 0, width, height);

  const layers =
    ambiance === 'night'
      ? [
          { baseY: 280, amp: 52, colTop: '#0e2036', colBot: '#071222', seed: 1.1 },
          { baseY: 325, amp: 44, colTop: '#0b1e20', colBot: '#050f14', seed: 2.3 },
        ]
      : ambiance === 'sunset'
        ? [
            { baseY: 278, amp: 54, colTop: '#7a5d6d', colBot: '#463747', seed: 1.1 },
            { baseY: 324, amp: 44, colTop: '#4e4d3e', colBot: '#242923', seed: 2.3 },
          ]
        : [
            { baseY: 276, amp: 54, colTop: '#6b906c', colBot: '#466a48', seed: 1.1 },
            { baseY: 322, amp: 44, colTop: '#4c7545', colBot: '#294829', seed: 2.3 },
          ];

  for (const layer of layers) {
    const grad = ctx.createLinearGradient(0, layer.baseY - layer.amp, 0, height);
    grad.addColorStop(0, layer.colTop);
    grad.addColorStop(0.55, layer.colBot);
    grad.addColorStop(1, layer.colBot);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 2) {
      const a = (x / width) * Math.PI * 2;
      const wave =
        Math.sin(a * 3 + layer.seed) * 0.36 +
        Math.cos(a * 7 - layer.seed * 1.4) * 0.24 +
        Math.sin(a * 13 + layer.seed * 0.7) * 0.14 +
        Math.cos(a * 23 - layer.seed * 2.1) * 0.08;
      const y = layer.baseY - wave * layer.amp;
      ctx.lineTo(x, Math.max(80, y));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    // Soft organic treetop crowns along the crest
    for (let i = 0; i < 75; i++) {
      const u = rng();
      const a = u * Math.PI * 2;
      const wave =
        Math.sin(a * 3 + layer.seed) * 0.36 +
        Math.cos(a * 7 - layer.seed * 1.4) * 0.24 +
        Math.sin(a * 13 + layer.seed * 0.7) * 0.14;
      const cx = u * width;
      const cy = layer.baseY - wave * layer.amp + rng() * 24;
      const r = 10 + rng() * 18;
      for (const ox of [-width, 0, width]) {
        const px = cx + ox;
        if (px < -30 || px > width + 30) continue;
        ctx.fillStyle = rng() > 0.45 ? layer.colTop : layer.colBot;
        ctx.beginPath();
        ctx.arc(px, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return makeCanvasTexture(canvas, 2, 1, true, true);
}

/**
 * 10. Flemish red-brick masonry texture for background houses.
 */
export function createBrickPBR(size = 256): PBRTextureSet {
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const rng = createRng(3111);

  cCtx.fillStyle = '#aba396';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#eaeaea';
  rCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 6;
  const bh = size / rows;
  const bw = size / cols;

  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset;
      const y = row * bh;
      const shift = (rng() - 0.5) * 26;
      const r = Math.min(255, Math.max(0, 152 + shift));
      const g = Math.min(255, Math.max(0, 82 + shift * 0.6));
      const b = Math.min(255, Math.max(0, 62 + shift * 0.5));
      cCtx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      cCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);

      const hv = Math.floor(175 + rng() * 55);
      bCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      bCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);

      const rv = Math.floor(205 + rng() * 35);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }

  return buildPBRSet(cCanvas, bCanvas, rCanvas, 2, 2, 2.5);
}

/**
 * 11. Subtle printed rooftop windbreak banner ("BOAT'N FLANDRES").
 */
export function createRooftopBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#223042');
  grad.addColorStop(0.5, '#31445c');
  grad.addColorStop(1, '#1f2c3d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = 'rgba(244, 248, 252, 0.94)';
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
 * 12. Soft radial sprite texture for warm sunlit dust/pollen motes (Jour mode).
 */
export function createSoftGlowSprite(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 250, 224, 0.9)');
  grad.addColorStop(0.4, 'rgba(255, 242, 198, 0.4)');
  grad.addColorStop(1, 'rgba(255, 242, 198, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 13. Concentric soft water-ripple ring texture for pontoon/hull lap animations.
 */
export function createWaterRippleRingTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx, cy, size * 0.34, cx, cy, size * 0.49);
  grad.addColorStop(0, 'rgba(220, 244, 255, 0)');
  grad.addColorStop(0.42, 'rgba(220, 244, 255, 0.32)');
  grad.addColorStop(0.68, 'rgba(220, 244, 255, 0.14)');
  grad.addColorStop(1, 'rgba(220, 244, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
