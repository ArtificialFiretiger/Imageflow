import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Film, Maximize2, Minimize2, PanelRightOpen, Plus} from 'lucide-react';
import {AddImagesModal} from './components/AddImagesModal';
import {ExportVideoModal} from './components/ExportVideoModal';
import {ParticleViewport} from './components/ParticleViewport';
import {SidePanel} from './components/SidePanel';
import {
  BACKGROUND_CONFIG,
  BUILTIN_PRESETS,
  BUILTIN_SLIDES,
  DEFAULT_SCENE_SETTINGS,
  DENSITY_CONFIG,
  normalizeShapes,
} from './data/defaults';
import {ParticleMorphEngine} from './three/ParticleMorphEngine';
import {
  SceneSettings,
  SlideItem,
  TransitionPreset,
} from './types/slideshow';
import {
  SampledSlide,
  deriveTitleFromFilename,
  loadImage,
  readFileAsDataUrl,
  sampleImageToParticles,
} from './utils/imageSampler';
import {ExportProgress, exportSlideshowToMp4} from './utils/mp4Exporter';

const STORAGE_PRESETS_KEY = 'imageflow_presets_v1';
const STORAGE_SETTINGS_KEY = 'imageflow_scene_v1';

function loadSavedPresets(): TransitionPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return BUILTIN_PRESETS;
    const custom = JSON.parse(raw) as TransitionPreset[];
    if (!Array.isArray(custom)) return BUILTIN_PRESETS;
    const validCustom = custom
      .filter(
        (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && !p.builtIn
      )
      .map((p) => {
        const shapes = normalizeShapes(p);
        return {...p, shape: shapes[0], shapes};
      });
    return [...BUILTIN_PRESETS, ...validCustom];
  } catch {
    return BUILTIN_PRESETS;
  }
}

function loadSavedSceneSettings(): SceneSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SCENE_SETTINGS;
    return {...DEFAULT_SCENE_SETTINGS, ...JSON.parse(raw)};
  } catch {
    return DEFAULT_SCENE_SETTINGS;
  }
}

export default function App() {
  const [slides, setSlides] = useState<SlideItem[]>(BUILTIN_SLIDES);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [presets, setPresets] = useState<TransitionPreset[]>(loadSavedPresets);
  const [activePresetId, setActivePresetId] = useState<string>(
    BUILTIN_PRESETS[0].id
  );
  const [sceneSettings, setSceneSettings] = useState<SceneSettings>(
    loadSavedSceneSettings
  );

  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resetCameraSignal, setResetCameraSignal] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSampling, setIsSampling] = useState(true);
  const isExportingRef = useRef(false);

  const engineRef = useRef<ParticleMorphEngine | null>(null);
  const sampleCacheRef = useRef<Map<string, SampledSlide>>(new Map());
  const [slidePair, setSlidePair] = useState<{
    a: SampledSlide;
    b: SampledSlide;
    resetProgress?: number;
  } | null>(null);

  // Playback state machine stored in refs to avoid 60fps React re-renders
  const phaseRef = useRef<'hold' | 'morph'>('hold');
  const phaseElapsedRef = useRef(0);
  const progressRef = useRef(0);
  const lastUiSyncRef = useRef(0);
  const awaitingSwapRef = useRef(false);
  const pendingResetProgressRef = useRef<number | undefined>(undefined);

  const currentSlide = slides[currentIndex] || slides[0];
  const nextIndex = slides.length > 1 ? (currentIndex + 1) % slides.length : 0;
  const nextSlide = slides[nextIndex];

  const activePreset = useMemo(() => {
    const found = presets.find((p) => p.id === activePresetId);
    return found || presets[0] || BUILTIN_PRESETS[0];
  }, [presets, activePresetId]);

  // Per-slide transition override takes precedence during automatic morphs
  const effectivePreset = useMemo(() => {
    if (currentSlide?.transitionId) {
      const override = presets.find((p) => p.id === currentSlide.transitionId);
      if (override) return override;
    }
    return activePreset;
  }, [currentSlide?.transitionId, presets, activePreset]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Persist custom presets and scene preferences
  useEffect(() => {
    try {
      const customOnly = presets.filter((p) => !p.builtIn);
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(customOnly));
    } catch {
      // Ignore storage quota errors
    }
  }, [presets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(sceneSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [sceneSettings]);

  const getSampledSlide = useCallback(
    async (slide: SlideItem): Promise<SampledSlide> => {
      const count = DENSITY_CONFIG[sceneSettings.density].count;
      const aspect = sceneSettings.aspectMode;
      const key = `${slide.id}|${slide.url.length}|${slide.url.slice(-24)}|${count}|${aspect}`;
      const cached = sampleCacheRef.current.get(key);
      if (cached) return cached;
      const sampled = await sampleImageToParticles(slide.url, count, aspect);
      sampleCacheRef.current.set(key, sampled);
      if (sampleCacheRef.current.size > 16) {
        const firstKey = sampleCacheRef.current.keys().next().value;
        if (firstKey) sampleCacheRef.current.delete(firstKey);
      }
      return sampled;
    },
    [sceneSettings.density, sceneSettings.aspectMode]
  );

  // Pre-sample current & next slide into GPU particle arrays
  useEffect(() => {
    let cancelled = false;

    const loadPair = async () => {
      if (!currentSlide) return;
      if (!slidePair) setIsSampling(true);
      try {
        const a = await getSampledSlide(currentSlide);
        const b = nextSlide ? await getSampledSlide(nextSlide) : a;
        if (!cancelled) {
          const resetTo = pendingResetProgressRef.current;
          pendingResetProgressRef.current = undefined;
          awaitingSwapRef.current = false;
          if (typeof resetTo === 'number') {
            progressRef.current = resetTo;
            setProgress(resetTo);
          }
          setSlidePair({a, b, resetProgress: resetTo});
          setIsSampling(false);
        }
      } catch (err) {
        if (!cancelled) {
          awaitingSwapRef.current = false;
          pendingResetProgressRef.current = undefined;
          setIsSampling(false);
          showNotice(
            err instanceof Error ? err.message : 'Failed to sample slide image.'
          );
        }
      }
    };

    void loadPair();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentSlide?.id,
    currentSlide?.url,
    nextSlide?.id,
    nextSlide?.url,
    sceneSettings.density,
    sceneSettings.aspectMode,
    getSampledSlide,
  ]);

  const advanceToIndex = useCallback(
    (targetIdx: number, startMorph = false) => {
      const safeIdx = ((targetIdx % slides.length) + slides.length) % slides.length;
      if (safeIdx === currentIndex) {
        progressRef.current = 0;
        setProgress(0);
        engineRef.current?.setProgress(0);
      } else {
        awaitingSwapRef.current = true;
        pendingResetProgressRef.current = 0;
        setCurrentIndex(safeIdx);
      }
      phaseRef.current = startMorph ? 'morph' : 'hold';
      phaseElapsedRef.current = 0;
    },
    [slides.length, currentIndex]
  );

  // Slideshow clock loop driving smooth hold -> morph -> advance cycle
  const stateRef = useRef({
    isPlaying,
    isSampling,
    slidesLength: slides.length,
    loop: sceneSettings.loop,
    currentIndex,
    duration: effectivePreset.duration,
    holdTime: currentSlide?.holdTime ?? effectivePreset.holdTime,
  });
  stateRef.current = {
    isPlaying,
    isSampling,
    slidesLength: slides.length,
    loop: sceneSettings.loop,
    currentIndex,
    duration: effectivePreset.duration,
    holdTime: currentSlide?.holdTime ?? effectivePreset.holdTime,
  };

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const s = stateRef.current;
      if (
        s.isPlaying &&
        !s.isSampling &&
        !isExportingRef.current &&
        !awaitingSwapRef.current &&
        s.slidesLength > 1
      ) {
        phaseElapsedRef.current += dt;
        if (phaseRef.current === 'hold') {
          if (phaseElapsedRef.current >= s.holdTime) {
            phaseRef.current = 'morph';
            phaseElapsedRef.current = 0;
          }
        } else {
          const p = Math.min(1, phaseElapsedRef.current / Math.max(0.4, s.duration));
          progressRef.current = p;
          engineRef.current?.setProgress(p);
          if (now - lastUiSyncRef.current > 40 || p >= 1) {
            setProgress(p);
            lastUiSyncRef.current = now;
          }
          if (p >= 1) {
            const isLast = s.currentIndex >= s.slidesLength - 1;
            if (isLast && !s.loop) {
              setIsPlaying(false);
            } else {
              // Keep uProgress parked at 1.0 (showing target image B) until
              // new buffers (B, C) finish loading, then atomically swap and reset to 0.
              const next = (s.currentIndex + 1) % s.slidesLength;
              awaitingSwapRef.current = true;
              pendingResetProgressRef.current = 0;
              phaseRef.current = 'hold';
              phaseElapsedRef.current = 0;
              setCurrentIndex(next);
            }
          }
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isExportModalOpen || isExportingRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.code === 'ArrowRight') {
        advanceToIndex(currentIndex + 1, false);
      } else if (e.code === 'ArrowLeft') {
        advanceToIndex(currentIndex - 1, false);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R') {
        setResetCameraSignal((n) => n + 1);
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [advanceToIndex, currentIndex, isExportModalOpen, toggleFullscreen]);

  const handleAddSlides = useCallback(
    (newSlides: SlideItem[]) => {
      setSlides((prev) => {
        const updated = [...prev, ...newSlides];
        const firstNewIdx = prev.length;
        setCurrentIndex(firstNewIdx);
        return updated;
      });
      progressRef.current = 0;
      setProgress(0);
      engineRef.current?.setProgress(0);
      phaseRef.current = 'hold';
      phaseElapsedRef.current = 0;
      showNotice(
        `Added ${newSlides.length} ${newSlides.length === 1 ? 'image' : 'images'}`
      );
    },
    [showNotice]
  );

  const handleDropFiles = useCallback(
    async (files: File[]) => {
      const added: SlideItem[] = [];
      for (const file of files) {
        try {
          const dataUrl = await readFileAsDataUrl(file);
          const img = await loadImage(dataUrl);
          added.push({
            id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            title: deriveTitleFromFilename(file.name),
            url: dataUrl,
            source: 'upload',
            aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight),
          });
        } catch {
          // Skip unreadable files
        }
      }
      if (added.length > 0) {
        handleAddSlides(added);
      } else {
        showNotice('Could not read dropped image file(s).');
      }
    },
    [handleAddSlides, showNotice]
  );

  const handleMoveSlide = useCallback(
    (index: number, direction: -1 | 1) => {
      const target = index + direction;
      if (target < 0 || target >= slides.length) return;
      setSlides((prev) => {
        const copy = [...prev];
        const [moved] = copy.splice(index, 1);
        copy.splice(target, 0, moved);
        return copy;
      });
      if (currentIndex === index) setCurrentIndex(target);
      else if (currentIndex === target) setCurrentIndex(index);
    },
    [slides.length, currentIndex]
  );

  const handleRemoveSlide = useCallback(
    (index: number) => {
      if (slides.length <= 1) return;
      setSlides((prev) => prev.filter((_, i) => i !== index));
      if (currentIndex >= index && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      }
      progressRef.current = 0;
      setProgress(0);
      engineRef.current?.setProgress(0);
      phaseRef.current = 'hold';
      phaseElapsedRef.current = 0;
    },
    [slides.length, currentIndex]
  );

  const handleUpdateSlide = useCallback(
    (index: number, patch: Partial<SlideItem>) => {
      setSlides((prev) =>
        prev.map((slide, i) => (i === index ? {...slide, ...patch} : slide))
      );
    },
    []
  );

  const handleScrubProgress = useCallback((value: number) => {
    setIsPlaying(false);
    phaseRef.current = 'morph';
    phaseElapsedRef.current = value * effectivePreset.duration;
    progressRef.current = value;
    setProgress(value);
    engineRef.current?.setProgress(value);
  }, [effectivePreset.duration]);

  const handleReplayMorph = useCallback(() => {
    progressRef.current = 0;
    setProgress(0);
    engineRef.current?.setProgress(0);
    phaseRef.current = 'morph';
    phaseElapsedRef.current = 0;
    setIsPlaying(true);
  }, []);

  const handleUpdateActivePreset = useCallback(
    (patch: Partial<TransitionPreset>) => {
      setPresets((prev) =>
        prev.map((p) => (p.id === activePreset.id ? {...p, ...patch} : p))
      );
    },
    [activePreset.id]
  );

  const handleSaveAsNewPreset = useCallback(
    (name: string) => {
      const created: TransitionPreset = {
        ...activePreset,
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        builtIn: false,
      };
      setPresets((prev) => [...prev, created]);
      setActivePresetId(created.id);
      showNotice(`Saved preset "${name}"`);
    },
    [activePreset, showNotice]
  );

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      setPresets((prev) => {
        const filtered = prev.filter((p) => p.id !== presetId);
        if (activePresetId === presetId && filtered.length > 0) {
          setActivePresetId(filtered[0].id);
        }
        return filtered;
      });
      setSlides((prev) =>
        prev.map((s) =>
          s.transitionId === presetId ? {...s, transitionId: undefined} : s
        )
      );
    },
    [activePresetId]
  );

  const handleImportPresetJson = useCallback(
    (preset: TransitionPreset) => {
      setPresets((prev) => [...prev, preset]);
      setActivePresetId(preset.id);
      showNotice(`Imported "${preset.name}"`);
    },
    [showNotice]
  );

  const handleStartMp4Export = useCallback(
    async (opts: {
      width: number;
      height: number;
      fps: 30 | 60;
      qualityMbps: number;
      loopBackToFirst: boolean;
      signal: AbortSignal;
      onProgress: (p: ExportProgress) => void;
    }) => {
      const engine = engineRef.current;
      if (!engine) {
        throw new Error('3D viewport is not ready yet.');
      }

      const wasPlaying = stateRef.current.isPlaying;
      const savedPair = slidePair;
      const savedProgress = progressRef.current;
      const savedPreset = effectivePreset;

      isExportingRef.current = true;
      setIsPlaying(false);

      try {
        return await exportSlideshowToMp4({
          engine,
          slides,
          presets,
          fallbackPreset: activePreset,
          options: {
            width: opts.width,
            height: opts.height,
            fps: opts.fps,
            qualityMbps: opts.qualityMbps,
            loopBackToFirst: opts.loopBackToFirst,
          },
          sampleSlide: getSampledSlide,
          signal: opts.signal,
          onProgress: opts.onProgress,
        });
      } finally {
        engine.updatePreset(savedPreset);
        if (savedPair) {
          engine.setSlidesData(savedPair.a, savedPair.b, savedProgress);
        }
        isExportingRef.current = false;
        if (wasPlaying) {
          setIsPlaying(true);
        }
      }
    },
    [activePreset, effectivePreset, getSampledSlide, presets, slidePair, slides]
  );

  const isLightBg = BACKGROUND_CONFIG[sceneSettings.backgroundTone].isLight;

  return (
    <div
      className={`flex w-screen h-screen overflow-hidden ${
        isLightBg ? 'bg-[#eceae4] text-slate-900' : 'bg-[#07080b] text-slate-100'
      }`}
    >
      {/* Left main 3D viewport pane */}
      <div className="relative flex-1 min-w-0 h-full overflow-hidden">
        <ParticleViewport
          preset={effectivePreset}
          backgroundTone={sceneSettings.backgroundTone}
          density={sceneSettings.density}
          autoDrift={sceneSettings.autoDrift}
          ambientDust={sceneSettings.ambientDust}
          onEngineReady={(engine) => {
            engineRef.current = engine;
          }}
          onDropFiles={(files) => void handleDropFiles(files)}
          fallbackImageUrl={currentSlide?.url}
          fallbackTitle={currentSlide?.title}
          slidePair={slidePair}
          progress={progress}
          resetCameraSignal={resetCameraSignal}
        />

        {/* Minimal top header overlay scoped to viewport pane */}
        <header className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-6 px-6 py-4 pointer-events-none">
          {/* Zone 1: single-line brand wordmark */}
          <div
            className={`text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 pointer-events-auto ${
              isLightBg ? 'text-slate-900' : 'text-white'
            }`}
          >
            Imageflow
          </div>

          {/* Zone 2: quiet unboxed slide metadata */}
          <div
            className={`hidden sm:flex items-center gap-2 text-xs whitespace-nowrap truncate ${
              isLightBg ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            <span className="font-mono-tabular">
              {String(currentIndex + 1).padStart(2, '0')} /{' '}
              {String(slides.length).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-medium truncate max-w-[260px] ${
                isLightBg ? 'text-slate-900' : 'text-slate-200'
              }`}
            >
              {currentSlide?.title}
            </span>
            <span aria-hidden="true">·</span>
            <span>{effectivePreset.name}</span>
          </div>

          {/* Zone 3: primary action */}
          <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
            {dockCollapsed && (
              <button
                type="button"
                onClick={() => setDockCollapsed(false)}
                aria-label="Show side panel"
                title="Show controls (H)"
                className={`p-2 rounded-lg border transition-colors ${
                  isLightBg
                    ? 'bg-[#f6f5f1]/88 border-slate-900/12 text-slate-700 hover:text-slate-950'
                    : 'bg-[#0d1017]/88 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <PanelRightOpen className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title="Fullscreen (F)"
              className={`p-2 rounded-lg border transition-colors ${
                isLightBg
                  ? 'bg-[#f6f5f1]/88 border-slate-900/12 text-slate-700 hover:text-slate-950'
                  : 'bg-[#0d1017]/88 border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isLightBg
                  ? 'bg-[#f6f5f1]/88 border-slate-900/12 text-slate-800 hover:bg-white'
                  : 'bg-[#0d1017]/88 border-white/12 text-slate-200 hover:bg-[#171c28] hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Export MP4
            </button>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Images
            </button>
          </div>
        </header>

        {/* Brief toast feedback */}
        {notice && (
          <div
            className={`absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg border text-xs font-medium pointer-events-none ${
              isLightBg
                ? 'bg-[#f6f5f1]/95 border-slate-900/15 text-slate-900'
                : 'bg-[#121620]/95 border-white/15 text-slate-100'
            }`}
          >
            {notice}
          </div>
        )}

        {/* Subtle loading indicator while sampling particles initially */}
        {isSampling && (
          <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-lg bg-[#0d1017]/88 border border-white/10 text-xs text-slate-300">
              Building particle cloud...
            </div>
          </div>
        )}
      </div>

      {/* Collapsible right-side inspector panel */}
      <SidePanel
        slides={slides}
        currentIndex={currentIndex}
        nextIndex={nextIndex}
        isPlaying={isPlaying}
        progress={progress}
        activePreset={activePreset}
        presets={presets}
        sceneSettings={sceneSettings}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        onPrev={() => advanceToIndex(currentIndex - 1, false)}
        onNext={() => advanceToIndex(currentIndex + 1, false)}
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onScrubProgress={handleScrubProgress}
        onReplayMorph={handleReplayMorph}
        onSelectSlide={(idx) => advanceToIndex(idx, false)}
        onMoveSlide={handleMoveSlide}
        onRemoveSlide={handleRemoveSlide}
        onUpdateSlide={handleUpdateSlide}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onSelectPreset={(id) => {
          setActivePresetId(id);
          if (currentSlide?.transitionId) {
            handleUpdateSlide(currentIndex, {transitionId: undefined});
          }
          handleReplayMorph();
        }}
        onUpdateActivePreset={handleUpdateActivePreset}
        onSaveAsNewPreset={handleSaveAsNewPreset}
        onDeletePreset={handleDeletePreset}
        onImportPresetJson={handleImportPresetJson}
        onUpdateSceneSettings={(patch) =>
          setSceneSettings((prev) => ({...prev, ...patch}))
        }
        onResetCamera={() => setResetCameraSignal((n) => n + 1)}
      />

      {/* Upload / URL modal */}
      <AddImagesModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddSlides={handleAddSlides}
      />

      {/* Export slideshow to MP4 modal */}
      <ExportVideoModal
        isOpen={isExportModalOpen}
        isLightBg={isLightBg}
        slides={slides}
        presets={presets}
        fallbackPreset={activePreset}
        defaultLoop={sceneSettings.loop}
        onClose={() => setIsExportModalOpen(false)}
        onStartExport={handleStartMp4Export}
      />
    </div>
  );
}
