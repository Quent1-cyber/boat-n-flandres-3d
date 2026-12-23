import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Moon, X } from 'lucide-react';
import type { PhotoItem } from '../types/scene';
import type { UiStrings } from '../data/i18n';

interface ImageModalProps {
  photos: PhotoItem[];
  currentIndex: number;
  title: string;
  strings: UiStrings;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
}

const SWIPE_THRESHOLD_PX = 40;

export function ImageModal({
  photos,
  currentIndex,
  title,
  strings,
  onChangeIndex,
  onClose,
}: ImageModalProps) {
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const touchStartX = useRef<number | null>(null);

  const total = photos.length;
  const safeIndex = total > 0 ? ((currentIndex % total) + total) % total : 0;
  const activePhoto = photos[safeIndex];

  const goPrev = () => {
    if (total <= 1) return;
    onChangeIndex((safeIndex - 1 + total) % total);
  };

  const goNext = () => {
    if (total <= 1) return;
    onChangeIndex((safeIndex + 1) % total);
  };

  // Keyboard navigation: ArrowLeft, ArrowRight, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (total > 1) onChangeIndex((safeIndex - 1 + total) % total);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (total > 1) onChangeIndex((safeIndex + 1) % total);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onChangeIndex, safeIndex, total]);

  // Keep active desktop thumbnail centered
  useEffect(() => {
    const thumb = thumbRefs.current[safeIndex];
    if (thumb && typeof thumb.scrollIntoView === 'function') {
      thumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [safeIndex]);

  if (!activePhoto) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950/92 p-3 text-slate-100 backdrop-blur-xl sm:p-6"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <h3 className="truncate text-sm font-semibold text-white sm:text-base">{title}</h3>
          <span className="shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-slate-200">
            {strings.lightbox.counter(safeIndex + 1, total)}
          </span>
          {activePhoto.mode === 'nuit' && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-indigo-300/35 bg-indigo-950/75 px-2.5 py-0.5 text-xs font-medium text-indigo-100">
              <Moon className="h-3 w-3 text-amber-300" />
              {strings.photoModeBadge.nuit}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={strings.lightbox.closeAria}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-slate-100 transition hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Image Stage (with mobile swipe support & outside-click dismissal) */}
      <div className="relative my-3 flex min-h-0 flex-1 items-center justify-center">
        {total > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label={strings.lightbox.prevAria}
            className="absolute left-1 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-900/75 text-white backdrop-blur-md transition hover:bg-slate-800 sm:left-4 sm:h-12 sm:w-12"
          >
            <ChevronLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        )}

        <div
          onClick={(e) => e.stopPropagation()}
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
          className="relative flex max-h-full max-w-[92vw] touch-pan-y items-center justify-center sm:max-w-[82vw]"
        >
          <img
            src={activePhoto.url}
            alt={activePhoto.caption || title}
            className="max-h-[68vh] max-w-full rounded-xl object-contain shadow-2xl ring-1 ring-white/15 sm:max-h-[72vh]"
          />
        </div>

        {total > 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label={strings.lightbox.nextAria}
            className="absolute right-1 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-slate-900/75 text-white backdrop-blur-md transition hover:bg-slate-800 sm:right-4 sm:h-12 sm:w-12"
          >
            <ChevronRight className="h-5 w-5 sm:h-6 sm:w-6" />
          </button>
        )}
      </div>

      {/* Caption + Mobile Dots / Desktop Thumbnail Strip */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-4xl flex-col items-center gap-3"
      >
        {activePhoto.caption && (
          <p className="max-w-2xl text-center text-xs leading-relaxed text-slate-200 sm:text-sm">
            {activePhoto.caption}
          </p>
        )}

        {total > 1 && (
          <>
            {/* Mobile clickable indicator dots */}
            <div className="flex items-center justify-center gap-2 sm:hidden">
              {photos.map((photo, idx) => (
                <button
                  key={photo.url}
                  type="button"
                  onClick={() => onChangeIndex(idx)}
                  aria-label={strings.lightbox.goToPhotoAria(idx + 1)}
                  className={`h-2 cursor-pointer rounded-full transition-all ${
                    idx === safeIndex ? 'w-6 bg-sky-400' : 'w-2 bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>

            {/* Desktop clickable thumbnail strip */}
            <div className="no-scrollbar hidden max-w-full items-center gap-2 overflow-x-auto px-2 py-1 sm:flex">
              {photos.map((photo, idx) => (
                <button
                  key={photo.url}
                  ref={(el) => {
                    thumbRefs.current[idx] = el;
                  }}
                  type="button"
                  onClick={() => onChangeIndex(idx)}
                  aria-label={strings.lightbox.goToPhotoAria(idx + 1)}
                  className={`relative h-14 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition ${
                    idx === safeIndex
                      ? 'scale-105 border-sky-400 shadow-lg shadow-sky-900/40'
                      : 'border-white/15 opacity-55 hover:opacity-95'
                  }`}
                >
                  <img
                    src={photo.url}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  {photo.mode === 'nuit' && (
                    <span className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-slate-950/80">
                      <Moon className="h-2.5 w-2.5 text-amber-300" />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
