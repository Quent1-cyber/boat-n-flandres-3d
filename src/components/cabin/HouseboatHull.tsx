import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import type { PBRTextureSet } from '../../utils/proceduralTextures';
import { clonePBRForPanel, disposePBRSet } from '../../utils/proceduralTextures';

interface HouseboatHullProps {
  ambiance: Ambiance;
  deckBase: PBRTextureSet;
}

const FENDER_POSITIONS: Array<{ x: number; z: number; rotZ: number }> = [
  // Starboard side fenders (matching real photos)
  { x: 2.18, z: 4.95, rotZ: 0.14 },
  { x: 2.18, z: 1.65, rotZ: 0.1 },
  { x: 2.18, z: -2.45, rotZ: 0.12 },
  // Port bow / stern corner fenders
  { x: -2.14, z: 5.55, rotZ: -0.18 },
  { x: -2.14, z: -5.25, rotZ: -0.14 },
];

export function HouseboatHull({ ambiance, deckBase }: HouseboatHullProps) {
  const isSnow = ambiance === 'snow';

  const deckMat = useMemo(() => {
    const pbr = clonePBRForPanel(deckBase, 4.2, 11.6, 1.4, 2.4);
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: pbr.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
      color: isSnow ? '#d9dfe6' : '#ffffff',
    });
    return { mat, pbr };
  }, [deckBase, isSnow]);

  const materials = useMemo(() => {
    const pontoon = new THREE.MeshStandardMaterial({
      color: '#1b2028',
      roughness: 0.42,
      metalness: 0.18,
    });
    const chassis = new THREE.MeshStandardMaterial({
      color: '#2c333d',
      roughness: 0.55,
      metalness: 0.45,
    });
    const stainless = new THREE.MeshStandardMaterial({
      color: '#d4dce6',
      roughness: 0.22,
      metalness: 0.88,
    });
    const fenderBody = new THREE.MeshStandardMaterial({
      color: '#eef2f6',
      roughness: 0.32,
      metalness: 0.05,
    });
    const fenderCap = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.45,
      metalness: 0.15,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#eef5fc',
      roughness: 0.9,
      metalness: 0.02,
    });
    return { pontoon, chassis, stainless, fenderBody, fenderCap, snowMat };
  }, []);

  // Draped catenary stainless chain geometry across the central bow gap
  const chainGeometries = useMemo(() => {
    const createChain = (yEnds: number, sag: number) => {
      const pts: THREE.Vector3[] = [];
      const segments = 16;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const x = THREE.MathUtils.lerp(-0.78, 0.78, t);
        const drop = Math.sin(t * Math.PI) * sag;
        pts.push(new THREE.Vector3(x, yEnds - drop, 5.76));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      return new THREE.TubeGeometry(curve, 18, 0.012, 6, false);
    };
    return [createChain(1.42, 0.26), createChain(0.98, 0.22)];
  }, []);

  useEffect(() => {
    return () => {
      disposePBRSet(deckMat.pbr);
      deckMat.mat.dispose();
    };
  }, [deckMat]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
      chainGeometries.forEach((g) => g.dispose());
    };
  }, [materials, chainGeometries]);

  const pontoonXs = [-1.62, 1.62];

  return (
    <group name="houseboat-hull">
      {/* Twin black HDPE catamaran pontoons */}
      {pontoonXs.map((px) => (
        <group key={px} position={[px, 0.12, 0]}>
          {/* Main cylindrical pontoon float */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow material={materials.pontoon}>
            <cylinderGeometry args={[0.34, 0.34, 11.2, 20]} />
          </mesh>
          {/* Tapered bow nose cone */}
          <mesh
            position={[0, 0.04, 5.95]}
            rotation={[Math.PI / 2 - 0.12, 0, 0]}
            castShadow
            material={materials.pontoon}
          >
            <cylinderGeometry args={[0.14, 0.34, 0.78, 18]} />
          </mesh>
          {/* Rounded stern cap */}
          <mesh position={[0, 0, -5.6]} rotation={[Math.PI / 2, 0, 0]} material={materials.pontoon}>
            <cylinderGeometry args={[0.34, 0.28, 0.35, 18]} />
          </mesh>
          {/* Upper structural pontoon collar beam */}
          <mesh position={[0, 0.27, 0.05]} castShadow material={materials.chassis}>
            <boxGeometry args={[0.52, 0.14, 11.45]} />
          </mesh>
        </group>
      ))}

      {/* Cross-chassis aluminum support frame */}
      {[-5.2, -3.2, -1.0, 1.2, 3.4, 5.4].map((z) => (
        <mesh key={z} position={[0, 0.39, z]} material={materials.chassis}>
          <boxGeometry args={[3.9, 0.09, 0.14]} />
        </mesh>
      ))}

      {/* Main wooden deck platform (bow terrace + narrow side walk + stern deck) */}
      <mesh position={[0, 0.5, 0.1]} castShadow receiveShadow material={deckMat.mat}>
        <boxGeometry args={[4.2, 0.12, 11.6]} />
      </mesh>
      {/* Anthracite perimeter rub-rail trim around deck edge */}
      <mesh position={[0, 0.48, 5.91]} material={materials.chassis}>
        <boxGeometry args={[4.24, 0.11, 0.05]} />
      </mesh>
      <mesh position={[0, 0.48, -5.71]} material={materials.chassis}>
        <boxGeometry args={[4.24, 0.11, 0.05]} />
      </mesh>
      <mesh position={[2.11, 0.48, 0.1]} material={materials.chassis}>
        <boxGeometry args={[0.05, 0.11, 11.64]} />
      </mesh>
      <mesh position={[-2.11, 0.48, 0.1]} material={materials.chassis}>
        <boxGeometry args={[0.05, 0.11, 11.64]} />
      </mesh>

      {/* Bow terrace stainless steel guardrails (left & right wings, open center with chains) */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          {/* Front wing stanchions */}
          {[0.78, 1.98].map((ax) => (
            <mesh
              key={ax}
              position={[side * ax, 1.02, 5.76]}
              castShadow
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 0.92, 10]} />
            </mesh>
          ))}
          {/* Side stanchion midway back toward bow facade */}
          <mesh position={[side * 1.98, 1.02, 4.78]} castShadow material={materials.stainless}>
            <cylinderGeometry args={[0.022, 0.022, 0.92, 10]} />
          </mesh>
          {/* Front wing top & mid horizontal rails */}
          {[1.46, 1.02].map((ry) => (
            <mesh
              key={`f-${ry}`}
              position={[side * 1.38, ry, 5.76]}
              rotation={[0, 0, Math.PI / 2]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 1.24, 10]} />
            </mesh>
          ))}
          {/* Side return top & mid horizontal rails anchored cleanly to bow corner */}
          {[1.46, 1.02].map((ry) => (
            <mesh
              key={`s-${ry}`}
              position={[side * 1.98, ry, 4.86]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.022, 0.022, 1.84, 10]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Draped bow center stainless safety chains */}
      {chainGeometries.map((geom, idx) => (
        <mesh key={idx} geometry={geom} material={materials.stainless} />
      ))}

      {/* Stern deck stainless steel safety railing (starboard & port-aft edge) */}
      <group name="stern-railings">
        {/* Starboard stern corner posts */}
        {[
          [1.98, -5.58],
          [1.15, -5.58],
          [1.98, -4.4],
          [-1.98, -5.58],
          [-1.98, -4.75],
        ].map(([x, z], idx) => (
          <mesh key={idx} position={[x, 1.02, z]} material={materials.stainless}>
            <cylinderGeometry args={[0.02, 0.02, 0.92, 8]} />
          </mesh>
        ))}
        {[1.46, 1.02].map((ry) => (
          <group key={ry}>
            {/* Starboard stern side rail */}
            <mesh
              position={[1.98, ry, -4.99]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.02, 0.02, 1.2, 8]} />
            </mesh>
            {/* Starboard stern rear rail */}
            <mesh
              position={[1.56, ry, -5.58]}
              rotation={[0, 0, Math.PI / 2]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.02, 0.02, 0.85, 8]} />
            </mesh>
            {/* Port stern short rail beside rooftop stairs */}
            <mesh
              position={[-1.98, ry, -5.16]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[0.02, 0.02, 0.84, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Cylindrical white marine fenders along hull flanks */}
      {FENDER_POSITIONS.map((f, idx) => (
        <group key={idx} position={[f.x, 0.24, f.z]} rotation={[0, 0, f.rotZ]}>
          <mesh castShadow material={materials.fenderBody}>
            <cylinderGeometry args={[0.125, 0.125, 0.44, 14]} />
          </mesh>
          <mesh position={[0, 0.22, 0]} material={materials.fenderCap}>
            <sphereGeometry args={[0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh position={[0, -0.22, 0]} rotation={[Math.PI, 0, 0]} material={materials.fenderCap}>
            <sphereGeometry args={[0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      ))}

      {/* Snow dusting patches on bow & stern decks in snow mode */}
      {isSnow && (
        <>
          <mesh position={[0, 0.568, 4.95]} receiveShadow material={materials.snowMat}>
            <boxGeometry args={[3.9, 0.02, 1.7]} />
          </mesh>
          <mesh position={[0.4, 0.568, -4.95]} receiveShadow material={materials.snowMat}>
            <boxGeometry args={[2.9, 0.02, 1.25]} />
          </mesh>
        </>
      )}
    </group>
  );
}
