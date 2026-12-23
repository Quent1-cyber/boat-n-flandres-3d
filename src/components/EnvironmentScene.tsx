import { Component, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, Sky, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { Ambiance } from '../types/scene';
import { createSoftGlowSprite } from '../utils/proceduralTextures';

interface EnvironmentSceneProps {
  ambiance: Ambiance;
  isLowPower: boolean;
}

class PostFxErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Syncs ACESFilmicToneMapping exposure per ambiance */
function ToneMappingExposureSync({ ambiance }: { ambiance: Ambiance }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure =
      ambiance === 'night' ? 0.98 : ambiance === 'sunset' ? 1.06 : 1.05;
  }, [gl, ambiance]);
  return null;
}

/** Physical <Sky> backdrop centered on the camera for crisp high-contrast Daylight */
function DaySkyBackdrop() {
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.renderOrder = -100;
        mesh.frustumCulled = false;
        const mat = mesh.material as THREE.Material;
        if (mat) {
          mat.depthWrite = false;
          mat.depthTest = false;
        }
      }
    });
  }, []);

  useFrame(({ camera }) => {
    if (groupRef.current) {
      groupRef.current.position.copy(camera.position);
    }
  });

  return (
    <group ref={groupRef}>
      <Sky
        distance={56}
        sunPosition={[76, 38, 54]}
        turbidity={1.55}
        rayleigh={0.68}
        mieCoefficient={0.002}
        mieDirectionalG={0.76}
      />
    </group>
  );
}

/** Camera-centered atmospheric gradient sky dome with directional sun halo (Sunset & Night) */
function GradientSkyDome({
  topColor,
  midColor,
  horizonColor,
  groundColor,
  sunDir,
  sunGlowColor,
  sunGlowStrength = 0,
  children,
}: {
  topColor: string;
  midColor: string;
  horizonColor: string;
  groundColor: string;
  sunDir?: [number, number, number];
  sunGlowColor?: string;
  sunGlowStrength?: number;
  children?: ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const skyMaterial = useMemo(() => {
    const dirVec = sunDir ? new THREE.Vector3(...sunDir).normalize() : new THREE.Vector3(0, 1, 0);
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(topColor) },
        uMidColor: { value: new THREE.Color(midColor) },
        uHorizonColor: { value: new THREE.Color(horizonColor) },
        uGroundColor: { value: new THREE.Color(groundColor) },
        uSunDir: { value: dirVec },
        uSunGlowColor: { value: new THREE.Color(sunGlowColor ?? '#ffba73') },
        uSunGlowStrength: { value: sunGlowStrength },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uGroundColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        varying vec3 vLocalDir;

        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
            col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
          } else {
            col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.35, h));
          }
          if (uSunGlowStrength > 0.001) {
            float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
            float halo = pow(sunDot, 14.0) * 0.55 + pow(sunDot, 96.0) * 0.9;
            col += uSunGlowColor * halo * uSunGlowStrength;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [topColor, midColor, horizonColor, groundColor, sunDir, sunGlowColor, sunGlowStrength]);

  useEffect(() => {
    return () => skyMaterial.dispose();
  }, [skyMaterial]);

  useFrame(({ camera }) => {
    if (groupRef.current) {
      groupRef.current.position.copy(camera.position);
    }
  });

  return (
    <group ref={groupRef}>
      <mesh material={skyMaterial} renderOrder={-100} frustumCulled={false}>
        <sphereGeometry args={[56, 32, 24]} />
      </mesh>
      {children}
    </group>
  );
}

/** Graceful distant soaring waterbirds in silhouette circling high across the daytime sky */
function DistantBirds() {
  const flockRef = useRef<Array<THREE.Group | null>>([]);
  const leftWingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const rightWingRefs = useRef<Array<THREE.Mesh | null>>([]);
  const elapsedRef = useRef(0);

  const birdSpecs = useMemo(
    () => [
      { rx: 18, rz: 14, y: 11.2, speed: 0.14, phase: 0.3, flapSpeed: 4.8, scale: 1.0 },
      { rx: 20, rz: 16, y: 12.1, speed: 0.135, phase: 0.55, flapSpeed: 5.2, scale: 0.88 },
      { rx: 16, rz: 13, y: 10.6, speed: 0.145, phase: 0.82, flapSpeed: 4.5, scale: 0.92 },
      { rx: 22, rz: 17, y: 12.8, speed: 0.125, phase: 3.4, flapSpeed: 4.2, scale: 1.05 },
    ],
    []
  );

  const birdMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#273545', side: THREE.DoubleSide }),
    []
  );

  useEffect(() => {
    return () => birdMat.dispose();
  }, [birdMat]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    for (let i = 0; i < birdSpecs.length; i++) {
      const spec = birdSpecs[i];
      const grp = flockRef.current[i];
      if (!grp) continue;

      const angle = t * spec.speed + spec.phase;
      const x = Math.cos(angle) * spec.rx - 2;
      const z = Math.sin(angle) * spec.rz - 8;
      const y = spec.y + Math.sin(t * 0.7 + spec.phase) * 0.45;
      grp.position.set(x, y, z);

      // Face tangent velocity vector along ellipse
      const vx = -Math.sin(angle) * spec.rx;
      const vz = Math.cos(angle) * spec.rz;
      grp.rotation.y = Math.atan2(vx, vz);

      // Gentle glide-and-flap wingbeat
      const glide = Math.sin(t * 0.9 + spec.phase) > -0.35 ? 1 : 0.2;
      const flap = Math.sin(t * spec.flapSpeed + spec.phase * 3) * 0.42 * glide;
      const lw = leftWingRefs.current[i];
      const rw = rightWingRefs.current[i];
      if (lw) lw.rotation.z = flap;
      if (rw) rw.rotation.z = -flap;
    }
  });

  return (
    <group name="distant-birds">
      {birdSpecs.map((spec, i) => (
        <group
          key={i}
          ref={(el) => {
            flockRef.current[i] = el;
          }}
          scale={spec.scale}
        >
          <mesh
            ref={(el) => {
              leftWingRefs.current[i] = el;
            }}
            position={[-0.18, 0, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            material={birdMat}
          >
            <planeGeometry args={[0.38, 0.09]} />
          </mesh>
          <mesh
            ref={(el) => {
              rightWingRefs.current[i] = el;
            }}
            position={[0.18, 0, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            material={birdMat}
          >
            <planeGeometry args={[0.38, 0.09]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Ultra-subtle drifting warm sunlit pollen / light motes in Day ambiance */
function SunlitPollenMotes({ isLowPower }: { isLowPower: boolean }) {
  const count = isLowPower ? 55 : 110;
  const pointsRef = useRef<THREE.Points>(null);
  const sprite = useMemo(() => createSoftGlowSprite(), []);
  const elapsedRef = useRef(0);

  useEffect(() => {
    return () => sprite.dispose();
  }, [sprite]);

  const { geometry, phases, speeds } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const ph = new Float32Array(count);
    const sp = new Float32Array(count);
    let seed = 7331;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (rand() - 0.5) * 24;
      positions[i * 3 + 1] = 0.8 + rand() * 6.5;
      positions[i * 3 + 2] = (rand() - 0.5) * 24;
      ph[i] = rand() * Math.PI * 2;
      sp[i] = 0.14 + rand() * 0.22;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geometry: geom, phases: ph, speeds: sp };
  }, [count]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const pts = pointsRef.current;
    if (!pts) return;
    const pos = pts.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const t = elapsedRef.current;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      arr[ix] += Math.sin(t * 0.45 + phases[i]) * speeds[i] * dt;
      arr[ix + 1] += Math.cos(t * 0.38 + phases[i] * 1.4) * 0.06 * dt;
      arr[ix + 2] += Math.cos(t * 0.32 + phases[i]) * speeds[i] * 0.7 * dt;
      if (arr[ix] > 12) arr[ix] = -12;
      if (arr[ix] < -12) arr[ix] = 12;
    }
    pos.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        map={sprite}
        color="#fff6d6"
        size={0.14}
        sizeAttenuation
        transparent
        opacity={0.34}
        depthWrite={false}
      />
    </points>
  );
}

export function EnvironmentScene({ ambiance, isLowPower }: EnvironmentSceneProps) {
  const isNight = ambiance === 'night';
  const isSunset = ambiance === 'sunset';

  // Smooth exponential distance fog (FogExp2) for seamless horizon fade with crisp foreground contrast
  const fogColor = isNight ? '#091830' : isSunset ? '#c28c82' : '#c8dff2';
  const fogDensity = isNight ? 0.019 : isSunset ? 0.0165 : 0.014;

  const dirPos: [number, number, number] = isNight
    ? [-12, 16, -9]
    : isSunset
      ? [20, 6.2, 12]
      : [16, 22, 14];

  const dirColor = isNight ? '#82a7eb' : isSunset ? '#ffa556' : '#fff0cb';
  const dirIntensity = isNight ? 0.56 : isSunset ? 2.35 : 2.35;

  return (
    <>
      <ToneMappingExposureSync ambiance={ambiance} />

      <color attach="background" args={[fogColor]} />
      <fogExp2 attach="fog" args={[fogColor, fogDensity]} />

      {/* 3 Ultra-Polished Ambiances: Day, Twilight, Night */}
      {ambiance === 'day' && (
        <>
          <DaySkyBackdrop />
          <DistantBirds />
          <SunlitPollenMotes isLowPower={isLowPower} />
        </>
      )}

      {isSunset && (
        <GradientSkyDome
          topColor="#212c56"
          midColor="#9d5e7c"
          horizonColor="#f09060"
          groundColor="#875a58"
          sunDir={[20, 6.2, 12]}
          sunGlowColor="#ffd08a"
          sunGlowStrength={0.98}
        />
      )}

      {isNight && (
        <GradientSkyDome
          topColor="#030816"
          midColor="#081630"
          horizonColor="#0d2042"
          groundColor="#08142a"
        >
          <Stars
            radius={52}
            depth={4}
            count={isLowPower ? 1100 : 2200}
            factor={2.6}
            saturation={0.22}
            fade
            speed={0.35}
          />
        </GradientSkyDome>
      )}

      {/* Rich local 8-panel IBL via Lightformers (crisp reflections on water, glass & stainless steel) */}
      <Environment
        key={ambiance}
        resolution={isLowPower ? 128 : 256}
        frames={1}
        environmentIntensity={isNight ? 0.48 : isSunset ? 0.94 : 0.92}
      >
        <Lightformer
          form="ring"
          intensity={isNight ? 0.45 : isSunset ? 1.35 : 2.0}
          color={isNight ? '#244785' : isSunset ? '#7c5d92' : '#96ceff'}
          scale={24}
          position={[0, 14, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={isNight ? 0.65 : isSunset ? 5.8 : 4.6}
          color={isNight ? '#82a9e8' : isSunset ? '#ffaa5c' : '#fff0cc'}
          scale={isSunset ? 8 : 5.8}
          position={dirPos}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.3 : isSunset ? 2.2 : 1.4}
          color={isNight ? '#1b3563' : isSunset ? '#f59c72' : '#d6ebff'}
          scale={[30, 8, 1]}
          position={[0, 4, 18]}
          rotation={[0, Math.PI, 0]}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.22 : isSunset ? 1.6 : 1.05}
          color={isNight ? '#13274a' : isSunset ? '#d4828f' : '#c6e0f7'}
          scale={[30, 8, 1]}
          position={[0, 4, -18]}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.16 : isSunset ? 1.15 : 0.72}
          color={isNight ? '#0e221b' : isSunset ? '#e59268' : '#4a7040'}
          scale={[26, 7, 1]}
          position={[18, 3, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.16 : isSunset ? 0.85 : 0.72}
          color={isNight ? '#0e221b' : isSunset ? '#8e627e' : '#4a7040'}
          scale={[26, 7, 1]}
          position={[-18, 3, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={isNight ? 0.14 : isSunset ? 0.55 : 0.55}
          color={isNight ? '#091826' : isSunset ? '#474f5c' : '#1e485a'}
          scale={[34, 34, 1]}
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        {(isNight || isSunset) && (
          <Lightformer
            form="rect"
            intensity={isNight ? 1.55 : 0.85}
            color="#ffaf4d"
            scale={[7, 3, 1]}
            position={[0.5, 2.2, 6]}
          />
        )}
      </Environment>

      {/* Directional warm sunlight + sky/water fill */}
      <ambientLight
        intensity={isNight ? 0.18 : isSunset ? 0.22 : 0.15}
        color={isNight ? '#3c62ab' : isSunset ? '#d8a6a4' : '#ffffff'}
      />
      <hemisphereLight
        args={[
          isNight ? '#1c3b75' : isSunset ? '#c98899' : '#8ac6fa',
          isNight ? '#091620' : isSunset ? '#5e463a' : '#264647',
          isNight ? 0.34 : isSunset ? 0.5 : 0.42,
        ]}
      />
      <directionalLight
        position={dirPos}
        intensity={dirIntensity}
        color={dirColor}
        castShadow
        shadow-mapSize={isLowPower ? [1024, 1024] : [2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={56}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
        shadow-radius={isSunset ? 4.0 : 3.0}
      />

      <ContactShadows
        position={[0, 0.03, 0]}
        opacity={isNight ? 0.28 : 0.38}
        scale={20}
        blur={2.4}
        far={5.5}
        resolution={isLowPower ? 256 : 512}
        frames={1}
      />

      {!isLowPower && (
        <PostFxErrorBoundary>
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.12}
              intensity={isNight ? 0.48 : isSunset ? 0.34 : 0.18}
              radius={0.55}
            />
            <Vignette
              eskil={false}
              offset={0.24}
              darkness={isNight ? 0.4 : isSunset ? 0.24 : 0.13}
            />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        </PostFxErrorBoundary>
      )}
    </>
  );
}
