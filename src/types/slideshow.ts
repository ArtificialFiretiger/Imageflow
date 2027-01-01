export type MorphMode =
  | 'vortex'
  | 'burst'
  | 'wave'
  | 'cascade'
  | 'twist'
  | 'drift';

export type EasingType =
  | 'smooth'
  | 'cubic'
  | 'expo'
  | 'elastic'
  | 'linear';

export type MotionDirection =
  | 'radial'
  | 'leftToRight'
  | 'topToBottom'
  | 'bottomToTop'
  | 'centerIn';

export type ParticleShape =
  | 'soft'
  | 'disc'
  | 'diamond'
  | 'ring'
  | 'square'
  | 'hex'
  | 'star'
  | 'cross'
  | 'heart';

export type ColorMode =
  | 'true'
  | 'vibrant'
  | 'bloom';

export type DensityTier = 'low' | 'medium' | 'high' | 'ultra';

export type AspectMode = 'original' | '16:9' | '4:3' | '1:1';

export type BackgroundTone = 'obsidian' | 'graphite' | 'indigo' | 'paper';

export interface TransitionPreset {
  id: string;
  name: string;
  builtIn?: boolean;
  mode: MorphMode;
  duration: number; // seconds
  holdTime: number; // seconds
  spread: number; // 0..3
  depth: number; // 0..2.5
  turbulence: number; // 0..2.5
  particleSize: number; // 0.6..3.5
  easing: EasingType;
  direction: MotionDirection;
  shape: ParticleShape;
  shapes: ParticleShape[];
  colorMode: ColorMode;
  stagger: number; // 0..0.75
}

export interface SlideItem {
  id: string;
  title: string;
  url: string;
  source: 'builtin' | 'upload' | 'url';
  aspectRatio: number; // width / height
  transitionId?: string; // optional per-slide override
  holdTime?: number; // optional per-slide override
}

export interface SceneSettings {
  density: DensityTier;
  aspectMode: AspectMode;
  backgroundTone: BackgroundTone;
  autoDrift: boolean;
  ambientDust: boolean;
  loop: boolean;
}
