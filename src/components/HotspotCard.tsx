import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, Maximize2, Moon, X } from 'lucide-react';
import type { HotspotConfig, PhotoItem } from '../types/scene';
import type { UiStrings } from '../data/i18n';
import { normalizeHotspotImages } from '../utils/hotspotImages';
import { getHotspotIcon } from './HotspotMarker';

interface HotspotCardProps {
  hotspot: HotspotConfig;
  strings: UiStrings;
  onClose: () => void;
  onOpenLightbox: (photos: PhotoItem[], index: number, title: string) => void;
}

const SWIPE_THRESHOLD_PX = 40;

export function HotspotCard({
  hotspot,
  strings,
  onClose,
  onOpenLightbox,
}: HotspotCardProps) {
  const photos = useMemo(() => normalizeHotspotImages(hotspot.images), [hotspot.images]);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  // Reset carousel index when switching to a different hotspot
  useEffect(() => {
    setActiveIndex(0);
  }, [hotspot.id]);

  const safeIndex = photos.length > 0 ? activeIndex % photos.length : 0;
  const currentPhoto = photos[safeIndex];
  const Icon = getHotspotIcon(hotspot.id);

  const goPrev = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const goNext = () => {
    if (photos.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % photos.length);
  };

  return (
    <aside
      aria-label={hotspot.title}
      className="pointer-events-auto fixed inset-x-3 bottom-[70px] z-30 flex max-h-[62vh] flex-col overflow-hidden rounded-2xl border border-white/18 bg-slate-950/84 text-slate-100 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:right-5 sm:top-20 sm:bottom-auto sm:max-h-[calc(100vh-158px)] sm:w-[390px]"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/30">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
              {hotspot.title}
            </h2>
            {photos.length > 0 && (
              <p className="text-[11px] text-slate-400">
                {strings.card.photosCount(photos.length)}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={strings.card.closeAria}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto p-4">
        {/* Direct Photo Carousel (no Jour/Nuit/Hiver filter tabs) */}
        {currentPhoto && (
          <div className="space-y-2">
            <div
              className="group relative aspect-[16/10] w-full touch-pan-y overflow-hidden rounded-xl border border-white/12 bg-slate-900"
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                const diff = endX - touchStartX.current;
                touchStartX.current = null;
                if (Math.abs(diff) >= SWIPE_THRESHOLD_PX) {
                  if (diff > 0) goPrev();
                  else goNext();
                }
              }}
            >
              <button
                type="button"
                onClick={() => onOpenLightbox(photos, safeIndex, hotspot.title)}
                aria-label={strings.card.openLightboxAria}
                className="block h-full w-full cursor-zoom-in text-left"
              >
                <img
                  src={currentPhoto.url}
                  alt={currentPhoto.caption || hotspot.title}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  loading="eager"
                />
              </button>

              {/* Discrete Night badge on nighttime exterior photo */}
              {currentPhoto.mode === 'nuit' && (
                <span className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-indigo-300/35 bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-medium text-indigo-100 backdrop-blur-md">
                  <Moon className="h-3 w-3 text-amber-300" />
                  {strings.photoModeBadge.nuit}
                </span>
              )}

              {/* Counter + expand icon */}
              <div className="pointer-events-none absolute right-2.5 top-2.5 flex items-center gap-1.5">
                <span className="rounded-full bg-slate-950/72 px-2 py-0.5 text-[11px] font-medium text-slate-100 backdrop-blur-md">
                  {strings.lightbox.counter(safeIndex + 1, photos.length)}
                </span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/72 text-slate-100 backdrop-blur-md">
                  <Maximize2 className="h-3 w-3" />
                </span>
              </div>

              {/* Carousel Prev / Next buttons */}
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrev();
                    }}
                    aria-label={strings.card.prevPhotoAria}
                    className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-950/70 text-white backdrop-blur-md transition hover:bg-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      goNext();
                    }}
                    aria-label={strings.card.nextPhotoAria}
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-950/70 text-white backdrop-blur-md transition hover:bg-slate-900"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>

            {/* Caption */}
            {currentPhoto.caption && (
              <p className="text-xs leading-relaxed text-slate-300">{currentPhoto.caption}</p>
            )}

            {/* Compact thumbnail / dot strip */}
            {photos.length > 1 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.url}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={strings.lightbox.goToPhotoAria(idx + 1)}
                    className={`relative h-10 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border transition ${
                      idx === safeIndex
                        ? 'border-sky-400 ring-1 ring-sky-400/60'
                        : 'border-white/15 opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                    {photo.mode === 'nuit' && (
                      <span className="absolute bottom-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-950/80">
                        <Moon className="h-2 w-2 text-amber-300" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Description */}
        <p className="text-xs leading-relaxed text-slate-200 sm:text-[13px]">
          {hotspot.description}
        </p>

        {/* Practical Instructions */}
        {hotspot.instructions && hotspot.instructions.length > 0 && (
          <div className="rounded-xl border border-sky-400/20 bg-sky-950/35 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-sky-200">
              <Info className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>{strings.card.instructionsTitle}</span>
            </div>
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-300">
              {hotspot.instructions.map((tip, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/80" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}
