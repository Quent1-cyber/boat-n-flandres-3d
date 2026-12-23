import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import {
  clonePBRForPanel,
  createWaterNormalMap,
  disposePBRSet,
} from '../../utils/proceduralTextures';

interface MarinaEnvironmentProps {
  ambiance: Ambiance;
  deckBase: PBRTextureSet;
  isLowPower: boolean;
}

const WATER_COLORS: Record<Ambiance, { color: string; roughness: number; metalness: number }> = {
  day: { color: '#2b5870', roughness: 0.14, metalness: 0.32 },
  sunset: { color: '#293e58', roughness: 0.16, metalness: 0.38 },
  night: { color: '#0b1829', roughness: 0.12, metalness: 0.45 },
  snow: { color: '#385468', roughness: 0.18, metalness: 0.28 },
};

const BANK_TREES: Array<{ x: number; z: number; scale: number; phase: number }> = [
  { x: -11.5, z: -7.5, scale: 1.15, phase: 0.2 },
  { x: -13.2, z: -1.8, scale: 1.32, phase: 1.4 },
  { x: -10.8, z: 3.4, scale: 1.05, phase: 2.3 },
  { x: -14.8, z: 9.8, scale: 1.25, phase: 0.9 },
  { x: 18.5, z: -9.5, scale: 1.35, phase: 1.9 },
  { x: 19.2, z: -2.2, scale: 1.2, phase: 0.5 },
  { x: 18.8, z: 5.2, scale: 1.28, phase: 2.8 },
];

/**
 * Calm marina canal, wooden floating pontoon quay along the port side,
 * grassy Flemish bank with trimmed hedge, concrete boat ramp (zero overlap with boat),
 * neighboring moored boats gently bobbing, and softly swaying trees.
 */
export function MarinaEnvironment({ ambiance, deckBase, isLowPower }: MarinaEnvironmentProps) {
  const isSnow = ambiance === 'snow';
  const isWarmLit = ambiance === 'sunset' || ambiance === 'night';
  const isNight = ambiance === 'night';

  const waterNormal = useMemo(() => createWaterNormalMap(isLowPower ? 128 : 256), [isLowPower]);
  const pontoonDeckPbr = useMemo(() => clonePBRForPanel(deckBase, 2.5, 13.4, 1.4, 2.4), [deckBase]);
  const boardwalkPbr = useMemo(() => clonePBRForPanel(deckBase, 1.8, 28.0, 1.4, 2.4), [deckBase]);

  const boatsGroupRef = useRef<THREE.Group>(null);
  const foliageRefs = useRef<Array<THREE.Group | null>>([]);
  const clockRef = useRef(0);

  const mats = useMemo(() => {
    const wc = WATER_COLORS[ambiance];
    const water = new THREE.MeshStandardMaterial({
      color: wc.color,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      roughness: wc.roughness,
      metalness: wc.metalness,
    });
    const pontoonDeck = new THREE.MeshStandardMaterial({
      map: pontoonDeckPbr.map,
      normalMap: pontoonDeckPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: pontoonDeckPbr.roughnessMap,
      roughness: 0.88,
      color: isSnow ? '#d8e1ea' : '#d8d0c4',
    });
    const boardwalk = new THREE.MeshStandardMaterial({
      map: boardwalkPbr.map,
      normalMap: boardwalkPbr.normalMap,
      roughness: 0.9,
      color: isSnow ? '#d4dee8' : '#c9c1b5',
    });
    const concrete = new THREE.MeshStandardMaterial({
      color: isSnow ? '#c2ccd6' : '#8d969f',
      roughness: 0.92,
      metalness: 0.04,
    });
    const grass = new THREE.MeshStandardMaterial({
      color: isSnow ? '#dde7f0' : '#4f7a3d',
      roughness: 0.95,
      metalness: 0.0,
    });
    const hedge = new THREE.MeshStandardMaterial({
      color: isSnow ? '#9db5a2' : '#355c2a',
      roughness: 0.94,
    });
    const galvanized = new THREE.MeshStandardMaterial({
      color: '#a8b4c0',
      roughness: 0.36,
      metalness: 0.72,
    });
    const bollardBlue = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      roughness: 0.4,
      metalness: 0.2,
    });
    const rope = new THREE.MeshStandardMaterial({
      color: '#272f38',
      roughness: 0.88,
    });
    const trunk = new THREE.MeshStandardMaterial({
      color: '#5a4636',
      roughness: 0.94,
    });
    const foliage = new THREE.MeshStandardMaterial({
      color: isSnow ? '#c2d1dc' : ambiance === 'sunset' ? '#4a6236' : '#4a7038',
      roughness: 0.92,
    });
    const foliageAlt = new THREE.MeshStandardMaterial({
      color: isSnow ? '#dbe6f0' : ambiance === 'sunset' ? '#5e7342' : '#5e8344',
      roughness: 0.92,
    });
    const boatHullWhite = new THREE.MeshStandardMaterial({
      color: '#e8edf2',
      roughness: 0.34,
      metalness: 0.12,
    });
    const boatStripeNavy = new THREE.MeshStandardMaterial({
      color: '#1e3a5f',
      roughness: 0.38,
      metalness: 0.18,
    });
    const boatWindow = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.18,
      metalness: 0.45,
      emissive: new THREE.Color(isWarmLit ? '#ffb357' : '#000000'),
      emissiveIntensity: isNight ? 0.65 : isWarmLit ? 0.32 : 0,
    });
    const brickHouse = new THREE.MeshStandardMaterial({
      color: '#9c5844',
      roughness: 0.9,
    });
    const slateRoof = new THREE.MeshStandardMaterial({
      color: isSnow ? '#e2ecf5' : '#333b45',
      roughness: 0.78,
    });
    const lampGlow = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: isNight ? 2.8 : isWarmLit ? 1.6 : 0.15,
      toneMapped: false,
    });
    const snowCap = new THREE.MeshStandardMaterial({
      color: '#eef5fc',
      roughness: 0.92,
    });

    return {
      water,
      pontoonDeck,
      boardwalk,
      concrete,
      grass,
      hedge,
      galvanized,
      bollardBlue,
      rope,
      trunk,
      foliage,
      foliageAlt,
      boatHullWhite,
      boatStripeNavy,
      boatWindow,
      brickHouse,
      slateRoof,
      lampGlow,
      snowCap,
    };
  }, [ambiance, waterNormal, pontoonDeckPbr, boardwalkPbr, isSnow, isWarmLit, isNight]);

  useEffect(() => {
    return () => {
      waterNormal.dispose();
      disposePBRSet(pontoonDeckPbr);
      disposePBRSet(boardwalkPbr);
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [waterNormal, pontoonDeckPbr, boardwalkPbr, mats]);

  // Smooth water ripple drift + gentle neighboring boat bobbing + subtle tree wind sway
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    clockRef.current += delta;
    const t = clockRef.current;

    waterNormal.offset.x = (t * 0.018) % 1;
    waterNormal.offset.y = (t * 0.012) % 1;

    if (boatsGroupRef.current) {
      boatsGroupRef.current.position.y = Math.sin(t * 1.05) * 0.025;
      boatsGroupRef.current.rotation.z = Math.sin(t * 0.85) * 0.008;
    }

    for (let i = 0; i < foliageRefs.current.length; i++) {
      const grp = foliageRefs.current[i];
      if (!grp) continue;
      const phase = BANK_TREES[i]?.phase ?? 0;
      grp.rotation.z = Math.sin(t * 0.9 + phase) * 0.025;
      grp.rotation.x = Math.cos(t * 0.65 + phase) * 0.015;
    }
  });

  return (
    <group name="marina-environment">
      {/* Calm marina canal water surface */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[2, 0, -1]}
        receiveShadow
        material={mats.water}
      >
        <planeGeometry args={[72, 72]} />
      </mesh>

      {/* Wooden floating pontoon quay moored flush along the port side (-X) */}
      <group name="port-floating-pontoon">
        {/* Main wooden pontoon surface */}
        <mesh position={[-3.48, 0.46, -0.45]} castShadow receiveShadow material={mats.pontoonDeck}>
          <boxGeometry args={[2.45, 0.14, 13.4]} />
        </mesh>
        {/* Concrete float drums under the pontoon */}
        {[-6.2, -3.2, -0.2, 2.8, 5.4].map((fz) => (
          <mesh key={fz} position={[-3.48, 0.14, fz]} material={mats.concrete}>
            <boxGeometry args={[2.15, 0.54, 1.35]} />
          </mesh>
        ))}
        {/* Galvanized metal low safety rail along inner bank edge of pontoon */}
        <mesh position={[-4.55, 0.95, -4.6]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanized}>
          <cylinderGeometry args={[0.028, 0.028, 4.2, 8]} />
        </mesh>
        {[-6.6, -4.6, -2.6].map((pz) => (
          <mesh key={pz} position={[-4.55, 0.72, pz]} material={mats.galvanized}>
            <cylinderGeometry args={[0.028, 0.028, 0.5, 8]} />
          </mesh>
        ))}
        {/* Shore power pedestal (with blue marina plug accent) */}
        <group position={[-2.42, 0.85, 4.15]}>
          <mesh castShadow material={mats.galvanized}>
            <boxGeometry args={[0.2, 0.68, 0.2]} />
          </mesh>
          <mesh position={[0.11, 0.08, 0]} material={mats.bollardBlue}>
            <boxGeometry args={[0.05, 0.14, 0.1]} />
          </mesh>
        </group>
        {/* Mooring lines connecting boat deck to pontoon cleats */}
        {[4.6, -4.7].map((mz) => (
          <mesh
            key={mz}
            position={[-2.2, 0.52, mz]}
            rotation={[0, 0, Math.PI / 2]}
            material={mats.rope}
          >
            <cylinderGeometry args={[0.018, 0.018, 0.48, 6]} />
          </mesh>
        ))}
        {isSnow && (
          <mesh position={[-3.48, 0.54, -0.45]} receiveShadow material={mats.snowCap}>
            <boxGeometry args={[2.32, 0.025, 13.1]} />
          </mesh>
        )}
      </group>

      {/* Port-side grassy embankment, wooden boardwalk & trimmed boxwood hedge (no overlap with water) */}
      <group name="port-canal-bank">
        {/* Concrete canal quay edge wall */}
        <mesh position={[-4.92, 0.24, -1.5]} receiveShadow material={mats.concrete}>
          <boxGeometry args={[0.45, 0.95, 29.0]} />
        </mesh>
        {/* Gently rising grassy bank */}
        <mesh position={[-11.8, 0.52, -1.5]} receiveShadow material={mats.grass}>
          <boxGeometry args={[13.4, 0.9, 34.0]} />
        </mesh>
        {/* Upper grassy berm behind boardwalk */}
        <mesh position={[-14.5, 1.35, -1.5]} rotation={[0, 0, -0.14]} receiveShadow material={mats.grass}>
          <boxGeometry args={[9.0, 1.1, 34.0]} />
        </mesh>
        {/* Wooden bank boardwalk path */}
        <mesh position={[-6.45, 0.99, -1.5]} receiveShadow material={mats.boardwalk}>
          <boxGeometry args={[1.65, 0.06, 28.0]} />
        </mesh>
        {/* Trimmed low green boxwood hedge beside the pontoon (exact match to photos!) */}
        <mesh position={[-5.45, 1.32, -4.4]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[1.15, 0.72, 4.4]} />
        </mesh>
        <mesh position={[-8.8, 1.68, 2.2]} castShadow receiveShadow material={mats.hedge}>
          <boxGeometry args={[1.05, 0.75, 10.5]} />
        </mesh>

        {/* Gently sloped concrete boat launch ramp ahead of the pontoon (z = +8.5..+14.5) */}
        <mesh
          position={[-5.2, 0.28, 10.6]}
          rotation={[0, 0, -0.14]}
          receiveShadow
          material={mats.concrete}
        >
          <boxGeometry args={[7.4, 0.28, 5.4]} />
        </mesh>

        {/* Marina pathway lamp posts (glow warmly in Twilight & Night) */}
        {[-6.2, 1.8, 8.2].map((lz) => (
          <group key={lz} position={[-7.6, 1.0, lz]}>
            <mesh position={[0, 1.35, 0]} material={mats.galvanized}>
              <cylinderGeometry args={[0.04, 0.055, 2.7, 8]} />
            </mesh>
            <mesh position={[0, 2.74, 0]} material={mats.lampGlow}>
              <sphereGeometry args={[0.12, 10, 10]} />
            </mesh>
          </group>
        ))}

        {/* Distant Flemish brick house silhouettes along the upper bank */}
        <group position={[-16.2, 1.65, 3.8]}>
          <mesh castShadow material={mats.brickHouse}>
            <boxGeometry args={[4.4, 3.6, 6.2]} />
          </mesh>
          <mesh position={[0, 2.65, 0]} rotation={[0, Math.PI / 4, 0]} material={mats.slateRoof}>
            <coneGeometry args={[4.1, 2.1, 4]} />
          </mesh>
        </group>
        <group position={[-16.8, 1.65, -5.2]}>
          <mesh castShadow material={mats.brickHouse}>
            <boxGeometry args={[4.0, 3.2, 5.2]} />
          </mesh>
          <mesh position={[0, 2.4, 0]} rotation={[0, Math.PI / 4, 0]} material={mats.slateRoof}>
            <coneGeometry args={[3.6, 1.9, 4]} />
          </mesh>
        </group>
      </group>

      {/* Far opposite canal bank (across the marina water at +X = +17..+24) */}
      <group name="far-canal-bank">
        <mesh position={[20.5, 0.45, -1.5]} receiveShadow material={mats.grass}>
          <boxGeometry args={[9.0, 0.95, 42.0]} />
        </mesh>
        <mesh position={[16.1, 0.22, -1.5]} receiveShadow material={mats.concrete}>
          <boxGeometry args={[0.35, 0.85, 40.0]} />
        </mesh>
      </group>

      {/* Gently swaying organic multi-lobe trees along both banks */}
      {BANK_TREES.map((tree, idx) => (
        <group key={idx} position={[tree.x, 0.9, tree.z]} scale={tree.scale}>
          <mesh position={[0, 1.25, 0]} castShadow material={mats.trunk}>
            <cylinderGeometry args={[0.11, 0.18, 2.5, 8]} />
          </mesh>
          <group
            ref={(el) => {
              foliageRefs.current[idx] = el;
            }}
            position={[0, 2.4, 0]}
          >
            <mesh position={[0, 0.65, 0]} castShadow material={mats.foliage}>
              <dodecahedronGeometry args={[1.15, 1]} />
            </mesh>
            <mesh position={[0.68, 0.35, 0.42]} castShadow material={mats.foliageAlt}>
              <dodecahedronGeometry args={[0.82, 1]} />
            </mesh>
            <mesh position={[-0.62, 0.42, -0.36]} castShadow material={mats.foliageAlt}>
              <dodecahedronGeometry args={[0.78, 1]} />
            </mesh>
            <mesh position={[0.15, 1.28, -0.2]} castShadow material={mats.foliage}>
              <dodecahedronGeometry args={[0.72, 1]} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Neighboring moored pleasure boats & barges gently bobbing in the marina */}
      <group ref={boatsGroupRef} name="neighboring-marina-boats">
        {/* White cruiser moored astern (matching exterior photos!) */}
        <group position={[0.8, 0.08, -12.6]} rotation={[0, 0.06, 0]}>
          <mesh position={[0, 0.42, 0]} castShadow material={mats.boatHullWhite}>
            <boxGeometry args={[3.0, 0.95, 7.2]} />
          </mesh>
          <mesh position={[0, 0.52, 0]} material={mats.boatStripeNavy}>
            <boxGeometry args={[3.06, 0.14, 7.24]} />
          </mesh>
          <mesh position={[0, 1.28, -0.4]} castShadow material={mats.boatHullWhite}>
            <boxGeometry args={[2.35, 0.92, 4.1]} />
          </mesh>
          <mesh position={[0, 1.32, -0.4]} material={mats.boatWindow}>
            <boxGeometry args={[2.4, 0.42, 3.6]} />
          </mesh>
          {/* Dark bimini canopy frame on flybridge */}
          <mesh position={[0, 2.12, -0.9]} material={mats.boatStripeNavy}>
            <boxGeometry args={[2.2, 0.08, 2.1]} />
          </mesh>
        </group>

        {/* Long canal barge moored across the marina basin */}
        <group position={[13.2, 0.06, -5.5]} rotation={[0, -0.05, 0]}>
          <mesh position={[0, 0.36, 0]} castShadow material={mats.boatStripeNavy}>
            <boxGeometry args={[2.9, 0.8, 11.4]} />
          </mesh>
          <mesh position={[0, 1.02, -0.3]} castShadow material={mats.boatHullWhite}>
            <boxGeometry args={[2.3, 0.68, 8.4]} />
          </mesh>
          <mesh position={[0, 1.06, -0.3]} material={mats.boatWindow}>
            <boxGeometry args={[2.34, 0.3, 7.4]} />
          </mesh>
          {/* Rear wheelhouse */}
          <mesh position={[0, 1.56, -3.2]} castShadow material={mats.boatHullWhite}>
            <boxGeometry args={[1.9, 0.72, 2.2]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
