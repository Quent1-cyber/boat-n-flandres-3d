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
const COLOR_WHITE = new THREE.Color('#ffffff');
const TURF_NIGHT_TINT = new THREE.Color('#7a8a9c');
const SHRUB_NIGHT_TINT = new THREE.Color('#5c6b78');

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
    // ExtrudeGeometry uses world-space meter UVs, so 0.62 repeats/m matches prior density seamlessly
    turf.repeat.set(0.62, 0.62);
    turf.needsUpdate = true;

    const stair = deckWoodTex.clone();
    stair.wrapS = THREE.RepeatWrapping;
    stair.wrapT = THREE.RepeatWrapping;
    stair.repeat.set(0.28, 0.55);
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
      color: '#ffffff',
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
      color: '#ffffff',
    });
    const lanternGlow = new THREE.MeshStandardMaterial({
      color: '#fff6e0',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: 0.2,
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
  }, [clonedMaps, roofBoxFrontPbr, roofBoxSidePbr, bannerTex]);

  // Single notched synthetic turf deck matching the stern staircase cutout (acces-escalier-rooftop.avif)
  const turfGeo = useMemo(() => {
    const shape = new THREE.Shape();
    // Shape (x, y) rotated -PI/2 around X maps to world (x, z_extrude, -y) -> y_shape = -z_world
    shape.moveTo(-1.95, -1.9);
    shape.lineTo(1.95, -1.9);
    shape.lineTo(1.95, 4.58);
    shape.lineTo(-0.4, 4.58);
    shape.lineTo(-0.4, 4.12);
    shape.lineTo(-1.6, 4.12);
    shape.lineTo(-1.6, 4.58);
    shape.lineTo(-1.95, 4.58);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.03,
      bevelEnabled: false,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  // Single outer curved stainless handrail (z = -4.68) seamlessly joining the port rooftop rail,
  // plus rounded free-end elbow on the straight stern guardrail facing the stairs (terrasse-rooftop-gazon.avif)
  const stairRailGeos = useMemo(() => {
    const outerCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.18, 1.16, -4.68),
        new THREE.Vector3(-0.56, 1.98, -4.68),
        new THREE.Vector3(-1.0, 2.93, -4.68),
        new THREE.Vector3(-1.42, 3.84, -4.68),
        new THREE.Vector3(-1.56, 4.14, -4.68),
        new THREE.Vector3(-1.68, 4.19, -4.68),
        new THREE.Vector3(-1.84, 4.19, -4.65),
        new THREE.Vector3(-1.92, 4.17, -4.54),
      ],
      false,
      'catmullrom',
      0.35
    );
    const outerRail = new THREE.TubeGeometry(outerCurve, 44, 0.022, 10, false);

    // Smooth 90-degree downward bend at the straight end of the stern rooftop guardrail (no return angle)
    const sternEndCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.88, 4.17, -4.14),
        new THREE.Vector3(-0.96, 4.16, -4.14),
        new THREE.Vector3(-1.0, 4.11, -4.14),
        new THREE.Vector3(-1.0, 4.02, -4.14),
      ],
      false,
      'catmullrom',
      0.35
    );
    const sternEndBend = new THREE.TubeGeometry(sternEndCurve, 16, 0.023, 10, false);

    // Subtle white AC refrigerant pipe curving from port side of AC unit into rear cabin wall
    const acPipeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.82, 0.78, -4.34),
      new THREE.Vector3(-1.88, 0.78, -4.31),
      new THREE.Vector3(-1.88, 0.72, -4.22),
      new THREE.Vector3(-1.82, 0.72, -4.2),
    ]);
    const acPipe = new THREE.TubeGeometry(acPipeCurve, 12, 0.022, 8, false);

    return { outerRail, sternEndBend, acPipe };
  }, []);

  useEffect(() => {
    return () => {
      turfGeo.dispose();
      stairRailGeos.outerRail.dispose();
      stairRailGeos.sternEndBend.dispose();
      stairRailGeos.acPipe.dispose();
      clonedMaps.turf.dispose();
      clonedMaps.stair.dispose();
      clonedMaps.foliage.dispose();
      disposePBRSet(roofBoxFrontPbr);
      disposePBRSet(roofBoxSidePbr);
      bannerTex.dispose();
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [turfGeo, stairRailGeos, clonedMaps, roofBoxFrontPbr, roofBoxSidePbr, bannerTex, mats]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-7.5 * dt);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    mats.turf.color.lerp(isNight ? TURF_NIGHT_TINT : COLOR_WHITE, alpha);
    mats.planterShrub.color.lerp(isNight ? SHRUB_NIGHT_TINT : COLOR_WHITE, alpha);
    mats.lanternGlow.emissiveIntensity = THREE.MathUtils.lerp(
      mats.lanternGlow.emissiveIntensity,
      isNight ? 2.9 : isWarmLit ? 1.85 : 0.2,
      alpha
    );

    if (lanternLightRef.current) {
      const pulse = 1 + Math.sin(t * 2.1) * 0.07 + Math.cos(t * 3.4) * 0.04;
      const targetIntensity = isWarmLit ? (isNight ? 3.5 : 1.5) * pulse : 0;
      lanternLightRef.current.intensity = THREE.MathUtils.lerp(
        lanternLightRef.current.intensity,
        targetIntensity,
        alpha
      );
    }
  });

  const stanchions = useMemo<Array<[number, number]>>(
    () => [
      // Starboard rail (meets the straight stern rail at z = -4.14)
      [1.92, 1.85],
      [1.92, 0.3],
      [1.92, -1.25],
      [1.92, -2.8],
      [1.92, -4.14],
      // Straight stern rail facing the stairs (extends cleanly to x = -1.00, no return corner)
      [0.95, -4.14],
      [-0.02, -4.14],
      // Port rail (extends to port-stern corner where it transitions into the outer stair handrail)
      [-1.92, 1.85],
      [-1.92, 0.3],
      [-1.92, -1.25],
      [-1.92, -2.8],
      [-1.92, -4.54],
    ],
    []
  );

  // 10 wooden treads climbing parallel to the stern wall (x: -0.26 -> -1.48, y: 0.56 -> 3.20)
  // Bottom lands to the left of the AC unit (facing stern); upper flight passes >1.3m above the AC unit
  const stairSteps = useMemo(() => {
    const count = 10;
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count;
      return {
        x: THREE.MathUtils.lerp(-0.26, -1.48, t),
        y: THREE.MathUtils.lerp(0.56, 3.2, t),
      };
    });
  }, []);

  // Positive Z rotation tilts local +Y toward -X (dx = -1.22, dy = +2.64)
  const stairSlopeAngle = Math.atan2(1.22, 2.64);
  const stairStringerLength = Math.hypot(1.22, 2.64);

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

      {/* Seamless photographic synthetic turf rooftop deck notched cleanly around stair arrival */}
      <mesh position={[0, 3.2, 0]} geometry={turfGeo} receiveShadow material={mats.turf} />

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
        {renderPlanter('planter-stern-stbd', [1.46, 0, -3.52], Math.PI / 2)}
      </group>

      {/* Permanently mounted rooftop lantern light (lerped to 0 in Day -> 0 shader recompiles) */}
      <pointLight
        ref={lanternLightRef}
        position={[0.24, 3.85, 0.0]}
        color="#ffba66"
        intensity={0}
        distance={6.8}
        decay={2}
      />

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

        {/* Free-end vertical stanchion of the straight stern guardrail facing the stairs (x = -1.00, z = -4.14) */}
        <group position={[-1.0, 3.2, -4.14]}>
          <mesh position={[0, 0.015, 0]} material={mats.stainless}>
            <cylinderGeometry args={[0.048, 0.052, 0.025, 10]} />
          </mesh>
          <mesh position={[0, 0.42, 0]} castShadow material={mats.stainless}>
            <cylinderGeometry args={[0.022, 0.022, 0.84, 10]} />
          </mesh>
        </group>
        <mesh geometry={stairRailGeos.sternEndBend} castShadow material={mats.stainless} />

        {[
          { y: 4.17, r: 0.023, mat: mats.stainless, sternEndX: -0.89 },
          { y: 3.84, r: 0.009, mat: mats.cable, sternEndX: -1.0 },
          { y: 3.52, r: 0.009, mat: mats.cable, sternEndX: -1.0 },
        ].map(({ y, r, mat, sternEndX }) => {
          const sternLen = 1.92 - sternEndX;
          const sternCenterX = (1.92 + sternEndX) / 2;
          return (
            <group key={y}>
              {/* Starboard continuous rail ending cleanly at stern guardrail line z = -4.14 */}
              <mesh position={[1.92, y, -1.145]} rotation={[Math.PI / 2, 0, 0]} material={mat}>
                <cylinderGeometry args={[r, r, 6.02, 10]} />
              </mesh>
              {/* Port continuous rail running to port-stern corner z = -4.54 */}
              <mesh position={[-1.92, y, -1.345]} rotation={[Math.PI / 2, 0, 0]} material={mat}>
                <cylinderGeometry args={[r, r, 6.42, 10]} />
              </mesh>
              {/* Straight stern rail extending past cutout face to x = -1.00 (no return corner) */}
              <mesh position={[sternCenterX, y, -4.14]} rotation={[0, 0, Math.PI / 2]} material={mat}>
                <cylinderGeometry args={[r, r, sternLen, 10]} />
              </mesh>
            </group>
          );
        })}

        <mesh position={[-1.95, 3.76, -0.5]} rotation={[0, -Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
        <mesh position={[-1.935, 3.76, -0.5]} rotation={[0, Math.PI / 2, 0]} material={mats.banner}>
          <planeGeometry args={[3.7, 0.72]} />
        </mesh>
      </group>

      {/* Exterior wooden-step staircase parallel to stern facade, climbing above the white AC unit */}
      <group name="stern-rooftop-stairs">
        {/* Two inclined stainless steel stringers parallel to rear cabin wall (z = -4.24 & z = -4.68) */}
        {[-4.24, -4.68].map((sz) => (
          <mesh
            key={`str-${sz}`}
            position={[-0.87, 1.88, sz]}
            rotation={[0, 0, stairSlopeAngle]}
            castShadow
            material={mats.stainless}
          >
            <boxGeometry args={[0.09, stairStringerLength, 0.044]} />
          </mesh>
        ))}

        {/* Single outer curved stainless handrail (z = -4.68) joining the port rooftop rail (no inner handrail) */}
        <mesh geometry={stairRailGeos.outerRail} castShadow material={mats.stainless} />

        {/* Support balusters on outer handrail side ONLY (z = -4.68) */}
        <mesh position={[-0.22, 0.86, -4.68]} rotation={[0, 0, -0.13]} material={mats.stainless}>
          <cylinderGeometry args={[0.017, 0.017, 0.62, 8]} />
        </mesh>
        <mesh position={[-0.86, 2.245, -4.68]} material={mats.stainless}>
          <cylinderGeometry args={[0.015, 0.015, 0.77, 8]} />
        </mesh>

        {/* Top outer vertical brace anchored to port-stern roof edge */}
        <group position={[-1.6, 3.2, -4.68]}>
          <mesh position={[0, 0.015, 0]} material={mats.stainless}>
            <cylinderGeometry args={[0.042, 0.046, 0.024, 10]} />
          </mesh>
          <mesh position={[0, 0.485, 0]} castShadow material={mats.stainless}>
            <cylinderGeometry args={[0.019, 0.019, 0.97, 10]} />
          </mesh>
        </group>

        {/* 10 horizontal wooden stair treads oriented perpendicular to rear wall */}
        {stairSteps.map((step, i) => (
          <mesh
            key={i}
            position={[step.x, step.y, -4.46]}
            castShadow
            receiveShadow
            material={mats.stairStep}
          >
            <boxGeometry args={[0.21, 0.044, 0.44]} />
          </mesh>
        ))}
      </group>

      {/* White AC heat-pump outdoor unit tucked cleanly in the port-stern corner beneath the upper stairs */}
      <group name="stern-ac-unit" position={[-1.52, 0.87, -4.36]}>
        {/* Anti-vibration mounting feet resting on stern deck (y = 0.56) */}
        {[-0.22, 0.22].map((fx) => (
          <mesh key={fx} position={[fx, -0.29, 0]} material={mats.anthracite}>
            <boxGeometry args={[0.06, 0.04, 0.26]} />
          </mesh>
        ))}
        <mesh castShadow receiveShadow material={mats.acWhite}>
          <boxGeometry args={[0.62, 0.54, 0.28]} />
        </mesh>
        <mesh position={[-0.08, 0, -0.145]} rotation={[Math.PI / 2, 0, 0]} material={mats.acGrille}>
          <cylinderGeometry args={[0.19, 0.19, 0.015, 16]} />
        </mesh>
      </group>
      <mesh geometry={stairRailGeos.acPipe} material={mats.acWhite} />
    </group>
  );
}
