import type { PhotoItem } from '../types/scene';

/**
 * Normalizes a hotspot gallery so every entry has a valid url and caption.
 * For Boat'n Flandres, carousels and lightbox display all zone photos directly
 * (no Jour/Nuit/Hiver filter tabs) while preserving an optional discrete `mode`
 * badge (e.g. "Nuit" / "Night" on the exterior night photo).
 */
export function normalizeHotspotImages(images: PhotoItem[] | undefined): PhotoItem[] {
  if (!images || images.length === 0) return [];
  return images
    .filter((item): item is PhotoItem => Boolean(item && typeof item.url === 'string' && item.url.trim().length > 0))
    .map((item) => ({
      url: item.url,
      caption: item.caption ?? '',
      mode: item.mode,
    }));
}
