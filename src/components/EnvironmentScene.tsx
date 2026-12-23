import { Component, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { Ambiance } from '../types/scene';
import { createSoftSnowSprite } from '../utils/proceduralTextures';

interface EnvironmentSceneProps {
  ambiance: Ambiance;
  isLowPower: boolean;
}

interface AmbiancePreset {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  sunPos: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  ambientIntensity: number;
  bloomIntensity: number;
  lightformerTop: string;
  lightformerSide: string;
}

const PRESETS: Record<Ambiance, AmbiancePreset> = {
  day: {
    skyTop: '#5694cf',
    skyMid: '#9bc4e6',
    skyHorizon: '#dcebf5',
    fogColor: '#cfe1ee',
    fogNear: 20,
    fogFar: 48,
    sunPos: [14, 18, 12],
    sunColor: '#fff9ed',
    sunIntensity: 2.35,
    hemiSky: '#b7daf5',
    hemiGround: '#596b64',
    hemiIntensity: 0.95,
    ambientIntensity: 0.35,
    bloomIntensity: 0.16,
    lightformerTop: '#ffffff',
    lightformerSide: '#cbe2f5',
  },
  sunset: {
    skyTop: '#243054',
    skyMid: '#8a586d',
    skyHorizon: '#eba374',
    fogColor: '#6d5769',
    fogNear: 18,
    fogFar: 46,
    sunPos: [-12, 6.5, 16],
    sunColor: '#ff9d5c',
    sunIntensity: 1.75,
    hemiSky: '#8c6d8c',
    hemiGround: '#2f2936',
    hemiIntensity: 0.65,
    ambientIntensity: 0.25,
    bloomIntensity: 0.42,
    lightformerTop: '#8e6c88',
    lightformerSide: '#f5a570',
  },
  night: {
    skyTop: '#060c1a',
    skyMid: '#10203a',
    skyHorizon: '#1d3252',
    fogColor: '#0e1b30',
    fogNear: 16,
    fogFar: 44,
    sunPos: [-10, 14, -8],
    sunColor: '#91b4e8',
    sunIntensity: 0.62,
    hemiSky: '#233b63',
    hemiGround: '#0a1220',
    hemiIntensity: 0.4,
    ambientIntensity: 0.16,
    bloomIntensity: 0.58,
    lightformerTop: '#233b63',
    lightformerSide: '#3a5780',
  },
  snow: {
    skyTop: '#7f98b0',
    skyMid: '#b5c7d8',
    skyHorizon: '#e1eaf2',
    fogColor: '#d4e0eb',
    fogNear: 15,
    fogFar: 42,
    sunPos: [10, 15, 10],
    sunColor: '#eef6ff',
    sunIntensity: 1.7,
    hemiSky: '#d4e3f2',
    hemiGround: '#9aaab8',
    hemiIntensity: 1.1,
    ambientIntensity: 0.42,
    bloomIntensity: 0.22,
    lightformerTop: '#e6f0fa',
    lightformerSide: '#c8d9ea',
  },
};

class PostFxErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

/**
 * Camera-centered gradient sky dome compatible with far=50.
 */
function CameraSkyDome({ ambiance }: { ambiance: Ambiance }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const preset = PRESETS[ambiance];

  const shaderMat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTop: { value: new THREE.Color(preset.skyTop) },
        uMid: { value: new THREE.Color(preset.skyMid) },
        uHorizon: { value: new THREE.Color(preset.skyHorizon) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uTop, smoothstep(0.28, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [preset.skyTop, preset.skyMid, preset.skyHorizon]);

  useEffect(() => {
    return () => {
      shaderMat.dispose();
    };
  }, [shaderMat]);

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.position.copy(camera.position);
    }
  });

  return (
    <mesh ref={meshRef} renderOrder={-100} frustumCulled={false} material={shaderMat}>
      <sphereGeometry args={[34, 24, 16]} />
    </mesh>
  );
}

/**
 * Gentle falling snowflakes via THREE.Points + soft radial canvas sprite (only in Snow ambiance).
 */
function Snowfall({ isLowPower }: { isLowPower: boolean }) {
  const count = isLowPower ? 260 : 520;
  const pointsRef = useRef<THREE.Points>(null);
  const sprite = useMemo(() => createSoftSnowSprite(), []);

  const { geometry, speeds, phases } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const spd = new Float32Array(count);
    const phs = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 1] = Math.random() * 14 + 0.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
      spd[i] = 0.75 + Math.random() * 0.95;
      phs[i] = Math.random() * Math.PI * 2;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geometry: geom, speeds: spd, phases: phs };
  }, [count]);

  const material = useMemo(() => {
    return new THREE.PointsMaterial({
      map: sprite,
      size: 0.22,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      color: '#f4f9ff',
    });
  }, [sprite]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      sprite.dispose();
    };
  }, [geometry, material, sprite]);

  const elapsedRef = useRef(0);
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    elapsedRef.current += delta;
    if (!pointsRef.current) return;
    const pos = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const t = elapsedRef.current;

    for (let i = 0; i < count; i++) {
      let y = arr[i * 3 + 1] - speeds[i] * delta;
      let x = arr[i * 3] + Math.sin(t * 0.9 + phases[i]) * 0.35 * delta;
      if (y < 0.08) {
        y = 14.2;
        x = (Math.random() - 0.5) * 30;
      }
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
    }
    pos.needsUpdate = true;
  });

  return <points ref={pointsRef} geometry={geometry} material={material} />;
}

export function EnvironmentScene({ ambiance, isLowPower }: EnvironmentSceneProps) {
  const preset = PRESETS[ambiance];
  const shadowSize = isLowPower ? 1024 : 2048;

  return (
    <>
      <color attach="background" args={[preset.fogColor]} />
      <fog attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />

      <CameraSkyDome ambiance={ambiance} />

      {/* Local procedural IBL using Lightformers (zero external HDR network fetches) */}
      <Environment resolution={isLowPower ? 128 : 256} frames={1}>
        <Lightformer
          form="rect"
          intensity={ambiance === 'night' ? 0.55 : 1.5}
          color={preset.lightformerTop}
          scale={[18, 18, 1]}
          position={[0, 12, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={ambiance === 'night' ? 0.4 : 1.25}
          color={preset.lightformerSide}
          scale={[20, 8, 1]}
          position={[12, 4, 12]}
          target={[0, 1.5, 0]}
        />
        <Lightformer
          form="ring"
          intensity={ambiance === 'sunset' ? 2.2 : 0.8}
          color={preset.sunColor}
          scale={8}
          position={preset.sunPos}
          target={[0, 1.5, 0]}
        />
      </Environment>

      {/* Primary lighting */}
      <ambientLight intensity={preset.ambientIntensity} color={preset.hemiSky} />
      <hemisphereLight
        args={[preset.hemiSky, preset.hemiGround, preset.hemiIntensity]}
      />
      <directionalLight
        position={preset.sunPos}
        intensity={preset.sunIntensity}
        color={preset.sunColor}
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={2}
        shadow-camera-far={44}
        shadow-camera-left={-15}
        shadow-camera-right={15}
        shadow-camera-top={15}
        shadow-camera-bottom={-15}
        shadow-bias={-0.0005}
      />

      {/* Baked lightweight grounding contact shadows */}
      <ContactShadows
        position={[0, 0.04, 0]}
        opacity={ambiance === 'night' ? 0.25 : 0.42}
        scale={22}
        blur={2.2}
        far={6}
        resolution={isLowPower ? 256 : 512}
        frames={1}
      />

      {ambiance === 'snow' && <Snowfall isLowPower={isLowPower} />}

      {/* Selective Bloom & ACES Filmic on capable desktop GPUs only */}
      {!isLowPower && (
        <PostFxErrorBoundary>
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.08}
              intensity={preset.bloomIntensity}
              radius={0.55}
            />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          </EffectComposer>
        </PostFxErrorBoundary>
      )}
    </>
  );
}
