import {ChangeEvent, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Images,
  PanelRightClose,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ALL_PARTICLE_SHAPES,
  BACKGROUND_CONFIG,
  COLOR_MODE_META,
  DENSITY_CONFIG,
  DIRECTION_META,
  EASING_META,
  MORPH_MODE_META,
  SHAPE_META,
  normalizeShapes,
} from '../data/defaults';
import {
  AspectMode,
  BackgroundTone,
  ColorMode,
  DensityTier,
  EasingType,
  MorphMode,
  MotionDirection,
  ParticleShape,
  SceneSettings,
  SlideItem,
  TransitionPreset,
} from '../types/slideshow';

type PanelTab = 'slides' | 'transition' | 'scene';

interface SidePanelProps {
  slides: SlideItem[];
  currentIndex: number;
  nextIndex: number;
  isPlaying: boolean;
  progress: number;
  activePreset: TransitionPreset;
  presets: TransitionPreset[];
  sceneSettings: SceneSettings;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onScrubProgress: (value: number) => void;
  onReplayMorph: () => void;
  onSelectSlide: (index: number) => void;
  onMoveSlide: (index: number, direction: -1 | 1) => void;
  onRemoveSlide: (index: number) => void;
  onUpdateSlide: (index: number, patch: Partial<SlideItem>) => void;
  onOpenAddModal: () => void;
  onSelectPreset: (presetId: string) => void;
  onUpdateActivePreset: (patch: Partial<TransitionPreset>) => void;
  onSaveAsNewPreset: (name: string) => void;
  onDeletePreset: (presetId: string) => void;
  onImportPresetJson: (preset: TransitionPreset) => void;
  onUpdateSceneSettings: (patch: Partial<SceneSettings>) => void;
  onResetCamera: () => void;
}

export function SidePanel({
  slides,
  currentIndex,
  nextIndex,
  isPlaying,
  progress,
  activePreset,
  presets,
  sceneSettings,
  collapsed,
  onToggleCollapse,
  onPrev,
  onNext,
  onTogglePlay,
  onScrubProgress,
  onReplayMorph,
  onSelectSlide,
  onMoveSlide,
  onRemoveSlide,
  onUpdateSlide,
  onOpenAddModal,
  onSelectPreset,
  onUpdateActivePreset,
  onSaveAsNewPreset,
  onDeletePreset,
  onImportPresetJson,
  onUpdateSceneSettings,
  onResetCamera,
}: SidePanelProps) {
  const [activeTab, setActiveTab] = useState<PanelTab>('transition');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  if (collapsed) return null;

  const currentSlide = slides[currentIndex];
  const nextSlide = slides[nextIndex];
  const isLightBg = BACKGROUND_CONFIG[sceneSettings.backgroundTone].isLight;

  const surfaceCls = isLightBg
    ? 'bg-[#f6f5f1] text-slate-900 border-slate-900/12'
    : 'bg-[#0d1017] text-slate-100 border-white/10';
  const mutedTextCls = isLightBg ? 'text-slate-500' : 'text-slate-400';
  const hairlineCls = isLightBg ? 'border-slate-900/10' : 'border-white/8';
  const subtleBtnCls = isLightBg
    ? 'bg-slate-900/6 hover:bg-slate-900/12 text-slate-700 hover:text-slate-950'
    : 'bg-white/6 hover:bg-white/12 text-slate-300 hover:text-white';

  const handleSaveNewSubmit = () => {
    const clean = newPresetName.trim() || `${activePreset.name} Copy`;
    onSaveAsNewPreset(clean);
    setNewPresetName('');
    setIsSavingPreset(false);
  };

  const handleExportPreset = () => {
    const payload = JSON.stringify(
      {...activePreset, builtIn: false},
      null,
      2
    );
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePreset.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'transition'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<TransitionPreset>;
        if (!parsed.mode || !parsed.name || typeof parsed.duration !== 'number') {
          throw new Error('Invalid preset file format.');
        }
        const imported: TransitionPreset = {
          id: `custom-${Date.now()}`,
          name: String(parsed.name).slice(0, 40),
          builtIn: false,
          mode: (parsed.mode in MORPH_MODE_META ? parsed.mode : 'vortex') as MorphMode,
          duration: Math.max(0.6, Math.min(8, Number(parsed.duration) || 2.8)),
          holdTime: Math.max(1, Math.min(15, Number(parsed.holdTime) || 4)),
          spread: Math.max(0, Math.min(3, Number(parsed.spread) ?? 1.3)),
          depth: Math.max(0, Math.min(2.5, Number(parsed.depth) ?? 0.7)),
          turbulence: Math.max(0, Math.min(2.5, Number(parsed.turbulence) ?? 1.1)),
          particleSize: Math.max(0.6, Math.min(3.5, Number(parsed.particleSize) ?? 2.4)),
          easing: (parsed.easing && parsed.easing in EASING_META
            ? parsed.easing
            : 'cubic') as EasingType,
          direction: (parsed.direction && parsed.direction in DIRECTION_META
            ? parsed.direction
            : 'radial') as MotionDirection,
          shape: normalizeShapes(parsed)[0],
          shapes: normalizeShapes(parsed),
          colorMode: (parsed.colorMode && parsed.colorMode in COLOR_MODE_META
            ? parsed.colorMode
            : 'vibrant') as ColorMode,
          stagger: Math.max(0, Math.min(0.75, Number(parsed.stagger) ?? 0.42)),
        };
        setImportError(null);
        onImportPresetJson(imported);
      } catch {
        setImportError('Could not read transition preset JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <aside
      className={`shrink-0 h-full w-[340px] max-w-[90vw] border-l flex flex-col z-20 ${surfaceCls}`}
      aria-label="Slideshow and transition controls"
    >
      {/* Panel header */}
      <div className={`flex items-center justify-between px-4 py-3 border-b ${hairlineCls}`}>
        <span className="text-sm font-semibold tracking-tight">Controls</span>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Hide side panel"
          title="Hide panel (H)"
          className={`p-1.5 rounded-lg transition-colors ${subtleBtnCls}`}
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Always-visible playback transport & morph scrubber */}
      <div className={`px-4 py-3 border-b space-y-2.5 ${hairlineCls}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous slide"
              className={`p-2 rounded-lg transition-colors ${subtleBtnCls}`}
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
              className="p-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next slide"
              className={`p-2 rounded-lg transition-colors ${subtleBtnCls}`}
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onReplayMorph}
            title="Preview transition morph"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Preview Morph
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className={`font-mono-tabular text-[11px] whitespace-nowrap ${mutedTextCls}`}>
            {String(currentIndex + 1).padStart(2, '0')}
          </span>
          <input
            type="range"
            aria-label="Scrub particle morph transition"
            min={0}
            max={1}
            step={0.002}
            value={progress}
            onChange={(e) => onScrubProgress(parseFloat(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className={`font-mono-tabular text-[11px] whitespace-nowrap ${mutedTextCls}`}>
            {nextSlide ? String(nextIndex + 1).padStart(2, '0') : '--'}
          </span>
          <span className={`font-mono-tabular text-[11px] w-9 text-right ${mutedTextCls}`}>
            {Math.round(progress * 100)}%
          </span>
        </div>
      </div>

      {/* Section tabs */}
      <div className={`px-4 py-2.5 border-b ${hairlineCls}`}>
        <div
          className={`grid grid-cols-3 gap-1 p-1 rounded-lg ${
            isLightBg ? 'bg-slate-900/6' : 'bg-white/6'
          }`}
        >
          <TabButton
            active={activeTab === 'transition'}
            isLight={isLightBg}
            icon={<Sparkles className="w-3.5 h-3.5" />}
            label="Transition"
            onClick={() => setActiveTab('transition')}
          />
          <TabButton
            active={activeTab === 'slides'}
            isLight={isLightBg}
            icon={<Images className="w-3.5 h-3.5" />}
            label="Slides"
            onClick={() => setActiveTab('slides')}
          />
          <TabButton
            active={activeTab === 'scene'}
            isLight={isLightBg}
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            label="Scene"
            onClick={() => setActiveTab('scene')}
          />
        </div>
      </div>

      {/* Scrollable inspector body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-4 py-4 space-y-4">
        {activeTab === 'transition' && (
          <>
            {/* Preset library */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${mutedTextCls}`}>
                  Presets
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveAsNewPreset(`${activePreset.name} Copy`)
                    }
                    aria-label="Duplicate preset"
                    title="Duplicate preset"
                    className={`p-1.5 rounded-md transition-colors ${subtleBtnCls}`}
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPreset}
                    aria-label="Export preset JSON"
                    title="Export preset JSON"
                    className={`p-1.5 rounded-md transition-colors ${subtleBtnCls}`}
                  >
                    <Download className="w-3 h-3" />
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    aria-label="Import preset JSON"
                    title="Import preset JSON"
                    className={`p-1.5 rounded-md transition-colors ${subtleBtnCls}`}
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                  {!activePreset.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(activePreset.id)}
                      aria-label="Delete custom preset"
                      title="Delete custom preset"
                      className="p-1.5 rounded-md bg-rose-500/12 text-rose-400 hover:bg-rose-500/22 transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {presets.map((p) => {
                  const active = p.id === activePreset.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPreset(p.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        active ? 'bg-amber-500 text-slate-950' : subtleBtnCls
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>

              {isSavingPreset ? (
                <div className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveNewSubmit();
                      if (e.key === 'Escape') setIsSavingPreset(false);
                    }}
                    placeholder="Custom preset name"
                    autoFocus
                    className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
                      isLightBg
                        ? 'bg-white border-slate-900/15 text-slate-900'
                        : 'bg-white/6 border-white/12 text-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveNewSubmit}
                    className="px-3 py-1.5 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNewPresetName('');
                    setIsSavingPreset(true);
                  }}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${subtleBtnCls}`}
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Current As Preset
                </button>
              )}

              {importError && (
                <p className="text-xs text-rose-400">{importError}</p>
              )}
            </div>

            <div className={`border-t pt-4 space-y-3 ${hairlineCls}`}>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <SelectControl
                  label="Motion"
                  value={activePreset.mode}
                  isLight={isLightBg}
                  options={Object.entries(MORPH_MODE_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                  onChange={(v) =>
                    onUpdateActivePreset({mode: v as MorphMode})
                  }
                />
                <SelectControl
                  label="Direction"
                  value={activePreset.direction}
                  isLight={isLightBg}
                  options={Object.entries(DIRECTION_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                  onChange={(v) =>
                    onUpdateActivePreset({direction: v as MotionDirection})
                  }
                />
                <SelectControl
                  label="Easing"
                  value={activePreset.easing}
                  isLight={isLightBg}
                  options={Object.entries(EASING_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                  onChange={(v) =>
                    onUpdateActivePreset({easing: v as EasingType})
                  }
                />
                <SelectControl
                  label="Color Blending"
                  value={activePreset.colorMode}
                  isLight={isLightBg}
                  options={Object.entries(COLOR_MODE_META).map(([k, v]) => ({
                    value: k,
                    label: v.label,
                  }))}
                  onChange={(v) =>
                    onUpdateActivePreset({colorMode: v as ColorMode})
                  }
                />
              </div>

              {/* Multi-shape particle mix selector */}
              {(() => {
                const selectedShapes = normalizeShapes(activePreset);
                const toggleShape = (key: ParticleShape) => {
                  const exists = selectedShapes.includes(key);
                  if (exists) {
                    if (selectedShapes.length <= 1) return;
                    const next = selectedShapes.filter((s) => s !== key);
                    onUpdateActivePreset({shape: next[0], shapes: next});
                  } else {
                    const next = [...selectedShapes, key];
                    onUpdateActivePreset({shape: next[0], shapes: next});
                  }
                };
                return (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={mutedTextCls}>
                        Particle Shapes
                        {selectedShapes.length > 1
                          ? ` · Mix (${selectedShapes.length})`
                          : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {selectedShapes.length < ALL_PARTICLE_SHAPES.length && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateActivePreset({
                                shape: ALL_PARTICLE_SHAPES[0],
                                shapes: [...ALL_PARTICLE_SHAPES],
                              })
                            }
                            className={`text-[11px] hover:underline ${mutedTextCls}`}
                          >
                            All
                          </button>
                        )}
                        {selectedShapes.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateActivePreset({
                                shape: selectedShapes[0],
                                shapes: [selectedShapes[0]],
                              })
                            }
                            className={`text-[11px] hover:underline ${mutedTextCls}`}
                          >
                            Single
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ALL_PARTICLE_SHAPES.map((key) => {
                        const isActive = selectedShapes.includes(key);
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => toggleShape(key)}
                            aria-pressed={isActive}
                            className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-[11px] font-medium whitespace-nowrap transition-colors ${
                              isActive
                                ? 'bg-amber-500 text-slate-950 border-amber-500'
                                : isLightBg
                                  ? 'bg-white/70 text-slate-700 border-slate-900/12 hover:border-slate-900/30'
                                  : 'bg-white/5 text-slate-300 border-white/10 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            <ShapeGlyph shape={key} />
                            <span>{SHAPE_META[key].label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className={`border-t pt-4 space-y-3 ${hairlineCls}`}>
              {/* Particle Density */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className={mutedTextCls}>Particle Density</span>
                  <span className="font-mono-tabular">
                    {(DENSITY_CONFIG[sceneSettings.density].count / 1000).toFixed(0)}k
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(Object.keys(DENSITY_CONFIG) as DensityTier[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => onUpdateSceneSettings({density: tier})}
                      className={`py-1.5 rounded text-xs font-medium whitespace-nowrap transition-colors ${
                        sceneSettings.density === tier
                          ? 'bg-amber-500 text-slate-950'
                          : subtleBtnCls
                      }`}
                    >
                      {DENSITY_CONFIG[tier].label}
                    </button>
                  ))}
                </div>
              </div>

              <SliderControl
                label="Duration"
                value={activePreset.duration}
                min={0.8}
                max={6}
                step={0.1}
                format={(v) => `${v.toFixed(1)}s`}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({duration: v})}
              />
              <SliderControl
                label="Hold Time"
                value={activePreset.holdTime}
                min={1.5}
                max={10}
                step={0.5}
                format={(v) => `${v.toFixed(1)}s`}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({holdTime: v})}
              />
              <SliderControl
                label="Spread"
                value={activePreset.spread}
                min={0}
                max={3}
                step={0.05}
                format={(v) => v.toFixed(2)}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({spread: v})}
              />
              <SliderControl
                label="Swirl & Turbulence"
                value={activePreset.turbulence}
                min={0}
                max={2.5}
                step={0.05}
                format={(v) => v.toFixed(2)}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({turbulence: v})}
              />
              <SliderControl
                label="Depth Relief"
                value={activePreset.depth}
                min={0}
                max={2.5}
                step={0.05}
                format={(v) => v.toFixed(2)}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({depth: v})}
              />
              <SliderControl
                label="Stagger"
                value={activePreset.stagger}
                min={0}
                max={0.75}
                step={0.01}
                format={(v) => `${Math.round(v * 100)}%`}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({stagger: v})}
              />
              <SliderControl
                label="Particle Size"
                value={activePreset.particleSize}
                min={0.6}
                max={3.5}
                step={0.05}
                format={(v) => v.toFixed(2)}
                mutedCls={mutedTextCls}
                onChange={(v) => onUpdateActivePreset({particleSize: v})}
              />
            </div>
          </>
        )}

        {activeTab === 'slides' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              {slides.map((slide, idx) => {
                const isActive = idx === currentIndex;
                return (
                  <div
                    key={slide.id}
                    className={`rounded-lg overflow-hidden border transition-colors ${
                      isActive
                        ? 'border-amber-500 ring-1 ring-amber-500/40'
                        : isLightBg
                          ? 'border-slate-900/12 hover:border-slate-900/30'
                          : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectSlide(idx)}
                      className="block w-full text-left"
                    >
                      <div className="relative h-20 w-full bg-slate-900">
                        <img
                          src={slide.url}
                          alt={slide.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/85 to-transparent" />
                        <span className="absolute bottom-1 left-2 text-[11px] font-medium text-white truncate max-w-[125px]">
                          {slide.title}
                        </span>
                        <span className="absolute top-1 left-1.5 font-mono-tabular text-[10px] text-white/90 bg-black/55 px-1.5 py-0.5 rounded">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center justify-between px-1.5 py-1 bg-black/35 text-[10px]">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveSlide(idx, -1)}
                          aria-label="Move slide up"
                          className="p-0.5 rounded hover:bg-white/15 disabled:opacity-30 text-slate-200"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === slides.length - 1}
                          onClick={() => onMoveSlide(idx, 1)}
                          aria-label="Move slide down"
                          className="p-0.5 rounded hover:bg-white/15 disabled:opacity-30 text-slate-200"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={slides.length <= 1}
                        onClick={() => onRemoveSlide(idx)}
                        aria-label={`Remove ${slide.title}`}
                        className="p-0.5 rounded hover:bg-rose-500/30 disabled:opacity-30 text-slate-300 hover:text-rose-200"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={onOpenAddModal}
                className={`h-[106px] rounded-lg border border-dashed flex flex-col items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                  isLightBg
                    ? 'border-slate-900/20 text-slate-600 hover:border-amber-500 hover:text-slate-950'
                    : 'border-white/18 text-slate-400 hover:border-amber-400 hover:text-amber-300'
                }`}
              >
                <Plus className="w-4 h-4" />
                Add Image
              </button>
            </div>

            {currentSlide && (
              <div className={`pt-4 border-t space-y-3 text-xs ${hairlineCls}`}>
                <span className={`block font-medium ${mutedTextCls}`}>
                  Selected Slide ({String(currentIndex + 1).padStart(2, '0')})
                </span>
                <label className="block space-y-1">
                  <span className={mutedTextCls}>Title</span>
                  <input
                    type="text"
                    value={currentSlide.title}
                    onChange={(e) =>
                      onUpdateSlide(currentIndex, {title: e.target.value})
                    }
                    className={`w-full px-2.5 py-1.5 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
                      isLightBg
                        ? 'bg-white border-slate-900/15 text-slate-900'
                        : 'bg-white/6 border-white/12 text-white'
                    }`}
                  />
                </label>

                <label className="block space-y-1">
                  <span className={mutedTextCls}>Transition to Next</span>
                  <select
                    value={currentSlide.transitionId || ''}
                    onChange={(e) =>
                      onUpdateSlide(currentIndex, {
                        transitionId: e.target.value || undefined,
                      })
                    }
                    className={`w-full px-2.5 py-1.5 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
                      isLightBg
                        ? 'bg-white border-slate-900/15 text-slate-900'
                        : 'bg-[#171c28] border-white/12 text-white'
                    }`}
                  >
                    <option value="">Default ({activePreset.name})</option>
                    {presets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <SliderControl
                  label="Slide Hold Time"
                  value={currentSlide.holdTime ?? activePreset.holdTime}
                  min={1}
                  max={12}
                  step={0.5}
                  format={(v) => `${v.toFixed(1)}s`}
                  mutedCls={mutedTextCls}
                  onChange={(v) =>
                    onUpdateSlide(currentIndex, {holdTime: v})
                  }
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'scene' && (
          <div className="space-y-5 text-xs">
            <div className="space-y-2.5">
              <span className={`block font-medium ${mutedTextCls}`}>
                Backdrop Tone
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(BACKGROUND_CONFIG) as BackgroundTone[]).map(
                  (tone) => {
                    const cfg = BACKGROUND_CONFIG[tone];
                    const active = sceneSettings.backgroundTone === tone;
                    return (
                      <button
                        key={tone}
                        type="button"
                        onClick={() =>
                          onUpdateSceneSettings({backgroundTone: tone})
                        }
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                          active
                            ? 'border-amber-500 bg-amber-500/15'
                            : isLightBg
                              ? 'border-slate-900/12 hover:border-slate-900/30'
                              : 'border-white/12 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                          style={{backgroundColor: cfg.hex}}
                        />
                        {cfg.label}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className={`border-t pt-4 space-y-2.5 ${hairlineCls}`}>
              <span className={`block font-medium ${mutedTextCls}`}>
                Aspect Framing
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(['original', '16:9', '4:3', '1:1'] as AspectMode[]).map(
                  (mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        onUpdateSceneSettings({aspectMode: mode})
                      }
                      className={`py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                        sceneSettings.aspectMode === mode
                          ? 'bg-amber-500 text-slate-950'
                          : subtleBtnCls
                      }`}
                    >
                      {mode === 'original' ? 'Auto' : mode}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className={`border-t pt-4 space-y-2 ${hairlineCls}`}>
              <div className="grid grid-cols-3 gap-1.5">
                <ToggleButton
                  label="Auto Drift"
                  active={sceneSettings.autoDrift}
                  subtleCls={subtleBtnCls}
                  onClick={() =>
                    onUpdateSceneSettings({
                      autoDrift: !sceneSettings.autoDrift,
                    })
                  }
                />
                <ToggleButton
                  label="Dust"
                  active={sceneSettings.ambientDust}
                  subtleCls={subtleBtnCls}
                  onClick={() =>
                    onUpdateSceneSettings({
                      ambientDust: !sceneSettings.ambientDust,
                    })
                  }
                />
                <ToggleButton
                  label="Loop"
                  active={sceneSettings.loop}
                  subtleCls={subtleBtnCls}
                  onClick={() =>
                    onUpdateSceneSettings({loop: !sceneSettings.loop})
                  }
                />
              </div>

              <button
                type="button"
                onClick={onResetCamera}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Camera
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Subtle footer shortcut hint */}
      <div
        className={`px-4 py-2.5 border-t text-[11px] flex items-center justify-between ${hairlineCls} ${mutedTextCls}`}
      >
        <span>Space play · ← → skip · H hide</span>
        <span className="font-mono-tabular">R reset</span>
      </div>
    </aside>
  );
}

function TabButton({
  active,
  isLight,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  isLight: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
        active
          ? isLight
            ? 'bg-white text-slate-950 shadow-sm'
            : 'bg-white/14 text-white'
          : isLight
            ? 'text-slate-600 hover:text-slate-950'
            : 'text-slate-400 hover:text-white'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function SelectControl({
  label,
  value,
  options,
  isLight,
  onChange,
}: {
  label: string;
  value: string;
  options: {value: string; label: string}[];
  isLight: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span
        className={`text-[11px] ${
          isLight ? 'text-slate-500' : 'text-slate-400'
        }`}
      >
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`px-2 py-1.5 rounded-md border text-xs focus:outline-none focus:border-amber-400 transition-colors ${
          isLight
            ? 'bg-white border-slate-900/15 text-slate-900'
            : 'bg-[#171c28] border-white/12 text-white'
        }`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step,
  format,
  mutedCls,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  mutedCls: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col">
      <div className="flex items-center justify-between text-[11px]">
        <span className={mutedCls}>{label}</span>
        <span className="font-mono-tabular">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider w-full"
      />
    </label>
  );
}

function ToggleButton({
  label,
  active,
  subtleCls,
  onClick,
}: {
  label: string;
  active: boolean;
  subtleCls: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`py-1.5 px-2 rounded-md font-medium whitespace-nowrap transition-colors ${
        active ? 'bg-amber-500 text-slate-950' : subtleCls
      }`}
    >
      {label}
    </button>
  );
}

function ShapeGlyph({shape}: {shape: ParticleShape}) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="w-3 h-3 shrink-0"
      aria-hidden="true"
    >
      {shape === 'soft' && (
        <>
          <circle cx="8" cy="8" r="6" fill="currentColor" opacity="0.28" />
          <circle cx="8" cy="8" r="3" fill="currentColor" />
        </>
      )}
      {shape === 'disc' && <circle cx="8" cy="8" r="5.5" fill="currentColor" />}
      {shape === 'diamond' && (
        <polygon points="8,1.5 14.5,8 8,14.5 1.5,8" fill="currentColor" />
      )}
      {shape === 'ring' && (
        <circle
          cx="8"
          cy="8"
          r="5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
        />
      )}
      {shape === 'square' && (
        <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" />
      )}
      {shape === 'hex' && (
        <polygon
          points="8,1.8 13.6,4.9 13.6,11.1 8,14.2 2.4,11.1 2.4,4.9"
          fill="currentColor"
        />
      )}
      {shape === 'star' && (
        <path
          d="M8 1.2 L9.7 6.3 L14.8 8 L9.7 9.7 L8 14.8 L6.3 9.7 L1.2 8 L6.3 6.3 Z"
          fill="currentColor"
        />
      )}
      {shape === 'cross' && (
        <path
          d="M6.4 2 H9.6 V6.4 H14 V9.6 H9.6 V14 H6.4 V9.6 H2 V6.4 H6.4 Z"
          fill="currentColor"
        />
      )}
      {shape === 'heart' && (
        <path
          d="M8 13.8 C8 13.8 2.2 10.1 2.2 5.9 C2.2 3.9 3.7 2.5 5.4 2.5 C6.6 2.5 7.5 3.2 8 4.2 C8.5 3.2 9.4 2.5 10.6 2.5 C12.3 2.5 13.8 3.9 13.8 5.9 C13.8 10.1 8 13.8 8 13.8 Z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

