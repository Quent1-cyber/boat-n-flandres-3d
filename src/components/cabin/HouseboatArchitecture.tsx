import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import { clonePBRForPanel, disposePBRSet } from '../../utils/proceduralTextures';

interface HouseboatArchitectureProps {
  ambiance: Ambiance;
  woodBase: PBRTextureSet;
  isLowPower: boolean;
}

interface WoodPanelSpec {
  id: string;
  position: [number, number, number];
  size: [number, number, number]; // [w, h, d]
  uvW: number;
  uvH: number;
}

/**
 * Pierced cabin superstructure of Boat'n Flandres:
 * - Zero clipping: every glazed bay (bow 4-panel bay, port & starboard 3-pane bays, stern door)
 *   is properly cut out from solid wall panels.
 * - Proportional real-meter UV scaling on every wood cladding panel.
 * - Authentic round anthracite portholes (3 starboard, 2 port) with glass + interior warm/blue glow.
 * - Interior furniture silhouettes & warm ceiling LED strips visible through panoramic glazing.
 */
export function HouseboatArchitecture({
  ambiance,
  woodBase,
  isLowPower,
}: HouseboatArchitectureProps) {
  const isWarmLit = ambiance === 'sunset' || ambiance === 'night';
  const isNight = ambiance === 'night';
  const isSnow = ambiance === 'snow';

  // Panel list with exact real-meter dimensions (no overlap over glazed bays!)
  // Cabin footprint: x in [-1.92, +1.92] (width 3.84m), z in [-4.20, +3.90] (length 8.10m)
  // Wall vertical range: y = 0.56 (deck) to y = 3.02 (roof soffit) -> height 2.46m
  const woodPanels = useMemo<WoodPanelSpec[]>(
    () => [
      // Starboard aft solid wall (z = -4.20 to +1.15 -> length 5.35m)
      {
        id: 'stbd-aft',
        position: [1.86, 1.79, -1.525],
        size: [0.12, 2.46, 5.35],
        uvW: 5.35,
        uvH: 2.46,
      },
      // Starboard bow corner narrow pilaster (z = +3.68 to +3.90 -> 0.22m)
      {
        id: 'stbd-bow-pilaster',
        position: [1.86, 1.79, 3.79],
        size: [0.12, 2.46, 0.22],
        uvW: 0.22,
        uvH: 2.46,
      },
      // Starboard top lintel above 3-pane bay (z = +1.15 to +3.68, y = 2.84 to 3.02)
      {
        id: 'stbd-lintel',
        position: [1.86, 2.93, 2.415],
        size: [0.12, 0.18, 2.53],
        uvW: 2.53,
        uvH: 0.18,
      },
      // Port aft solid wall (z = -4.20 to +1.15 -> length 5.35m)
      {
        id: 'port-aft',
        position: [-1.86, 1.79, -1.525],
        size: [0.12, 2.46, 5.35],
        uvW: 5.35,
        uvH: 2.46,
      },
      // Port bow corner narrow pilaster (z = +3.68 to +3.90)
      {
        id: 'port-bow-pilaster',
        position: [-1.86, 1.79, 3.79],
        size: [0.12, 2.46, 0.22],
        uvW: 0.22,
        uvH: 2.46,
      },
      // Port top lintel above 3-pane bay
      {
        id: 'port-lintel',
        position: [-1.86, 2.93, 2.415],
        size: [0.12, 0.18, 2.53],
        uvW: 2.53,
        uvH: 0.18,
      },
      // Bow left & right narrow cladding returns outside the 4-panel bay (x = -1.92..-1.76 and +1.76..+1.92)
      {
        id: 'bow-left-return',
        position: [-1.84, 1.79, 3.86],
        size: [0.16, 2.46, 0.1],
        uvW: 0.16,
        uvH: 2.46,
      },
      {
        id: 'bow-right-return',
        position: [1.84, 1.79, 3.86],
        size: [0.16, 2.46, 0.1],
        uvW: 0.16,
        uvH: 2.46,
      },
      // Bow top lintel above 4-panel sliding bay (x = -1.76..+1.76, y = 2.84..3.02)
      {
        id: 'bow-lintel',
        position: [0, 2.93, 3.86],
        size: [3.52, 0.18, 0.1],
        uvW: 3.52,
        uvH: 0.18,
      },
      // Stern solid wall pierced around glazed Cabine 2 door (door: x = 0.20..1.04, y = 0.62..2.74)
      // Left stern wall (x = -1.92..+0.20 -> width 2.12m)
      {
        id: 'stern-left',
        position: [-0.86, 1.79, -4.14],
        size: [2.12, 2.46, 0.12],
        uvW: 2.12,
        uvH: 2.46,
      },
      // Right stern wall (x = +1.04..+1.92 -> width 0.88m)
      {
        id: 'stern-right',
        position: [1.48, 1.79, -4.14],
        size: [0.88, 2.46, 0.12],
        uvW: 0.88,
        uvH: 2.46,
      },
      // Stern lintel above door (x = 0.20..1.04, y = 2.74..3.02 -> height 0.28m)
      {
        id: 'stern-lintel',
        position: [0.62, 2.88, -4.14],
        size: [0.84, 0.28, 0.12],
        uvW: 0.84,
        uvH: 0.28,
      },
    ],
    []
  );

  // Create per-panel PBR wood materials with exact proportional repeat
  const panelMaterials = useMemo(() => {
    return woodPanels.map((spec) => {
      const pbr = clonePBRForPanel(woodBase, spec.uvW, spec.uvH, 1.8, 1.25);
      const mat = new THREE.MeshStandardMaterial({
        map: pbr.map,
        normalMap: pbr.normalMap,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: pbr.roughnessMap,
        roughness: 0.84,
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
      color: '#343c46',
      roughness: 0.42,
      metalness: 0.52,
    });
    const darkSoffit = new THREE.MeshStandardMaterial({
      color: '#252c35',
      roughness: 0.58,
      metalness: 0.35,
    });
    const chromeHandle = new THREE.MeshStandardMaterial({
      color: '#dce3ec',
      roughness: 0.2,
      metalness: 0.9,
    });
    const glass = new THREE.MeshPhysicalMaterial({
      color: isNight ? '#8fb5d4' : '#c9e0ef',
      roughness: 0.08,
      metalness: 0.05,
      transmission: isLowPower ? 0.58 : 0.72,
      transparent: true,
      opacity: isNight ? 0.38 : 0.48,
      reflectivity: 0.85,
      ior: 1.48,
      depthWrite: false,
    });
    const frostedGlass = new THREE.MeshPhysicalMaterial({
      color: '#dce9f2',
      roughness: 0.65,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
      emissive: new THREE.Color(isWarmLit ? '#3b82f6' : '#93c5fd'),
      emissiveIntensity: isNight ? 0.45 : isWarmLit ? 0.28 : 0.05,
    });
    const portholeBackGlow = new THREE.MeshStandardMaterial({
      color: isWarmLit ? '#f4d3a1' : '#3a4654',
      emissive: new THREE.Color(isWarmLit ? '#ffb35c' : '#9ab4c8'),
      emissiveIntensity: isNight ? 1.55 : isWarmLit ? 0.95 : 0.14,
      roughness: 0.6,
    });
    const interiorFloor = new THREE.MeshStandardMaterial({
      color: '#b99367',
      roughness: 0.68,
      metalness: 0.04,
    });
    const interiorWall = new THREE.MeshStandardMaterial({
      color: '#dfd5c5',
      roughness: 0.82,
      metalness: 0.02,
      emissive: new THREE.Color('#ffbd73'),
      emissiveIntensity: isNight ? 0.42 : isWarmLit ? 0.24 : 0.03,
    });
    const interiorCeiling = new THREE.MeshStandardMaterial({
      color: '#f2f0ec',
      roughness: 0.3,
      metalness: 0.08,
      emissive: new THREE.Color('#ffd39e'),
      emissiveIntensity: isNight ? 0.38 : isWarmLit ? 0.22 : 0.04,
    });
    const sofaCream = new THREE.MeshStandardMaterial({
      color: '#ece4d7',
      roughness: 0.92,
      metalness: 0.0,
      emissive: new THREE.Color('#ffb970'),
      emissiveIntensity: isNight ? 0.22 : isWarmLit ? 0.12 : 0.0,
    });
    const cushionTerra = new THREE.MeshStandardMaterial({
      color: '#c95c48',
      roughness: 0.88,
    });
    const kitchenMatte = new THREE.MeshStandardMaterial({
      color: '#3f454b',
      roughness: 0.62,
      metalness: 0.15,
    });
    const woodWorktop = new THREE.MeshStandardMaterial({
      color: '#d4a974',
      roughness: 0.52,
    });
    const ledEmissive = new THREE.MeshStandardMaterial({
      color: '#fff4df',
      emissive: new THREE.Color('#ffbe6b'),
      emissiveIntensity: isNight ? 3.2 : isWarmLit ? 2.1 : 0.45,
      toneMapped: false,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#eef5fc',
      roughness: 0.9,
      metalness: 0.02,
    });

    return {
      anthracite,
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
      kitchenMatte,
      woodWorktop,
      ledEmissive,
      snowMat,
    };
  }, [isLowPower, isNight, isWarmLit]);

  useEffect(() => {
    return () => {
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [mats]);

  // Helper: authentic marine round porthole (recessed bezel, glass, bottom hinges, top latch)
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
      position={[x + sideSign * 0.02, y, z]}
      rotation={[0, sideSign === 1 ? Math.PI / 2 : -Math.PI / 2, 0]}
    >
      {/* Outer anthracite flange ring */}
      <mesh castShadow material={mats.anthracite}>
        <torusGeometry args={[0.35, 0.055, 14, 28]} />
      </mesh>
      {/* Inner bezel rim */}
      <mesh position={[0, 0, 0.015]} material={mats.anthracite}>
        <torusGeometry args={[0.295, 0.026, 10, 24]} />
      </mesh>
      {/* Interior luminous backing disc (sits just outside wall surface so zero wood clipping) */}
      <mesh
        position={[0, 0, 0.012]}
        material={frosted ? mats.frostedGlass : mats.portholeBackGlow}
      >
        <circleGeometry args={[0.29, 24]} />
      </mesh>
      {/* Glossy outer porthole glass */}
      {!frosted && (
        <mesh position={[0, 0, 0.032]} material={mats.glass}>
          <circleGeometry args={[0.29, 24]} />
        </mesh>
      )}
      {/* Bottom twin hinges & top chrome handle latch */}
      <mesh position={[-0.08, -0.31, 0.05]} material={mats.chromeHandle}>
        <boxGeometry args={[0.045, 0.07, 0.03]} />
      </mesh>
      <mesh position={[0.08, -0.31, 0.05]} material={mats.chromeHandle}>
        <boxGeometry args={[0.045, 0.07, 0.03]} />
      </mesh>
      <mesh position={[0.03, 0.31, 0.055]} material={mats.chromeHandle}>
        <boxGeometry args={[0.11, 0.026, 0.026]} />
      </mesh>
    </group>
  );

  // Helper: 3-pane panoramic side bay window (z from 1.15 to 3.68 -> span 2.53m, y = 0.62..2.84)
  const renderSideBay = (sideSign: 1 | -1) => {
    const x = sideSign * 1.88;
    const zCenter = 2.415;
    const span = 2.53;
    const paneW = span / 3;
    const h = 2.22;
    const yCenter = 1.73;

    return (
      <group key={`side-bay-${sideSign}`} name={`side-bay-${sideSign > 0 ? 'stbd' : 'port'}`}>
        {/* Bottom & top frame tracks */}
        <mesh position={[x, 0.6, zCenter]} material={mats.anthracite}>
          <boxGeometry args={[0.09, 0.07, span + 0.06]} />
        </mesh>
        <mesh position={[x, 2.84, zCenter]} material={mats.anthracite}>
          <boxGeometry args={[0.09, 0.07, span + 0.06]} />
        </mesh>
        {/* 4 vertical aluminum mullions dividing the 3 panes */}
        {[0, 1, 2, 3].map((i) => (
          <mesh
            key={i}
            position={[x, yCenter, 1.15 + i * paneW]}
            castShadow
            material={mats.anthracite}
          >
            <boxGeometry args={[0.085, h + 0.04, 0.065]} />
          </mesh>
        ))}
        {/* Clean glass panes (zero wood behind) */}
        <mesh position={[x, yCenter, zCenter]} material={mats.glass}>
          <boxGeometry args={[0.02, h - 0.04, span - 0.06]} />
        </mesh>
      </group>
    );
  };

  return (
    <group name="houseboat-architecture">
      {/* All pierced exterior wood cladding panels with proportional meter UVs */}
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

      {/* Anthracite vertical corner trims */}
      {[
        [-1.92, 3.9],
        [1.92, 3.9],
        [-1.92, -4.2],
        [1.92, -4.2],
      ].map(([cx, cz], idx) => (
        <mesh key={idx} position={[cx, 1.79, cz]} material={mats.anthracite}>
          <boxGeometry args={[0.07, 2.48, 0.07]} />
        </mesh>
      ))}

      {/* Front (bow) 4-panel anthracite sliding glass bay (x = -1.76..+1.76, z = 3.86) */}
      <group name="bow-sliding-bay">
        <mesh position={[0, 0.6, 3.86]} material={mats.anthracite}>
          <boxGeometry args={[3.56, 0.07, 0.1]} />
        </mesh>
        <mesh position={[0, 2.84, 3.86]} material={mats.anthracite}>
          <boxGeometry args={[3.56, 0.07, 0.1]} />
        </mesh>
        {[-1.75, -0.88, 0.0, 0.88, 1.75].map((mx, i) => (
          <mesh key={i} position={[mx, 1.72, 3.86]} castShadow material={mats.anthracite}>
            <boxGeometry args={[0.065, 2.26, 0.095]} />
          </mesh>
        ))}
        {/* Sliding door brushed chrome vertical handles */}
        <mesh position={[-0.08, 1.66, 3.92]} material={mats.chromeHandle}>
          <boxGeometry args={[0.02, 0.22, 0.035]} />
        </mesh>
        <mesh position={[0.08, 1.66, 3.92]} material={mats.chromeHandle}>
          <boxGeometry args={[0.02, 0.22, 0.035]} />
        </mesh>
        {/* Bow glazing */}
        <mesh position={[0, 1.72, 3.86]} material={mats.glass}>
          <boxGeometry args={[3.46, 2.18, 0.022]} />
        </mesh>
      </group>

      {/* Starboard & Port 3-pane panoramic side bays */}
      {renderSideBay(1)}
      {renderSideBay(-1)}

      {/* Stern glazed rear door (Cabine 2 access: x = 0.20..1.04, z = -4.14) */}
      <group name="stern-glazed-door">
        <mesh position={[0.62, 0.6, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.86, 0.06, 0.1]} />
        </mesh>
        <mesh position={[0.62, 2.74, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.86, 0.06, 0.1]} />
        </mesh>
        <mesh position={[0.21, 1.67, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.065, 2.16, 0.1]} />
        </mesh>
        <mesh position={[1.03, 1.67, -4.14]} material={mats.anthracite}>
          <boxGeometry args={[0.065, 2.16, 0.1]} />
        </mesh>
        <mesh position={[0.62, 1.67, -4.14]} material={mats.glass}>
          <boxGeometry args={[0.76, 2.08, 0.022]} />
        </mesh>
        <mesh position={[0.29, 1.62, -4.2]} material={mats.chromeHandle}>
          <boxGeometry args={[0.09, 0.022, 0.03]} />
        </mesh>
      </group>

      {/* 3 Starboard round portholes (Dining, Frosted Bathroom, Cabine 2) */}
      {renderPorthole('stbd-dining', 1.92, 1.98, 0.22, 1, false)}
      {renderPorthole('stbd-bath', 1.92, 1.98, -1.18, 1, true)}
      {renderPorthole('stbd-cabine2', 1.92, 1.98, -2.95, 1, false)}

      {/* 2 Port round portholes (Kitchenette, Cabine 1) */}
      {renderPorthole('port-kitchen', -1.92, 1.98, 0.12, -1, false)}
      {renderPorthole('port-cabine1', -1.92, 1.98, -2.48, -1, false)}

      {/* Interior visible volume & furniture silhouettes (seen through panoramic glass bays) */}
      <group name="interior-living-room">
        {/* Interior wood floor & glossy white ceiling */}
        <mesh position={[0, 0.59, -0.15]} receiveShadow material={mats.interiorFloor}>
          <boxGeometry args={[3.56, 0.04, 7.8]} />
        </mesh>
        <mesh position={[0, 2.95, -0.15]} material={mats.interiorCeiling}>
          <boxGeometry args={[3.56, 0.04, 7.8]} />
        </mesh>
        {/* Partition separating living/dining/kitchen from aft cabins corridor */}
        <mesh position={[-1.12, 1.77, -0.78]} material={mats.interiorWall}>
          <boxGeometry args={[1.34, 2.34, 0.08]} />
        </mesh>
        <mesh position={[1.12, 1.77, -0.78]} material={mats.interiorWall}>
          <boxGeometry args={[1.34, 2.34, 0.08]} />
        </mesh>
        {/* Interior aft partition behind corridor doors */}
        <mesh position={[0, 1.77, -2.55]} material={mats.interiorWall}>
          <boxGeometry args={[3.5, 2.34, 0.08]} />
        </mesh>

        {/* Cream corduroy sofa along port panoramic window */}
        <group position={[-1.24, 0.92, 2.35]}>
          <mesh material={mats.sofaCream}>
            <boxGeometry args={[0.86, 0.38, 2.05]} />
          </mesh>
          <mesh position={[-0.32, 0.34, 0]} material={mats.sofaCream}>
            <boxGeometry args={[0.22, 0.42, 2.05]} />
          </mesh>
          {/* Terracotta accent cushions */}
          <mesh position={[-0.12, 0.3, 0.55]} rotation={[0.15, 0.25, -0.2]} material={mats.cushionTerra}>
            <boxGeometry args={[0.14, 0.34, 0.36]} />
          </mesh>
          <mesh position={[-0.12, 0.3, -0.5]} rotation={[-0.12, -0.2, -0.18]} material={mats.cushionTerra}>
            <boxGeometry args={[0.14, 0.34, 0.36]} />
          </mesh>
        </group>

        {/* Round tulip dining table + 2 chair silhouettes on starboard side */}
        <group position={[1.05, 0.61, 0.22]}>
          <mesh position={[0, 0.36, 0]} material={mats.anthracite}>
            <cylinderGeometry args={[0.05, 0.24, 0.72, 12]} />
          </mesh>
          <mesh position={[0, 0.73, 0]} material={mats.woodWorktop}>
            <cylinderGeometry args={[0.48, 0.48, 0.04, 18]} />
          </mesh>
        </group>

        {/* Woven white pouf near starboard panoramic window */}
        <mesh position={[1.18, 0.77, 1.95]} material={mats.sofaCream}>
          <cylinderGeometry args={[0.32, 0.35, 0.3, 14]} />
        </mesh>

        {/* Matte anthracite kitchenette + wood worktop on port mid-wall */}
        <group position={[-1.42, 0.61, 0.12]}>
          <mesh position={[0, 0.44, 0]} material={mats.kitchenMatte}>
            <boxGeometry args={[0.62, 0.88, 1.65]} />
          </mesh>
          <mesh position={[0, 0.9, 0]} material={mats.woodWorktop}>
            <boxGeometry args={[0.65, 0.05, 1.68]} />
          </mesh>
          <mesh position={[-0.08, 1.96, 0]} material={mats.kitchenMatte}>
            <boxGeometry args={[0.42, 0.56, 1.65]} />
          </mesh>
        </group>

        {/* Two signature linear LED strips along the glossy white living room ceiling */}
        <mesh position={[-1.02, 2.91, 1.5]} material={mats.ledEmissive}>
          <boxGeometry args={[0.04, 0.02, 4.4]} />
        </mesh>
        <mesh position={[1.02, 2.91, 1.5]} material={mats.ledEmissive}>
          <boxGeometry args={[0.04, 0.02, 4.4]} />
        </mesh>

        {/* Warm interior glow point lights active in Twilight & Night */}
        {isWarmLit && (
          <>
            <pointLight
              position={[0.0, 2.45, 2.2]}
              color="#ffb766"
              intensity={isNight ? 9.5 : 4.2}
              distance={9.5}
              decay={1.8}
            />
            <pointLight
              position={[-0.2, 2.35, -0.4]}
              color="#ffae59"
              intensity={isNight ? 6.0 : 2.6}
              distance={7.5}
              decay={1.8}
            />
          </>
        )}
      </group>

      {/* Flat overhanging dark anthracite roof fascia & bow eaves ("casquette") */}
      <group name="roof-overhang-fascia">
        {/* Main dark roof structural deck (z = -4.55 to +5.05 -> overhanging bow terrace by 1.15m!) */}
        <mesh position={[0, 3.11, 0.25]} castShadow receiveShadow material={mats.anthracite}>
          <boxGeometry args={[4.16, 0.18, 9.6]} />
        </mesh>
        {/* Dark slatted soffit underside of bow overhang */}
        <mesh position={[0, 3.01, 4.45]} material={mats.darkSoffit}>
          <boxGeometry args={[4.02, 0.02, 1.15]} />
        </mesh>

        {/* 3 recessed warm spotlights under the bow overhang (visible in night photo) */}
        {[-1.25, 0, 1.25].map((sx, idx) => (
          <mesh key={idx} position={[sx, 2.995, 4.68]} material={mats.ledEmissive}>
            <cylinderGeometry args={[0.055, 0.055, 0.02, 12]} />
          </mesh>
        ))}

        {/* Continuous warm LED eave strip along the port side (signature look from houseboat-nuit.avif!) */}
        <mesh position={[-1.99, 3.01, -0.35]} material={mats.ledEmissive}>
          <boxGeometry args={[0.035, 0.025, 7.8]} />
        </mesh>

        {/* Exterior evening wash lights on bow deck & port pontoon */}
        {isWarmLit && (
          <>
            <pointLight
              position={[0, 2.88, 4.75]}
              color="#ffbe73"
              intensity={isNight ? 5.2 : 2.2}
              distance={7.0}
              decay={2}
            />
            <pointLight
              position={[-2.45, 2.85, -0.8]}
              color="#ffb15c"
              intensity={isNight ? 5.8 : 2.3}
              distance={7.5}
              decay={2}
            />
          </>
        )}

        {/* Snow rim on bow fascia lip in snow mode */}
        {isSnow && (
          <mesh position={[0, 3.215, 4.42]} receiveShadow material={mats.snowMat}>
            <boxGeometry args={[4.06, 0.04, 1.15]} />
          </mesh>
        )}
      </group>
    </group>
  );
}
