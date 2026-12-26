import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Ambiance } from '../../types/scene';
import { createWaterRippleRingTexture } from '../../utils/proceduralTextures';

interface HouseboatHullProps {
  ambiance: Ambiance;
  deckWoodTex: THREE.Texture;
}

const FENDER_POSITIONS: Array<{ x: number; z: number; rotZ: number }> = [
  { x: 2.18, z: 4.95, rotZ: 0.12 },
  { x: 2.18, z: 1.65, rotZ: 0.08 },
  { x: 2.18, z: -2.45, rotZ: 0.1 },
  { x: -2.14, z: 5.55, rotZ: -0.15 },
  { x: -2.14, z: -5.25, rotZ: -0.12 },
];

const FOAM_DAY_COLOR = new THREE.Color('#e4f2f8');
const FOAM_NIGHT_COLOR = new THREE.Color('#587898');
const RIPPLE_DAY_COLOR = new THREE.Color('#e4f4fc');
const RIPPLE_NIGHT_COLOR = new THREE.Color('#7ca3c8');

export function HouseboatHull({ ambiance, deckWoodTex }: HouseboatHullProps) {
  const isNight = ambiance === 'night';
  const rippleRingTex = useMemo(() => createWaterRippleRingTexture(), []);
  const rippleRefs = useRef<Array<THREE.Mesh | null>>([]);
  const elapsedRef = useRef(0);

  // Real seamless deck wood texture cloned with proportional meter repeat (planks across bow width)
  const deckMat = useMemo(() => {
    const map = deckWoodTex.clone();
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1.8, 4.8);
    map.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map,
      bumpMap: map,
      bumpScale: 0.028,
      roughness: 0.86,
      metalness: 0.03,
    });
    return { mat, map };
  }, [deckWoodTex]);

  const materials = useMemo(() => {
    const pontoon = new THREE.MeshStandardMaterial({
      color: '#191f27',
      roughness: 0.36,
      metalness: 0.22,
    });
    const pontoonRing = new THREE.MeshStandardMaterial({
      color: '#262f3b',
      roughness: 0.44,
      metalness: 0.28,
    });
    const chassis = new THREE.MeshStandardMaterial({
      color: '#2b323d',
      roughness: 0.48,
      metalness: 0.56,
    });
    const stainless = new THREE.MeshStandardMaterial({
      color: '#dce4ee',
      roughness: 0.18,
      metalness: 0.92,
    });
    const cableMat = new THREE.MeshStandardMaterial({
      color: '#b8c4d2',
      roughness: 0.28,
      metalness: 0.85,
    });
    const fenderBody = new THREE.MeshStandardMaterial({
      color: '#f0f4f8',
      roughness: 0.28,
      metalness: 0.04,
    });
    const fenderCap = new THREE.MeshStandardMaterial({
      color: '#1a2433',
      roughness: 0.42,
      metalness: 0.18,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#343b45',
      roughness: 0.9,
    });
    const waterlineShadow = new THREE.MeshBasicMaterial({
      color: '#030b12',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const waterlineFoam = new THREE.MeshBasicMaterial({
      color: '#e4f2f8',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const rippleRingMats = Array.from(
      { length: 4 },
      () =>
        new THREE.MeshBasicMaterial({
          map: rippleRingTex,
          color: '#e4f4fc',
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
    );
    return {
      pontoon,
      pontoonRing,
      chassis,
      stainless,
      cableMat,
      fenderBody,
      fenderCap,
      ropeMat,
      waterlineShadow,
      waterlineFoam,
      rippleRingMats,
    };
  }, [rippleRingTex]);

  const chainGeometries = useMemo(() => {
    const createChain = (yEnds: number, sag: number) => {
      const pts: THREE.Vector3[] = [];
      const segments = 18;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const x = THREE.MathUtils.lerp(-0.78, 0.78, t);
        const drop = Math.sin(t * Math.PI) * sag;
        pts.push(new THREE.Vector3(x, yEnds - drop, 5.76));
      }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.011, 6, false);
    };
    return [createChain(1.42, 0.26), createChain(0.98, 0.22)];
  }, []);

  useEffect(() => {
    return () => {
      deckMat.map.dispose();
      deckMat.mat.dispose();
    };
  }, [deckMat]);

  useEffect(() => {
    return () => {
      rippleRingTex.dispose();
      materials.pontoon.dispose();
      materials.pontoonRing.dispose();
      materials.chassis.dispose();
      materials.stainless.dispose();
      materials.cableMat.dispose();
      materials.fenderBody.dispose();
      materials.fenderCap.dispose();
      materials.ropeMat.dispose();
      materials.waterlineShadow.dispose();
      materials.waterlineFoam.dispose();
      materials.rippleRingMats.forEach((m) => m.dispose());
      chainGeometries.forEach((g) => g.dispose());
    };
  }, [rippleRingTex, materials, chainGeometries]);

  const rippleAnchors = useMemo(
    () => [
      { x: 1.72, z: 5.5, phase: 0.0 },
      { x: 1.9, z: 1.5, phase: 1.1 },
      { x: 1.85, z: -2.8, phase: 2.3 },
      { x: -1.65, z: 5.5, phase: 0.6 },
    ],
    []
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-7.5 * dt);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    materials.waterlineShadow.opacity = THREE.MathUtils.lerp(
      materials.waterlineShadow.opacity,
      isNight ? 0.45 : 0.34,
      alpha
    );
    materials.waterlineFoam.opacity = THREE.MathUtils.lerp(
      materials.waterlineFoam.opacity,
      isNight ? 0.14 : 0.22,
      alpha
    );
    materials.waterlineFoam.color.lerp(isNight ? FOAM_NIGHT_COLOR : FOAM_DAY_COLOR, alpha);

    const targetRippleCol = isNight ? RIPPLE_NIGHT_COLOR : RIPPLE_DAY_COLOR;
    for (let i = 0; i < rippleAnchors.length; i++) {
      const mesh = rippleRefs.current[i];
      if (!mesh) continue;
      const cycle = (((t * 0.34 + rippleAnchors[i].phase) % 1) + 1) % 1;
      const s = 0.8 + cycle * 1.45;
      mesh.scale.set(s, s, 1);
      const mat = materials.rippleRingMats[i];
      mat.color.lerp(targetRippleCol, alpha);
      mat.opacity = Math.sin(cycle * Math.PI) * (isNight ? 0.16 : 0.28);
    }
  });

  const pontoonXs = [-1.62, 1.62];

  return (
    <group name="houseboat-hull">
      {/* Waterline AO shadow, soft foam collar & animated micro-clapotis rings */}
      <mesh position={[0, 0.01, 0.1]} rotation={[-Math.PI / 2, 0, 0]} material={materials.waterlineShadow}>
        <planeGeometry args={[4.45, 11.95]} />
      </mesh>
      {pontoonXs.map((px) => (
        <mesh
          key={`foam-${px}`}
          position={[px, 0.015, 0.15]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={materials.waterlineFoam}
        >
          <planeGeometry args={[0.98, 12.15]} />
        </mesh>
      ))}
      {rippleAnchors.map((r, i) => (
        <mesh
          key={`rip-${i}`}
          ref={(el) => {
            rippleRefs.current[i] = el;
          }}
          position={[r.x, 0.018, r.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={materials.rippleRingMats[i]}
        >
          <planeGeometry args={[1.4, 1.4]} />
        </mesh>
      ))}

      {/* Twin black HDPE catamaran pontoons with welded ribs */}
      {pontoonXs.map((px) => (
        <group key={px} position={[px, 0.12, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow material={materials.pontoon}>
            <cylinderGeometry args={[0.34, 0.34, 11.2, 22]} />
          </mesh>
          {[-4.4, -2.6, -0.8, 1.0, 2.8, 4.6].map((rz) => (
            <mesh key={rz} position={[0, 0, rz]} rotation={[Math.PI / 2, 0, 0]} material={materials.pontoonRing}>
              <cylinderGeometry args={[0.355, 0.355, 0.11, 20]} />
            </mesh>
          ))}
          <mesh
            position={[0, 0.05, 5.95]}
            rotation={[Math.PI / 2 - 0.14, 0, 0]}
            castShadow
            material={materials.pontoon}
          >
            <cylinderGeometry args={[0.13, 0.34, 0.82, 18]} />
          </mesh>
          <mesh position={[0, 0, -5.6]} rotation={[Math.PI / 2, 0, 0]} material={materials.pontoon}>
            <cylinderGeometry args={[0.34, 0.28, 0.36, 18]} />
          </mesh>
          <mesh position={[0, 0.27, 0.05]} castShadow material={materials.chassis}>
            <boxGeometry args={[0.52, 0.14, 11.45]} />
          </mesh>
        </group>
      ))}

      {/* Cross-chassis aluminum support beams */}
      {[-5.2, -3.2, -1.0, 1.2, 3.4, 5.4].map((z) => (
        <mesh key={z} position={[0, 0.39, z]} material={materials.chassis}>
          <boxGeometry args={[3.9, 0.09, 0.14]} />
        </mesh>
      ))}

      {/* Main weathered wood deck platform (real seamless deck-wood.jpg) */}
      <mesh position={[0, 0.5, 0.1]} castShadow receiveShadow material={deckMat.mat}>
        <boxGeometry args={[4.2, 0.12, 11.6]} />
      </mesh>
      <mesh position={[0, 0.48, 5.91]} material={materials.chassis}>
        <boxGeometry args={[4.24, 0.12, 0.05]} />
      </mesh>
      <mesh position={[0, 0.48, -5.71]} material={materials.chassis}>
        <boxGeometry args={[4.24, 0.12, 0.05]} />
      </mesh>
      <mesh position={[2.11, 0.48, 0.1]} material={materials.chassis}>
        <boxGeometry args={[0.05, 0.12, 11.64]} />
      </mesh>
      <mesh position={[-2.11, 0.48, 0.1]} material={materials.chassis}>
        <boxGeometry args={[0.05, 0.12, 11.64]} />
      </mesh>

      {/* Bow & stern marine stainless deck cleats */}
      {[
        [-1.92, 5.58],
        [1.92, 5.58],
        [-1.92, -5.35],
        [1.92, -5.35],
      ].map(([cx, cz], idx) => (
        <group key={`cleat-${idx}`} position={[cx, 0.57, cz]}>
          <mesh material={materials.stainless}>
            <boxGeometry args={[0.05, 0.04, 0.18]} />
          </mesh>
          <mesh position={[0, 0.032, 0]} material={materials.stainless}>
            <boxGeometry args={[0.035, 0.024, 0.26]} />
          </mesh>
        </group>
      ))}

      {/* Bow terrace stainless steel guardrails with deck flanges & steel cables */}
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          {[
            [side * 0.78, 5.76],
            [side * 1.98, 5.76],
            [side * 1.98, 4.78],
          ].map(([ax, az], idx) => (
            <group key={idx} position={[ax, 0.56, az]}>
              <mesh position={[0, 0.012, 0]} material={materials.stainless}>
                <cylinderGeometry args={[0.052, 0.056, 0.022, 12]} />
              </mesh>
              <mesh position={[0, 0.46, 0]} castShadow material={materials.stainless}>
                <cylinderGeometry args={[0.022, 0.022, 0.92, 12]} />
              </mesh>
            </group>
          ))}
          <mesh
            position={[side * 1.38, 1.47, 5.76]}
            rotation={[0, 0, Math.PI / 2]}
            material={materials.stainless}
          >
            <cylinderGeometry args={[0.023, 0.023, 1.24, 12]} />
          </mesh>
          <mesh
            position={[side * 1.98, 1.47, 4.86]}
            rotation={[Math.PI / 2, 0, 0]}
            material={materials.stainless}
          >
            <cylinderGeometry args={[0.023, 0.023, 1.84, 12]} />
          </mesh>
          {[1.14, 0.84].map((ry) => (
            <group key={`cable-${ry}`}>
              <mesh
                position={[side * 1.38, ry, 5.76]}
                rotation={[0, 0, Math.PI / 2]}
                material={materials.cableMat}
              >
                <cylinderGeometry args={[0.009, 0.009, 1.22, 8]} />
              </mesh>
              <mesh
                position={[side * 1.98, ry, 4.86]}
                rotation={[Math.PI / 2, 0, 0]}
                material={materials.cableMat}
              >
                <cylinderGeometry args={[0.009, 0.009, 1.82, 8]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {chainGeometries.map((geom, idx) => (
        <mesh key={idx} geometry={geom} material={materials.stainless} />
      ))}

      {/* Stern deck stainless steel safety railing */}
      <group name="stern-railings">
        {[
          [1.98, -5.58],
          [1.15, -5.58],
          [1.98, -4.4],
          [-1.98, -5.58],
          [-1.98, -4.75],
        ].map(([x, z], idx) => (
          <group key={idx} position={[x, 0.56, z]}>
            <mesh position={[0, 0.012, 0]} material={materials.stainless}>
              <cylinderGeometry args={[0.048, 0.052, 0.022, 10]} />
            </mesh>
            <mesh position={[0, 0.46, 0]} material={materials.stainless}>
              <cylinderGeometry args={[0.02, 0.02, 0.92, 10]} />
            </mesh>
          </group>
        ))}
        {[1.47, 1.04].map((ry) => (
          <group key={ry}>
            <mesh
              position={[1.98, ry, -4.99]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[ry > 1.3 ? 0.021 : 0.011, ry > 1.3 ? 0.021 : 0.011, 1.2, 8]} />
            </mesh>
            <mesh
              position={[1.56, ry, -5.58]}
              rotation={[0, 0, Math.PI / 2]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[ry > 1.3 ? 0.021 : 0.011, ry > 1.3 ? 0.021 : 0.011, 0.85, 8]} />
            </mesh>
            <mesh
              position={[-1.98, ry, -5.16]}
              rotation={[Math.PI / 2, 0, 0]}
              material={materials.stainless}
            >
              <cylinderGeometry args={[ry > 1.3 ? 0.021 : 0.011, ry > 1.3 ? 0.021 : 0.011, 0.84, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Cylindrical white marine fenders suspended by lanyards */}
      {FENDER_POSITIONS.map((f, idx) => (
        <group key={idx} position={[f.x, 0.25, f.z]} rotation={[0, 0, f.rotZ]}>
          <mesh position={[0, 0.34, 0]} material={materials.ropeMat}>
            <cylinderGeometry args={[0.008, 0.008, 0.26, 6]} />
          </mesh>
          <mesh castShadow material={materials.fenderBody}>
            <cylinderGeometry args={[0.125, 0.125, 0.44, 16]} />
          </mesh>
          <mesh position={[0, 0.22, 0]} material={materials.fenderCap}>
            <sphereGeometry args={[0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh position={[0, -0.22, 0]} rotation={[Math.PI, 0, 0]} material={materials.fenderCap}>
            <sphereGeometry args={[0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
