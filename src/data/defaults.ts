import {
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

export const BUILTIN_SLIDES: SlideItem[] = [
  {
    id: 'slide-aurora',
    title: 'Alpine Aurora',
    url: '/src/assets/images/slide_alpine_aurora_1798793417663.jpg',
    source: 'builtin',
    aspectRatio: 16 / 9,
  },
  {
    id: 'slide-kyoto',
    title: 'Kyoto Lantern Alley',
    url: '/src/assets/images/slide_lantern_alley_1798793417985.jpg',
    source: 'builtin',
    aspectRatio: 16 / 9,
  },
  {
    id: 'slide-dunes',
    title: 'Sahara Ridge Lines',
    url: '/src/assets/images/slide_desert_dunes_1798793417295.jpg',
    source: 'builtin',
    aspectRatio: 16 / 9,
  },
  {
    id: 'slide-coral',
    title: 'Sunlit Coral Canyon',
    url: '/src/assets/images/slide_coral_reef_1798793417614.jpg',
    source: 'builtin',
    aspectRatio: 16 / 9,
  },
];

export const BUILTIN_PRESETS: TransitionPreset[] = [
  {
    id: 'preset-vortex',
    name: 'Vortex',
    builtIn: true,
    mode: 'vortex',
    duration: 2.8,
    holdTime: 4.0,
    spread: 1.35,
    depth: 0.75,
    turbulence: 1.25,
    particleSize: 2.4,
    easing: 'cubic',
    direction: 'radial',
    shape: 'soft',
    shapes: ['soft', 'ring'],
    colorMode: 'vibrant',
    stagger: 0.42,
  },
  {
    id: 'preset-burst',
    name: 'Radial Burst',
    builtIn: true,
    mode: 'burst',
    duration: 2.5,
    holdTime: 4.0,
    spread: 1.9,
    depth: 0.9,
    turbulence: 0.85,
    particleSize: 2.4,
    easing: 'expo',
    direction: 'centerIn',
    shape: 'disc',
    shapes: ['disc', 'star'],
    colorMode: 'vibrant',
    stagger: 0.35,
  },
  {
    id: 'preset-wave',
    name: 'Ribbon Wave',
    builtIn: true,
    mode: 'wave',
    duration: 2.6,
    holdTime: 4.0,
    spread: 1.1,
    depth: 0.65,
    turbulence: 1.15,
    particleSize: 2.4,
    easing: 'smooth',
    direction: 'leftToRight',
    shape: 'soft',
    shapes: ['soft', 'hex'],
    colorMode: 'vibrant',
    stagger: 0.48,
  },
  {
    id: 'preset-cascade',
    name: 'Lumen Cascade',
    builtIn: true,
    mode: 'cascade',
    duration: 2.9,
    holdTime: 4.0,
    spread: 1.45,
    depth: 0.85,
    turbulence: 1.0,
    particleSize: 2.4,
    easing: 'elastic',
    direction: 'topToBottom',
    shape: 'diamond',
    shapes: ['diamond', 'cross'],
    colorMode: 'vibrant',
    stagger: 0.52,
  },
  {
    id: 'preset-twist',
    name: 'Helix Twist',
    builtIn: true,
    mode: 'twist',
    duration: 3.1,
    holdTime: 4.0,
    spread: 1.2,
    depth: 0.8,
    turbulence: 1.35,
    particleSize: 2.4,
    easing: 'cubic',
    direction: 'leftToRight',
    shape: 'ring',
    shapes: ['ring', 'square'],
    colorMode: 'vibrant',
    stagger: 0.44,
  },
  {
    id: 'preset-drift',
    name: 'Stardust Drift',
    builtIn: true,
    mode: 'drift',
    duration: 3.4,
    holdTime: 4.5,
    spread: 1.7,
    depth: 1.0,
    turbulence: 1.65,
    particleSize: 2.4,
    easing: 'smooth',
    direction: 'radial',
    shape: 'soft',
    shapes: ['soft', 'star', 'hex'],
    colorMode: 'vibrant',
    stagger: 0.58,
  },
  {
    id: 'preset-cyclone',
    name: 'Solar Cyclone',
    builtIn: true,
    mode: 'vortex',
    duration: 2.1,
    holdTime: 4.0,
    spread: 2.15,
    depth: 1.35,
    turbulence: 2.1,
    particleSize: 2.4,
    easing: 'expo',
    direction: 'centerIn',
    shape: 'star',
    shapes: ['star', 'soft', 'diamond'],
    colorMode: 'vibrant',
    stagger: 0.28,
  },
  {
    id: 'preset-shockwave',
    name: 'Shockwave',
    builtIn: true,
    mode: 'burst',
    duration: 1.9,
    holdTime: 3.5,
    spread: 2.45,
    depth: 1.15,
    turbulence: 0.55,
    particleSize: 2.4,
    easing: 'elastic',
    direction: 'radial',
    shape: 'ring',
    shapes: ['ring', 'hex', 'cross'],
    colorMode: 'vibrant',
    stagger: 0.18,
  },
  {
    id: 'preset-silk-tide',
    name: 'Silk Tide',
    builtIn: true,
    mode: 'wave',
    duration: 3.6,
    holdTime: 4.5,
    spread: 0.95,
    depth: 0.55,
    turbulence: 0.75,
    particleSize: 2.4,
    easing: 'cubic',
    direction: 'bottomToTop',
    shape: 'heart',
    shapes: ['heart', 'soft', 'ring'],
    colorMode: 'vibrant',
    stagger: 0.62,
  },
  {
    id: 'preset-confetti-rise',
    name: 'Confetti Rise',
    builtIn: true,
    mode: 'cascade',
    duration: 2.4,
    holdTime: 4.0,
    spread: 1.85,
    depth: 1.45,
    turbulence: 1.75,
    particleSize: 2.4,
    easing: 'linear',
    direction: 'bottomToTop',
    shape: 'square',
    shapes: ['square', 'diamond', 'star', 'cross'],
    colorMode: 'vibrant',
    stagger: 0.36,
  },
  {
    id: 'preset-prism-flip',
    name: 'Prism Flip',
    builtIn: true,
    mode: 'twist',
    duration: 2.3,
    holdTime: 4.0,
    spread: 1.55,
    depth: 1.2,
    turbulence: 0.9,
    particleSize: 2.4,
    easing: 'expo',
    direction: 'topToBottom',
    shape: 'hex',
    shapes: ['hex', 'diamond', 'square'],
    colorMode: 'vibrant',
    stagger: 0.56,
  },
  {
    id: 'preset-velvet-cloud',
    name: 'Velvet Cloud',
    builtIn: true,
    mode: 'drift',
    duration: 4.2,
    holdTime: 4.5,
    spread: 2.2,
    depth: 1.65,
    turbulence: 2.25,
    particleSize: 2.4,
    easing: 'cubic',
    direction: 'centerIn',
    shape: 'soft',
    shapes: ['soft', 'disc', 'heart'],
    colorMode: 'vibrant',
    stagger: 0.68,
  },
];

export const DEFAULT_SCENE_SETTINGS: SceneSettings = {
  density: 'medium',
  aspectMode: 'original',
  backgroundTone: 'obsidian',
  autoDrift: true,
  ambientDust: true,
  loop: true,
};

export const DENSITY_CONFIG: Record<
  DensityTier,
  {label: string; count: number; sizeScale: number}
> = {
  low: {label: 'Low', count: 96000, sizeScale: 0.72},
  medium: {label: 'Med', count: 216000, sizeScale: 0.54},
  high: {label: 'High', count: 384000, sizeScale: 0.42},
  ultra: {label: 'Ultra', count: 576000, sizeScale: 0.34},
};

export const BACKGROUND_CONFIG: Record<
  BackgroundTone,
  {label: string; hex: string; fogHex: string; dustHex: string; isLight: boolean}
> = {
  obsidian: {
    label: 'Obsidian',
    hex: '#07080b',
    fogHex: '#07080b',
    dustHex: '#cbd5e1',
    isLight: false,
  },
  graphite: {
    label: 'Graphite',
    hex: '#14171d',
    fogHex: '#14171d',
    dustHex: '#cbd5e1',
    isLight: false,
  },
  indigo: {
    label: 'Midnight',
    hex: '#0a0f1f',
    fogHex: '#0a0f1f',
    dustHex: '#93c5fd',
    isLight: false,
  },
  paper: {
    label: 'Light',
    hex: '#eceae4',
    fogHex: '#eceae4',
    dustHex: '#334155',
    isLight: true,
  },
};

export const MORPH_MODE_META: Record<MorphMode, {index: number; label: string}> = {
  vortex: {index: 0, label: 'Vortex'},
  burst: {index: 1, label: 'Burst'},
  wave: {index: 2, label: 'Wave'},
  cascade: {index: 3, label: 'Cascade'},
  twist: {index: 4, label: 'Twist'},
  drift: {index: 5, label: 'Drift'},
};

export const EASING_META: Record<EasingType, {index: number; label: string}> = {
  smooth: {index: 0, label: 'Smooth'},
  cubic: {index: 1, label: 'Cubic'},
  expo: {index: 2, label: 'Expo'},
  elastic: {index: 3, label: 'Spring'},
  linear: {index: 4, label: 'Linear'},
};

export const DIRECTION_META: Record<
  MotionDirection,
  {index: number; label: string}
> = {
  radial: {index: 0, label: 'Radial'},
  leftToRight: {index: 1, label: 'Left → Right'},
  topToBottom: {index: 2, label: 'Top → Down'},
  bottomToTop: {index: 3, label: 'Bottom → Up'},
  centerIn: {index: 4, label: 'Center In'},
};

export const SHAPE_META: Record<ParticleShape, {index: number; label: string}> = {
  soft: {index: 0, label: 'Glow'},
  disc: {index: 1, label: 'Disc'},
  diamond: {index: 2, label: 'Diamond'},
  ring: {index: 3, label: 'Ring'},
  square: {index: 4, label: 'Square'},
  hex: {index: 5, label: 'Hex'},
  star: {index: 6, label: 'Star'},
  cross: {index: 7, label: 'Cross'},
  heart: {index: 8, label: 'Heart'},
};

export const ALL_PARTICLE_SHAPES: ParticleShape[] = [
  'soft',
  'disc',
  'diamond',
  'ring',
  'square',
  'hex',
  'star',
  'cross',
  'heart',
];

export function normalizeShapes(
  preset: Partial<Pick<TransitionPreset, 'shape' | 'shapes'>>
): ParticleShape[] {
  if (Array.isArray(preset.shapes) && preset.shapes.length > 0) {
    const valid = Array.from(
      new Set(
        preset.shapes.filter(
          (s): s is ParticleShape => typeof s === 'string' && s in SHAPE_META
        )
      )
    );
    if (valid.length > 0) return valid;
  }
  if (preset.shape && preset.shape in SHAPE_META) {
    return [preset.shape];
  }
  return ['soft'];
}

export const COLOR_MODE_META: Record<ColorMode, {index: number; label: string}> = {
  true: {index: 0, label: 'True'},
  vibrant: {index: 1, label: 'Vibrant'},
  bloom: {index: 2, label: 'Additive'},
};
