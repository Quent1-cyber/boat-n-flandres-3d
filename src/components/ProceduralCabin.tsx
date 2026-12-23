import { useEffect, useMemo } from 'react';
import type { Ambiance } from '../types/scene';
import {
  createDeckPlanksPBR,
  createWoodCladdingPBR,
  disposePBRSet,
} from '../utils/proceduralTextures';
import { HouseboatArchitecture } from './cabin/HouseboatArchitecture';
import { HouseboatHull } from './cabin/HouseboatHull';
import { HouseboatRooftop } from './cabin/HouseboatRooftop';
import { MarinaEnvironment } from './cabin/MarinaEnvironment';

interface ProceduralCabinProps {
  ambiance: Ambiance;
  isLowPower: boolean;
}

export function ProceduralCabin({ ambiance, isLowPower }: ProceduralCabinProps) {
  const texSize = isLowPower ? 256 : 512;

  const woodBase = useMemo(() => createWoodCladdingPBR(texSize), [texSize]);
  const deckBase = useMemo(() => createDeckPlanksPBR(texSize), [texSize]);

  useEffect(() => {
    return () => {
      disposePBRSet(woodBase);
      disposePBRSet(deckBase);
    };
  }, [woodBase, deckBase]);

  return (
    <group name="boat-n-flandres-scene">
      <group name="houseboat-vessel">
        <HouseboatHull ambiance={ambiance} deckBase={deckBase} />
        <HouseboatArchitecture ambiance={ambiance} woodBase={woodBase} isLowPower={isLowPower} />
        <HouseboatRooftop ambiance={ambiance} woodBase={woodBase} deckBase={deckBase} />
      </group>
      <MarinaEnvironment ambiance={ambiance} deckBase={deckBase} isLowPower={isLowPower} />
    </group>
  );
}
