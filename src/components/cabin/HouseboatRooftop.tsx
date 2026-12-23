import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import {
  clonePBRForPanel,
  createRooftopBannerTexture,
  createTurfPBR,
  disposePBRSet,
} from '../../utils/proceduralTextures';

interface HouseboatRooftopProps {
  ambiance: Ambiance;
  woodBase: PBRTextureSet;
  deckBase: PBRTextureSet;
}

/**
 * Rooftop terrace & exterior stern staircase of Boat'n Flandres:
 * - Raised wood-clad front roof volume with dark anthracite top coping (exact match to exterior photos)
 * - Green artificial turf rooftop surface (with snow dusting in Snow ambiance)
 * - Stainless steel 2-rail stanchion guardrails + subtle "BOAT'N FLANDRES" port windbreak banner
 * - Exterior wooden-step staircase climbing from stern-port deck up to the rooftop cutout
 * - White heat-pump AC outdoor unit tucked cleanly beside the stern stairs
 */
export function HouseboatRooftop({ ambiance, woodBase, deckBase }: HouseboatRooftopProps) {
  const isSnow = ambiance === 'snow';

  const turfPbr = useMemo(() => createTurfPBR(isSnow, 256), [isSnow]);
  const bannerTex = useMemo(() => createRooftopBannerTexture(), []);

  // Wood PBR cloned proportionally for the raised front roof box (width 3.28m, depth 1.92m, height 0.80m)
  const roofBoxFrontPbr = useMemo(
    () => clonePBRForPanel(woodBase, 3.28, 0.8, 1.8, 1.25),
    [woodBase]
  );
  const roofBoxSidePbr = useMemo(
    () => clonePBRForPanel(woodBase, 1.92, 0.8, 1.8, 1.25),
    [woodBase]
  );
  const stairStepPbr = useMemo(() => clonePBRForPanel(deckBase, 0.72, 0.24, 1.4, 2.4), [deckBase]);

  const mats = useMemo(() => {
    const turf = new THREE.MeshStandardMaterial({
      map: turfPbr.map,
      normalMap: turfPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: turfPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
    });
    const boxFront = new THREE.MeshStandardMaterial({
      map: roofBoxFrontPbr.map,
      normalMap: roofBoxFrontPbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: roofBoxFrontPbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
    });
    const boxSide = new THREE.MeshStandardMaterial({
      map: roofBoxSidePbr.map,
      normalMap: roofBoxSidePbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: roofBoxSidePbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
    });
    const stairStep = new THREE.MeshStandardMaterial({
      map: stairStepPbr.map,
      normalMap: stairStepPbr.normalMap,
      roughness: 0.86,
      metalness: 0.04,
    });
    const anthracite = new THREE.MeshStandardMaterial({
      color: '#343c46',
      roughness: 0.44,
      metalness: 0.48,
    });
    const stainless = new THREE.MeshStandardMaterial({
      color: '#d8e0ea',
      roughness: 0.2,
      metalness: 0.9,
    });
    const banner = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.65,
      metalness: 0.05,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.92,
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
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#eef5fc',
      roughness: 0.9,
      metalness: 0.02,
    });
    return {
      turf,
      boxFront,
      boxSide,
      stairStep,
      anthracite,
      stainless,
      banner,
      acWhite,
      acGrille,
      snowMat,
    };
  }, [turfPbr, roofBoxFrontPbr, roofBoxSidePbr, stairStepPbr, bannerTex]);

  useEffect(() => {
    return () => {
      disposePBRSet(turfPbr);
      disposePBRSet(roofBoxFrontPbr);
      disposePBRSet(roofBoxSidePbr);
      disposePBRSet(stairStepPbr);
      bannerTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [turfPbr, roofBoxFrontPbr, roofBoxSidePbr, stairStepPbr, bannerTex, mats]);

  // Rooftop guardrail stanchion coordinates along port, starboard, and stern perimeter
  const stanchions = useMemo<Array<[number, number]>>(
    () => [
      // Starboard rail (x = +1.92, from z = +1.85 back to -4.35)
      [1.92, 1.85],
      [1.92, 0.3],
      [1.92, -1.25],
      [1.92, -2.8],
      [1.92, -4.35],
      // Stern rail (z = -4.35, leaving port stair opening at x = -1.92..-0.95)
      [0.95, -4.35],
      [0.0, -4.35],
      [-0.95, -4.35],
      // Port rail (x = -1.92, from z = +1.85 back to -4.35)
      [-1.92, 1.85],
      [-1.92, 0.3],
      [-1.92, -1.25],
      [-1.92, -2.8],
      [-1.92, -4.35],
    ],
    []
  );

  // Exterior wooden steps climbing from stern deck (y = 0.65, z = -5.42) up to rooftop (y = 3.12, z = -4.18)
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

  return (
    <group name="houseboat-rooftop">
      {/* Raised wood-clad front roof volume (matching exterior photos) */}
      <group position={[0, 3.6, 2.86]}>
        {/* Front & back wood panels */}
        <mesh position={[0, 0, 0.96]} castShadow receiveShadow material={mats.boxFront}>
          <boxGeometry args={[3.28, 0.8, 0.08]} />
        </mesh>
        <mesh position={[0, 0, -0.96]} castShadow receiveShadow material={mats.boxFront}>
          <boxGeometry args={[3.28, 0.8, 0.08]} />
        </mesh>
        {/* Port & starboard wood panels */}
        <mesh position={[1.6, 0, 0]} castShadow receiveShadow material={mats.boxSide}>
          <boxGeometry args={[0.08, 0.8, 1.92]} />
        </mesh>
        <mesh position={[-1.6, 0, 0]} castShadow receiveShadow material={mats.boxSide}>
          <boxGeometry args={[0.08, 0.8, 1.92]} />
        </mesh>
        {/* Anthracite top cap */}
        <mesh position={[0, 0.43, 0]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[3.38, 0.08, 2.02]} />
        </mesh>
        {/* Snow cap on roof box */}
        {isSnow && (
          <mesh position={[0, 0.49, 0]} receiveShadow material={mats.snowMat}>
            <boxGeometry args={[3.3, 0.05, 1.94]} />
          </mesh>
        )}
      </group>

      {/* Artificial green turf rooftop deck (split cleanly around stern-port stair cutout) */}
      {/* Main forward/mid turf section (z = -3.45 to +1.90) */}
      <mesh position={[0, 3.215, -0.775]} receiveShadow material={mats.turf}>
        <boxGeometry args={[3.9, 0.03, 5.35]} />
      </mesh>
      {/* Aft-starboard turf section beside stair cutout (x = -0.90..+1.95, z = -4.40..-3.45) */}
      <mesh position={[0.525, 3.215, -3.925]} receiveShadow material={mats.turf}>
        <boxGeometry args={[2.85, 0.03, 0.95]} />
      </mesh>

      {/* Stainless steel 2-rail rooftop guardrails */}
      <group name="rooftop-guardrails">
        {stanchions.map(([sx, sz], idx) => (
          <mesh key={idx} position={[sx, 3.69, sz]} castShadow material={mats.stainless}>
            <cylinderGeometry args={[0.022, 0.022, 0.98, 10]} />
          </mesh>
        ))}

        {/* Top (y=4.17) and middle (y=3.70) horizontal rails */}
        {[4.17, 3.7].map((ry) => (
          <group key={ry}>
            {/* Starboard long rail */}
            <mesh
              position={[1.92, ry, -1.25]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 6.24, 10]} />
            </mesh>
            {/* Port long rail */}
            <mesh
              position={[-1.92, ry, -1.25]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 6.24, 10]} />
            </mesh>
            {/* Stern rail (from starboard corner to stair entrance at x = -0.95) */}
            <mesh
              position={[0.485, ry, -4.35]}
              rotation={[0, 0, Math.PI / 2]}
              material={mats.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 2.9, 10]} />
            </mesh>
          </group>
        ))}

        {/* Double-faced Boat'n Flandres windbreak banner on port railing (reads correctly from both sides) */}
        <mesh position={[-1.95, 3.76, -0.5]} rotation={[0, -Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
        <mesh position={[-1.935, 3.76, -0.5]} rotation={[0, Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
      </group>

      {/* Exterior wooden-step staircase at stern-port leading up to rooftop */}
      <group name="stern-rooftop-stairs">
        {/* Two inclined stainless steel stringers */}
        {[-1.78, -1.06].map((sx) => (
          <mesh
            key={sx}
            position={[sx, 1.88, -4.77]}
            rotation={[0.455, 0, 0]}
            castShadow
            material={mats.stainless}
          >
            <boxGeometry args={[0.05, 2.95, 0.09]} />
          </mesh>
        ))}
        {/* Inclined handrails */}
        {[-1.78, -1.06].map((sx) => (
          <mesh
            key={`hr-${sx}`}
            position={[sx, 2.48, -4.86]}
            rotation={[0.455, 0, 0]}
            material={mats.stainless}
          >
            <cylinderGeometry args={[0.02, 0.02, 2.85, 8]} />
          </mesh>
        ))}
        {/* 9 wooden stair treads */}
        {stairSteps.map((step, i) => (
          <mesh
            key={i}
            position={[-1.42, step.y, step.z]}
            castShadow
            receiveShadow
            material={mats.stairStep}
          >
            <boxGeometry args={[0.68, 0.045, 0.22]} />
          </mesh>
        ))}
      </group>

      {/* White AC heat-pump outdoor unit tucked on port-stern deck beside the stairs */}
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
