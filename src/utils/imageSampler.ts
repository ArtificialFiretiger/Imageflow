import {AspectMode} from '../types/slideshow';

export interface SampledSlide {
  positions: Float32Array;
  colors: Float32Array;
  count: number;
  width: number;
  height: number;
  cellSize: number;
  image: HTMLImageElement;
  uvScale: [number, number];
  uvOffset: [number, number];
}

const imageCache = new Map<string, HTMLImageElement>();

export function deriveTitleFromFilename(name: string): string {
  const withoutExt = name.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Untitled Slide';
  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function deriveTitleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split('/').filter(Boolean).pop() || '';
    const decoded = decodeURIComponent(segment);
    if (decoded && !decoded.startsWith('?')) {
      return deriveTitleFromFilename(decoded).slice(0, 42);
    }
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Imported Image';
  }
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const isExternal =
      /^https?:\/\//i.test(url) && !url.startsWith(window.location.origin);
    if (isExternal) {
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
    }
    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new Error('The image file appears empty or corrupted.'));
        return;
      }
      imageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      reject(
        new Error(
          isExternal
            ? 'Could not load image for 3D particle sampling. The host may block cross-origin (CORS) access or the URL may be invalid. Try uploading the image file instead.'
            : 'Could not decode image file. Please try a JPG, PNG, or WebP image.'
        )
      );
    };
    img.src = url;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export async function validateCorsReadableImage(
  url: string
): Promise<{aspectRatio: number; img: HTMLImageElement}> {
  const img = await loadImage(url);
  // Test pixel readback to catch tainted canvas early before adding to slideshow
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }
  ctx.drawImage(img, 0, 0, 4, 4);
  try {
    ctx.getImageData(0, 0, 1, 1);
  } catch {
    throw new Error(
      'This server blocks cross-origin pixel access (CORS), so particles cannot sample its colors. Download the image and upload it directly instead.'
    );
  }
  return {
    aspectRatio: img.naturalWidth / Math.max(1, img.naturalHeight),
    img,
  };
}

function resolveTargetAspect(
  naturalAspect: number,
  aspectMode: AspectMode
): number {
  if (aspectMode === '16:9') return 16 / 9;
  if (aspectMode === '4:3') return 4 / 3;
  if (aspectMode === '1:1') return 1;
  return Math.max(0.55, Math.min(2.4, naturalAspect));
}

/**
 * Samples an image into a fixed-length particle cloud (count vertices).
 * Each vertex stores:
 *   positions: (x, y, luminance_z_factor) where z is normalized centered luminance (-0.5..0.5)
 *   colors:    (r, g, b) in 0..1 sRGB
 */
export async function sampleImageToParticles(
  url: string,
  count: number,
  aspectMode: AspectMode,
  worldMaxWidth = 8.4,
  worldMaxHeight = 4.9
): Promise<SampledSlide> {
  const img = await loadImage(url);
  const naturalAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const targetAspect = resolveTargetAspect(naturalAspect, aspectMode);

  let worldW = worldMaxWidth;
  let worldH = worldW / targetAspect;
  if (worldH > worldMaxHeight) {
    worldH = worldMaxHeight;
    worldW = worldH * targetAspect;
  }

  // Choose grid cols x rows close to targetAspect so cols * rows <= count
  // fills a complete, gap-free rectangle across all four edges.
  const cols = Math.max(16, Math.floor(Math.sqrt(count * targetAspect)));
  const rows = Math.max(16, Math.floor(count / cols));
  const rectCount = cols * rows;

  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('Could not initialize image sampling canvas.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Cover-crop cleanly if aspectMode overrides original ratio
  const srcAspect = naturalAspect;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (aspectMode !== 'original') {
    if (srcAspect > targetAspect) {
      sw = img.naturalHeight * targetAspect;
      sx = (img.naturalWidth - sw) * 0.5;
    } else if (srcAspect < targetAspect) {
      sh = img.naturalWidth / targetAspect;
      sy = (img.naturalHeight - sh) * 0.5;
    }
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
  const pixels = ctx.getImageData(0, 0, cols, rows).data;

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const cellW = worldW / cols;
  const cellH = worldH / rows;
  const cellSize = Math.max(cellW, cellH);

  // Align primary particles to sampled pixel centers with subtle jitter (0.22 cell)
  // to prevent rigid checkerboard moiré while keeping edges sharp and faithful.
  for (let i = 0; i < rectCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);

    const pIdx = (row * cols + col) * 4;
    const r = pixels[pIdx] / 255;
    const g = pixels[pIdx + 1] / 255;
    const b = pixels[pIdx + 2] / 255;

    // Luminance drives sculpted 3D relief depth mid-morph
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    const h1 = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    const jx = (h1 - Math.floor(h1) - 0.5) * cellW * 0.22;
    const h2 = Math.sin(i * 39.3468 + 11.135) * 24634.6345;
    const jy = (h2 - Math.floor(h2) - 0.5) * cellH * 0.22;

    const x = ((col + 0.5) / cols - 0.5) * worldW + jx;
    const y = (0.5 - (row + 0.5) / rows) * worldH + jy;
    const z = (lum - 0.5) * 1.4;

    const o = i * 3;
    positions[o] = x;
    positions[o + 1] = y;
    positions[o + 2] = z;

    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
  }

  // Fill any tiny remainder uniformly using golden-ratio quasirandom coordinates
  for (let i = rectCount; i < count; i++) {
    const k = i - rectCount + 1;
    const u = (k * 0.61803398875) % 1;
    const v = (k * 0.38196601125) % 1;
    const col = Math.min(cols - 1, Math.floor(u * cols));
    const row = Math.min(rows - 1, Math.floor(v * rows));

    const pIdx = (row * cols + col) * 4;
    const r = pixels[pIdx] / 255;
    const g = pixels[pIdx + 1] / 255;
    const b = pixels[pIdx + 2] / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    const o = i * 3;
    positions[o] = (u - 0.5) * worldW;
    positions[o + 1] = (0.5 - v) * worldH;
    positions[o + 2] = (lum - 0.5) * 1.4;

    colors[o] = r;
    colors[o + 1] = g;
    colors[o + 2] = b;
  }

  const natW = Math.max(1, img.naturalWidth);
  const natH = Math.max(1, img.naturalHeight);
  const uvScale: [number, number] = [sw / natW, sh / natH];
  const uvOffset: [number, number] = [sx / natW, 1 - (sy + sh) / natH];

  return {
    positions,
    colors,
    count,
    width: worldW,
    height: worldH,
    cellSize,
    image: img,
    uvScale,
    uvOffset,
  };
}

export function clearImageCache(url?: string): void {
  if (url) {
    imageCache.delete(url);
  } else {
    imageCache.clear();
  }
}

