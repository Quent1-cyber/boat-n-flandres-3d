import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import {
  clonePBRForPanel,
  createRooftopBannerTexture,
  disposePBRSet,
} from '../../utils/proceduralTextures';

interface HouseboatRooftopProps {
  ambiance: Ambiance;
  woodBase: PBRTextureSet;
  deckWoodTex: THREE.Texture;
  rooftopTurfTex: THREE.Texture;
  foliageDenseTex: THREE.Texture;
}

/**
 * Furnished panoramic rooftop terrace of Boat'n Flandres:
 * - Real seamless artificial turf texture (rooftop-turf.jpg) with subtle relief & matte roughness
 * - Corner L-shaped outdoor fabric sofa with cushions & throw pillows, slatted coffee table + breathing lantern,
 *   2 canvas reclining sun loungers (transats), anthracite planters with dense foliage shrubs
 * - Stainless steel stanchions with deck flanges, horizontal steel tension cables & double-faced banner
 * - Exterior wooden-step stern staircase (deck-wood.jpg) & white AC heat-pump unit
 */
export function HouseboatRooftop({
  ambiance,
  woodBase,
  deckWoodTex,
  rooftopTurfTex,
  foliageDenseTex,
}: HouseboatRooftopProps) {
  const isWarmLit = ambiance === 'sunset' || ambiance === 'night';
  const isNight = ambiance === 'night';
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const elapsedRef = useRef(0);

  const bannerTex = useMemo(() => createRooftopBannerTexture(), []);

  const roofBoxFrontPbr = useMemo(
    () => clonePBRForPanel(woodBase, 3.28, 0.8, 2.1, 1.28),
    [woodBase]
  );
  const roofBoxSidePbr = useMemo(
    () => clonePBRForPanel(woodBase, 1.92, 0.8, 2.1, 1.28),
    [woodBase]
  );

  const clonedMaps = useMemo(() => {
    const turf = rooftopTurfTex.clone();
    turf.wrapS = THREE.RepeatWrapping;
    turf.wrapT = THREE.RepeatWrapping;
    turf.repeat.set(2.4, 3.6);
    turf.needsUpdate = true;

    const stair = deckWoodTex.clone();
    stair.wrapS = THREE.RepeatWrapping;
    stair.wrapT = THREE.RepeatWrapping;
    stair.repeat.set(0.5, 0.25);
    stair.needsUpdate = true;

    const foliage = foliageDenseTex.clone();
    foliage.wrapS = THREE.RepeatWrapping;
    foliage.wrapT = THREE.RepeatWrapping;
    foliage.repeat.set(2, 1.5);
    foliage.needsUpdate = true;

    return { turf, stair, foliage };
  }, [rooftopTurfTex, deckWoodTex, foliageDenseTex]);

  const mats = useMemo(() => {
    const turf = new THREE.MeshStandardMaterial({
      map: clonedMaps.turf,
      bumpMap: clonedMaps.turf,
      bumpScale: 0.032,
      roughness: 0.94,
      metalness: 0.0,
      color: isNight ? '#7a8a9c' : '#ffffff',
    });
    const boxFront = new THREE.MeshStandardMaterial({
      map: roofBoxFrontPbr.map,
      normalMap: roofBoxFrontPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      bumpMap: roofBoxFrontPbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: roofBoxFrontPbr.roughnessMap,
      roughness: 0.85,
      metalness: 0.02,
    });
    const boxSide = new THREE.MeshStandardMaterial({
      map: roofBoxSidePbr.map,
      normalMap: roofBoxSidePbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      bumpMap: roofBoxSidePbr.bumpMap,
      bumpScale: 0.015,
      roughnessMap: roofBoxSidePbr.roughnessMap,
      roughness: 0.85,
      metalness: 0.02,
    });
    const stairStep = new THREE.MeshStandardMaterial({
      map: clonedMaps.stair,
      bumpMap: clonedMaps.stair,
      bumpScale: 0.024,
      roughness: 0.86,
      metalness: 0.04,
    });
    const anthracite = new THREE.MeshStandardMaterial({
      color: '#2e3540',
      roughness: 0.4,
      metalness: 0.52,
    });
    const stainless = new THREE.MeshStandardMaterial({
      color: '#dce4ee',
      roughness: 0.18,
      metalness: 0.92,
    });
    const cable = new THREE.MeshStandardMaterial({
      color: '#bac6d4',
      roughness: 0.28,
      metalness: 0.84,
    });
    const banner = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.65,
      metalness: 0.05,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.92,
    });
    const teakWood = new THREE.MeshStandardMaterial({
      color: '#b88856',
      roughness: 0.66,
      metalness: 0.04,
    });
    const cushionCream = new THREE.MeshStandardMaterial({
      color: '#ede6da',
      roughness: 0.92,
      metalness: 0.0,
    });
    const loungerCanvas = new THREE.MeshStandardMaterial({
      color: '#e6dfd2',
      roughness: 0.9,
      metalness: 0.0,
    });
    const pillowTerra = new THREE.MeshStandardMaterial({
      color: '#c45b44',
      roughness: 0.88,
    });
    const pillowNavy = new THREE.MeshStandardMaterial({
      color: '#2c4a6b',
      roughness: 0.88,
    });
    const planterShrub = new THREE.MeshStandardMaterial({
      map: clonedMaps.foliage,
      bumpMap: clonedMaps.foliage,
      bumpScale: 0.025,
      roughness: 0.88,
      color: isNight ? '#5c6b78' : '#ffffff',
    });
    const lanternGlow = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: isNight ? 2.9 : isWarmLit ? 1.85 : 0.2,
      toneMapped: false,
    });
    const acWhite = new THREE.MeshStandardMaterial({
      color: '#e8edf2',
      roughness: 0.42,
      metalness: 0.2,
    });
    const acGrille = new THREE.MeshStandardMaterial({
      color: '#2c3440',
      roughness: 0.6,
      metalness: 0.35,
    });

    return {
      turf,
      boxFront,
      boxSide,
      stairStep,
      anthracite,
      stainless,
      cable,
      banner,
      teakWood,
      cushionCream,
      loungerCanvas,
      pillowTerra,
      pillowNavy,
      planterShrub,
      lanternGlow,
      acWhite,
      acGrille,
    };
  }, [clonedMaps, roofBoxFrontPbr, roofBoxSidePbr, bannerTex, isWarmLit, isNight]);

  useEffect(() => {
    return () => {
      clonedMaps.turf.dispose();
      clonedMaps.stair.dispose();
      clonedMaps.foliage.dispose();
      disposePBRSet(roofBoxFrontPbr);
      disposePBRSet(roofBoxSidePbr);
      bannerTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [clonedMaps, roofBoxFrontPbr, roofBoxSidePbr, bannerTex, mats]);

  useFrame((_, rawDelta) => {
    if (!isWarmLit || !lanternLightRef.current) return;
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;
    const pulse = 1 + Math.sin(t * 2.1) * 0.07 + Math.cos(t * 3.4) * 0.04;
    lanternLightRef.current.intensity = (isNight ? 3.5 : 1.5) * pulse;
  });

  const stanchions = useMemo<Array<[number, number]>>(
    () => [
      [1.92, 1.85],
      [1.92, 0.3],
      [1.92, -1.25],
      [1.92, -2.8],
      [1.92, -4.35],
      [0.95, -4.35],
      [0.0, -4.35],
      [-0.95, -4.35],
      [-1.92, 1.85],
      [-1.92, 0.3],
      [-1.92, -1.25],
      [-1.92, -2.8],
      [-1.92, -4.35],
    ],
    []
  );

  const stairSteps = useMemo(() => {
    const count = 9;
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count;
      return {
        y: THREE.MathUtils.lerp(0.68, 3.06, t),
        z: THREE.MathUtils.lerp(-5.36, -4.18, t),
      };
    });
  }, []);

  const renderPlanter = (key: string, pos: [number, number, number], rotY = 0) => (
    <group key={key} position={pos} rotation={[0, rotY, 0]}>
      <mesh position={[0, 0.21, 0]} castShadow receiveShadow material={mats.anthracite}>
        <boxGeometry args={[0.96, 0.42, 0.36]} />
      </mesh>
      <mesh position={[0, 0.425, 0]} material={mats.anthracite}>
        <boxGeometry args={[1.0, 0.03, 0.4]} />
      </mesh>
      {/* Dense natural foliage mounds using foliage-dense.jpg */}
      {[-0.28, 0.0, 0.28].map((ox, i) => (
        <mesh
          key={i}
          position={[ox, 0.56 + (i === 1 ? 0.04 : 0), 0]}
          scale={[1.1, 0.85, 0.9]}
          castShadow
          material={mats.planterShrub}
        >
          <dodecahedronGeometry args={[0.2, 1]} />
        </mesh>
      ))}
    </group>
  );

  const renderLounger = (key: string, pos: [number, number, number], rotY = 0) => (
    <group key={key} position={pos} rotation={[0, rotY, 0]}>
      {/* Anthracite aluminum frame & legs */}
      <mesh position={[0, 0.24, 0]} castShadow receiveShadow material={mats.anthracite}>
        <boxGeometry args={[0.68, 0.055, 1.74]} />
      </mesh>
      {[
        [-0.29, -0.74],
        [0.29, -0.74],
        [-0.29, 0.74],
        [0.29, 0.74],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.12, lz]} material={mats.anthracite}>
          <boxGeometry args={[0.045, 0.24, 0.045]} />
        </mesh>
      ))}
      {/* Woven canvas sling mattress */}
      <mesh position={[0, 0.3, 0.28]} castShadow receiveShadow material={mats.loungerCanvas}>
        <boxGeometry args={[0.62, 0.07, 1.12]} />
      </mesh>
      {/* Reclined canvas backrest + rolled navy headrest */}
      <group position={[0, 0.28, -0.32]} rotation={[0.48, 0, 0]}>
        <mesh position={[0, 0.01, -0.32]} castShadow material={mats.anthracite}>
          <boxGeometry args={[0.66, 0.042, 0.66]} />
        </mesh>
        <mesh position={[0, 0.06, -0.31]} castShadow material={mats.loungerCanvas}>
          <boxGeometry args={[0.61, 0.07, 0.62]} />
        </mesh>
        <mesh position={[0, 0.12, -0.52]} rotation={[0, 0, Math.PI / 2]} material={mats.pillowNavy}>
          <cylinderGeometry args={[0.052, 0.052, 0.42, 10]} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group name="houseboat-rooftop">
      {/* Raised wood-clad front roof volume */}
      <group position={[0, 3.6, 2.86]}>
        <mesh position={[0, 0, 0.96]} castShadow receiveShadow material={mats.boxFront}>
          <boxGeometry args={[3.28, 0.8, 0.08]} />
        </mesh>
        <mesh position={[0, 0, -0.96]} castShadow receiveShadow material={mats.boxFront}>
          <boxGeometry args={[3.28, 0.8, 0.08]} />
        </mesh>
        <mesh position={[1.6, 0, 0]} castShadow receiveShadow material={mats.boxSide}>
          <boxGeometry args={[0.08, 0.8, 1.92]} />
        </mesh>
        <mesh position={[-1.6, 0, 0]} castShadow receiveShadow material={mats.boxSide}>
          <boxGeometry args={[0.08, 0.8, 1.92]} />
        </mesh>
        <mesh position={[0, 0.43, 0]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[3.38, 0.08, 2.02]} />
        </mesh>
      </group>

      {/* Seamless photographic synthetic turf rooftop deck */}
      <mesh position={[0, 3.215, -0.775]} receiveShadow material={mats.turf}>
        <boxGeometry args={[3.9, 0.03, 5.35]} />
      </mesh>
      <mesh position={[0.525, 3.215, -3.925]} receiveShadow material={mats.turf}>
        <boxGeometry args={[2.85, 0.03, 0.95]} />
      </mesh>

      {/* Habited Rooftop: L-Shaped Fabric Corner Sofa, Slatted Table, 2 Canvas Loungers & Planters */}
      <group name="rooftop-furniture" position={[0, 3.23, 0]}>
        {/* L-shaped outdoor fabric corner lounge sofa */}
        <group position={[-1.12, 0, 0.35]}>
          {/* Main port wing */}
          <mesh position={[0, 0.16, 0]} castShadow receiveShadow material={mats.anthracite}>
            <boxGeometry args={[0.84, 0.22, 2.18]} />
          </mesh>
          <mesh position={[-0.36, 0.44, 0]} castShadow material={mats.anthracite}>
            <boxGeometry args={[0.1, 0.42, 2.18]} />
          </mesh>
          <mesh position={[0.04, 0.33, 0]} castShadow receiveShadow material={mats.cushionCream}>
            <boxGeometry args={[0.74, 0.14, 2.04]} />
          </mesh>
          {[-0.64, 0, 0.64].map((bz, idx) => (
            <mesh
              key={idx}
              position={[-0.24, 0.56, bz]}
              rotation={[0, 0, -0.18]}
              castShadow
              material={mats.cushionCream}
            >
              <boxGeometry args={[0.14, 0.36, 0.6]} />
            </mesh>
          ))}
          {/* Corner L return along the forward roof box (z = +1.05) */}
          <mesh position={[0.92, 0.16, 0.72]} castShadow receiveShadow material={mats.anthracite}>
            <boxGeometry args={[1.1, 0.22, 0.76]} />
          </mesh>
          <mesh position={[0.92, 0.44, 1.04]} castShadow material={mats.anthracite}>
            <boxGeometry args={[1.1, 0.42, 0.1]} />
          </mesh>
          <mesh position={[0.92, 0.33, 0.68]} castShadow receiveShadow material={mats.cushionCream}>
            <boxGeometry args={[1.04, 0.14, 0.68]} />
          </mesh>
          <mesh position={[0.92, 0.56, 0.92]} rotation={[-0.18, 0, 0]} castShadow material={mats.cushionCream}>
            <boxGeometry args={[0.96, 0.36, 0.14]} />
          </mesh>
          {/* Decorative throw pillows */}
          <mesh position={[-0.1, 0.5, 0.72]} rotation={[0.14, 0.35, -0.22]} material={mats.pillowTerra}>
            <boxGeometry args={[0.11, 0.28, 0.3]} />
          </mesh>
          <mesh position={[-0.1, 0.5, -0.68]} rotation={[-0.12, -0.28, -0.2]} material={mats.pillowNavy}>
            <boxGeometry args={[0.11, 0.28, 0.3]} />
          </mesh>
          <mesh position={[1.12, 0.5, 0.78]} rotation={[-0.2, -0.25, 0.1]} material={mats.pillowTerra}>
            <boxGeometry args={[0.28, 0.26, 0.11]} />
          </mesh>
        </group>

        {/* Slatted teak low coffee table + evening deck lantern */}
        <group position={[0.22, 0, -0.15]}>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow material={mats.teakWood}>
            <boxGeometry args={[0.68, 0.05, 1.08]} />
          </mesh>
          {[
            [-0.29, -0.48],
            [0.29, -0.48],
            [-0.29, 0.48],
            [0.29, 0.48],
          ].map(([lx, lz], i) => (
            <mesh key={i} position={[lx, 0.16, lz]} material={mats.anthracite}>
              <boxGeometry args={[0.045, 0.32, 0.045]} />
            </mesh>
          ))}
          <group position={[0.04, 0.45, 0.12]}>
            <mesh material={mats.anthracite}>
              <cylinderGeometry args={[0.08, 0.09, 0.22, 8, 1, true]} />
            </mesh>
            <mesh material={mats.lanternGlow}>
              <cylinderGeometry args={[0.045, 0.045, 0.14, 10]} />
            </mesh>
          </group>
        </group>

        {/* Two reclining canvas sun loungers */}
        {renderLounger('lounger-1', [0.88, 0, -2.55], 0.12)}
        {renderLounger('lounger-2', [-0.08, 0, -2.55], -0.06)}

        {/* Anthracite planters with lush foliage */}
        {renderPlanter('planter-bow-stbd', [1.22, 0, 1.48], 0)}
        {renderPlanter('planter-stern-stbd', [1.46, 0, -3.72], Math.PI / 2)}
      </group>

      {isWarmLit && (
        <pointLight
          ref={lanternLightRef}
          position={[0.24, 3.85, 0.0]}
          color="#ffba66"
          intensity={isNight ? 3.5 : 1.5}
          distance={6.8}
          decay={2}
        />
      )}

      {/* Stainless steel rooftop guardrails with base plates & steel tension cables */}
      <group name="rooftop-guardrails">
        {stanchions.map(([sx, sz], idx) => (
          <group key={idx} position={[sx, 3.2, sz]}>
            <mesh position={[0, 0.015, 0]} material={mats.stainless}>
              <cylinderGeometry args={[0.048, 0.052, 0.025, 10]} />
            </mesh>
            <mesh position={[0, 0.49, 0]} castShadow material={mats.stainless}>
              <cylinderGeometry args={[0.022, 0.022, 0.98, 10]} />
            </mesh>
          </group>
        ))}

        {[
          { y: 4.17, r: 0.023, mat: mats.stainless },
          { y: 3.84, r: 0.009, mat: mats.cable },
          { y: 3.52, r: 0.009, mat: mats.cable },
        ].map(({ y, r, mat }) => (
          <group key={y}>
            <mesh position={[1.92, y, -1.25]} rotation={[Math.PI / 2, 0, 0]} material={mat}>
              <cylinderGeometry args={[r, r, 6.24, 10]} />
            </mesh>
            <mesh position={[-1.92, y, -1.25]} rotation={[Math.PI / 2, 0, 0]} material={mat}>
              <cylinderGeometry args={[r, r, 6.24, 10]} />
            </mesh>
            <mesh position={[0.485, y, -4.35]} rotation={[0, 0, Math.PI / 2]} material={mat}>
              <cylinderGeometry args={[r, r, 2.9, 10]} />
            </mesh>
          </group>
        ))}

        <mesh position={[-1.95, 3.76, -0.5]} rotation={[0, -Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
        <mesh position={[-1.935, 3.76, -0.5]} rotation={[0, Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
      </group>

      {/* Exterior wooden-step staircase at stern-port */}
      <group name="stern-rooftop-stairs">
        {[-1.78, -1.06].map((sx) => (
          <mesh
            key={sx}
            position={[sx, 1.88, -4.77]}
            rotation={[0.455, 0, 0]}
            castShadow
            material={mats.stainless}
          >
            <boxGeometry args={[0.052, 2.95, 0.095]} />
          </mesh>
        ))}
        {[-1.78, -1.06].map((sx) => (
          <mesh
            key={`hr-${sx}`}
            position={[sx, 2.48, -4.86]}
            rotation={[0.455, 0, 0]}
            material={mats.stainless}
          >
            <cylinderGeometry args={[0.021, 0.021, 2.85, 10]} />
          </mesh>
        ))}
        {stairSteps.map((step, i) => (
          <mesh
            key={i}
            position={[-1.42, step.y, step.z]}
            castShadow
            receiveShadow
            material={mats.stairStep}
          >
            <boxGeometry args={[0.68, 0.048, 0.23]} />
          </mesh>
        ))}
      </group>

      {/* White AC heat-pump outdoor unit */}
      <group position={[-1.42, 0.9, -4.42]}>
        <mesh castShadow receiveShadow material={mats.acWhite}>
          <boxGeometry args={[0.72, 0.56, 0.28]} />
        </mesh>
        <mesh position={[-0.1, 0, -0.145]} rotation={[Math.PI / 2, 0, 0]} material={mats.acGrille}>
          <cylinderGeometry args={[0.2, 0.2, 0.015, 16]} />
        </mesh>
      </group>
    </group>
  );
}
