import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { SeamlessTextureBundle } from '../ProceduralCabin';
import {
  createBarkPBR,
  createCanalBedTexture,
  createFoliageBranchTexture,
  createTreelineRingTexture,
  createWaterNormalTextures,
  disposePBRSet,
} from '../../utils/proceduralTextures';

interface MarinaEnvironmentProps {
  ambiance: Ambiance;
  textures: SeamlessTextureBundle;
  isLowPower: boolean;
}

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radiusStart: number,
  radiusEnd: number,
  radialSegments = 7
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const ringVerts = radialSegments + 1;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const radius = radiusStart * (1 - t) + radiusEnd * t;
    curve.getPointAt(t, center);
    for (let j = 0; j < ringVerts; j++) {
      const idx = i * ringVerts + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const posAttr = g.attributes.position;
    const normAttr = g.attributes.normal;
    const uvAttr = g.attributes.uv;
    const count = posAttr.count;

    positions.set(posAttr.array as Float32Array, vOffset * 3);
    if (normAttr) normals.set(normAttr.array as Float32Array, vOffset * 3);
    if (uvAttr) uvs.set(uvAttr.array as Float32Array, vOffset * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let k = 0; k < idxArr.length; k++) {
        indices[iOffset + k] = idxArr[k] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let k = 0; k < count; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += count;
    }
    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function createCrossedFoliageCardGeometry(size = 1.0): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const configs = [
    { rotY: 0, rotX: 0.18, rotZ: 0.08 },
    { rotY: Math.PI / 2, rotX: -0.16, rotZ: -0.08 },
  ];
  for (const cfg of configs) {
    const p = new THREE.PlaneGeometry(size, size, 1, 1);
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const n = new THREE.Vector3(x * 0.45, 0.78 + y * 0.3, 0.48).normalize();
      norm.setXYZ(i, n.x, n.y, n.z);
    }
    p.rotateX(cfg.rotX);
    p.rotateZ(cfg.rotZ);
    p.rotateY(cfg.rotY);
    planes.push(p);
  }
  return mergeGeometries(planes);
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const blades = [
    { angle: 0, tilt: 0.14, h: 0.35, w: 0.036, ox: 0, oz: 0 },
    { angle: 1.25, tilt: 0.22, h: 0.29, w: 0.032, ox: 0.03, oz: 0.02 },
    { angle: 2.55, tilt: 0.19, h: 0.33, w: 0.034, ox: -0.025, oz: 0.02 },
    { angle: 3.8, tilt: 0.25, h: 0.26, w: 0.03, ox: -0.02, oz: -0.025 },
    { angle: 5.1, tilt: 0.18, h: 0.31, w: 0.032, ox: 0.025, oz: -0.02 },
  ];
  for (const b of blades) {
    const cos = Math.cos(b.angle);
    const sin = Math.sin(b.angle);
    const hw = b.w * 0.5;
    const tipX = b.ox + cos * b.tilt;
    const tipZ = b.oz + sin * b.tilt;
    positions.push(
      b.ox - sin * hw,
      0,
      b.oz + cos * hw,
      b.ox + sin * hw,
      0,
      b.oz - cos * hw,
      tipX,
      b.h,
      tipZ
    );
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geo;
}

function createWindFoliageMaterial(
  map: THREE.CanvasTexture,
  windUniform: { value: number },
  swayAmp: number
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.44,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.9,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.uniforms.uSwayAmp = { value: swayAmp };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform float uSwayAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  float windPhase = instanceMatrix[3][0] * 0.65 + instanceMatrix[3][2] * 0.55 + instanceMatrix[3][1] * 0.35;
#else
  float windPhase = position.x * 0.65 + position.z * 0.55;
#endif
float windMask = clamp(uv.y, 0.0, 1.0);
float windX = sin(uWindTime * 1.45 + windPhase) * uSwayAmp + cos(uWindTime * 0.85 + windPhase * 1.7) * (uSwayAmp * 0.45);
float windZ = cos(uWindTime * 1.15 + windPhase * 1.2) * (uSwayAmp * 0.65);
transformed.x += windX * windMask;
transformed.z += windZ * windMask;`
      );
  };
  mat.customProgramCacheKey = () => `marina-wind-foliage-${swayAmp.toFixed(3)}`;
  return mat;
}

/** Tapered yacht hull extruded smoothly with flared prow (local -Z = bow) */
function createCruiserHullGeometry(length: number, halfWidth: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth, -length * 0.5);
  shape.lineTo(halfWidth, -length * 0.5);
  shape.lineTo(halfWidth, length * 0.08);
  shape.quadraticCurveTo(halfWidth * 0.9, length * 0.36, 0, length * 0.54);
  shape.quadraticCurveTo(-halfWidth * 0.9, length * 0.36, -halfWidth, length * 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** Aerodynamic sloped cabin superstructure for pleasure cruiser (sloped windshield facing local -Z!) */
function createSlopedCabinGeometry(width: number, length: number, height: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-length * 0.52, 0);
  shape.lineTo(-length * 0.24, height);
  shape.lineTo(length * 0.44, height * 0.96);
  shape.lineTo(length * 0.5, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(-Math.PI / 2);
  return geo;
}

/** Triangular brick gable wall for authentic Flemish double-pitched houses */
function createGableTriangleGeometry(widthX: number, peakH: number, thicknessZ: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-widthX * 0.5, 0);
  shape.lineTo(widthX * 0.5, 0);
  shape.lineTo(0, peakH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thicknessZ,
    bevelEnabled: false,
  });
  // Normalize UVs in meters so Flemish brick tiles cleanly on gables
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / 3.0, uv.getY(i) / 3.0);
  }
  uv.needsUpdate = true;
  geo.translate(0, 0, -thicknessZ * 0.5);
  return geo;
}

const REED_STALKS = [
  { x: 0, z: 0, h: 1.12, tiltX: 0.08, tiltZ: -0.05, cattail: true },
  { x: 0.15, z: 0.08, h: 0.94, tiltX: -0.1, tiltZ: 0.12, cattail: true },
  { x: -0.13, z: 0.1, h: 0.86, tiltX: 0.14, tiltZ: 0.08, cattail: false },
  { x: 0.08, z: -0.14, h: 0.8, tiltX: -0.15, tiltZ: -0.08, cattail: false },
  { x: -0.17, z: -0.08, h: 1.0, tiltX: 0.05, tiltZ: -0.14, cattail: true },
  { x: 0.22, z: -0.04, h: 0.75, tiltX: -0.08, tiltZ: 0.18, cattail: false },
];

/** Animated waterfront reed & cattail clump sharing 2 memoized materials across all clumps */
function ReedClump({
  position,
  rotationY = 0,
  scale = 1,
  stalkMat,
  headMat,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  stalkMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
}) {
  const ref = useRef<THREE.Group>(null);
  const phase = position[0] * 1.1 + position[2] * 0.7;

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.rotation.z = Math.sin(t * 1.35 + phase) * 0.05;
    ref.current.rotation.x = Math.cos(t * 1.05 + phase) * 0.032;
  });

  return (
    <group ref={ref} position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {REED_STALKS.map((s, idx) => (
        <group key={idx} position={[s.x, 0, s.z]} rotation={[s.tiltX, 0, s.tiltZ]}>
          <mesh position={[0, s.h / 2, 0]} material={stalkMat}>
            <cylinderGeometry args={[0.011, 0.022, s.h, 5]} />
          </mesh>
          {s.cattail && (
            <mesh position={[0, s.h - 0.14, 0]} material={headMat}>
              <capsuleGeometry args={[0.026, 0.13, 4, 6]} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

interface TreePlacement {
  x: number;
  y: number;
  z: number;
  height: number;
  spread: number;
  seed: number;
}

const TREE_PLACEMENTS: TreePlacement[] = [
  // Continuous lush tree line along the port bank (from far stern to far bow)
  { x: -11.5, y: 0.92, z: -32.0, height: 6.8, spread: 2.9, seed: 3 },
  { x: -13.2, y: 0.96, z: -22.5, height: 6.4, spread: 2.8, seed: 7 },
  { x: -11.8, y: 0.94, z: -14.2, height: 6.6, spread: 2.7, seed: 53 },
  { x: -11.6, y: 0.92, z: -8.2, height: 6.2, spread: 2.6, seed: 11 },
  { x: -13.4, y: 1.05, z: -1.6, height: 7.2, spread: 3.1, seed: 23 },
  { x: -11.2, y: 0.94, z: 4.6, height: 5.9, spread: 2.5, seed: 37 },
  { x: -14.6, y: 1.08, z: 11.4, height: 6.7, spread: 2.8, seed: 47 },
  { x: -12.4, y: 0.95, z: 19.8, height: 6.5, spread: 2.8, seed: 59 },
  { x: -13.8, y: 0.98, z: 29.5, height: 6.9, spread: 3.0, seed: 67 },
  // Second woodland backdrop row closing the empty space behind & beside the Flemish houses
  { x: -18.5, y: 1.08, z: 14.8, height: 7.2, spread: 3.3, seed: 109 },
  { x: -21.5, y: 1.12, z: 10.2, height: 7.5, spread: 3.4, seed: 113 },
  { x: -23.4, y: 1.16, z: 1.2, height: 7.6, spread: 3.4, seed: 127 },
  { x: -23.8, y: 1.16, z: -11.8, height: 7.4, spread: 3.3, seed: 131 },
  { x: -23.2, y: 1.14, z: -24.0, height: 7.3, spread: 3.2, seed: 137 },
  // Continuous front tree line along the opposite canal bank (+X)
  { x: 21.8, y: 0.86, z: -30.0, height: 7.0, spread: 3.1, seed: 73 },
  { x: 22.4, y: 0.86, z: -20.5, height: 6.6, spread: 2.9, seed: 79 },
  { x: 21.6, y: 0.86, z: -11.4, height: 6.8, spread: 3.0, seed: 61 },
  { x: 22.4, y: 0.88, z: -3.2, height: 6.3, spread: 2.7, seed: 71 },
  { x: 21.8, y: 0.86, z: 5.2, height: 6.7, spread: 2.9, seed: 83 },
  { x: 22.8, y: 0.88, z: 13.8, height: 6.2, spread: 2.6, seed: 97 },
  { x: 22.2, y: 0.86, z: 24.0, height: 6.9, spread: 3.0, seed: 103 },
  // Staggered second woodland row closing the empty grass behind the opposite canal bank
  { x: 26.2, y: 0.9, z: -25.0, height: 7.4, spread: 3.4, seed: 149 },
  { x: 26.5, y: 0.9, z: -15.5, height: 7.6, spread: 3.5, seed: 151 },
  { x: 26.0, y: 0.9, z: -7.0, height: 7.5, spread: 3.4, seed: 157 },
  { x: 26.4, y: 0.9, z: 1.4, height: 7.8, spread: 3.5, seed: 163 },
  { x: 26.0, y: 0.9, z: 9.8, height: 7.3, spread: 3.3, seed: 167 },
  { x: 26.5, y: 0.9, z: 19.0, height: 7.5, spread: 3.4, seed: 173 },
];

const REED_PLACEMENTS: Array<{ pos: [number, number, number]; scale: number; rot: number }> = [
  // Dense waterfront reeds along both banks (beyond the floating pontoon)
  { pos: [-4.62, -0.02, 7.6], scale: 1.0, rot: 0.4 },
  { pos: [-4.48, -0.02, 8.4], scale: 0.88, rot: 1.3 },
  { pos: [-4.58, -0.02, 9.2], scale: 0.95, rot: 2.2 },
  { pos: [-4.58, -0.02, 18.0], scale: 1.05, rot: 0.7 },
  { pos: [-4.52, -0.02, 20.4], scale: 0.92, rot: 1.9 },
  { pos: [-4.58, -0.02, -24.8], scale: 1.08, rot: 2.1 },
  { pos: [-4.54, -0.02, -26.5], scale: 0.94, rot: 0.8 },
  { pos: [-4.56, -0.02, -29.2], scale: 1.02, rot: 1.5 },
  // Opposite bank reeds
  { pos: [18.95, -0.02, -18.0], scale: 1.1, rot: 0.4 },
  { pos: [18.9, -0.02, -11.5], scale: 1.15, rot: 1.1 },
  { pos: [18.95, -0.02, -5.2], scale: 1.05, rot: 2.0 },
  { pos: [18.88, -0.02, 1.4], scale: 1.0, rot: 1.7 },
  { pos: [18.94, -0.02, 7.8], scale: 1.08, rot: 2.6 },
  { pos: [18.9, -0.02, 14.5], scale: 1.14, rot: 0.9 },
];

const BUSH_PLACEMENTS: Array<{ pos: [number, number, number]; scale: [number, number, number] }> = [
  { pos: [-8.6, 1.15, -18.5], scale: [1.5, 0.95, 1.8] },
  { pos: [-9.2, 1.2, -11.2], scale: [1.3, 0.9, 1.5] },
  { pos: [-8.4, 1.15, 8.8], scale: [1.4, 0.9, 1.7] },
  { pos: [-9.5, 1.2, 16.5], scale: [1.6, 1.0, 2.0] },
  // Woodland undergrowth filling the front-left bank & gaps behind Flemish houses
  { pos: [-15.2, 1.32, 15.8], scale: [2.2, 1.35, 2.5] },
  { pos: [-17.8, 1.4, 12.6], scale: [2.0, 1.25, 2.2] },
  { pos: [-22.4, 1.55, 6.2], scale: [2.4, 1.6, 3.2] },
  { pos: [-22.8, 1.55, -5.5], scale: [2.4, 1.6, 3.2] },
  { pos: [-22.5, 1.55, -16.5], scale: [2.4, 1.6, 3.2] },
  // Dense continuous riverside bushes & undergrowth along the opposite canal bank
  { pos: [20.4, 1.05, -22.0], scale: [1.8, 1.15, 2.4] },
  { pos: [20.4, 1.05, -14.2], scale: [1.7, 1.05, 2.2] },
  { pos: [20.6, 1.05, -6.5], scale: [1.6, 1.05, 2.1] },
  { pos: [20.3, 1.05, 2.4], scale: [1.8, 1.1, 2.3] },
  { pos: [20.5, 1.05, 11.2], scale: [1.7, 1.1, 2.2] },
  { pos: [20.4, 1.05, 19.5], scale: [1.9, 1.15, 2.4] },
  { pos: [24.2, 1.28, -19.0], scale: [2.4, 1.55, 3.4] },
  { pos: [24.4, 1.28, -9.8], scale: [2.4, 1.55, 3.4] },
  { pos: [24.2, 1.28, -0.8], scale: [2.5, 1.6, 3.5] },
  { pos: [24.4, 1.28, 8.2], scale: [2.4, 1.55, 3.4] },
  { pos: [24.2, 1.28, 17.0], scale: [2.4, 1.55, 3.4] },
];

const MARINA_COLORS = {
  white: new THREE.Color('#ffffff'),
  black: new THREE.Color('#000000'),
  nightTint: new THREE.Color('#5c6b7c'),
  sunsetTint: new THREE.Color('#f2dbc9'),
  grassDay: new THREE.Color('#4a7534'),
  grassSunset: new THREE.Color('#5e6d36'),
  grassNight: new THREE.Color('#1b301c'),
  pontoonDay: new THREE.Color('#f2ede6'),
  pontoonNight: new THREE.Color('#7c8896'),
  boardwalkDay: new THREE.Color('#e8e2d9'),
  boardwalkNight: new THREE.Color('#74808e'),
  concreteDay: new THREE.Color('#8d969e'),
  concreteNight: new THREE.Color('#586472'),
  foliageDay: new THREE.Color('#ffffff'),
  foliageSunset: new THREE.Color('#e0c59f'),
  foliageNight: new THREE.Color('#556576'),
  brickNight: new THREE.Color('#768292'),
  roofNight: new THREE.Color('#6e7b8c'),
  boatWinWarm: new THREE.Color('#ffb357'),
  houseWinWarm: new THREE.Color('#ffbe6b'),
  treelineDay: new THREE.Color('#ffffff'),
  treelineSunset: new THREE.Color('#b68696'),
  treelineNight: new THREE.Color('#1a2b42'),
  canalBedDay: new THREE.Color('#ffffff'),
  canalBedSunset: new THREE.Color('#8a7e84'),
  canalBedNight: new THREE.Color('#263850'),
  waterDay: new THREE.Color('#0f3644'),
  waterSunset: new THREE.Color('#1a3048'),
  waterNight: new THREE.Color('#061424'),
  reedStalkDay: new THREE.Color('#496e35'),
  reedStalkSunset: new THREE.Color('#646e38'),
  reedStalkNight: new THREE.Color('#1a3022'),
  reedHeadDay: new THREE.Color('#5e3c27'),
  reedHeadNight: new THREE.Color('#2c2019'),
};

export function MarinaEnvironment({ ambiance, textures, isLowPower }: MarinaEnvironmentProps) {
  const isWarmLit = ambiance === 'sunset' || ambiance === 'night';
  const isNight = ambiance === 'night';
  const isSunset = ambiance === 'sunset';

  const waterTexSize = isLowPower ? 256 : 512;
  const { normalMap: waterNormal, bumpMap: waterBump } = useMemo(
    () => createWaterNormalTextures(waterTexSize),
    [waterTexSize]
  );
  // Generate base canvas textures ONCE (never re-created on ambiance switch; tinted in useFrame)
  const canalBedTex = useMemo(() => createCanalBedTexture('day', 256), []);
  const barkPbr = useMemo(() => createBarkPBR(isLowPower ? 256 : 512), [isLowPower]);
  const foliageCardTex = useMemo(() => createFoliageBranchTexture(), []);
  const treelineTex = useMemo(() => createTreelineRingTexture('day'), []);
  const waterNormalScale = useMemo(() => new THREE.Vector2(0.34, 0.34), []);

  // Clone real seamless textures with exact real-world meter tiling
  const clonedTex = useMemo(() => {
    const clone = (src: THREE.Texture, rx: number, ry: number) => {
      const t = src.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.needsUpdate = true;
      return t;
    };
    return {
      bankGrassPort: clone(textures.bankGrass, 26, 62),
      bankGrassFar: clone(textures.bankGrass, 24, 62),
      pontoonDeck: clone(textures.deckWood, 1.15, 11.5),
      boardwalk: clone(textures.deckWood, 0.85, 36.0),
      hedgeFoliage: clone(textures.foliageDense, 3.2, 1.4),
      bushFoliage: clone(textures.foliageDense, 2.2, 2.2),
      brickWall: clone(textures.flemishBrick, 2.4, 1.6),
      brickGable: clone(textures.flemishBrick, 1.0, 1.0),
      roofTiles: clone(textures.roofTiles, 2.8, 1.8),
      dormerTiles: clone(textures.roofTiles, 0.9, 0.8),
    };
  }, [textures]);

  const cruiserRef = useRef<THREE.Group>(null);
  const cruiser2Ref = useRef<THREE.Group>(null);
  const bargeRef = useRef<THREE.Group>(null);
  const ropesGroupRef = useRef<THREE.Group>(null);
  const waterMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const lampLightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const windUniform = useRef({ value: 0 });
  const waveOffset = useRef({ x: 0, y: 0 });
  const elapsedRef = useRef(0);

  const foliageCardMat = useMemo(
    () => createWindFoliageMaterial(foliageCardTex, windUniform.current, 0.085),
    [foliageCardTex]
  );

  const {
    mergedBarkGeo,
    foliageCardGeo,
    foliageInstances,
    grassTuftGeo,
    grassTufts,
    cruiserHullGeo,
    cruiserCabinGeo,
    bargeHullGeo,
    gableMainGeo,
    gableSmallGeo,
    mooringRopes,
  } = useMemo(() => {
    const trunkGeos: THREE.BufferGeometry[] = [];
    const leaves: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      scale: [number, number, number];
      tint: string;
    }> = [];

    const leafPalette = ['#8db564', '#7aa353', '#6a9248', '#9cc272', '#5d8440', '#82aa5a'];
    const innerLeafPalette = ['#4b6e35', '#557a3c', '#436430', '#5e8442'];

    for (const tree of TREE_PLACEMENTS) {
      const rng = createRng(tree.seed * 131 + 17);
      const h = tree.height;
      const baseR = 0.16 + (h - 5.5) * 0.025;
      const leanX = (rng() - 0.5) * 0.45;
      const leanZ = (rng() - 0.5) * 0.45;

      const trunkPts = [
        new THREE.Vector3(tree.x, tree.y - 0.12, tree.z),
        new THREE.Vector3(tree.x + leanX * 0.3, tree.y + h * 0.28, tree.z + leanZ * 0.3),
        new THREE.Vector3(tree.x + leanX * 0.72, tree.y + h * 0.58, tree.z + leanZ * 0.65),
        new THREE.Vector3(tree.x + leanX, tree.y + h * 0.84, tree.z + leanZ),
      ];
      const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
      trunkGeos.push(createTaperedTubeGeometry(trunkCurve, 8, baseR, baseR * 0.3, 7));

      const branchCount = 4 + Math.floor(rng() * 2);
      for (let b = 0; b < branchCount; b++) {
        const tStart = 0.44 + (b / branchCount) * 0.36;
        const startPt = trunkCurve.getPointAt(tStart);
        const ang = (b / branchCount) * Math.PI * 2 + rng() * 0.7;
        const bLen = tree.spread * (0.68 + rng() * 0.45);
        const midPt = new THREE.Vector3(
          startPt.x + Math.cos(ang) * bLen * 0.55,
          startPt.y + bLen * 0.42,
          startPt.z + Math.sin(ang) * bLen * 0.55
        );
        const tipPt = new THREE.Vector3(
          startPt.x + Math.cos(ang) * bLen,
          startPt.y + bLen * (0.58 + rng() * 0.25),
          startPt.z + Math.sin(ang) * bLen
        );
        const branchCurve = new THREE.CatmullRomCurve3([startPt, midPt, tipPt]);
        trunkGeos.push(createTaperedTubeGeometry(branchCurve, 5, baseR * 0.42, baseR * 0.11, 5));

        const clusterCount = isLowPower ? 5 : 8;
        for (let c = 0; c < clusterCount; c++) {
          const ct = 0.48 + rng() * 0.56;
          const bp = branchCurve.getPointAt(Math.min(1, ct));
          const s = (1.18 + rng() * 0.95) * (tree.spread / 2.6);
          leaves.push({
            pos: [
              bp.x + (rng() - 0.5) * 1.15,
              bp.y + (rng() - 0.3) * 0.95,
              bp.z + (rng() - 0.5) * 1.15,
            ],
            rot: [(rng() - 0.5) * 0.45, rng() * Math.PI * 2, (rng() - 0.5) * 0.45],
            scale: [s, s * (0.85 + rng() * 0.3), s],
            tint: leafPalette[Math.floor(rng() * leafPalette.length)],
          });
        }
      }

      const topPt = trunkPts[3];
      const topCount = isLowPower ? 6 : 10;
      for (let c = 0; c < topCount; c++) {
        const s = (1.38 + rng() * 0.9) * (tree.spread / 2.6);
        leaves.push({
          pos: [
            topPt.x + (rng() - 0.5) * 1.45,
            topPt.y + rng() * 1.15,
            topPt.z + (rng() - 0.5) * 1.45,
          ],
          rot: [(rng() - 0.5) * 0.38, rng() * Math.PI * 2, (rng() - 0.5) * 0.38],
          scale: [s, s * 0.92, s],
          tint: leafPalette[Math.floor(rng() * leafPalette.length)],
        });
      }

      // Shaded inner canopy branch clusters (replaces the old geometric sphere core cleanly)
      const innerCenter = trunkCurve.getPointAt(0.76);
      const innerCount = isLowPower ? 5 : 8;
      for (let c = 0; c < innerCount; c++) {
        const s = (1.35 + rng() * 0.72) * (tree.spread / 2.6);
        leaves.push({
          pos: [
            innerCenter.x + (rng() - 0.5) * 1.35,
            innerCenter.y + (rng() - 0.25) * 1.15,
            innerCenter.z + (rng() - 0.5) * 1.35,
          ],
          rot: [(rng() - 0.5) * 0.55, rng() * Math.PI * 2, (rng() - 0.5) * 0.55],
          scale: [s, s * (0.88 + rng() * 0.25), s],
          tint: innerLeafPalette[Math.floor(rng() * innerLeafPalette.length)],
        });
      }
    }

    // Scattered 3D meadow grass tufts along the continuous grassy port bank
    const tuftRng = createRng(5521);
    const tufts: Array<{ pos: [number, number, number]; rotY: number; s: number }> = [];
    const tuftCount = isLowPower ? 55 : 120;
    for (let i = 0; i < tuftCount; i++) {
      const side = tuftRng() > 0.35 ? 0 : 1;
      const x = side === 0 ? -5.15 - tuftRng() * 0.55 : -7.5 - tuftRng() * 6.5;
      const z = -26 + tuftRng() * 48;
      if (x < -4.8 && x > -6.0 && z > -6.8 && z < -2.0) continue;
      tufts.push({
        pos: [x, 0.95, z],
        rotY: tuftRng() * Math.PI * 2,
        s: 0.75 + tuftRng() * 0.75,
      });
    }

    const makeRope = (p0: THREE.Vector3, p1: THREE.Vector3, sag = 0.08) => {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= sag;
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, p1]), 12, 0.017, 6, false);
    };
    const ropes = [
      // Houseboat mooring lines
      makeRope(new THREE.Vector3(-1.92, 0.6, 5.58), new THREE.Vector3(-2.48, 0.62, 5.05), 0.09),
      makeRope(new THREE.Vector3(-1.92, 0.6, 5.58), new THREE.Vector3(-2.48, 0.62, 3.1), 0.14),
      makeRope(new THREE.Vector3(-1.92, 0.6, -5.35), new THREE.Vector3(-2.48, 0.62, -5.8), 0.08),
      makeRope(new THREE.Vector3(-1.92, 0.6, -5.35), new THREE.Vector3(-2.48, 0.62, -3.4), 0.13),
      // Neighbor cruiser mooring lines to extended quay pontoon
      makeRope(new THREE.Vector3(-1.4, 0.72, -10.8), new THREE.Vector3(-2.48, 0.62, -10.2), 0.12),
      makeRope(new THREE.Vector3(-1.4, 0.72, -17.2), new THREE.Vector3(-2.48, 0.62, -17.8), 0.12),
    ];

    return {
      mergedBarkGeo: mergeGeometries(trunkGeos),
      foliageCardGeo: createCrossedFoliageCardGeometry(1.18),
      foliageInstances: leaves,
      grassTuftGeo: createGrassTuftGeometry(),
      grassTufts: tufts,
      cruiserHullGeo: createCruiserHullGeometry(7.8, 1.52, 0.94),
      cruiserCabinGeo: createSlopedCabinGeometry(2.34, 4.15, 0.96),
      bargeHullGeo: createCruiserHullGeometry(12.2, 1.45, 0.85),
      gableMainGeo: createGableTriangleGeometry(5.6, 2.55, 0.25),
      gableSmallGeo: createGableTriangleGeometry(5.0, 2.35, 0.25),
      mooringRopes: ropes,
    };
  }, [isLowPower]);

  // Build & populate foliage InstancedMesh synchronously before frame 0 so matrices & instanceColor
  // exist prior to first WebGL shader compile (zero missing-leaves flash on initial load)
  const foliageMesh = useMemo(() => {
    const inst = new THREE.InstancedMesh(foliageCardGeo, foliageCardMat, foliageInstances.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < foliageInstances.length; i++) {
      const item = foliageInstances[i];
      dummy.position.set(...item.pos);
      dummy.rotation.set(...item.rot);
      dummy.scale.set(...item.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      color.set(item.tint);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.computeBoundingSphere();
    return inst;
  }, [foliageCardGeo, foliageCardMat, foliageInstances]);

  const mats = useMemo(() => {
    const canalBed = new THREE.MeshStandardMaterial({
      map: canalBedTex,
      roughness: 0.95,
      color: '#ffffff',
    });
    const bankGrassPort = new THREE.MeshStandardMaterial({
      map: clonedTex.bankGrassPort,
      bumpMap: clonedTex.bankGrassPort,
      bumpScale: 0.032,
      roughness: 0.96,
      color: '#ffffff',
    });
    const bankGrassFar = new THREE.MeshStandardMaterial({
      map: clonedTex.bankGrassFar,
      bumpMap: clonedTex.bankGrassFar,
      bumpScale: 0.032,
      roughness: 0.96,
      color: '#ffffff',
    });
    const grassTuft = new THREE.MeshStandardMaterial({
      color: '#4a7534',
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const reedStalk = new THREE.MeshStandardMaterial({
      color: '#496e35',
      roughness: 0.86,
    });
    const reedHead = new THREE.MeshStandardMaterial({
      color: '#5e3c27',
      roughness: 0.95,
    });
    const bark = new THREE.MeshStandardMaterial({
      map: barkPbr.map,
      normalMap: barkPbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: barkPbr.roughnessMap,
      roughness: 0.92,
    });
    const pontoonDeck = new THREE.MeshStandardMaterial({
      map: clonedTex.pontoonDeck,
      bumpMap: clonedTex.pontoonDeck,
      bumpScale: 0.03,
      roughness: 0.88,
      color: '#f2ede6',
    });
    const pontoonJoist = new THREE.MeshStandardMaterial({
      color: '#2b2824',
      roughness: 0.9,
    });
    const boardwalk = new THREE.MeshStandardMaterial({
      map: clonedTex.boardwalk,
      bumpMap: clonedTex.boardwalk,
      bumpScale: 0.025,
      roughness: 0.9,
      color: '#e8e2d9',
    });
    const concrete = new THREE.MeshStandardMaterial({
      color: '#8d969e',
      roughness: 0.9,
      metalness: 0.04,
    });
    const hedge = new THREE.MeshStandardMaterial({
      map: clonedTex.hedgeFoliage,
      bumpMap: clonedTex.hedgeFoliage,
      bumpScale: 0.038,
      roughness: 0.92,
      color: '#ffffff',
    });
    const bush = new THREE.MeshStandardMaterial({
      map: clonedTex.bushFoliage,
      bumpMap: clonedTex.bushFoliage,
      bumpScale: 0.04,
      roughness: 0.9,
      color: '#ffffff',
    });
    const galvanized = new THREE.MeshStandardMaterial({
      color: '#b4c2d0',
      roughness: 0.28,
      metalness: 0.82,
    });
    const castIron = new THREE.MeshStandardMaterial({
      color: '#272f38',
      roughness: 0.5,
      metalness: 0.68,
    });
    const bollardBlue = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.36,
      metalness: 0.22,
    });
    const rope = new THREE.MeshStandardMaterial({
      color: '#343b45',
      roughness: 0.9,
    });
    const boatHullWhite = new THREE.MeshStandardMaterial({
      color: '#f0f4f8',
      roughness: 0.24,
      metalness: 0.1,
    });
    const boatStripeNavy = new THREE.MeshStandardMaterial({
      color: '#173152',
      roughness: 0.32,
      metalness: 0.2,
    });
    const boatWindow = new THREE.MeshPhysicalMaterial({
      color: '#131d2b',
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });
    const houseWindow = new THREE.MeshPhysicalMaterial({
      color: '#1f2d3d',
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      reflectivity: 0.92,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });
    const lifebuoyOrange = new THREE.MeshStandardMaterial({
      color: '#d9542b',
      roughness: 0.48,
    });
    const brickWall = new THREE.MeshStandardMaterial({
      map: clonedTex.brickWall,
      bumpMap: clonedTex.brickWall,
      bumpScale: 0.038,
      roughness: 0.9,
      color: '#ffffff',
    });
    const brickGable = new THREE.MeshStandardMaterial({
      map: clonedTex.brickGable,
      bumpMap: clonedTex.brickGable,
      bumpScale: 0.038,
      roughness: 0.9,
      color: '#ffffff',
    });
    const roofTiles = new THREE.MeshStandardMaterial({
      map: clonedTex.roofTiles,
      bumpMap: clonedTex.roofTiles,
      bumpScale: 0.048,
      roughness: 0.72,
      metalness: 0.08,
      color: '#ffffff',
    });
    const dormerTiles = new THREE.MeshStandardMaterial({
      map: clonedTex.dormerTiles,
      bumpMap: clonedTex.dormerTiles,
      bumpScale: 0.036,
      roughness: 0.74,
    });
    const houseTrimWhite = new THREE.MeshStandardMaterial({
      color: '#eceff3',
      roughness: 0.62,
    });
    const gutterZinc = new THREE.MeshStandardMaterial({
      color: '#46505c',
      roughness: 0.42,
      metalness: 0.65,
    });
    const lampGlow = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: 0.15,
      toneMapped: false,
    });
    const treelineRing = new THREE.MeshBasicMaterial({
      map: treelineTex,
      color: '#ffffff',
      transparent: false,
      alphaTest: 0.5,
      side: THREE.BackSide,
      depthWrite: true,
      fog: true,
    });
    const jettyAo = new THREE.MeshBasicMaterial({
      color: '#030b12',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    return {
      canalBed,
      bankGrassPort,
      bankGrassFar,
      grassTuft,
      reedStalk,
      reedHead,
      bark,
      pontoonDeck,
      pontoonJoist,
      boardwalk,
      concrete,
      hedge,
      bush,
      galvanized,
      castIron,
      bollardBlue,
      rope,
      boatHullWhite,
      boatStripeNavy,
      boatWindow,
      houseWindow,
      lifebuoyOrange,
      brickWall,
      brickGable,
      roofTiles,
      dormerTiles,
      houseTrimWhite,
      gutterZinc,
      lampGlow,
      treelineRing,
      jettyAo,
    };
  }, [canalBedTex, clonedTex, barkPbr, treelineTex]);

  // Build & populate grass tufts InstancedMesh synchronously before frame 0
  const grassTuftsMesh = useMemo(() => {
    const inst = new THREE.InstancedMesh(grassTuftGeo, mats.grassTuft, grassTufts.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < grassTufts.length; i++) {
      const t = grassTufts[i];
      dummy.position.set(...t.pos);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    inst.computeBoundingSphere();
    return inst;
  }, [grassTuftGeo, mats.grassTuft, grassTufts]);

  useEffect(() => {
    return () => {
      foliageMesh.dispose();
      grassTuftsMesh.dispose();
      waterNormal.dispose();
      waterBump.dispose();
      canalBedTex.dispose();
      disposePBRSet(barkPbr);
      Object.values(clonedTex).forEach((t) => t.dispose());
      foliageCardTex.dispose();
      treelineTex.dispose();
      foliageCardMat.dispose();
      mergedBarkGeo.dispose();
      foliageCardGeo.dispose();
      grassTuftGeo.dispose();
      cruiserHullGeo.dispose();
      cruiserCabinGeo.dispose();
      bargeHullGeo.dispose();
      gableMainGeo.dispose();
      gableSmallGeo.dispose();
      mooringRopes.forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [
    foliageMesh,
    grassTuftsMesh,
    waterNormal,
    waterBump,
    canalBedTex,
    barkPbr,
    clonedTex,
    foliageCardTex,
    treelineTex,
    foliageCardMat,
    mergedBarkGeo,
    foliageCardGeo,
    grassTuftGeo,
    cruiserHullGeo,
    cruiserCabinGeo,
    bargeHullGeo,
    gableMainGeo,
    gableSmallGeo,
    mooringRopes,
    mats,
  ]);

  // Continuous water drift, asynchronous boat buoyancy, rope flex & smooth ambiance interpolation
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-7.5 * dt);
    elapsedRef.current += dt;
    const t = elapsedRef.current;
    windUniform.current.value = t;

    waveOffset.current.x = (waveOffset.current.x + dt * 0.022) % 1;
    waveOffset.current.y = (waveOffset.current.y + dt * 0.015) % 1;
    waterNormal.offset.set(waveOffset.current.x, waveOffset.current.y);
    waterBump.offset.set(waveOffset.current.x * 1.15 + 0.14, -waveOffset.current.y * 0.9);

    if (waterMatRef.current) {
      const pulse = 0.34 + Math.sin(t * 0.9) * 0.048;
      waterMatRef.current.normalScale.set(pulse, pulse);
      waterMatRef.current.color.lerp(
        isNight ? MARINA_COLORS.waterNight : isSunset ? MARINA_COLORS.waterSunset : MARINA_COLORS.waterDay,
        alpha
      );
      waterMatRef.current.roughness = THREE.MathUtils.lerp(
        waterMatRef.current.roughness,
        isNight ? 0.08 : 0.09,
        alpha
      );
      waterMatRef.current.envMapIntensity = THREE.MathUtils.lerp(
        waterMatRef.current.envMapIntensity,
        isNight ? 1.1 : isSunset ? 1.58 : 1.5,
        alpha
      );
    }

    // Smoothly interpolate all marina material tints & window/lamp glows (0 shader recompiles)
    const foliageTintTarget = isNight
      ? MARINA_COLORS.nightTint
      : isSunset
        ? MARINA_COLORS.sunsetTint
        : MARINA_COLORS.white;
    mats.bankGrassPort.color.lerp(foliageTintTarget, alpha);
    mats.bankGrassFar.color.lerp(foliageTintTarget, alpha);
    mats.hedge.color.lerp(foliageTintTarget, alpha);
    mats.bush.color.lerp(foliageTintTarget, alpha);
    mats.grassTuft.color.lerp(
      isNight ? MARINA_COLORS.grassNight : isSunset ? MARINA_COLORS.grassSunset : MARINA_COLORS.grassDay,
      alpha
    );
    mats.reedStalk.color.lerp(
      isNight ? MARINA_COLORS.reedStalkNight : isSunset ? MARINA_COLORS.reedStalkSunset : MARINA_COLORS.reedStalkDay,
      alpha
    );
    mats.reedHead.color.lerp(isNight ? MARINA_COLORS.reedHeadNight : MARINA_COLORS.reedHeadDay, alpha);
    mats.pontoonDeck.color.lerp(isNight ? MARINA_COLORS.pontoonNight : MARINA_COLORS.pontoonDay, alpha);
    mats.boardwalk.color.lerp(isNight ? MARINA_COLORS.boardwalkNight : MARINA_COLORS.boardwalkDay, alpha);
    mats.concrete.color.lerp(isNight ? MARINA_COLORS.concreteNight : MARINA_COLORS.concreteDay, alpha);
    foliageCardMat.color.lerp(
      isNight ? MARINA_COLORS.foliageNight : isSunset ? MARINA_COLORS.foliageSunset : MARINA_COLORS.foliageDay,
      alpha
    );
    foliageCardMat.envMapIntensity = THREE.MathUtils.lerp(
      foliageCardMat.envMapIntensity,
      isNight ? 0.55 : 0.9,
      alpha
    );
    mats.brickWall.color.lerp(isNight ? MARINA_COLORS.brickNight : MARINA_COLORS.white, alpha);
    mats.brickGable.color.lerp(isNight ? MARINA_COLORS.brickNight : MARINA_COLORS.white, alpha);
    mats.roofTiles.color.lerp(isNight ? MARINA_COLORS.roofNight : MARINA_COLORS.white, alpha);
    mats.treelineRing.color.lerp(
      isNight ? MARINA_COLORS.treelineNight : isSunset ? MARINA_COLORS.treelineSunset : MARINA_COLORS.treelineDay,
      alpha
    );
    mats.canalBed.color.lerp(
      isNight ? MARINA_COLORS.canalBedNight : isSunset ? MARINA_COLORS.canalBedSunset : MARINA_COLORS.canalBedDay,
      alpha
    );
    mats.jettyAo.opacity = THREE.MathUtils.lerp(mats.jettyAo.opacity, isNight ? 0.42 : 0.3, alpha);

    mats.boatWindow.emissive.lerp(isWarmLit ? MARINA_COLORS.boatWinWarm : MARINA_COLORS.black, alpha);
    mats.boatWindow.emissiveIntensity = THREE.MathUtils.lerp(
      mats.boatWindow.emissiveIntensity,
      isNight ? 0.88 : isWarmLit ? 0.4 : 0,
      alpha
    );
    mats.houseWindow.emissive.lerp(isWarmLit ? MARINA_COLORS.houseWinWarm : MARINA_COLORS.black, alpha);
    mats.houseWindow.emissiveIntensity = THREE.MathUtils.lerp(
      mats.houseWindow.emissiveIntensity,
      isNight ? 1.15 : isWarmLit ? 0.45 : 0,
      alpha
    );
    mats.lampGlow.emissiveIntensity = THREE.MathUtils.lerp(
      mats.lampGlow.emissiveIntensity,
      isNight ? 3.2 : isWarmLit ? 1.8 : 0.15,
      alpha
    );

    if (cruiserRef.current) {
      cruiserRef.current.position.y = 0.04 + Math.sin(t * 1.18 + 2.3) * 0.032;
      cruiserRef.current.rotation.z = Math.sin(t * 0.96 + 1.1) * 0.014;
      cruiserRef.current.rotation.x = Math.cos(t * 0.78 + 0.5) * 0.008;
    }
    if (cruiser2Ref.current) {
      cruiser2Ref.current.position.y = 0.04 + Math.sin(t * 1.04 + 0.7) * 0.026;
      cruiser2Ref.current.rotation.z = Math.sin(t * 0.85 + 2.4) * 0.01;
    }
    if (bargeRef.current) {
      bargeRef.current.position.y = 0.03 + Math.sin(t * 0.82 + 4.1) * 0.018;
      bargeRef.current.rotation.z = Math.sin(t * 0.64 + 2.0) * 0.006;
    }
    if (ropesGroupRef.current) {
      ropesGroupRef.current.position.y = Math.sin(t * 0.92) * 0.012;
    }
    for (let i = 0; i < lampLightRefs.current.length; i++) {
      const l = lampLightRefs.current[i];
      if (!l) continue;
      const target = isWarmLit ? (isNight ? 3.2 : 1.3) * (1 + Math.sin(t * 1.3 + i * 1.9) * 0.08) : 0;
      l.intensity = THREE.MathUtils.lerp(l.intensity, target, alpha);
    }
  });

  // Helper: authentic Flemish brick house with tiled double-pitched roof, dormers, gutters, chimney & garden hedge
  const renderFlemishHouse = (
    key: string,
    pos: [number, number, number],
    w: number,
    d: number,
    h: number,
    isLarge: boolean
  ) => {
    const peakH = isLarge ? 2.55 : 2.35;
    const slopeLen = Math.hypot(w * 0.5 + 0.35, peakH + 0.12);
    const slopeAng = Math.atan2(peakH, w * 0.5);

    return (
      <group key={key} position={pos}>
        {/* Main Flemish brick walls */}
        <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow material={mats.brickWall}>
          <boxGeometry args={[w, h, d]} />
        </mesh>
        {/* Front & back triangular brick gable walls */}
        <mesh
          geometry={isLarge ? gableMainGeo : gableSmallGeo}
          position={[0, h, d * 0.5 - 0.12]}
          castShadow
          material={mats.brickGable}
        />
        <mesh
          geometry={isLarge ? gableMainGeo : gableSmallGeo}
          position={[0, h, -d * 0.5 + 0.12]}
          castShadow
          material={mats.brickGable}
        />

        {/* Double-pitched tiled roof slopes (roof-tiles.jpg) */}
        <mesh
          position={[w * 0.25 + 0.14, h + peakH * 0.5 - 0.04, 0]}
          rotation={[0, 0, -slopeAng]}
          castShadow
          receiveShadow
          material={mats.roofTiles}
        >
          <boxGeometry args={[slopeLen, 0.14, d + 0.55]} />
        </mesh>
        <mesh
          position={[-w * 0.25 - 0.14, h + peakH * 0.5 - 0.04, 0]}
          rotation={[0, 0, slopeAng]}
          castShadow
          receiveShadow
          material={mats.roofTiles}
        >
          <boxGeometry args={[slopeLen, 0.14, d + 0.55]} />
        </mesh>
        {/* Dark zinc roof ridge cap */}
        <mesh position={[0, h + peakH + 0.08, 0]} material={mats.gutterZinc}>
          <boxGeometry args={[0.24, 0.16, d + 0.62]} />
        </mesh>

        {/* Eaves gutter & vertical zinc downspout on canal-facing facade */}
        <mesh position={[w * 0.5 + 0.34, h - 0.04, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.gutterZinc}>
          <cylinderGeometry args={[0.065, 0.065, d + 0.56, 8]} />
        </mesh>
        <mesh position={[w * 0.5 + 0.08, h * 0.5, d * 0.45]} material={mats.gutterZinc}>
          <cylinderGeometry args={[0.045, 0.045, h, 8]} />
        </mesh>

        {/* Brick chimney stack */}
        <mesh position={[-0.65, h + peakH * 0.72, -1.4]} castShadow material={mats.brickGable}>
          <boxGeometry args={[0.62, 1.85, 0.62]} />
        </mesh>
        <mesh position={[-0.65, h + peakH * 0.72 + 0.96, -1.4]} material={mats.concrete}>
          <boxGeometry args={[0.72, 0.08, 0.72]} />
        </mesh>

        {/* Roof Dormer (lucarne) facing the canal */}
        <group position={[w * 0.28, h + 0.72, 0.6]}>
          <mesh castShadow material={mats.houseTrimWhite}>
            <boxGeometry args={[1.1, 1.05, 1.15]} />
          </mesh>
          <mesh position={[0.56, 0, 0]} material={mats.houseWindow}>
            <boxGeometry args={[0.04, 0.76, 0.82]} />
          </mesh>
          <mesh position={[0.04, 0.62, 0.34]} rotation={[0.48, 0, 0]} material={mats.dormerTiles}>
            <boxGeometry args={[1.28, 0.08, 0.78]} />
          </mesh>
          <mesh position={[0.04, 0.62, -0.34]} rotation={[-0.48, 0, 0]} material={mats.dormerTiles}>
            <boxGeometry args={[1.28, 0.08, 0.78]} />
          </mesh>
        </group>

        {/* Ground & upper windows with white trim, mullions & glossy glazing */}
        {[-2.0, 0, 2.0].map((wz, wi) => (
          <group key={wi} position={[w * 0.5 + 0.02, 2.05, wz]}>
            <mesh material={mats.houseTrimWhite}>
              <boxGeometry args={[0.08, 1.38, 1.04]} />
            </mesh>
            <mesh position={[0.025, 0, 0]} material={mats.houseWindow}>
              <boxGeometry args={[0.04, 1.18, 0.86]} />
            </mesh>
            {/* Cross mullion bars & sill */}
            <mesh position={[0.048, 0.06, 0]} material={mats.houseTrimWhite}>
              <boxGeometry args={[0.02, 0.05, 0.88]} />
            </mesh>
            <mesh position={[0.048, 0, 0]} material={mats.houseTrimWhite}>
              <boxGeometry args={[0.02, 1.18, 0.045]} />
            </mesh>
            <mesh position={[0.07, -0.71, 0]} material={mats.concrete}>
              <boxGeometry args={[0.16, 0.08, 1.16]} />
            </mesh>
          </group>
        ))}

        {/* Small garden hedge along the base of the house */}
        <mesh position={[w * 0.5 + 1.25, 0.52, 0]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[0.75, 1.05, d * 0.92]} />
        </mesh>
      </group>
    );
  };

  return (
    <group name="marina-environment">
      {/* Tighter woodland treeline horizon ring closing the backdrop right behind houses & far trees */}
      <mesh position={[1.5, 5.2, -1.0]} material={mats.treelineRing}>
        <cylinderGeometry args={[32, 32, 15.5, 48, 1, true]} />
      </mesh>

      {/* Expansive 220m x 220m 2-layer deep marina canal water (zero cutoff edges!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, -0.48, 0]} material={mats.canalBed}>
        <planeGeometry args={[220, 220]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, 0, 0]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshPhysicalMaterial
          ref={waterMatRef}
          color="#0f3644"
          normalMap={waterNormal}
          normalScale={waterNormalScale}
          bumpMap={waterBump}
          bumpScale={0.025}
          roughness={0.09}
          metalness={0.14}
          clearcoat={1.0}
          clearcoatRoughness={0.08}
          reflectivity={0.94}
          envMapIntensity={1.5}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Continuous wooden floating pontoon quay (extends cleanly past both houseboat & neighbor cruiser) */}
      <group name="port-floating-pontoon">
        <mesh position={[-3.48, 0.012, -8.5]} rotation={[-Math.PI / 2, 0, 0]} material={mats.jettyAo}>
          <planeGeometry args={[2.85, 31.2]} />
        </mesh>
        {[-4.45, -3.48, -2.5].map((jx) => (
          <mesh key={jx} position={[jx, 0.42, -8.5]} material={mats.pontoonJoist}>
            <boxGeometry args={[0.14, 0.1, 30.8]} />
          </mesh>
        ))}
        {/* Real seamless deck-wood.jpg timber pontoon deck */}
        <mesh position={[-3.48, 0.5, -8.5]} castShadow receiveShadow material={mats.pontoonDeck}>
          <boxGeometry args={[2.48, 0.08, 30.8]} />
        </mesh>
        {/* Concrete pontoon float drums */}
        {[-22.5, -18.5, -14.5, -10.5, -6.5, -2.5, 1.5, 5.5].map((fz) => (
          <mesh key={fz} position={[-3.48, 0.14, fz]} material={mats.concrete}>
            <boxGeometry args={[2.18, 0.54, 1.4]} />
          </mesh>
        ))}
        {/* Regular cast-iron marine mooring bollards all along the pontoon */}
        {[-22.0, -17.8, -14.0, -10.2, -5.8, -3.4, 3.1, 5.05].map((bz) => (
          <group key={bz} position={[-2.48, 0.55, bz]}>
            <mesh material={mats.castIron}>
              <boxGeometry args={[0.16, 0.03, 0.24]} />
            </mesh>
            <mesh position={[0, 0.07, 0]} material={mats.castIron}>
              <cylinderGeometry args={[0.045, 0.055, 0.12, 10]} />
            </mesh>
            <mesh position={[0, 0.135, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.castIron}>
              <cylinderGeometry args={[0.025, 0.025, 0.26, 8]} />
            </mesh>
          </group>
        ))}
        {/* Coiled spare ropes */}
        {[5.32, -11.2].map((rz) => (
          <group key={rz} position={[-2.78, 0.55, rz]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.rope}>
              <torusGeometry args={[0.18, 0.022, 8, 18]} />
            </mesh>
            <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rope}>
              <torusGeometry args={[0.13, 0.02, 8, 16]} />
            </mesh>
          </group>
        ))}
        {/* Flexing catenary mooring lines */}
        <group ref={ropesGroupRef}>
          {mooringRopes.map((geo, idx) => (
            <mesh key={idx} geometry={geo} material={mats.rope} />
          ))}
        </group>
        {/* Galvanized gangway safety rail */}
        <mesh position={[-4.55, 0.96, -4.6]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanized}>
          <cylinderGeometry args={[0.028, 0.028, 4.2, 10]} />
        </mesh>
        {[-6.6, -4.6, -2.6].map((pz) => (
          <mesh key={pz} position={[-4.55, 0.72, pz]} material={mats.galvanized}>
            <cylinderGeometry args={[0.028, 0.028, 0.5, 10]} />
          </mesh>
        ))}
        {/* Marina shore power & water pedestals */}
        {[4.15, -12.4].map((pz) => (
          <group key={pz} position={[-2.48, 0.89, pz]}>
            <mesh castShadow material={mats.galvanized}>
              <boxGeometry args={[0.22, 0.72, 0.22]} />
            </mesh>
            <mesh position={[0, 0.38, 0]} material={mats.castIron}>
              <boxGeometry args={[0.25, 0.05, 0.25]} />
            </mesh>
            <mesh position={[0.12, 0.08, 0]} material={mats.bollardBlue}>
              <boxGeometry args={[0.05, 0.14, 0.1]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Continuous Port-Side Embankment (200 m long x 90 m wide -> NEVER cut off!) */}
      <group name="port-canal-bank">
        {/* Continuous concrete quay retaining wall */}
        <mesh position={[-4.92, 0.24, 0]} receiveShadow material={mats.concrete}>
          <boxGeometry args={[0.48, 0.96, 200.0]} />
        </mesh>
        {/* Continuous natural grass embankment (bank-grass.jpg) */}
        <mesh position={[-49.5, 0.52, 0]} receiveShadow material={mats.bankGrassPort}>
          <boxGeometry args={[89.0, 0.9, 200.0]} />
        </mesh>
        {/* Gentle rolling grassy upper berm inland */}
        <mesh position={[-32.0, 1.55, 0]} rotation={[0, 0, -0.08]} receiveShadow material={mats.bankGrassPort}>
          <boxGeometry args={[42.0, 1.1, 200.0]} />
        </mesh>
        {/* Continuous wooden bank boardwalk (deck-wood.jpg) */}
        <mesh position={[-6.45, 0.99, 0]} receiveShadow material={mats.boardwalk}>
          <boxGeometry args={[1.68, 0.06, 120.0]} />
        </mesh>

        {/* Trimmed leafy hedges (foliage-dense.jpg) */}
        <mesh position={[-5.45, 1.32, -4.4]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[1.15, 0.72, 4.4]} />
        </mesh>
        <mesh position={[-8.8, 1.48, 2.2]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[1.05, 0.78, 11.5]} />
        </mesh>
        <mesh position={[-8.8, 1.48, -14.2]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[1.05, 0.78, 9.5]} />
        </mesh>

        {/* Integrated concrete boat launch ramp ahead of the pontoon */}
        <mesh position={[-5.2, 0.28, 12.6]} rotation={[0, 0, -0.14]} receiveShadow material={mats.concrete}>
          <boxGeometry args={[7.4, 0.28, 5.6]} />
        </mesh>

        {/* Regular marina quay lamp posts along the continuous boardwalk */}
        {[-22.0, -14.0, -6.2, 1.8, 8.6, 17.5].map((lz, i) => (
          <group key={lz} position={[-7.6, 1.0, lz]}>
            <mesh position={[0, 1.35, 0]} castShadow material={mats.galvanized}>
              <cylinderGeometry args={[0.038, 0.055, 2.7, 10]} />
            </mesh>
            <mesh position={[0, 2.72, 0]} material={mats.lampGlow}>
              <sphereGeometry args={[0.12, 12, 12]} />
            </mesh>
            <mesh position={[0, 2.86, 0]} material={mats.castIron}>
              <coneGeometry args={[0.18, 0.09, 12]} />
            </mesh>
            {/* Permanently mounted quay lamp point lights (lerped to 0 in Day -> 0 shader recompiles) */}
            {i >= 1 && i <= 3 && (
              <pointLight
                ref={(el) => {
                  lampLightRefs.current[i - 1] = el;
                }}
                position={[0.3, 2.55, 0]}
                color="#ffbe70"
                intensity={0}
                distance={8.0}
                decay={2}
              />
            )}
          </group>
        ))}

        {/* Authentic Flemish Brick Houses with tiled pitched roofs, dormers, gutters, chimneys & hedges */}
        {renderFlemishHouse('house-1', [-18.2, 1.0, 5.6], 5.6, 7.6, 3.8, true)}
        {renderFlemishHouse('house-2', [-18.8, 1.0, -5.8], 5.0, 6.8, 3.5, false)}
        {renderFlemishHouse('house-3', [-19.4, 1.0, -18.5], 5.6, 7.4, 3.7, true)}
      </group>

      {/* Continuous Far Opposite Canal Bank (200 m long x 85 m wide -> NEVER cut off!) */}
      <group name="far-canal-bank">
        <mesh position={[19.2, 0.22, 0]} receiveShadow material={mats.concrete}>
          <boxGeometry args={[0.42, 0.9, 200.0]} />
        </mesh>
        <mesh position={[61.5, 0.48, 0]} receiveShadow material={mats.bankGrassFar}>
          <boxGeometry args={[84.5, 0.92, 200.0]} />
        </mesh>
      </group>

      {/* Dense Organic Riverside Bushes using foliage-dense.jpg */}
      {BUSH_PLACEMENTS.map((b, idx) => (
        <group key={idx} position={b.pos} scale={b.scale}>
          <mesh castShadow receiveShadow material={mats.bush}>
            <dodecahedronGeometry args={[0.78, 1]} />
          </mesh>
          <mesh position={[0.45, -0.1, 0.35]} castShadow material={mats.bush}>
            <dodecahedronGeometry args={[0.55, 1]} />
          </mesh>
          <mesh position={[-0.42, -0.08, -0.32]} castShadow material={mats.bush}>
            <dodecahedronGeometry args={[0.58, 1]} />
          </mesh>
        </group>
      ))}

      {/* Multi-branch curved trees: bark trunks + layered wind-animated alpha-cutout leaf crowns (0 sphere cores) */}
      <mesh geometry={mergedBarkGeo} material={mats.bark} castShadow receiveShadow />
      <primitive object={foliageMesh} />

      {/* Instanced 3D meadow grass tufts on bank */}
      <primitive object={grassTuftsMesh} />

      {/* Dense animated waterfront reeds & cattails */}
      {REED_PLACEMENTS.map((r, idx) => (
        <ReedClump
          key={idx}
          position={r.pos}
          scale={r.scale}
          rotationY={r.rot}
          stalkMat={mats.reedStalk}
          headMat={mats.reedHead}
        />
      ))}

      {/* Sculpted neighboring pleasure cruiser #1 moored along the quay astern */}
      <group ref={cruiserRef} position={[0.1, 0.04, -14.0]} rotation={[0, Math.PI + 0.05, 0]}>
        <mesh geometry={cruiserHullGeo} castShadow receiveShadow material={mats.boatHullWhite} />
        <mesh position={[0, 0.56, 0.4]} material={mats.boatStripeNavy}>
          <boxGeometry args={[3.14, 0.14, 5.4]} />
        </mesh>
        <mesh position={[0, 0.98, 0.2]} material={mats.castIron}>
          <boxGeometry args={[3.16, 0.06, 5.8]} />
        </mesh>
        <mesh
          geometry={cruiserCabinGeo}
          position={[0, 0.96, 0.55]}
          castShadow
          receiveShadow
          material={mats.boatHullWhite}
        />
        <mesh position={[0, 1.44, -0.96]} rotation={[0.72, 0, 0]} material={mats.boatWindow}>
          <boxGeometry args={[2.1, 0.98, 0.05]} />
        </mesh>
        <mesh position={[0, 1.48, 0.85]} material={mats.boatWindow}>
          <boxGeometry args={[2.46, 0.44, 2.75]} />
        </mesh>
        <mesh position={[0, 2.38, 1.15]} castShadow material={mats.boatStripeNavy}>
          <boxGeometry args={[2.16, 0.07, 2.05]} />
        </mesh>
        {/* Radar arch & antenna mast */}
        <mesh position={[0, 2.15, 1.85]} rotation={[-0.25, 0, 0]} material={mats.boatHullWhite}>
          <boxGeometry args={[2.24, 0.14, 0.22]} />
        </mesh>
        <mesh position={[0, 2.68, 1.82]} material={mats.galvanized}>
          <cylinderGeometry args={[0.014, 0.02, 0.85, 6]} />
        </mesh>
        <mesh position={[0, 2.48, 1.85]} material={mats.boatHullWhite}>
          <cylinderGeometry args={[0.22, 0.22, 0.12, 12]} />
        </mesh>
        {[
          [-1.02, 2.05],
          [1.02, 2.05],
          [-1.02, 0.2],
          [1.02, 0.2],
        ].map(([sx, sz], i) => (
          <mesh key={i} position={[sx, 2.08, sz]} material={mats.galvanized}>
            <cylinderGeometry args={[0.02, 0.02, 0.62, 6]} />
          </mesh>
        ))}
        {/* Stainless bow pulpit & side guardrails */}
        {[
          [-0.95, -2.55],
          [0.95, -2.55],
          [-1.42, -1.0],
          [1.42, -1.0],
        ].map(([rx, rz], i) => (
          <mesh key={`st-${i}`} position={[rx, 1.24, rz]} material={mats.galvanized}>
            <cylinderGeometry args={[0.018, 0.018, 0.54, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 1.5, -2.55]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanized}>
          <cylinderGeometry args={[0.02, 0.02, 1.9, 8]} />
        </mesh>
        <mesh position={[-1.18, 1.5, -1.78]} rotation={[Math.PI / 2, 0, -0.28]} material={mats.galvanized}>
          <cylinderGeometry args={[0.02, 0.02, 1.65, 8]} />
        </mesh>
        <mesh position={[1.18, 1.5, -1.78]} rotation={[Math.PI / 2, 0, 0.28]} material={mats.galvanized}>
          <cylinderGeometry args={[0.02, 0.02, 1.65, 8]} />
        </mesh>
        {/* Hanging fenders & orange lifebuoy */}
        {[-1.5, 0.35, 2.05].map((fz, i) => (
          <mesh key={i} position={[-1.62, 0.48, fz]} material={mats.castIron}>
            <capsuleGeometry args={[0.11, 0.28, 6, 10]} />
          </mesh>
        ))}
        <mesh position={[-1.25, 1.42, 2.2]} rotation={[0, Math.PI / 2, 0]} material={mats.lifebuoyOrange}>
          <torusGeometry args={[0.24, 0.065, 8, 16]} />
        </mesh>
      </group>

      {/* Second moored pleasure boat further down the marina quay */}
      <group ref={cruiser2Ref} position={[0.4, 0.04, -24.5]} rotation={[0, Math.PI - 0.04, 0]} scale={0.9}>
        <mesh geometry={cruiserHullGeo} castShadow material={mats.boatHullWhite} />
        <mesh position={[0, 0.56, 0.4]} material={mats.boatStripeNavy}>
          <boxGeometry args={[3.14, 0.14, 5.4]} />
        </mesh>
        <mesh geometry={cruiserCabinGeo} position={[0, 0.96, 0.55]} castShadow material={mats.boatHullWhite} />
        <mesh position={[0, 1.48, 0.85]} material={mats.boatWindow}>
          <boxGeometry args={[2.46, 0.44, 2.75]} />
        </mesh>
      </group>

      {/* Heritage canal barge moored along the opposite marina bank */}
      <group ref={bargeRef} position={[16.5, 0.03, -8.5]} rotation={[0, -0.04, 0]}>
        <mesh geometry={bargeHullGeo} castShadow receiveShadow material={mats.boatStripeNavy} />
        <mesh position={[0, 1.15, -0.45]} castShadow material={mats.boatHullWhite}>
          <boxGeometry args={[2.25, 0.72, 8.2]} />
        </mesh>
        <mesh position={[0, 1.2, -0.45]} material={mats.boatWindow}>
          <boxGeometry args={[2.3, 0.34, 7.2]} />
        </mesh>
        <mesh position={[0, 1.66, -3.55]} castShadow material={mats.boatHullWhite}>
          <boxGeometry args={[1.9, 0.76, 2.25]} />
        </mesh>
        <mesh position={[0, 1.74, -3.55]} material={mats.boatWindow}>
          <boxGeometry args={[1.95, 0.38, 1.85]} />
        </mesh>
      </group>
    </group>
  );
}
