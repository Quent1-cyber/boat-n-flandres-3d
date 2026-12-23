import { type RefObject, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Anchor, Bath, BedDouble, Compass, Film, UtensilsCrossed, CookingPot } from 'lucide-react';
import type { HotspotConfig } from '../types/scene';

/**
 * Slightly inset occlusion volume inside the houseboat walls so front/side/rooftop badges
 * stay crisp while badges genuinely behind the far bulkhead soften gracefully.
 */
const OCCLUSION_BOX = new THREE.Box3(
  new THREE.Vector3(-1.72, 0.72, -3.95),
  new THREE.Vector3(1.72, 2.88, 3.65)
);

interface HotspotProjectorProps {
  hotspots: HotspotConfig[];
  badgeRefs: RefObject<Record<string, HTMLButtonElement | null>>;
}

/**
 * Projects 3D hotspot anchors directly onto native DOM buttons in useFrame via translate3d.
 * Zero dependency on @react-three/drei <Html> portals (100% reliable under React 19).
 */
export function HotspotProjector({ hotspots, badgeRefs }: HotspotProjectorProps) {
  const { camera, size } = useThree();

  const scratch = useMemo(
    () => ({
      worldPos: new THREE.Vector3(),
      projected: new THREE.Vector3(),
      rayDir: new THREE.Vector3(),
      ray: new THREE.Ray(),
      hitPoint: new THREE.Vector3(),
    }),
    []
  );

  useFrame(() => {
    const refs = badgeRefs.current;
    if (!refs) return;

    const halfW = size.width * 0.5;
    const halfH = size.height * 0.5;

    for (let i = 0; i < hotspots.length; i++) {
      const hs = hotspots[i];
      const el = refs[hs.id];
      if (!el) continue;

      scratch.worldPos.set(hs.position[0], hs.position[1], hs.position[2]);
      scratch.projected.copy(scratch.worldPos).project(camera);

      // Hide if behind camera or far outside viewport
      if (
        scratch.projected.z > 1 ||
        scratch.projected.x < -1.15 ||
        scratch.projected.x > 1.15 ||
        scratch.projected.y < -1.15 ||
        scratch.projected.y > 1.15
      ) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }

      const rawX = scratch.projected.x * halfW + halfW;
      const rawY = -scratch.projected.y * halfH + halfH;
      const padX = size.width < 640 ? 22 : 56;
      const x = THREE.MathUtils.clamp(rawX, padX, size.width - padX);
      const y = THREE.MathUtils.clamp(rawY, 72, size.height - 84);

      // Light Box3 occlusion check from camera to hotspot anchor
      scratch.rayDir.subVectors(scratch.worldPos, camera.position);
      const distToHotspot = scratch.rayDir.length();
      scratch.rayDir.normalize();
      scratch.ray.set(camera.position, scratch.rayDir);

      let occluded = false;
      const hit = scratch.ray.intersectBox(OCCLUSION_BOX, scratch.hitPoint);
      if (hit) {
        const hitDist = hit.distanceTo(camera.position);
        if (hitDist < distToHotspot - 0.32) {
          occluded = true;
        }
      }

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = occluded ? '0.45' : '1';
      el.style.zIndex = occluded ? '10' : '20';
      el.style.pointerEvents = 'auto';
    }
  });

  return null;
}

export function getHotspotIcon(id: string) {
  switch (id) {
    case 'exterieur':
      return Anchor;
    case 'rooftop':
      return Compass;
    case 'sejour-cinema':
      return Film;
    case 'espace-repas':
      return UtensilsCrossed;
    case 'cuisine':
      return CookingPot;
    case 'salle-de-bain':
      return Bath;
    case 'cabines':
      return BedDouble;
    default:
      return Compass;
  }
}

interface HotspotOverlayProps {
  hotspots: HotspotConfig[];
  selectedId: string | null;
  onSelect: (hotspot: HotspotConfig) => void;
  badgeRefs: RefObject<Record<string, HTMLButtonElement | null>>;
}

export function HotspotOverlay({
  hotspots,
  selectedId,
  onSelect,
  badgeRefs,
}: HotspotOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden={false}>
      {hotspots.map((hs, idx) => {
        const isActive = selectedId === hs.id;
        const Icon = getHotspotIcon(hs.id);

        return (
          <button
            key={hs.id}
            ref={(el) => {
              if (badgeRefs.current) {
                badgeRefs.current[hs.id] = el;
              }
            }}
            type="button"
            data-hotspot-id={hs.id}
            onClick={() => onSelect(hs)}
            aria-label={hs.title}
            style={{ opacity: 0 }}
            className={`group fixed left-0 top-0 flex cursor-pointer items-center justify-center gap-1 rounded-full border p-1.5 text-[11px] font-medium shadow-lg backdrop-blur-md transition-[background-color,border-color,color,box-shadow] duration-200 sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs ${
              isActive
                ? 'border-sky-300/90 bg-sky-500/92 text-white shadow-sky-900/40 ring-2 ring-sky-200/45'
                : 'border-white/28 bg-slate-950/78 text-slate-100 hover:border-sky-300/70 hover:bg-slate-900/90'
            }`}
          >
            <span className="relative flex h-5 w-5 shrink-0 items-center justify-center">
              {!isActive && (
                <span className="animate-hotspot-pulse absolute inset-0 rounded-full bg-sky-400/55" />
              )}
              <span
                className={`relative flex h-5 w-5 items-center justify-center rounded-full ${
                  isActive ? 'bg-white/25 text-white' : 'bg-sky-400/22 text-sky-200'
                }`}
              >
                <Icon className="h-3 w-3" />
              </span>
            </span>
            <span className="hidden whitespace-nowrap tracking-tight sm:inline">
              {hs.shortTitle}
            </span>
            <span className="pr-1 text-[10px] font-semibold tracking-tight sm:hidden">
              {idx + 1}
            </span>
          </button>
        );
      })}
    </div>
  );
}
