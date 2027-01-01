import {ArrayBufferTarget, Muxer} from 'mp4-muxer';
import {ParticleMorphEngine} from '../three/ParticleMorphEngine';
import {SlideItem, TransitionPreset} from '../types/slideshow';
import {SampledSlide} from './imageSampler';

export type ExportResolutionId = '720p' | '1080p' | 'square' | 'vertical';

export interface ExportResolutionOption {
  id: ExportResolutionId;
  label: string;
  width: number;
  height: number;
}

export const EXPORT_RESOLUTIONS: ExportResolutionOption[] = [
  {id: '720p', label: '720p HD (1280×720)', width: 1280, height: 720},
  {id: '1080p', label: '1080p Full HD (1920×1080)', width: 1920, height: 1080},
  {id: 'square', label: 'Square (1080×1080)', width: 1080, height: 1080},
  {id: 'vertical', label: 'Vertical (1080×1920)', width: 1080, height: 1920},
];

export interface ExportOptions {
  width: number;
  height: number;
  fps: 30 | 60;
  qualityMbps: number;
  loopBackToFirst: boolean;
}

export interface ExportProgress {
  phase: 'preparing' | 'rendering' | 'finalizing';
  frame: number;
  totalFrames: number;
  slideIndex: number;
  totalSlides: number;
  percent: number;
  etaSeconds: number | null;
}

export interface ExportSegment {
  kind: 'hold' | 'morph';
  slideIndex: number;
  fromIndex: number;
  toIndex: number;
  durationSec: number;
  preset: TransitionPreset;
}

export type Mp4Support =
  | {mode: 'webcodecs'; codec: string}
  | {mode: 'mediarecorder'; mimeType: string}
  | {mode: 'unsupported'; reason: string};

const H264_CANDIDATES = [
  'avc1.64002a', // High Profile L4.2 (1080p60)
  'avc1.640028', // High Profile L4.0 (1080p30)
  'avc1.4d002a', // Main Profile L4.2
  'avc1.4d0028', // Main Profile L4.0
  'avc1.420028', // Baseline Profile L4.0
  'avc1.42001f', // Baseline Profile L3.1 (720p30)
];

export function resolveSlidePreset(
  slide: SlideItem,
  presets: TransitionPreset[],
  fallbackPreset: TransitionPreset
): TransitionPreset {
  if (slide.transitionId) {
    const override = presets.find((p) => p.id === slide.transitionId);
    if (override) return override;
  }
  return fallbackPreset;
}

export function buildExportTimeline(
  slides: SlideItem[],
  presets: TransitionPreset[],
  fallbackPreset: TransitionPreset,
  loopBackToFirst: boolean
): ExportSegment[] {
  if (slides.length === 0) return [];
  const segments: ExportSegment[] = [];

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const preset = resolveSlidePreset(slide, presets, fallbackPreset);
    const nextIdx = (i + 1) % slides.length;
    const holdSec = Math.max(0.2, slide.holdTime ?? preset.holdTime);

    segments.push({
      kind: 'hold',
      slideIndex: i,
      fromIndex: i,
      toIndex: nextIdx,
      durationSec: holdSec,
      preset,
    });

    const shouldMorph =
      slides.length > 1 && (i < slides.length - 1 || loopBackToFirst);
    if (shouldMorph) {
      segments.push({
        kind: 'morph',
        slideIndex: i,
        fromIndex: i,
        toIndex: nextIdx,
        durationSec: Math.max(0.4, preset.duration),
        preset,
      });
    }
  }

  return segments;
}

export function estimateExportDurationSec(
  slides: SlideItem[],
  presets: TransitionPreset[],
  fallbackPreset: TransitionPreset,
  loopBackToFirst: boolean
): number {
  return buildExportTimeline(
    slides,
    presets,
    fallbackPreset,
    loopBackToFirst
  ).reduce((sum, seg) => sum + seg.durationSec, 0);
}

export async function detectMp4Support(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<Mp4Support> {
  if (typeof window !== 'undefined' && 'VideoEncoder' in window && 'VideoFrame' in window) {
    for (const codec of H264_CANDIDATES) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (res.supported) {
          return {mode: 'webcodecs', codec};
        }
      } catch {
        // Try next codec profile
      }
    }
  }

  if (typeof window !== 'undefined' && 'MediaRecorder' in window) {
    const mimes = [
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4;codecs=avc1',
      'video/mp4',
    ];
    for (const mimeType of mimes) {
      if (MediaRecorder.isTypeSupported(mimeType)) {
        return {mode: 'mediarecorder', mimeType};
      }
    }
  }

  return {
    mode: 'unsupported',
    reason:
      'This browser does not support H.264 MP4 video encoding. Please use a recent version of Chrome, Edge, or Safari.',
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function buildFilename(): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `imageflow-slideshow-${stamp}.mp4`;
}

export async function exportSlideshowToMp4({
  engine,
  slides,
  presets,
  fallbackPreset,
  options,
  sampleSlide,
  signal,
  onProgress,
}: {
  engine: ParticleMorphEngine;
  slides: SlideItem[];
  presets: TransitionPreset[];
  fallbackPreset: TransitionPreset;
  options: ExportOptions;
  sampleSlide: (slide: SlideItem) => Promise<SampledSlide>;
  signal: AbortSignal;
  onProgress: (progress: ExportProgress) => void;
}): Promise<{filename: string; byteSize: number; totalFrames: number}> {
  const width = options.width % 2 === 0 ? options.width : options.width - 1;
  const height = options.height % 2 === 0 ? options.height : options.height - 1;
  const fps = options.fps;
  const bitrate = Math.round(options.qualityMbps * 1_000_000);
  const frameDurationUs = Math.round(1_000_000 / fps);

  const support = await detectMp4Support(width, height, fps, bitrate);
  if (support.mode === 'unsupported') {
    throw new Error(support.reason);
  }

  const timeline = buildExportTimeline(
    slides,
    presets,
    fallbackPreset,
    options.loopBackToFirst
  );
  if (timeline.length === 0) {
    throw new Error('Add at least one slide before exporting.');
  }

  // Compute exact frame counts per segment so final duration matches preview closely
  const segFrames = timeline.map((seg) => Math.max(1, Math.round(seg.durationSec * fps)));
  const totalFrames = segFrames.reduce((a, b) => a + b, 0);

  onProgress({
    phase: 'preparing',
    frame: 0,
    totalFrames,
    slideIndex: 0,
    totalSlides: slides.length,
    percent: 0,
    etaSeconds: null,
  });

  // Pre-sample all slides first so frame rendering never stalls mid-video
  const sampledSlides: SampledSlide[] = [];
  for (let i = 0; i < slides.length; i++) {
    if (signal.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    sampledSlides.push(await sampleSlide(slides[i]));
  }

  const canvas = engine.beginExport(width, height);
  const filename = buildFilename();
  const renderStartedAt = performance.now();

  try {
    if (support.mode === 'webcodecs') {
      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });

      encoder.configure({
        codec: support.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        latencyMode: 'quality',
      });

      try {
        let globalFrame = 0;
        let lastPairKey = '';
        let lastPresetId = '';

        for (let sIdx = 0; sIdx < timeline.length; sIdx++) {
          const seg = timeline[sIdx];
          const frameCount = segFrames[sIdx];
          const pairKey = `${seg.fromIndex}:${seg.toIndex}`;

          if (seg.preset.id !== lastPresetId) {
            engine.updatePreset(seg.preset);
            lastPresetId = seg.preset.id;
          }
          if (pairKey !== lastPairKey) {
            engine.setSlidesData(
              sampledSlides[seg.fromIndex],
              sampledSlides[seg.toIndex],
              0
            );
            lastPairKey = pairKey;
          }

          for (let f = 0; f < frameCount; f++) {
            if (signal.aborted) {
              throw new DOMException('Export cancelled', 'AbortError');
            }
            if (encoderError) {
              throw encoderError;
            }

            const timeSec = globalFrame / fps;
            const progress =
              seg.kind === 'hold'
                ? 0
                : frameCount <= 1
                  ? 1
                  : f / (frameCount - 1);

            engine.renderExportFrame(progress, timeSec);

            const videoFrame = new VideoFrame(canvas, {
              timestamp: globalFrame * frameDurationUs,
              duration: frameDurationUs,
            });
            try {
              const isKeyFrame =
                globalFrame % (fps * 2) === 0 || (seg.kind === 'hold' && f === 0);
              encoder.encode(videoFrame, {keyFrame: isKeyFrame});
            } finally {
              videoFrame.close();
            }

            globalFrame += 1;

            // Backpressure guard keeps encoded queue bounded in memory
            while (encoder.encodeQueueSize > 8) {
              if (signal.aborted) {
                throw new DOMException('Export cancelled', 'AbortError');
              }
              await new Promise((r) => window.setTimeout(r, 4));
            }

            if (globalFrame % 2 === 0 || globalFrame === totalFrames) {
              const elapsedSec = Math.max(
                0.001,
                (performance.now() - renderStartedAt) / 1000
              );
              const rate = globalFrame / elapsedSec;
              const etaSeconds =
                rate > 0 ? Math.max(0, (totalFrames - globalFrame) / rate) : null;
              onProgress({
                phase: 'rendering',
                frame: globalFrame,
                totalFrames,
                slideIndex: seg.slideIndex,
                totalSlides: slides.length,
                percent: Math.min(99, Math.round((globalFrame / totalFrames) * 100)),
                etaSeconds,
              });
              // Yield to keep UI responsive for progress bar & cancel clicks
              await new Promise((r) => window.setTimeout(r, 0));
            }
          }
        }

        onProgress({
          phase: 'finalizing',
          frame: totalFrames,
          totalFrames,
          slideIndex: slides.length - 1,
          totalSlides: slides.length,
          percent: 99,
          etaSeconds: 0,
        });

        await encoder.flush();
        if (encoderError) {
          throw encoderError;
        }
        muxer.finalize();

        const blob = new Blob([target.buffer], {type: 'video/mp4'});
        triggerDownload(blob, filename);
        return {filename, byteSize: blob.size, totalFrames};
      } finally {
        if (encoder.state !== 'closed') {
          try {
            encoder.close();
          } catch {
            // Ignore close errors after abort
          }
        }
      }
    }

    // Fallback: native MediaRecorder MP4 recording (paced frame-by-frame)
    const stream = canvas.captureStream(0);
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: support.mimeType,
      videoBitsPerSecond: bitrate,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    recorder.start(100);

    try {
      let globalFrame = 0;
      let lastPairKey = '';
      let lastPresetId = '';
      const frameDelayMs = 1000 / fps;

      for (let sIdx = 0; sIdx < timeline.length; sIdx++) {
        const seg = timeline[sIdx];
        const frameCount = segFrames[sIdx];
        const pairKey = `${seg.fromIndex}:${seg.toIndex}`;
        if (seg.preset.id !== lastPresetId) {
          engine.updatePreset(seg.preset);
          lastPresetId = seg.preset.id;
        }
        if (pairKey !== lastPairKey) {
          engine.setSlidesData(
            sampledSlides[seg.fromIndex],
            sampledSlides[seg.toIndex],
            0
          );
          lastPairKey = pairKey;
        }

        for (let f = 0; f < frameCount; f++) {
          if (signal.aborted) {
            throw new DOMException('Export cancelled', 'AbortError');
          }
          const t0 = performance.now();
          const progress =
            seg.kind === 'hold'
              ? 0
              : frameCount <= 1
                ? 1
                : f / (frameCount - 1);
          engine.renderExportFrame(progress, globalFrame / fps);
          track?.requestFrame?.();
          globalFrame += 1;

          const elapsedSec = Math.max(
            0.001,
            (performance.now() - renderStartedAt) / 1000
          );
          const rate = globalFrame / elapsedSec;
          onProgress({
            phase: 'rendering',
            frame: globalFrame,
            totalFrames,
            slideIndex: seg.slideIndex,
            totalSlides: slides.length,
            percent: Math.min(99, Math.round((globalFrame / totalFrames) * 100)),
            etaSeconds:
              rate > 0 ? Math.max(0, (totalFrames - globalFrame) / rate) : null,
          });

          const waitMs = Math.max(0, frameDelayMs - (performance.now() - t0));
          await new Promise((r) => window.setTimeout(r, waitMs));
        }
      }
    } finally {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
    }

    const blob = new Blob(chunks, {type: 'video/mp4'});
    triggerDownload(blob, filename);
    return {filename, byteSize: blob.size, totalFrames};
  } finally {
    engine.endExport();
  }
}
