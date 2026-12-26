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

interface AmbiancePreset {
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  dirPos: THREE.Vector3;
  dirColor: THREE.Color;
  dirIntensity: number;
  shadowRadius: number;
  ambientColor: THREE.Color;
  ambientIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  domeTop: THREE.Color;
  domeMid: THREE.Color;
  domeHorizon: THREE.Color;
  domeGround: THREE.Color;
  domeSunDir: THREE.Vector3;
  domeSunGlowColor: THREE.Color;
  domeSunGlowStrength: number;
}

const AMBIANCE_PRESETS: Record<Ambiance, AmbiancePreset> = {
  day: {
    fogColor: new THREE.Color('#c8dff2'),
    fogDensity: 0.0185,
    exposure: 1.05,
    envIntensity: 0.92,
    dirPos: new THREE.Vector3(16, 22, 14),
    dirColor: new THREE.Color('#fff0cb'),
    dirIntensity: 2.35,
    shadowRadius: 3.0,
    ambientColor: new THREE.Color('#ffffff'),
    ambientIntensity: 0.15,
    hemiSky: new THREE.Color('#8ac6fa'),
    hemiGround: new THREE.Color('#264647'),
    hemiIntensity: 0.42,
    domeTop: new THREE.Color('#212c56'),
    domeMid: new THREE.Color('#9d5e7c'),
    domeHorizon: new THREE.Color('#f09060'),
    domeGround: new THREE.Color('#875a58'),
    domeSunDir: new THREE.Vector3(20, 6.2, 12).normalize(),
    domeSunGlowColor: new THREE.Color('#ffd08a'),
    domeSunGlowStrength: 0.0,
  },
  sunset: {
    fogColor: new THREE.Color('#c28c82'),
    fogDensity: 0.0205,
    exposure: 1.06,
    envIntensity: 0.88,
    dirPos: new THREE.Vector3(20, 6.2, 12),
    dirColor: new THREE.Color('#ffa556'),
    dirIntensity: 2.35,
    shadowRadius: 4.0,
    ambientColor: new THREE.Color('#d8a6a4'),
    ambientIntensity: 0.22,
    hemiSky: new THREE.Color('#c98899'),
    hemiGround: new THREE.Color('#5e463a'),
    hemiIntensity: 0.5,
    domeTop: new THREE.Color('#212c56'),
    domeMid: new THREE.Color('#9d5e7c'),
    domeHorizon: new THREE.Color('#f09060'),
    domeGround: new THREE.Color('#875a58'),
    domeSunDir: new THREE.Vector3(20, 6.2, 12).normalize(),
    domeSunGlowColor: new THREE.Color('#ffd08a'),
    domeSunGlowStrength: 0.98,
  },
  night: {
    fogColor: new THREE.Color('#091830'),
    fogDensity: 0.0225,
    exposure: 0.98,
    envIntensity: 0.44,
    dirPos: new THREE.Vector3(-12, 16, -9),
    dirColor: new THREE.Color('#82a7eb'),
    dirIntensity: 0.56,
    shadowRadius: 3.0,
    ambientColor: new THREE.Color('#3c62ab'),
    ambientIntensity: 0.18,
    hemiSky: new THREE.Color('#1c3b75'),
    hemiGround: new THREE.Color('#091620'),
    hemiIntensity: 0.34,
    domeTop: new THREE.Color('#030816'),
    domeMid: new THREE.Color('#081630'),
    domeHorizon: new THREE.Color('#0d2042'),
    domeGround: new THREE.Color('#08142a'),
    domeSunDir: new THREE.Vector3(0, 1, 0),
    domeSunGlowColor: new THREE.Color('#82a7eb'),
    domeSunGlowStrength: 0.0,
  },
};

/** Permanently mounted physical <Sky> backdrop toggled via visibility (zero shader recompile) */
function DaySkyBackdrop({ visible }: { visible: boolean }) {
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
    if (groupRef.current && visible) {
      groupRef.current.position.copy(camera.position);
    }
  });

  return (
    <group ref={groupRef} visible={visible}>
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

/** Permanently mounted atmospheric gradient sky dome with smooth uniform interpolation */
function GradientSkyDome({
  ambiance,
  isLowPower,
}: {
  ambiance: Ambiance;
  isLowPower: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const starsRef = useRef<THREE.Group>(null);
  const visible = ambiance !== 'day';

  const skyMaterial = useMemo(() => {
    const init = AMBIANCE_PRESETS.sunset;
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uTopColor: { value: init.domeTop.clone() },
        uMidColor: { value: init.domeMid.clone() },
        uHorizonColor: { value: init.domeHorizon.clone() },
        uGroundColor: { value: init.domeGround.clone() },
        uSunDir: { value: init.domeSunDir.clone() },
        uSunGlowColor: { value: init.domeSunGlowColor.clone() },
        uSunGlowStrength: { value: init.domeSunGlowStrength },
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
  }, []);

  useEffect(() => {
    return () => skyMaterial.dispose();
  }, [skyMaterial]);

  useFrame(({ camera }, rawDelta) => {
    if (groupRef.current) {
      groupRef.current.position.copy(camera.position);
    }
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-8 * dt);
    const target = AMBIANCE_PRESETS[ambiance];

    skyMaterial.uniforms.uTopColor.value.lerp(target.domeTop, alpha);
    skyMaterial.uniforms.uMidColor.value.lerp(target.domeMid, alpha);
    skyMaterial.uniforms.uHorizonColor.value.lerp(target.domeHorizon, alpha);
    skyMaterial.uniforms.uGroundColor.value.lerp(target.domeGround, alpha);
    skyMaterial.uniforms.uSunDir.value.lerp(target.domeSunDir, alpha).normalize();
    skyMaterial.uniforms.uSunGlowColor.value.lerp(target.domeSunGlowColor, alpha);
    skyMaterial.uniforms.uSunGlowStrength.value = THREE.MathUtils.lerp(
      skyMaterial.uniforms.uSunGlowStrength.value,
      target.domeSunGlowStrength,
      alpha
    );

    if (starsRef.current) {
      starsRef.current.visible = ambiance === 'night';
    }
  });

  return (
    <group ref={groupRef} visible={visible}>
      <mesh material={skyMaterial} renderOrder={-100} frustumCulled={false}>
        <sphereGeometry args={[56, 32, 24]} />
      </mesh>
      <group ref={starsRef} visible={ambiance === 'night'}>
        <Stars
          radius={52}
          depth={4}
          count={isLowPower ? 1100 : 2200}
          factor={2.6}
          saturation={0.22}
          fade
          speed={0.35}
        />
      </group>
    </group>
  );
}

/** Permanently mounted distant soaring waterbirds (visible in Day) */
function DistantBirds({ visible }: { visible: boolean }) {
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
    if (!visible) return;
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

      const vx = -Math.sin(angle) * spec.rx;
      const vz = Math.cos(angle) * spec.rz;
      grp.rotation.y = Math.atan2(vx, vz);

      const glide = Math.sin(t * 0.9 + spec.phase) > -0.35 ? 1 : 0.2;
      const flap = Math.sin(t * spec.flapSpeed + spec.phase * 3) * 0.42 * glide;
      const lw = leftWingRefs.current[i];
      const rw = rightWingRefs.current[i];
      if (lw) lw.rotation.z = flap;
      if (rw) rw.rotation.z = -flap;
    }
  });

  return (
    <group name="distant-birds" visible={visible}>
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

/** Permanently mounted sunlit pollen motes (visible in Day) */
function SunlitPollenMotes({ isLowPower, visible }: { isLowPower: boolean; visible: boolean }) {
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
    if (!visible) return;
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
    <points ref={pointsRef} geometry={geometry} frustumCulled={false} visible={visible}>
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
  const { scene, gl } = useThree();
  const isNight = ambiance === 'night';
  const isSunset = ambiance === 'sunset';

  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);

  // Create persistent scene background & FogExp2 ONCE (zero object recreation on ambiance switch)
  const bgColor = useMemo(() => AMBIANCE_PRESETS.day.fogColor.clone(), []);
  const fogInstance = useMemo(
    () => new THREE.FogExp2(AMBIANCE_PRESETS.day.fogColor.getHex(), AMBIANCE_PRESETS.day.fogDensity),
    []
  );

  useEffect(() => {
    scene.background = bgColor;
    scene.fog = fogInstance;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = AMBIANCE_PRESETS.day.exposure;
    scene.environmentIntensity = AMBIANCE_PRESETS.day.envIntensity;
    return () => {
      if (scene.fog === fogInstance) scene.fog = null;
    };
  }, [scene, gl, bgColor, fogInstance]);

  // Smoothly interpolate all lighting, fog, exposure & IBL intensity in useFrame (0 shader recompiles)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-7.5 * dt);
    const target = AMBIANCE_PRESETS[ambiance];

    bgColor.lerp(target.fogColor, alpha);
    fogInstance.color.copy(bgColor);
    fogInstance.density = THREE.MathUtils.lerp(fogInstance.density, target.fogDensity, alpha);

    gl.toneMappingExposure = THREE.MathUtils.lerp(gl.toneMappingExposure, target.exposure, alpha);
    scene.environmentIntensity = THREE.MathUtils.lerp(
      scene.environmentIntensity,
      target.envIntensity,
      alpha
    );

    if (ambientLightRef.current) {
      ambientLightRef.current.color.lerp(target.ambientColor, alpha);
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(
        ambientLightRef.current.intensity,
        target.ambientIntensity,
        alpha
      );
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.lerp(target.hemiSky, alpha);
      hemiLightRef.current.groundColor.lerp(target.hemiGround, alpha);
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(
        hemiLightRef.current.intensity,
        target.hemiIntensity,
        alpha
      );
    }
    if (dirLightRef.current) {
      dirLightRef.current.position.lerp(target.dirPos, alpha);
      dirLightRef.current.color.lerp(target.dirColor, alpha);
      dirLightRef.current.intensity = THREE.MathUtils.lerp(
        dirLightRef.current.intensity,
        target.dirIntensity,
        alpha
      );
      dirLightRef.current.shadow.radius = target.shadowRadius;
    }
  });

  return (
    <>
      {/* All sky & atmosphere layers stay permanently mounted (instant visibility toggle, 0 recompiles) */}
      <DaySkyBackdrop visible={ambiance === 'day'} />
      <GradientSkyDome ambiance={ambiance} isLowPower={isLowPower} />
      <DistantBirds visible={ambiance === 'day'} />
      <SunlitPollenMotes isLowPower={isLowPower} visible={ambiance === 'day'} />

      {/* Permanently mounted single-bake local 8-panel IBL (NO key={ambiance} -> 0 PMREM freezes) */}
      <Environment resolution={isLowPower ? 128 : 256} frames={1}>
        <Lightformer
          form="ring"
          intensity={1.75}
          color="#a4d0f8"
          scale={24}
          position={[0, 14, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="circle"
          intensity={4.2}
          color="#ffe8bd"
          scale={6.4}
          position={[16, 18, 14]}
        />
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#dcecff"
          scale={[30, 8, 1]}
          position={[0, 4, 18]}
          rotation={[0, Math.PI, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.05}
          color="#cde0f4"
          scale={[30, 8, 1]}
          position={[0, 4, -18]}
        />
        <Lightformer
          form="rect"
          intensity={0.78}
          color="#5b7a50"
          scale={[26, 7, 1]}
          position={[18, 3, 0]}
          rotation={[0, -Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.72}
          color="#5b7a50"
          scale={[26, 7, 1]}
          position={[-18, 3, 0]}
          rotation={[0, Math.PI / 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.5}
          color="#1e485a"
          scale={[34, 34, 1]}
          position={[0, -6, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.8}
          color="#ffba66"
          scale={[7, 3, 1]}
          position={[0.5, 2.2, 6]}
        />
      </Environment>

      {/* Permanently mounted core scene lights (fixed initial props, smoothly lerped in useFrame) */}
      <ambientLight ref={ambientLightRef} intensity={0.15} color="#ffffff" />
      <hemisphereLight
        ref={hemiLightRef}
        color="#8ac6fa"
        groundColor="#264647"
        intensity={0.42}
      />
      <directionalLight
        ref={dirLightRef}
        position={[16, 22, 14]}
        intensity={2.35}
        color="#fff0cb"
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
        shadow-radius={3.0}
      />

      {/* Single-bake contact shadow on startup (never re-bakes on ambiance switch) */}
      <ContactShadows
        position={[0, 0.03, 0]}
        opacity={0.34}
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
