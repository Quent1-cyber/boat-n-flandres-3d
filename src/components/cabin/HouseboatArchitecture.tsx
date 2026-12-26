import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import {
  clonePBRForPanel,
  createInteriorParquetPBR,
  disposePBRSet,
} from '../../utils/proceduralTextures';

interface HouseboatArchitectureProps {
  ambiance: Ambiance;
  woodBase: PBRTextureSet;
  isLowPower: boolean;
}

interface WoodPanelSpec {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  uvW: number;
  uvH: number;
}

/**
 * Pierced architectural superstructure of Boat'n Flandres:
 * - Authentic multi-octave Perlin horizontal wood cladding PBR with exact real-meter UV repeat.
 * - Deep double-stepped dark anthracite aluminum mullions, rubber gaskets & sliding tracks.
 * - Sky-reflecting MeshPhysicalMaterial glazing revealing a richly furnished warm interior:
 *   oak parquet floor, corduroy sofa + cushions + legs, tripod cinema projection screen,
 *   tulip dining table + 4 transparent shell chairs + black tableware, matte kitchenette + sink/tap/hob/lamp,
 *   and breathing warm ceiling LEDs & exterior eaves lighting in Twilight/Night.
 */
const GLASS_DAY_COLOR = new THREE.Color('#d2e7f5');
const GLASS_NIGHT_COLOR = new THREE.Color('#7da6c7');
const FROSTED_DAY_EMISSIVE = new THREE.Color('#93c5fd');
const FROSTED_WARM_EMISSIVE = new THREE.Color('#3b82f6');
const PORTHOLE_DAY_COLOR = new THREE.Color('#313d4a');
const PORTHOLE_WARM_COLOR = new THREE.Color('#f4d3a1');
const PORTHOLE_DAY_EMISSIVE = new THREE.Color('#8da9be');
const PORTHOLE_WARM_EMISSIVE = new THREE.Color('#ffb35c');
const CINEMA_DAY_EMISSIVE = new THREE.Color('#ffffff');
const CINEMA_WARM_EMISSIVE = new THREE.Color('#9ec5f0');

export function HouseboatArchitecture({
  ambiance,
  woodBase,
  isLowPower,
}: HouseboatArchitectureProps) {
  const isWarmLit = ambiance === 'sunset' || ambiance === 'night';
  const isNight = ambiance === 'night';

  const interiorLight1Ref = useRef<THREE.PointLight>(null);
  const interiorLight2Ref = useRef<THREE.PointLight>(null);
  const bowLightRef = useRef<THREE.PointLight>(null);
  const portLightRef = useRef<THREE.PointLight>(null);
  const elapsedRef = useRef(0);

  const parquetPbr = useMemo(() => createInteriorParquetPBR(isLowPower ? 256 : 512), [isLowPower]);

  const woodPanels = useMemo<WoodPanelSpec[]>(
    () => [
      { id: 'stbd-aft', position: [1.86, 1.79, -1.525], size: [0.12, 2.46, 5.35], uvW: 5.35, uvH: 2.46 },
      { id: 'stbd-bow-pilaster', position: [1.86, 1.79, 3.79], size: [0.12, 2.46, 0.22], uvW: 0.22, uvH: 2.46 },
      { id: 'stbd-lintel', position: [1.86, 2.93, 2.415], size: [0.12, 0.18, 2.53], uvW: 2.53, uvH: 0.18 },
      { id: 'port-aft', position: [-1.86, 1.79, -1.525], size: [0.12, 2.46, 5.35], uvW: 5.35, uvH: 2.46 },
      { id: 'port-bow-pilaster', position: [-1.86, 1.79, 3.79], size: [0.12, 2.46, 0.22], uvW: 0.22, uvH: 2.46 },
      { id: 'port-lintel', position: [-1.86, 2.93, 2.415], size: [0.12, 0.18, 2.53], uvW: 2.53, uvH: 0.18 },
      { id: 'bow-left-return', position: [-1.84, 1.79, 3.86], size: [0.16, 2.46, 0.1], uvW: 0.16, uvH: 2.46 },
      { id: 'bow-right-return', position: [1.84, 1.79, 3.86], size: [0.16, 2.46, 0.1], uvW: 0.16, uvH: 2.46 },
      { id: 'bow-lintel', position: [0, 2.93, 3.86], size: [3.52, 0.18, 0.1], uvW: 3.52, uvH: 0.18 },
      { id: 'stern-left', position: [-0.86, 1.79, -4.14], size: [2.12, 2.46, 0.12], uvW: 2.12, uvH: 2.46 },
      { id: 'stern-right', position: [1.48, 1.79, -4.14], size: [0.88, 2.46, 0.12], uvW: 0.88, uvH: 2.46 },
      { id: 'stern-lintel', position: [0.62, 2.88, -4.14], size: [0.84, 0.28, 0.12], uvW: 0.84, uvH: 0.28 },
    ],
    []
  );

  const panelMaterials = useMemo(() => {
    return woodPanels.map((spec) => {
      const pbr = clonePBRForPanel(woodBase, spec.uvW, spec.uvH, 2.1, 1.28);
      const mat = new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        bumpMap: pbr.bumpMap,
        bumpScale: 0.016,
        roughnessMap: pbr.roughnessMap,
        roughness: 0.85,
        metalness: 0.02,
      });
      return { id: spec.id, pbr, mat };
    });
  }, [woodBase, woodPanels]);

  useEffect(() => {
    return () => {
      panelMaterials.forEach((entry) => {
        disposePBRSet(entry.pbr);
        entry.mat.dispose();
      });
    };
  }, [panelMaterials]);

  const mats = useMemo(() => {
    const anthracite = new THREE.MeshStandardMaterial({
      color: '#303842',
      roughness: 0.36,
      metalness: 0.58,
    });
    const gasket = new THREE.MeshStandardMaterial({
      color: '#181d23',
      roughness: 0.72,
      metalness: 0.12,
    });
    const darkSoffit = new THREE.MeshStandardMaterial({
      color: '#222931',
      roughness: 0.54,
      metalness: 0.38,
    });
    const chromeHandle = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.18,
      metalness: 0.92,
    });
    // Lightweight reflective glazing (NO transmission refraction pass -> 2x faster GPU frame time)
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#d2e7f5',
      roughness: 0.05,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.96,
      ior: 1.5,
      envMapIntensity: 1.7,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const frostedGlass = new THREE.MeshPhysicalMaterial({
      color: '#dce9f2',
      roughness: 0.62,
      metalness: 0.02,
      transparent: true,
      opacity: 0.86,
      emissive: new THREE.Color('#93c5fd'),
      emissiveIntensity: 0.05,
    });
    const portholeBackGlow = new THREE.MeshStandardMaterial({
      color: '#313d4a',
      emissive: new THREE.Color('#8da9be'),
      emissiveIntensity: 0.14,
      roughness: 0.55,
    });
    const interiorFloor = new THREE.MeshStandardMaterial({
      map: parquetPbr.map,
      normalMap: parquetPbr.normalMap,
      roughnessMap: parquetPbr.roughnessMap,
      roughness: 0.58,
      metalness: 0.04,
      emissive: new THREE.Color('#ffaa54'),
      emissiveIntensity: 0.02,
    });
    const interiorWall = new THREE.MeshStandardMaterial({
      color: '#e1d6c6',
      roughness: 0.8,
      emissive: new THREE.Color('#ffbc70'),
      emissiveIntensity: 0.04,
    });
    const interiorCeiling = new THREE.MeshStandardMaterial({
      color: '#f5f3ef',
      roughness: 0.25,
      metalness: 0.08,
      emissive: new THREE.Color('#ffd39e'),
      emissiveIntensity: 0.05,
    });
    const sofaCream = new THREE.MeshStandardMaterial({
      color: '#efe7da',
      roughness: 0.92,
      emissive: new THREE.Color('#ffb970'),
      emissiveIntensity: 0,
    });
    const cushionTerra = new THREE.MeshStandardMaterial({
      color: '#c65743',
      roughness: 0.88,
    });
    const cushionBlush = new THREE.MeshStandardMaterial({
      color: '#e0c2b8',
      roughness: 0.9,
    });
    const kitchenMatte = new THREE.MeshStandardMaterial({
      color: '#3c4349',
      roughness: 0.56,
      metalness: 0.18,
    });
    const woodWorktop = new THREE.MeshStandardMaterial({
      color: '#d4a66e',
      roughness: 0.48,
    });
    const amberLamp = new THREE.MeshStandardMaterial({
      color: '#b84b1c',
      emissive: new THREE.Color('#ff8028'),
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    const chairClear = new THREE.MeshPhysicalMaterial({
      color: '#dce8f2',
      roughness: 0.12,
      transparent: true,
      opacity: 0.58,
    });
    const blackTableware = new THREE.MeshStandardMaterial({
      color: '#1b2128',
      roughness: 0.4,
    });
    const hobGlass = new THREE.MeshStandardMaterial({
      color: '#101419',
      roughness: 0.12,
      metalness: 0.35,
    });
    const screenFrame = new THREE.MeshStandardMaterial({
      color: '#1d232b',
      roughness: 0.52,
      metalness: 0.45,
    });
    const cinemaCanvas = new THREE.MeshStandardMaterial({
      color: '#f2f5f9',
      roughness: 0.65,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.04,
    });
    const plantGreen = new THREE.MeshStandardMaterial({
      color: '#3d6e35',
      roughness: 0.85,
    });
    const ledEmissive = new THREE.MeshStandardMaterial({
      color: '#fff6e3',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: 0.4,
      toneMapped: false,
    });

    return {
      anthracite,
      gasket,
      darkSoffit,
      chromeHandle,
      glass,
      frostedGlass,
      portholeBackGlow,
      interiorFloor,
      interiorWall,
      interiorCeiling,
      sofaCream,
      cushionTerra,
      cushionBlush,
      kitchenMatte,
      woodWorktop,
      amberLamp,
      chairClear,
      blackTableware,
      hobGlass,
      screenFrame,
      cinemaCanvas,
      plantGreen,
      ledEmissive,
    };
  }, [parquetPbr]);

  useEffect(() => {
    return () => {
      disposePBRSet(parquetPbr);
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [parquetPbr, mats]);

  // Smoothly interpolate all interior/glass materials & permanently mounted point lights (0 shader recompiles)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-7.5 * dt);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    mats.glass.color.lerp(isNight ? GLASS_NIGHT_COLOR : GLASS_DAY_COLOR, alpha);
    mats.glass.opacity = THREE.MathUtils.lerp(mats.glass.opacity, isNight ? 0.26 : 0.34, alpha);
    mats.glass.envMapIntensity = THREE.MathUtils.lerp(
      mats.glass.envMapIntensity,
      isNight ? 1.15 : 1.7,
      alpha
    );

    mats.frostedGlass.emissive.lerp(
      isWarmLit ? FROSTED_WARM_EMISSIVE : FROSTED_DAY_EMISSIVE,
      alpha
    );
    mats.frostedGlass.emissiveIntensity = THREE.MathUtils.lerp(
      mats.frostedGlass.emissiveIntensity,
      isNight ? 0.62 : isWarmLit ? 0.34 : 0.05,
      alpha
    );

    mats.portholeBackGlow.color.lerp(isWarmLit ? PORTHOLE_WARM_COLOR : PORTHOLE_DAY_COLOR, alpha);
    mats.portholeBackGlow.emissive.lerp(
      isWarmLit ? PORTHOLE_WARM_EMISSIVE : PORTHOLE_DAY_EMISSIVE,
      alpha
    );
    mats.portholeBackGlow.emissiveIntensity = THREE.MathUtils.lerp(
      mats.portholeBackGlow.emissiveIntensity,
      isNight ? 1.7 : isWarmLit ? 1.08 : 0.14,
      alpha
    );

    mats.interiorFloor.emissiveIntensity = THREE.MathUtils.lerp(
      mats.interiorFloor.emissiveIntensity,
      isNight ? 0.18 : isWarmLit ? 0.1 : 0.02,
      alpha
    );
    mats.interiorWall.emissiveIntensity = THREE.MathUtils.lerp(
      mats.interiorWall.emissiveIntensity,
      isNight ? 0.46 : isWarmLit ? 0.26 : 0.04,
      alpha
    );
    mats.interiorCeiling.emissiveIntensity = THREE.MathUtils.lerp(
      mats.interiorCeiling.emissiveIntensity,
      isNight ? 0.42 : isWarmLit ? 0.24 : 0.05,
      alpha
    );
    mats.sofaCream.emissiveIntensity = THREE.MathUtils.lerp(
      mats.sofaCream.emissiveIntensity,
      isNight ? 0.22 : isWarmLit ? 0.12 : 0,
      alpha
    );
    mats.amberLamp.emissiveIntensity = THREE.MathUtils.lerp(
      mats.amberLamp.emissiveIntensity,
      isWarmLit ? 2.1 : 0.25,
      alpha
    );
    mats.cinemaCanvas.emissive.lerp(
      isWarmLit ? CINEMA_WARM_EMISSIVE : CINEMA_DAY_EMISSIVE,
      alpha
    );
    mats.cinemaCanvas.emissiveIntensity = THREE.MathUtils.lerp(
      mats.cinemaCanvas.emissiveIntensity,
      isNight ? 0.68 : isWarmLit ? 0.36 : 0.04,
      alpha
    );
    mats.ledEmissive.emissiveIntensity = THREE.MathUtils.lerp(
      mats.ledEmissive.emissiveIntensity,
      isNight ? 3.5 : isWarmLit ? 2.3 : 0.4,
      alpha
    );

    const breatheA = 1 + Math.sin(t * 1.15) * 0.08;
    const breatheB = 1 + Math.sin(t * 0.85 + 1.4) * 0.07;

    if (interiorLight1Ref.current) {
      const target = isWarmLit ? (isNight ? 11.2 : 4.8) * breatheA : 0;
      interiorLight1Ref.current.intensity = THREE.MathUtils.lerp(
        interiorLight1Ref.current.intensity,
        target,
        alpha
      );
    }
    if (interiorLight2Ref.current) {
      const target = isWarmLit ? (isNight ? 6.8 : 2.9) * breatheB : 0;
      interiorLight2Ref.current.intensity = THREE.MathUtils.lerp(
        interiorLight2Ref.current.intensity,
        target,
        alpha
      );
    }
    if (bowLightRef.current) {
      const target = isWarmLit ? (isNight ? 6.0 : 2.6) * breatheB : 0;
      bowLightRef.current.intensity = THREE.MathUtils.lerp(
        bowLightRef.current.intensity,
        target,
        alpha
      );
    }
    if (portLightRef.current) {
      const target = isWarmLit ? (isNight ? 6.6 : 2.7) * breatheA : 0;
      portLightRef.current.intensity = THREE.MathUtils.lerp(
        portLightRef.current.intensity,
        target,
        alpha
      );
    }
  });

  const renderPorthole = (
    key: string,
    x: number,
    y: number,
    z: number,
    sideSign: 1 | -1,
    frosted = false
  ) => (
    <group
      key={key}
      position={[x + sideSign * 0.022, y, z]}
      rotation={[0, sideSign === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
    >
      <mesh castShadow material={mats.anthracite}>
        <torusGeometry args={[0.355, 0.056, 16, 32]} />
      </mesh>
      <mesh position={[0, 0, 0.02]} material={mats.gasket}>
        <torusGeometry args={[0.302, 0.02, 10, 28]} />
      </mesh>
      <mesh position={[0, 0, 0.012]} material={frosted ? mats.frostedGlass : mats.portholeBackGlow}>
        <circleGeometry args={[0.292, 28]} />
      </mesh>
      {!frosted && (
        <mesh position={[0, 0, 0.036]} material={mats.glass}>
          <circleGeometry args={[0.292, 28]} />
        </mesh>
      )}
      <mesh position={[-0.08, -0.315, 0.052]} material={mats.chromeHandle}>
        <boxGeometry args={[0.044, 0.072, 0.03]} />
      </mesh>
      <mesh position={[0.08, -0.315, 0.052]} material={mats.chromeHandle}>
        <boxGeometry args={[0.044, 0.072, 0.03]} />
      </mesh>
      <mesh position={[0.03, 0.315, 0.058]} material={mats.chromeHandle}>
        <boxGeometry args={[0.11, 0.025, 0.025]} />
      </mesh>
    </group>
  );

  const renderSideBay = (sideSign: 1 | -1) => {
    const x = sideSign * 1.88;
    const zCenter = 2.415;
    const span = 2.53;
    const paneW = span / 3;
    const h = 2.22;
    const yCenter = 1.73;

    return (
      <group key={`side-bay-${sideSign}`} name={`side-bay-${sideSign > 0 ? 'stbd' : 'port'}`}>
        <mesh position={[x, 0.6, zCenter]} material={mats.anthracite}>
          <boxGeometry args={[0.13, 0.08, span + 0.08]} />
        </mesh>
        <mesh position={[x, 2.84, zCenter]} material={mats.anthracite}>
          <boxGeometry args={[0.13, 0.08, span + 0.08]} />
        </mesh>
        <mesh position={[x, 0.645, zCenter]} material={mats.gasket}>
          <boxGeometry args={[0.07, 0.022, span]} />
        </mesh>
        <mesh position={[x, 2.795, zCenter]} material={mats.gasket}>
          <boxGeometry args={[0.07, 0.022, span]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} position={[x, yCenter, 1.15 + i * paneW]}>
            <mesh castShadow material={mats.anthracite}>
              <boxGeometry args={[0.125, h + 0.04, 0.075]} />
            </mesh>
            <mesh position={[sideSign * 0.058, 0, 0]} material={mats.gasket}>
              <boxGeometry args={[0.015, h, 0.045]} />
            </mesh>
          </group>
        ))}
        <mesh position={[x, yCenter, zCenter]} material={mats.glass}>
          <boxGeometry args={[0.022, h - 0.06, span - 0.06]} />
        </mesh>
      </group>
    );
  };

  return (
    <group name="houseboat-architecture">
      {/* All pierced exterior wood cladding panels */}
      {woodPanels.map((spec, idx) => (
        <mesh
          key={spec.id}
          position={spec.position}
          castShadow
          receiveShadow
          material={panelMaterials[idx].mat}
        >
          <boxGeometry args={spec.size} />
        </mesh>
      ))}

      {/* Anthracite corner trims */}
      {[
        [-1.925, 3.905],
        [1.925, 3.905],
        [-1.925, -4.205],
        [1.925, -4.205],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 1.79, cz]} castShadow material={mats.anthracite}>
          <boxGeometry args={[0.085, 2.48, 0.085]} />
        </mesh>
      ))}

      {/* Bow 4-panel anthracite sliding glass bay */}
      <group name="bow-sliding-bay">
        <mesh position={[0, 0.6, 3.86]} material={mats.anthracite}>
          <boxGeometry args={[3.58, 0.085, 0.14]} />
        </mesh>
        <mesh position={[0, 2.84, 3.86]} material={mats.anthracite}>
          <boxGeometry args={[3.58, 0.085, 0.14]} />
        </mesh>
        <mesh position={[0, 0.648, 3.87]} material={mats.chromeHandle}>
          <boxGeometry args={[3.44, 0.012, 0.035]} />
        </mesh>
        {[-1.75, -0.88, 0.0, 0.88, 1.75].map((mx, i) => (
          <group key={i} position={[mx, 1.72, 3.86]}>
            <mesh castShadow material={mats.anthracite}>
              <boxGeometry args={[0.075, 2.26, 0.125]} />
            </mesh>
            <mesh position={[0, 0, 0.06]} material={mats.gasket}>
              <boxGeometry args={[0.042, 2.2, 0.015]} />
            </mesh>
          </group>
        ))}
        <mesh position={[-0.08, 1.66, 3.94]} material={mats.chromeHandle}>
          <boxGeometry args={[0.022, 0.24, 0.038]} />
        </mesh>
        <mesh position={[0.08, 1.66, 3.94]} material={mats.chromeHandle}>
          <boxGeometry args={[0.022, 0.24, 0.038]} />
        </mesh>
        <mesh position={[0, 1.72, 3.86]} material={mats.glass}>
          <boxGeometry args={[3.46, 2.16, 0.024]} />
        </mesh>
      </group>

      {renderSideBay(1)}
      {renderSideBay(-1)}

      {/* Stern glazed rear door (Cabine 2) */}
      <group name="stern-glazed-door">
        <mesh position={[0.62, 0.6, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.88, 0.07, 0.13]} />
        </mesh>
        <mesh position={[0.62, 2.74, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.88, 0.07, 0.13]} />
        </mesh>
        <mesh position={[0.21, 1.67, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.075, 2.16, 0.13]} />
        </mesh>
        <mesh position={[1.03, 1.67, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.075, 2.16, 0.13]} />
        </mesh>
        <mesh position={[0.62, 1.67, -4.14]} material={mats.glass}>
          <boxGeometry args={[0.76, 2.06, 0.024]} />
        </mesh>
        <mesh position={[0.29, 1.62, -4.22]} material={mats.chromeHandle}>
          <boxGeometry args={[0.1, 0.024, 0.032]} />
        </mesh>
      </group>

      {/* 5 Marine Portholes */}
      {renderPorthole('stbd-dining', 1.92, 1.98, 0.22, 1, false)}
      {renderPorthole('stbd-bath', 1.92, 1.98, -1.18, 1, true)}
      {renderPorthole('stbd-cabine2', 1.92, 1.98, -2.95, 1, false)}
      {renderPorthole('port-kitchen', -1.92, 1.98, 0.12, -1, false)}
      {renderPorthole('port-cabine1', -1.92, 1.98, -2.48, -1, false)}

      {/* Richly Furnished Warm Interior Visible Behind Panoramic Glazing */}
      <group name="interior-living-room">
        {/* Textured oak parquet floor & glossy white ceiling */}
        <mesh position={[0, 0.59, -0.15]} receiveShadow material={mats.interiorFloor}>
          <boxGeometry args={[3.56, 0.04, 7.8]} />
        </mesh>
        <mesh position={[0, 2.95, -0.15]} material={mats.interiorCeiling}>
          <boxGeometry args={[3.56, 0.04, 7.8]} />
        </mesh>
        {/* Aft corridor bulkheads */}
        <mesh position={[-1.12, 1.77, -0.78]} material={mats.interiorWall}>
          <boxGeometry args={[1.34, 2.34, 0.08]} />
        </mesh>
        <mesh position={[1.12, 1.77, -0.78]} material={mats.interiorWall}>
          <boxGeometry args={[1.34, 2.34, 0.08]} />
        </mesh>
        <mesh position={[0, 1.77, -2.55]} material={mats.interiorWall}>
          <boxGeometry args={[3.5, 2.34, 0.08]} />
        </mesh>

        {/* Sculpted cream corduroy sofa with wooden legs, cushions & folded throw */}
        <group position={[-1.22, 0.61, 2.38]}>
          {/* Wooden plinth & tapered legs */}
          {[
            [-0.36, -0.92],
            [0.36, -0.92],
            [-0.36, 0.92],
            [0.36, 0.92],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.07, lz]} material={mats.woodWorktop}>
              <cylinderGeometry args={[0.026, 0.018, 0.14, 8]} />
            </mesh>
          ))}
          <mesh position={[0, 0.16, 0]} material={mats.woodWorktop}>
            <boxGeometry args={[0.82, 0.05, 2.02]} />
          </mesh>
          {/* Two generous corduroy seat cushions */}
          <mesh position={[0.02, 0.28, -0.5]} castShadow material={mats.sofaCream}>
            <boxGeometry args={[0.84, 0.2, 0.98]} />
          </mesh>
          <mesh position={[0.02, 0.28, 0.5]} castShadow material={mats.sofaCream}>
            <boxGeometry args={[0.84, 0.2, 0.98]} />
          </mesh>
          {/* Armrests & slanted backrest cushions */}
          <mesh position={[0.02, 0.36, 1.02]} material={mats.sofaCream}>
            <boxGeometry args={[0.78, 0.24, 0.16]} />
          </mesh>
          <mesh position={[0.02, 0.36, -1.02]} material={mats.sofaCream}>
            <boxGeometry args={[0.78, 0.24, 0.16]} />
          </mesh>
          <mesh position={[-0.32, 0.56, -0.48]} rotation={[0, 0, -0.14]} material={mats.sofaCream}>
            <boxGeometry args={[0.2, 0.44, 0.94]} />
          </mesh>
          <mesh position={[-0.32, 0.56, 0.48]} rotation={[0, 0, -0.14]} material={mats.sofaCream}>
            <boxGeometry args={[0.2, 0.44, 0.94]} />
          </mesh>
          {/* Terracotta & blush decorative cushions + folded blanket */}
          <mesh position={[-0.12, 0.54, 0.56]} rotation={[0.15, 0.25, -0.22]} material={mats.cushionTerra}>
            <boxGeometry args={[0.13, 0.34, 0.36]} />
          </mesh>
          <mesh position={[-0.12, 0.54, -0.52]} rotation={[-0.12, -0.2, -0.2]} material={mats.cushionTerra}>
            <boxGeometry args={[0.13, 0.34, 0.36]} />
          </mesh>
          <mesh position={[-0.1, 0.48, 0.8]} rotation={[0.2, 0.35, -0.15]} material={mats.cushionBlush}>
            <boxGeometry args={[0.11, 0.28, 0.28]} />
          </mesh>
          <mesh position={[0.06, 0.41, 0.02]} material={mats.cushionBlush}>
            <boxGeometry args={[0.42, 0.06, 0.46]} />
          </mesh>
        </group>

        {/* Nesting glass coffee tables + potted succulent */}
        <group position={[0.0, 0.61, 2.65]}>
          <mesh position={[0, 0.36, 0]} material={mats.chairClear}>
            <boxGeometry args={[0.44, 0.025, 0.44]} />
          </mesh>
          <mesh position={[-0.21, 0.18, 0]} material={mats.chairClear}>
            <boxGeometry args={[0.025, 0.36, 0.44]} />
          </mesh>
          <mesh position={[0.21, 0.18, 0]} material={mats.chairClear}>
            <boxGeometry args={[0.025, 0.36, 0.44]} />
          </mesh>
          <mesh position={[0, 0.43, 0]} material={mats.sofaCream}>
            <cylinderGeometry args={[0.065, 0.055, 0.11, 10]} />
          </mesh>
          <mesh position={[0, 0.53, 0]} material={mats.plantGreen}>
            <coneGeometry args={[0.06, 0.15, 7]} />
          </mesh>
        </group>

        {/* Home-Cinema Tripod Projection Screen angled facing the corduroy sofa */}
        <group position={[1.28, 0.61, 2.35]} rotation={[0, -Math.PI / 2 + 0.18, 0]}>
          {/* Tripod center pole & 3 splayed legs */}
          <mesh position={[0, 0.55, 0]} material={mats.screenFrame}>
            <cylinderGeometry args={[0.018, 0.022, 1.1, 8]} />
          </mesh>
          {[0, 2.09, 4.18].map((a, idx) => (
            <mesh
              key={idx}
              position={[Math.sin(a) * 0.22, 0.18, Math.cos(a) * 0.22]}
              rotation={[Math.cos(a) * 0.58, 0, -Math.sin(a) * 0.58]}
              material={mats.screenFrame}
            >
              <cylinderGeometry args={[0.012, 0.012, 0.48, 6]} />
            </mesh>
          ))}
          {/* Black bordered cinema projection screen */}
          <mesh position={[0, 1.18, 0]} castShadow material={mats.screenFrame}>
            <boxGeometry args={[1.22, 0.72, 0.032]} />
          </mesh>
          <mesh position={[0, 1.18, 0.018]} material={mats.cinemaCanvas}>
            <planeGeometry args={[1.14, 0.64]} />
          </mesh>
        </group>

        {/* Round tulip dining table + 4 sculpted transparent chairs + black tableware */}
        <group position={[1.02, 0.61, 0.22]}>
          <mesh position={[0, 0.36, 0]} material={mats.anthracite}>
            <cylinderGeometry args={[0.045, 0.24, 0.72, 14]} />
          </mesh>
          <mesh position={[0, 0.73, 0]} material={mats.woodWorktop}>
            <cylinderGeometry args={[0.48, 0.48, 0.04, 20]} />
          </mesh>
          {[
            [0.24, 0],
            [-0.24, 0],
            [0, 0.24],
            [0, -0.24],
          ].map(([px, pz], idx) => (
            <mesh key={idx} position={[px, 0.765, pz]} material={mats.blackTableware}>
              <cylinderGeometry args={[0.1, 0.09, 0.022, 12]} />
            </mesh>
          ))}
          {[
            { pos: [0.56, 0, 0.16] as [number, number, number], ry: -Math.PI / 2 - 0.25 },
            { pos: [-0.56, 0, -0.16] as [number, number, number], ry: Math.PI / 2 - 0.25 },
            { pos: [0.16, 0, 0.56] as [number, number, number], ry: Math.PI + 0.25 },
            { pos: [-0.16, 0, -0.56] as [number, number, number], ry: 0.25 },
          ].map((chair, idx) => (
            <group key={idx} position={chair.pos} rotation={[0, chair.ry, 0]}>
              <mesh position={[0, 0.44, 0]} material={mats.chairClear}>
                <boxGeometry args={[0.34, 0.04, 0.34]} />
              </mesh>
              <mesh position={[0, 0.64, -0.15]} rotation={[-0.12, 0, 0]} material={mats.chairClear}>
                <boxGeometry args={[0.32, 0.36, 0.035]} />
              </mesh>
              <mesh position={[0, 0.22, 0]} material={mats.woodWorktop}>
                <cylinderGeometry args={[0.03, 0.15, 0.44, 6]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Woven white floor pouf near starboard panoramic window */}
        <mesh position={[1.12, 0.76, 1.55]} material={mats.sofaCream}>
          <cylinderGeometry args={[0.3, 0.34, 0.28, 16]} />
        </mesh>

        {/* Detailed matte anthracite kitchenette counter + black sink + gooseneck faucet + induction hob + coffee machine */}
        <group position={[-1.42, 0.61, 0.12]}>
          <mesh position={[0, 0.44, 0]} material={mats.kitchenMatte}>
            <boxGeometry args={[0.62, 0.88, 1.72]} />
          </mesh>
          <mesh position={[0, 0.9, 0]} material={mats.woodWorktop}>
            <boxGeometry args={[0.66, 0.05, 1.76]} />
          </mesh>
          {/* Recessed black sink + gooseneck tap */}
          <mesh position={[0.02, 0.928, 0.04]} material={mats.blackTableware}>
            <boxGeometry args={[0.38, 0.02, 0.44]} />
          </mesh>
          <mesh position={[-0.14, 1.07, 0.04]} material={mats.blackTableware}>
            <cylinderGeometry args={[0.015, 0.018, 0.26, 8]} />
          </mesh>
          <mesh position={[-0.08, 1.19, 0.04]} rotation={[0, 0, Math.PI / 2]} material={mats.blackTableware}>
            <cylinderGeometry args={[0.014, 0.014, 0.14, 8]} />
          </mesh>
          {/* 2-zone black induction glass hob */}
          <mesh position={[0.02, 0.93, -0.52]} material={mats.hobGlass}>
            <boxGeometry args={[0.42, 0.015, 0.34]} />
          </mesh>
          {/* Krups capsule coffee machine */}
          <mesh position={[-0.04, 1.06, -0.78]} material={mats.anthracite}>
            <boxGeometry args={[0.16, 0.24, 0.12]} />
          </mesh>
          {/* Glowing amber Kartell lamp */}
          <mesh position={[0.04, 1.08, 0.58]} material={mats.amberLamp}>
            <cylinderGeometry args={[0.06, 0.095, 0.28, 10]} />
          </mesh>
          {/* Upper cabinets & under-cabinet LED bar */}
          <mesh position={[-0.08, 1.96, 0]} material={mats.kitchenMatte}>
            <boxGeometry args={[0.42, 0.56, 1.72]} />
          </mesh>
          <mesh position={[0.04, 1.67, 0]} material={mats.ledEmissive}>
            <boxGeometry args={[0.03, 0.015, 1.6]} />
          </mesh>
        </group>

        {/* Linear ceiling LED strips */}
        <mesh position={[-1.02, 2.91, 1.5]} material={mats.ledEmissive}>
          <boxGeometry args={[0.04, 0.02, 4.4]} />
        </mesh>
        <mesh position={[1.02, 2.91, 1.5]} material={mats.ledEmissive}>
          <boxGeometry args={[0.04, 0.02, 4.4]} />
        </mesh>

        {/* Permanently mounted warm interior lights (lerped to 0 in Day -> 0 shader recompiles) */}
        <pointLight
          ref={interiorLight1Ref}
          position={[0.0, 2.45, 2.2]}
          color="#ffb766"
          intensity={0}
          distance={10.5}
          decay={1.8}
        />
        <pointLight
          ref={interiorLight2Ref}
          position={[-0.2, 2.35, -0.4]}
          color="#ffae59"
          intensity={0}
          distance={8.5}
          decay={1.8}
        />
      </group>

      {/* Overhanging dark anthracite roof fascia, slatted bow soffit & recessed spotlights */}
      <group name="roof-overhang-fascia">
        {/* Main roof slab from bow (+5.07) back to rear cabin wall line (-4.18) */}
        <mesh position={[0, 3.11, 0.445]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[4.18, 0.18, 9.25]} />
        </mesh>
        {/* Stern roof overhang split around the rooftop staircase cutout (x: -1.58..-0.44, z: -4.68..-4.18) */}
        <mesh position={[0.825, 3.11, -4.43]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[2.53, 0.18, 0.5]} />
        </mesh>
        <mesh position={[-1.835, 3.11, -4.43]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[0.51, 0.18, 0.5]} />
        </mesh>
        {/* Clean dark coping trim framing the stairwell notch inner & side edges */}
        <mesh position={[-1.01, 3.21, -4.165]} material={mats.gasket}>
          <boxGeometry args={[1.18, 0.03, 0.03]} />
        </mesh>
        <mesh position={[-0.425, 3.21, -4.43]} material={mats.gasket}>
          <boxGeometry args={[0.03, 0.03, 0.52]} />
        </mesh>
        <mesh position={[-1.595, 3.21, -4.43]} material={mats.gasket}>
          <boxGeometry args={[0.03, 0.03, 0.52]} />
        </mesh>
        <mesh position={[0, 3.21, 5.05]} material={mats.gasket}>
          <boxGeometry args={[4.2, 0.04, 0.06]} />
        </mesh>
        <mesh position={[0, 3.01, 4.45]} material={mats.darkSoffit}>
          <boxGeometry args={[4.02, 0.02, 1.15]} />
        </mesh>
        {[-1.6, -1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2, 1.6].map((sx) => (
          <mesh key={sx} position={[sx, 2.996, 4.45]} material={mats.gasket}>
            <boxGeometry args={[0.02, 0.012, 1.12]} />
          </mesh>
        ))}

        {/* 3 recessed warm spotlights under bow overhang */}
        {[-1.25, 0, 1.25].map((sx, idx) => (
          <group key={idx} position={[sx, 2.994, 4.68]}>
            <mesh material={mats.anthracite}>
              <cylinderGeometry args={[0.075, 0.075, 0.015, 14]} />
            </mesh>
            <mesh position={[0, -0.008, 0]} material={mats.ledEmissive}>
              <cylinderGeometry args={[0.048, 0.048, 0.012, 12]} />
            </mesh>
          </group>
        ))}

        {/* Continuous warm LED strip along port eave */}
        <mesh position={[-1.99, 3.01, -0.35]} material={mats.ledEmissive}>
          <boxGeometry args={[0.035, 0.025, 7.8]} />
        </mesh>

        {/* Permanently mounted exterior eaves lights (lerped to 0 in Day -> 0 shader recompiles) */}
        <pointLight
          ref={bowLightRef}
          position={[0, 2.86, 4.75]}
          color="#ffbe73"
          intensity={0}
          distance={8.0}
          decay={2}
        />
        <pointLight
          ref={portLightRef}
          position={[-2.45, 2.85, -0.8]}
          color="#ffb15c"
          intensity={0}
          distance={8.5}
          decay={2}
        />
      </group>
    </group>
  );
}
