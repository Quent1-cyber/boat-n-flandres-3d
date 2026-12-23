import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  ExternalLink,
  Moon,
  RotateCcw,
  Snowflake,
  Sun,
  Sunset,
} from 'lucide-react';
import rawConfig from './data/scene-config.json';
import {
  getInitialLocale,
  getLocalizedSceneConfig,
  persistLocale,
  UI_STRINGS,
} from './data/i18n';
import type { Ambiance, HotspotConfig, Locale, PhotoItem, SceneConfig } from './types/scene';
import { HotspotCard } from './components/HotspotCard';
import { getHotspotIcon, HotspotOverlay } from './components/HotspotMarker';
import { ImageModal } from './components/ImageModal';
import { type CameraGoal, SceneCanvas } from './components/SceneCanvas';

const BASE_CONFIG = rawConfig as SceneConfig;

const AMBIANCE_ITEMS: Array<{ id: Ambiance; Icon: typeof Sun }> = [
  { id: 'day', Icon: Sun },
  { id: 'sunset', Icon: Sunset },
  { id: 'night', Icon: Moon },
  { id: 'snow', Icon: Snowflake },
];

function detectLowPowerDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.innerWidth < 768) return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const renderer = String(
          (gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''
        );
        if (/swiftshader|llvmpipe|software|mesa offscreen/i.test(renderer)) {
          return true;
        }
      }
    }
  } catch {
    // Ignore WebGL probe issues
  }
  return false;
}

interface LightboxState {
  photos: PhotoItem[];
  index: number;
  title: string;
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => getInitialLocale());
  const [ambiance, setAmbiance] = useState<Ambiance>('day');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cameraGoal, setCameraGoal] = useState<CameraGoal | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [isLowPower, setIsLowPower] = useState<boolean>(() => detectLowPowerDevice());

  const badgeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const nonceRef = useRef(0);

  const strings = UI_STRINGS[locale];
  const localizedConfig = useMemo(
    () => getLocalizedSceneConfig(BASE_CONFIG, locale),
    [locale]
  );

  const selectedHotspot = useMemo(
    () => localizedConfig.hotspots.find((h) => h.id === selectedId) ?? null,
    [localizedConfig.hotspots, selectedId]
  );

  // Sync <html lang>, document.title, and localStorage
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = strings.pageTitle;
    persistLocale(locale);
  }, [locale, strings.pageTitle]);

  // Keep isLowPower reactive on viewport resizes
  useEffect(() => {
    const onResize = () => setIsLowPower(detectLowPowerDevice());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleSelectHotspot = useCallback((hotspot: HotspotConfig) => {
    setSelectedId(hotspot.id);
    nonceRef.current += 1;
    setCameraGoal({
      position: hotspot.cameraPos,
      target: hotspot.cameraTarget,
      nonce: nonceRef.current,
    });
  }, []);

  const handleResetOverview = useCallback(() => {
    setSelectedId(null);
    nonceRef.current += 1;
    setCameraGoal({
      position: localizedConfig.camera.position,
      target: localizedConfig.camera.target,
      nonce: nonceRef.current,
    });
  }, [localizedConfig.camera.position, localizedConfig.camera.target]);

  const handleCameraGoalDone = useCallback(() => {
    setCameraGoal(null);
  }, []);

  // Keyboard shortcut 'R' for overview camera reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (lightbox !== null) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleResetOverview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetOverview, lightbox]);

  // Keep lightbox title & captions synchronized if user switches language
  const openLightbox = useCallback((photos: PhotoItem[], index: number, title: string) => {
    setLightbox({ photos, index, title });
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950 select-none">
      {/* 3D Interactive Canvas */}
      <SceneCanvas
        config={localizedConfig}
        ambiance={ambiance}
        isLowPower={isLowPower}
        cameraGoal={cameraGoal}
        onCameraGoalDone={handleCameraGoalDone}
        hotspots={localizedConfig.hotspots}
        badgeRefs={badgeRefs}
      />

      {/* Native DOM 3D Projected Hotspots */}
      <HotspotOverlay
        hotspots={localizedConfig.hotspots}
        selectedId={selectedId}
        onSelect={handleSelectHotspot}
        badgeRefs={badgeRefs}
      />

      {/* Top Glassmorphism Header (single compact row on desktop & mobile 390px) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3.5">
        {/* Brand pill */}
        <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-2xl border border-white/16 bg-slate-950/72 px-2.5 py-1.5 shadow-lg backdrop-blur-xl sm:gap-3 sm:px-3.5 sm:py-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35 sm:h-9 sm:w-9">
            <Anchor className="h-3.5 w-3.5 sm:h-4.5 sm:w-4.5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-semibold tracking-tight text-white sm:text-sm">
              {localizedConfig.boat.name}
            </h1>
            <p className="hidden truncate text-[11px] text-slate-300 sm:block">
              {localizedConfig.boat.subtitle}
            </p>
          </div>
          <a
            href={localizedConfig.boat.airbnbUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={strings.airbnbCta}
            aria-label={strings.airbnbCta}
            className="hidden items-center gap-1 rounded-full border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-medium text-slate-100 transition hover:border-sky-300/60 hover:bg-sky-500/20 lg:inline-flex"
          >
            <span>{strings.airbnbCta}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Right controls: 4 ambiances + FR | EN switcher */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* 4 Lighting Ambiances */}
          <div
            role="group"
            aria-label="Ambiances"
            className="flex items-center rounded-2xl border border-white/16 bg-slate-950/72 p-1 shadow-lg backdrop-blur-xl"
          >
            {AMBIANCE_ITEMS.map(({ id, Icon }) => {
              const active = ambiance === id;
              const label = strings.ambianceLabels[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setAmbiance(id)}
                  aria-label={label.aria}
                  aria-pressed={active}
                  title={label.full}
                  className={`flex cursor-pointer items-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition sm:px-2.5 sm:py-1.5 sm:text-xs ${
                    active
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden md:inline">{label.full}</span>
                </button>
              );
            })}
          </div>

          {/* FR | EN Switcher */}
          <div
            role="group"
            aria-label={strings.languageSwitchAria}
            className="flex items-center rounded-2xl border border-white/16 bg-slate-950/72 p-1 text-[11px] font-semibold shadow-lg backdrop-blur-xl sm:text-xs"
          >
            {(['fr', 'en'] as const).map((lang) => {
              const active = locale === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLocale(lang)}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-xl px-2 py-1 uppercase transition sm:px-2.5 sm:py-1.5 ${
                    active ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Active Hotspot Detail Card */}
      {selectedHotspot && (
        <HotspotCard
          hotspot={selectedHotspot}
          strings={strings}
          onClose={() => setSelectedId(null)}
          onOpenLightbox={openLightbox}
        />
      )}

      {/* Bottom Bar: Scrollable Hotspot Quick-Nav + Overview Reset Button (R) */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 px-3 pb-3 sm:px-5 sm:pb-4">
        {/* Scrollable horizontal hotspot navigation bar */}
        <nav
          aria-label={strings.hotspotNavAria}
          className="no-scrollbar pointer-events-auto flex max-w-[calc(100%-54px)] items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/16 bg-slate-950/74 p-1.5 shadow-xl backdrop-blur-xl sm:max-w-[calc(100%-210px)]"
        >
          {localizedConfig.hotspots.map((hs) => {
            const active = selectedId === hs.id;
            const Icon = getHotspotIcon(hs.id);
            return (
              <button
                key={hs.id}
                type="button"
                onClick={() => handleSelectHotspot(hs)}
                aria-pressed={active}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                  active
                    ? 'bg-sky-500 text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{hs.shortTitle}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom-right Overview Reset Button (icon + label on desktop, icon-only on mobile) */}
        <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-1.5">
          <p className="hidden rounded-full bg-slate-950/55 px-2.5 py-0.5 text-[10px] text-slate-300 backdrop-blur-md lg:block">
            {strings.controlsHint}
          </p>
          <button
            type="button"
            onClick={handleResetOverview}
            aria-label={strings.overviewAria}
            title={strings.overviewAria}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-2xl border border-white/18 bg-slate-950/78 px-3 text-xs font-medium text-slate-100 shadow-xl backdrop-blur-xl transition hover:border-sky-400/60 hover:bg-slate-900 sm:px-3.5"
          >
            <RotateCcw className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="hidden whitespace-nowrap sm:inline">{strings.overviewButton}</span>
            <kbd className="hidden rounded bg-white/12 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 sm:inline">
              {strings.overviewShortcutHint}
            </kbd>
          </button>
        </div>
      </footer>

      {/* Fullscreen Lightbox Modal */}
      {lightbox && (
        <ImageModal
          photos={lightbox.photos}
          currentIndex={lightbox.index}
          title={lightbox.title}
          strings={strings}
          onChangeIndex={(nextIndex) =>
            setLightbox((prev) => (prev ? { ...prev, index: nextIndex } : null))
          }
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
