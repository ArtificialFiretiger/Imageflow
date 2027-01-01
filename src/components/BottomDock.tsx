import {ChangeEvent, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Images,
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
  BACKGROUND_CONFIG,
  COLOR_MODE_META,
  DENSITY_CONFIG,
  DIRECTION_META,
  EASING_META,
  MORPH_MODE_META,
  SHAPE_META,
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

type DockTab = 'slides' | 'transition' | 'scene';

interface BottomDockProps {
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

export function BottomDock({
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
}: BottomDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('transition');
  const [isSavingPreset, setIsSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const currentSlide = slides[currentIndex];
  const nextSlide = slides[nextIndex];
  const isLightBg = BACKGROUND_CONFIG[sceneSettings.backgroundTone].isLight;

  const surfaceCls = isLightBg
    ? 'bg-[#f6f5f1]/94 text-slate-900 border-slate-900/12'
    : 'bg-[#0d1017]/92 text-slate-100 border-white/10';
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
          particleSize: Math.max(0.6, Math.min(3.5, Number(parsed.particleSize) ?? 1.5)),
          easing: (parsed.easing && parsed.easing in EASING_META
            ? parsed.easing
            : 'cubic') as EasingType,
          direction: (parsed.direction && parsed.direction in DIRECTION_META
            ? parsed.direction
            : 'radial') as MotionDirection,
          shape: (parsed.shape && parsed.shape in SHAPE_META
            ? parsed.shape
            : 'soft') as ParticleShape,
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
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none"
      style={{width: 'min(980px, 95vw)'}}
    >
      {/* Collapse / Expand toggle handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className={`pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-sm border text-xs font-medium whitespace-nowrap transition-colors ${surfaceCls}`}
        aria-expanded={!collapsed}
        title="Toggle controls (H)"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" />
            Show Controls
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" />
            Hide Controls
          </>
        )}
      </button>

      {!collapsed && (
        <div
          className={`pointer-events-auto w-full rounded-2xl border shadow-2xl overflow-hidden transition-transform duration-200 ${surfaceCls}`}
        >
          {/* Active editor drawer */}
          <div className={`px-4 pt-3 pb-3 border-b ${hairlineCls}`}>
            {activeTab === 'slides' && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 overflow-x-auto studio-scroll pb-1">
                  {slides.map((slide, idx) => {
                    const isActive = idx === currentIndex;
                    return (
                      <div
                        key={slide.id}
                        className={`group relative shrink-0 w-36 rounded-lg overflow-hidden border transition-colors ${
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
                          <div className="relative h-[68px] w-full bg-slate-900">
                            <img
                              src={slide.url}
                              alt={slide.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/80 to-transparent" />
                            <span className="absolute bottom-1 left-2 text-[11px] font-medium text-white truncate max-w-[116px]">
                              {slide.title}
                            </span>
                            <span className="absolute top-1 left-1.5 font-mono-tabular text-[10px] text-white/90 bg-black/55 px-1.5 py-0.5 rounded">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                          </div>
                        </button>

                        {/* Hover reorder / delete actions */}
                        <div className="flex items-center justify-between px-1.5 py-1 bg-black/35 text-[10px]">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => onMoveSlide(idx, -1)}
                              aria-label="Move slide left"
                              className="p-0.5 rounded hover:bg-white/15 disabled:opacity-30 text-slate-200"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === slides.length - 1}
                              onClick={() => onMoveSlide(idx, 1)}
                              aria-label="Move slide right"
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
                    className={`shrink-0 w-28 h-[92px] rounded-lg border border-dashed flex flex-col items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
                      isLightBg
                        ? 'border-slate-900/20 text-slate-600 hover:border-amber-500 hover:text-slate-950'
                        : 'border-white/18 text-slate-400 hover:border-amber-400 hover:text-amber-300'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    Add Image
                  </button>
                </div>

                {/* Selected slide metadata & per-slide transition override */}
                {currentSlide && (
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t ${hairlineCls} text-xs`}>
                    <label className="flex items-center gap-2">
                      <span className={mutedTextCls}>Title</span>
                      <input
                        type="text"
                        value={currentSlide.title}
                        onChange={(e) =>
                          onUpdateSlide(currentIndex, {title: e.target.value})
                        }
                        className={`w-44 px-2.5 py-1 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
                          isLightBg
                            ? 'bg-white border-slate-900/15 text-slate-900'
                            : 'bg-white/6 border-white/12 text-white'
                        }`}
                      />
                    </label>

                    <label className="flex items-center gap-2">
                      <span className={mutedTextCls}>Transition to next</span>
                      <select
                        value={currentSlide.transitionId || ''}
                        onChange={(e) =>
                          onUpdateSlide(currentIndex, {
                            transitionId: e.target.value || undefined,
                          })
                        }
                        className={`px-2.5 py-1 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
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

                    <label className="flex items-center gap-2">
                      <span className={mutedTextCls}>Hold</span>
                      <input
                        type="range"
                        min={1}
                        max={12}
                        step={0.5}
                        value={currentSlide.holdTime ?? activePreset.holdTime}
                        onChange={(e) =>
                          onUpdateSlide(currentIndex, {
                            holdTime: parseFloat(e.target.value),
                          })
                        }
                        className="studio-slider w-20"
                      />
                      <span className="font-mono-tabular w-9">
                        {(currentSlide.holdTime ?? activePreset.holdTime).toFixed(1)}s
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'transition' && (
              <div className="space-y-3">
                {/* Preset strip & actions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto studio-scroll">
                    {presets.map((p) => {
                      const active = p.id === activePreset.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectPreset(p.id)}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : subtleBtnCls
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSavingPreset ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={newPresetName}
                          onChange={(e) => setNewPresetName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveNewSubmit();
                            if (e.key === 'Escape') setIsSavingPreset(false);
                          }}
                          placeholder="Preset name"
                          autoFocus
                          className={`w-32 px-2 py-1 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${
                            isLightBg
                              ? 'bg-white border-slate-900/15 text-slate-900'
                              : 'bg-white/8 border-white/15 text-white'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={handleSaveNewSubmit}
                          className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold whitespace-nowrap"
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
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
                        title="Save current settings as a new preset"
                      >
                        <Save className="w-3 h-3" />
                        Save As
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onSaveAsNewPreset(`${activePreset.name} Copy`)
                      }
                      aria-label="Duplicate preset"
                      title="Duplicate preset"
                      className={`p-1.5 rounded-md transition-colors ${subtleBtnCls}`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleExportPreset}
                      aria-label="Export preset JSON"
                      title="Export preset JSON"
                      className={`p-1.5 rounded-md transition-colors ${subtleBtnCls}`}
                    >
                      <Download className="w-3.5 h-3.5" />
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
                      <Upload className="w-3.5 h-3.5" />
                    </button>

                    {!activePreset.builtIn && (
                      <button
                        type="button"
                        onClick={() => onDeletePreset(activePreset.id)}
                        aria-label="Delete custom preset"
                        title="Delete custom preset"
                        className="p-1.5 rounded-md bg-rose-500/12 text-rose-400 hover:bg-rose-500/22 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {importError && (
                  <p className="text-xs text-rose-400">{importError}</p>
                )}

                {/* Select controls row */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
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
                    label="Particle"
                    value={activePreset.shape}
                    isLight={isLightBg}
                    options={Object.entries(SHAPE_META).map(([k, v]) => ({
                      value: k,
                      label: v.label,
                    }))}
                    onChange={(v) =>
                      onUpdateActivePreset({shape: v as ParticleShape})
                    }
                  />
                  <SelectControl
                    label="Color"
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

                {/* Continuous shader parameter sliders */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2">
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
                    label="Swirl"
                    value={activePreset.turbulence}
                    min={0}
                    max={2.5}
                    step={0.05}
                    format={(v) => v.toFixed(2)}
                    mutedCls={mutedTextCls}
                    onChange={(v) => onUpdateActivePreset({turbulence: v})}
                  />
                  <SliderControl
                    label="Depth"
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
                    label="Size"
                    value={activePreset.particleSize}
                    min={0.6}
                    max={3.5}
                    step={0.05}
                    format={(v) => v.toFixed(2)}
                    mutedCls={mutedTextCls}
                    onChange={(v) => onUpdateActivePreset({particleSize: v})}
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
                  <div className="flex flex-col justify-center">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className={mutedTextCls}>Density</span>
                      <span className="font-mono-tabular">
                        {(DENSITY_CONFIG[sceneSettings.density].count / 1000).toFixed(0)}k
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {(Object.keys(DENSITY_CONFIG) as DensityTier[]).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => onUpdateSceneSettings({density: tier})}
                          className={`flex-1 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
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
                </div>
              </div>
            )}

            {activeTab === 'scene' && (
              <div className="flex flex-wrap items-center justify-between gap-4 py-1 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  {/* Background Tone */}
                  <div className="flex items-center gap-2">
                    <span className={mutedTextCls}>Backdrop</span>
                    <div className="flex items-center gap-1.5">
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
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                                active
                                  ? 'border-amber-500 bg-amber-500/15'
                                  : isLightBg
                                    ? 'border-slate-900/12 hover:border-slate-900/30'
                                    : 'border-white/12 hover:border-white/25'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/25"
                                style={{backgroundColor: cfg.hex}}
                              />
                              {cfg.label}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>

                  {/* Aspect Framing */}
                  <div className="flex items-center gap-2">
                    <span className={mutedTextCls}>Aspect</span>
                    <div className="flex items-center gap-1">
                      {(['original', '16:9', '4:3', '1:1'] as AspectMode[]).map(
                        (mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              onUpdateSceneSettings({aspectMode: mode})
                            }
                            className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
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
                </div>

                <div className="flex flex-wrap items-center gap-3">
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
                    label="Ambient Dust"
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
                  <button
                    type="button"
                    onClick={onResetCamera}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Camera
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Always-visible transport & tab bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            {/* Playback controls */}
            <div className="flex items-center gap-1.5 shrink-0">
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
              <button
                type="button"
                onClick={onReplayMorph}
                title="Preview transition morph"
                className={`ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${subtleBtnCls}`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Morph
              </button>
            </div>

            {/* Live morph scrubber */}
            <div className="flex-1 min-w-[160px] flex items-center gap-2.5 px-2">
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
              <span className={`hidden sm:inline font-mono-tabular text-[11px] w-10 text-right ${mutedTextCls}`}>
                {Math.round(progress * 100)}%
              </span>
            </div>

            {/* Dock tabs */}
            <div
              className={`flex items-center gap-1 p-0.5 rounded-lg shrink-0 ${
                isLightBg ? 'bg-slate-900/6' : 'bg-white/6'
              }`}
            >
              <TabButton
                active={activeTab === 'slides'}
                isLight={isLightBg}
                icon={<Images className="w-3.5 h-3.5" />}
                label="Slides"
                onClick={() => setActiveTab('slides')}
              />
              <TabButton
                active={activeTab === 'transition'}
                isLight={isLightBg}
                icon={<Sparkles className="w-3.5 h-3.5" />}
                label="Transition"
                onClick={() => setActiveTab('transition')}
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
        </div>
      )}
    </div>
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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
      className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
        active ? 'bg-amber-500 text-slate-950' : subtleCls
      }`}
    >
      {label}
    </button>
  );
}
