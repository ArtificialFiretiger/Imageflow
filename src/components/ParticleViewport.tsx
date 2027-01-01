import {DragEvent, useEffect, useRef, useState} from 'react';
import {Upload} from 'lucide-react';
import {ParticleMorphEngine} from '../three/ParticleMorphEngine';
import {
  BackgroundTone,
  DensityTier,
  TransitionPreset,
} from '../types/slideshow';
import {SampledSlide} from '../utils/imageSampler';

interface ParticleViewportProps {
  preset: TransitionPreset;
  backgroundTone: BackgroundTone;
  density: DensityTier;
  autoDrift: boolean;
  ambientDust: boolean;
  onEngineReady: (engine: ParticleMorphEngine) => void;
  onDropFiles: (files: File[]) => void;
  fallbackImageUrl?: string;
  fallbackTitle?: string;
  slidePair: {a: SampledSlide; b: SampledSlide} | null;
  progress: number;
  resetCameraSignal: number;
}

export function ParticleViewport({
  preset,
  backgroundTone,
  density,
  autoDrift,
  ambientDust,
  onEngineReady,
  onDropFiles,
  fallbackImageUrl,
  fallbackTitle,
  slidePair,
  progress,
  resetCameraSignal,
}: ParticleViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ParticleMorphEngine | null>(null);
  const onEngineReadyRef = useRef(onEngineReady);
  onEngineReadyRef.current = onEngineReady;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const dragDepthRef = useRef(0);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    try {
      const engine = new ParticleMorphEngine(
        container,
        preset,
        backgroundTone,
        density,
        {
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
        }
      );
      engineRef.current = engine;
      onEngineReadyRef.current(engine);

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(
        'WebGL is unavailable in this browser. Showing a standard image preview instead.'
      );
    }
    // Intentionally run once on mount; updates propagate via dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.updatePreset(preset);
  }, [preset]);

  useEffect(() => {
    engineRef.current?.setBackgroundTone(backgroundTone);
  }, [backgroundTone]);

  useEffect(() => {
    engineRef.current?.setDensity(density);
  }, [density]);

  useEffect(() => {
    engineRef.current?.setAutoDrift(autoDrift);
  }, [autoDrift]);

  useEffect(() => {
    engineRef.current?.setAmbientDustVisible(ambientDust);
  }, [ambientDust]);

  useEffect(() => {
    if (slidePair && engineRef.current) {
      engineRef.current.setSlidesData(slidePair.a, slidePair.b);
    }
  }, [slidePair]);

  useEffect(() => {
    engineRef.current?.setProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (resetCameraSignal > 0) {
      engineRef.current?.resetCamera();
    }
  }, [resetCameraSignal]);

  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      f.type.startsWith('image/')
    );
    if (files.length > 0) {
      onDropFiles(files);
    }
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D particle slideshow viewport. Drag to orbit and scroll to zoom."
      />

      {(webglError || contextLost) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07080b] p-8 text-center">
          {fallbackImageUrl && (
            <img
              src={fallbackImageUrl}
              alt={fallbackTitle || 'Current slide'}
              referrerPolicy="no-referrer"
              className="max-h-[60vh] max-w-[80vw] rounded-lg object-contain mb-4 border border-white/10"
            />
          )}
          <p className="text-sm text-slate-300 max-w-md">
            {webglError ||
              'Graphics context was paused. Waiting for restoration...'}
          </p>
        </div>
      )}

      {isDraggingFiles && (
        <div className="absolute inset-4 z-40 rounded-2xl border-2 border-dashed border-amber-400/80 bg-[#0d1017]/88 flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-10 h-10 text-amber-400 mb-3" />
          <p className="text-lg font-medium text-white">
            Drop images to add to slideshow
          </p>
          <p className="text-sm text-slate-400 mt-1">
            JPG, PNG, WebP, or GIF
          </p>
        </div>
      )}
    </div>
  );
}
