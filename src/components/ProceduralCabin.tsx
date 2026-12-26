import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import type { Ambiance } from '../types/scene';
import { createWoodCladdingPBR, disposePBRSet } from '../utils/proceduralTextures';
import { HouseboatArchitecture } from './cabin/HouseboatArchitecture';
import { HouseboatHull } from './cabin/HouseboatHull';
import { HouseboatRooftop } from './cabin/HouseboatRooftop';
import { MarinaEnvironment } from './cabin/MarinaEnvironment';

export interface SeamlessTextureBundle {
  deckWood: THREE.Texture;
  bankGrass: THREE.Texture;
  rooftopTurf: THREE.Texture;
  foliageDense: THREE.Texture;
  flemishBrick: THREE.Texture;
  roofTiles: THREE.Texture;
}

interface ProceduralCabinProps {
  ambiance: Ambiance;
  isLowPower: boolean;
}

export function ProceduralCabin({ ambiance, isLowPower }: ProceduralCabinProps) {
  const texSize = 512;
  const vesselRef = useRef<THREE.Group>(null);
  const elapsedRef = useRef(0);

  // Load the 6 real seamless compressed textures from public/textures/
  const loadedTextures = useTexture({
    deckWood: '/textures/deck-wood.jpg',
    bankGrass: '/textures/bank-grass.jpg',
    rooftopTurf: '/textures/rooftop-turf.jpg',
    foliageDense: '/textures/foliage-dense.jpg',
    flemishBrick: '/textures/flemish-brick.jpg',
    roofTiles: '/textures/roof-tiles.jpg',
  }) as SeamlessTextureBundle;

  // Configure seamless wrapping, sRGB color space & anisotropic filtering synchronously before children clone them
  useMemo(() => {
    Object.values(loadedTextures).forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = isLowPower ? 4 : 8;
      tex.needsUpdate = true;
    });
  }, [loadedTextures, isLowPower]);

  // Pale natural horizontal spruce/cedar cladding matching Boat'n Flandres exterior photos
  const woodBase = useMemo(() => createWoodCladdingPBR(texSize), [texSize]);

  useEffect(() => {
    return () => {
      disposePBRSet(woodBase);
    };
  }, [woodBase]);

  // Subtle realistic floating buoyancy: gentle vertical heave + micro-roll & micro-pitch
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += dt;
    const t = elapsedRef.current;
    const vessel = vesselRef.current;
    if (!vessel) return;

    vessel.position.y = Math.sin(t * 0.92) * 0.022 + Math.sin(t * 0.48 + 1.2) * 0.009;
    vessel.rotation.z = Math.sin(t * 0.72 + 0.4) * 0.0046;
    vessel.rotation.x = Math.cos(t * 0.56 + 1.8) * 0.0028;
  });

  return (
    <group name="boat-n-flandres-scene">
      <group ref={vesselRef} name="houseboat-vessel">
        <HouseboatHull ambiance={ambiance} deckWoodTex={loadedTextures.deckWood} />
        <HouseboatArchitecture ambiance={ambiance} woodBase={woodBase} isLowPower={isLowPower} />
        <HouseboatRooftop
          ambiance={ambiance}
          woodBase={woodBase}
          deckWoodTex={loadedTextures.deckWood}
          rooftopTurfTex={loadedTextures.rooftopTurf}
          foliageDenseTex={loadedTextures.foliageDense}
        />
      </group>
      <MarinaEnvironment
        ambiance={ambiance}
        textures={loadedTextures}
        isLowPower={isLowPower}
      />
    </group>
  );
}
