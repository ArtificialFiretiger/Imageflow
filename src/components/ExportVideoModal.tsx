import {useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, CheckCircle2, Film, X} from 'lucide-react';
import {SlideItem, TransitionPreset} from '../types/slideshow';
import {
  EXPORT_RESOLUTIONS,
  ExportProgress,
  ExportResolutionId,
  detectMp4Support,
  estimateExportDurationSec,
} from '../utils/mp4Exporter';

interface ExportVideoModalProps {
  isOpen: boolean;
  isLightBg: boolean;
  slides: SlideItem[];
  presets: TransitionPreset[];
  fallbackPreset: TransitionPreset;
  defaultLoop: boolean;
  onClose: () => void;
  onStartExport: (options: {
    width: number;
    height: number;
    fps: 30 | 60;
    qualityMbps: number;
    loopBackToFirst: boolean;
    signal: AbortSignal;
    onProgress: (p: ExportProgress) => void;
  }) => Promise<{filename: string; byteSize: number; totalFrames: number}>;
}

const QUALITY_OPTIONS = [
  {label: 'Standard', mbps: 8, hint: 'Smaller file'},
  {label: 'High', mbps: 14, hint: 'Balanced'},
  {label: 'Master', mbps: 24, hint: 'Maximum detail'},
];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${String(rem).padStart(2, '0')}s` : `${rem}s`;
}

function formatSizeMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ExportVideoModal({
  isOpen,
  isLightBg,
  slides,
  presets,
  fallbackPreset,
  defaultLoop,
  onClose,
  onStartExport,
}: ExportVideoModalProps) {
  const [resolutionId, setResolutionId] = useState<ExportResolutionId>('720p');
  const [fps, setFps] = useState<30 | 60>(30);
  const [qualityMbps, setQualityMbps] = useState<number>(14);
  const [loopBackToFirst, setLoopBackToFirst] = useState<boolean>(defaultLoop);

  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [supportWarning, setSupportWarning] = useState<string | null>(null);
  const [completed, setCompleted] = useState<{
    filename: string;
    byteSize: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const selectedRes = useMemo(
    () =>
      EXPORT_RESOLUTIONS.find((r) => r.id === resolutionId) ||
      EXPORT_RESOLUTIONS[0],
    [resolutionId]
  );

  const estDurationSec = useMemo(
    () =>
      estimateExportDurationSec(slides, presets, fallbackPreset, loopBackToFirst),
    [slides, presets, fallbackPreset, loopBackToFirst]
  );

  const estSizeMb = ((qualityMbps * estDurationSec) / 8).toFixed(1);

  useEffect(() => {
    if (!isOpen) return;
    setLoopBackToFirst(defaultLoop);
    setError(null);
    setCompleted(null);
    setProgress(null);
  }, [isOpen, defaultLoop]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void detectMp4Support(
      selectedRes.width,
      selectedRes.height,
      fps,
      qualityMbps * 1_000_000
    ).then((res) => {
      if (cancelled) return;
      if (res.mode === 'unsupported') {
        setSupportWarning(res.reason);
      } else {
        setSupportWarning(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedRes.width, selectedRes.height, fps, qualityMbps]);

  if (!isOpen) return null;

  const panelCls = isLightBg
    ? 'bg-[#f6f5f1] text-slate-900 border-slate-900/15'
    : 'bg-[#10141d] text-slate-100 border-white/12';
  const mutedCls = isLightBg ? 'text-slate-600' : 'text-slate-400';
  const dividerCls = isLightBg ? 'border-slate-900/10' : 'border-white/10';
  const optionIdleCls = isLightBg
    ? 'bg-white border-slate-900/12 text-slate-700 hover:bg-slate-100'
    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10';
  const selectCls = isLightBg
    ? 'bg-white border-slate-900/15 text-slate-900'
    : 'bg-[#171c28] border-white/12 text-white';

  const handleStart = async () => {
    setError(null);
    setCompleted(null);
    setIsExporting(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await onStartExport({
        width: selectedRes.width,
        height: selectedRes.height,
        fps,
        qualityMbps,
        loopBackToFirst,
        signal: controller.signal,
        onProgress: setProgress,
      });
      setCompleted({filename: result.filename, byteSize: result.byteSize});
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Export cancelled.');
      } else {
        setError(
          err instanceof Error ? err.message : 'Failed to export MP4 video.'
        );
      }
    } finally {
      abortRef.current = null;
      setIsExporting(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-mp4-title"
    >
      <div
        className={`w-full max-w-md rounded-xl border shadow-2xl overflow-hidden ${panelCls}`}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b ${dividerCls}`}
        >
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-500" />
            <h2 id="export-mp4-title" className="text-sm font-semibold">
              Export Slideshow as MP4
            </h2>
          </div>
          {!isExporting && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close export dialog"
              className={`p-1 rounded-md transition-colors ${
                isLightBg
                  ? 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4 text-xs">
          {!isExporting && !completed && (
            <>
              <label className="flex flex-col gap-1.5">
                <span className={mutedCls}>Resolution</span>
                <select
                  value={resolutionId}
                  onChange={(e) =>
                    setResolutionId(e.target.value as ExportResolutionId)
                  }
                  className={`px-3 py-2 rounded-md border text-xs focus:outline-none focus:border-amber-400 ${selectCls}`}
                >
                  {EXPORT_RESOLUTIONS.map((res) => (
                    <option key={res.id} value={res.id}>
                      {res.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className={`block mb-1.5 ${mutedCls}`}>Frame Rate</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([30, 60] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setFps(rate)}
                        className={`py-2 rounded-md border font-medium whitespace-nowrap font-mono-tabular transition-colors ${
                          fps === rate
                            ? 'bg-amber-500 border-amber-500 text-slate-950'
                            : optionIdleCls
                        }`}
                      >
                        {rate} fps
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className={`block mb-1.5 ${mutedCls}`}>
                    Ending Behavior
                  </span>
                  <button
                    type="button"
                    onClick={() => setLoopBackToFirst((prev) => !prev)}
                    className={`w-full py-2 px-2 rounded-md border font-medium whitespace-nowrap transition-colors ${
                      loopBackToFirst
                        ? 'bg-amber-500 border-amber-500 text-slate-950'
                        : optionIdleCls
                    }`}
                  >
                    {loopBackToFirst ? 'Loop to First' : 'End on Last'}
                  </button>
                </div>
              </div>

              <div>
                <span className={`block mb-1.5 ${mutedCls}`}>Quality</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.mbps}
                      type="button"
                      onClick={() => setQualityMbps(q.mbps)}
                      className={`py-2 px-2 rounded-md border font-medium whitespace-nowrap transition-colors ${
                        qualityMbps === q.mbps
                          ? 'bg-amber-500 border-amber-500 text-slate-950'
                          : optionIdleCls
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                className={`flex items-center justify-between pt-3 border-t text-[11px] font-mono-tabular ${dividerCls} ${mutedCls}`}
              >
                <span>{slides.length} slides</span>
                <span>{formatDuration(estDurationSec)}</span>
                <span>~{estSizeMb} MB MP4</span>
              </div>

              {supportWarning && (
                <div
                  className={`flex items-start gap-2 rounded-md border p-3 ${
                    isLightBg
                      ? 'border-amber-600/35 bg-amber-500/12 text-amber-900'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{supportWarning}</p>
                </div>
              )}

              {error && (
                <div
                  className={`flex items-start gap-2 rounded-md border p-3 ${
                    isLightBg
                      ? 'border-rose-600/35 bg-rose-500/12 text-rose-900'
                      : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{error}</p>
                </div>
              )}
            </>
          )}

          {isExporting && progress && (
            <div className="space-y-3 py-2">
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  {progress.phase === 'preparing'
                    ? 'Preparing slides...'
                    : progress.phase === 'finalizing'
                      ? 'Finalizing MP4...'
                      : `Rendering slide ${progress.slideIndex + 1} of ${progress.totalSlides}`}
                </span>
                <span className="font-mono-tabular font-semibold text-amber-500">
                  {progress.percent}%
                </span>
              </div>

              <div
                className={`w-full h-2 rounded-full overflow-hidden ${
                  isLightBg ? 'bg-slate-200' : 'bg-white/10'
                }`}
              >
                <div
                  className="h-full bg-amber-500 transition-[width] duration-150"
                  style={{width: `${progress.percent}%`}}
                />
              </div>

              <div
                className={`flex items-center justify-between text-[11px] font-mono-tabular ${mutedCls}`}
              >
                <span>
                  Frame {progress.frame} / {progress.totalFrames}
                </span>
                <span>
                  {progress.etaSeconds !== null
                    ? `~${formatDuration(progress.etaSeconds)} left`
                    : 'Calculating...'}
                </span>
              </div>
            </div>
          )}

          {!isExporting && completed && (
            <div className="flex items-start gap-3 py-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">MP4 downloaded</p>
                <p className={`text-[11px] font-mono-tabular ${mutedCls}`}>
                  {completed.filename} · {formatSizeMb(completed.byteSize)}
                </p>
              </div>
            </div>
          )}
        </div>

        <div
          className={`flex items-center justify-end gap-2 px-5 py-3.5 border-t ${dividerCls}`}
        >
          {isExporting ? (
            <button
              type="button"
              onClick={handleCancel}
              className={`px-4 py-2 rounded-md border text-xs font-medium transition-colors ${optionIdleCls}`}
            >
              Cancel Export
            </button>
          ) : completed ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 rounded-md border text-xs font-medium transition-colors ${optionIdleCls}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(supportWarning) || slides.length === 0}
                onClick={() => void handleStart()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 text-xs font-semibold transition-colors"
              >
                <Film className="w-3.5 h-3.5" />
                Export MP4
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
