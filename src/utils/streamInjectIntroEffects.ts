/**
 * Zero-dependency TypeScript companion for StreamInject's 10 Cinematic Intro Effects
 * (`server/services/intro_effects.py`). Provides identical easing/velocity math and
 * real-time CSS transform/filter/clipPath styling for Studio stage live preview.
 */
import type { CSSProperties } from 'react';
import type {
  StreamInjectIntroEasing,
  StreamInjectIntroEffect,
  StreamInjectLayer,
} from '../types/streamInject';

export interface IntroEffectPresetMeta {
  id: StreamInjectIntroEffect;
  label: string;
  description: string;
}

export const INTRO_EFFECT_PRESETS: IntroEffectPresetMeta[] = [
  { id: 'none', label: 'None', description: 'No cinematic intro transition.' },
  { id: 'z_fly_in', label: 'Z-Axis Fly In', description: 'Oversized depth rush with velocity softening.' },
  { id: 'slam_shake', label: 'Slam & Shake', description: 'Heavy scale slam with damped impact recoil.' },
  { id: 'rgb_split', label: 'RGB Split', description: 'Velocity-driven chromatic separation that snaps into lock.' },
  { id: 'light_sweep', label: 'Light Sweep', description: 'Diagonal specular gleam sweeping across typography.' },
  { id: 'slit_reveal', label: 'Slit Reveal', description: 'Center-out horizontal aperture curtain unveil.' },
  { id: 'tracking_expand', label: 'Tracking Expand', description: 'Cinematic letter-spacing decompression into rest.' },
  { id: 'god_rays', label: 'God Rays Burst', description: 'Volumetric glow burst radiating from behind text.' },
  { id: 'vhs_sync', label: 'VHS Sync Glitch', description: 'Analog V-sync jitter and chromatic row drift.' },
  { id: 'perspective_tilt', label: 'Perspective Tilt', description: '3D angled plane flip settling flush onto the stage.' },
  { id: 'shockwave', label: 'Shockwave Ring', description: 'Expanding radial ring pulse rippling outward on entry.' },
];

export const INTRO_EASING_OPTIONS: Array<{ id: StreamInjectIntroEasing; label: string }> = [
  { id: 'easeOutExpo', label: 'Ease Out Expo' },
  { id: 'easeOutCubic', label: 'Ease Out Cubic' },
  { id: 'easeInExpo', label: 'Ease In Expo' },
  { id: 'linear', label: 'Linear' },
];

export function easeIntroProgress(raw: number, easing: StreamInjectIntroEasing = 'easeOutExpo'): number {
  const x = Math.max(0, Math.min(1, raw));
  switch (easing) {
    case 'linear':
      return x;
    case 'easeOutCubic':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInExpo':
      return x <= 0 ? 0 : Math.pow(2, 10 * x - 10);
    case 'easeOutExpo':
    default:
      return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  }
}

export function computeIntroVelocity(raw: number, easing: StreamInjectIntroEasing = 'easeOutExpo', dt = 0.002): number {
  const t0 = Math.max(0, raw - dt);
  const t1 = Math.min(1, raw + dt);
  const span = Math.max(1e-6, t1 - t0);
  return (easeIntroProgress(t1, easing) - easeIntroProgress(t0, easing)) / span;
}

export interface IntroPreviewComputation {
  active: boolean;
  progress: number;
  eased: number;
  velocity: number;
  opacityMultiplier: number;
  transformSuffix: string;
  extraTextShadow: string[];
  extraFilter?: string;
  clipPath?: string;
  letterSpacingDeltaPx: number;
  showLightSweep: boolean;
  lightSweepPercent: number;
  showShockwaveRing: boolean;
  shockwaveScale: number;
  shockwaveOpacity: number;
  stageShakeX: number;
  stageShakeY: number;
}

export function computeIntroPreviewStyle(
  layer: Pick<StreamInjectLayer, 'introEffect' | 'introDurationMs' | 'introIntensity' | 'introEasing'>,
  elapsedSec: number,
): IntroPreviewComputation {
  const base: IntroPreviewComputation = {
    active: false,
    progress: 1,
    eased: 1,
    velocity: 0,
    opacityMultiplier: 1,
    transformSuffix: '',
    extraTextShadow: [],
    letterSpacingDeltaPx: 0,
    showLightSweep: false,
    lightSweepPercent: 150,
    showShockwaveRing: false,
    shockwaveScale: 1,
    shockwaveOpacity: 0,
    stageShakeX: 0,
    stageShakeY: 0,
  };

  const preset = layer.introEffect ?? 'none';
  if (preset === 'none') return base;

  const durationSec = Math.max(0.1, Math.min(5.0, (layer.introDurationMs ?? 750) / 1000));
  const raw = Math.max(0, Math.min(1, elapsedSec / durationSec));
  if (elapsedSec >= durationSec) return base;

  const easing = layer.introEasing ?? 'easeOutExpo';
  const intensity = Math.max(0.1, Math.min(2.0, layer.introIntensity ?? 1.0));
  const eased = easeIntroProgress(raw, easing);
  const vel = computeIntroVelocity(raw, easing);

  base.active = true;
  base.progress = raw;
  base.eased = eased;
  base.velocity = vel;

  switch (preset) {
    case 'z_fly_in': {
      const scale = 1 + (1 - eased) * (1.85 * intensity);
      const blur = Math.min(10, Math.abs(vel) * 1.1 * intensity);
      base.transformSuffix = ` scale(${scale.toFixed(3)})`;
      base.opacityMultiplier = Math.min(1, raw * 2.2);
      if (blur > 0.25) base.extraFilter = `blur(${blur.toFixed(1)}px)`;
      break;
    }
    case 'slam_shake': {
      const impactT = 0.65;
      if (raw < impactT) {
        const local = raw / impactT;
        const scale = 1 + (1 - local * local) * (2.0 * intensity);
        base.transformSuffix = ` scale(${scale.toFixed(3)})`;
        base.opacityMultiplier = Math.min(1, local * 2.0);
      } else {
        const dxNorm = (raw - impactT) / Math.max(1e-4, 1 - impactT);
        const damping = Math.exp(-dxNorm * 6.5) * intensity;
        const sx = Math.sin(dxNorm * 58) * 12 * damping;
        const sy = Math.cos(dxNorm * 46) * 8 * damping;
        const scale = 1 + 0.05 * damping * Math.sin(dxNorm * 24);
        base.transformSuffix = ` translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${scale.toFixed(3)})`;
        base.stageShakeX = sx * 0.4;
        base.stageShakeY = sy * 0.4;
      }
      break;
    }
    case 'rgb_split': {
      const shift = Math.round(((1 - eased) * 14 + Math.min(8, Math.abs(vel) * 1.2)) * intensity);
      base.opacityMultiplier = Math.min(1, raw * 1.8);
      if (shift > 0) {
        base.extraTextShadow.push(
          `${-shift}px 0 0 rgba(255,40,95,0.85)`,
          `${shift}px 0 0 rgba(34,211,238,0.85)`,
        );
      }
      break;
    }
    case 'light_sweep': {
      base.opacityMultiplier = Math.min(1, 0.35 + eased * 0.65);
      base.showLightSweep = true;
      base.lightSweepPercent = -40 + eased * 180;
      const glowPx = Math.round(12 * intensity * Math.sin(raw * Math.PI));
      if (glowPx > 1) {
        base.extraTextShadow.push(`0 0 ${glowPx}px rgba(255,255,255,0.65)`);
      }
      break;
    }
    case 'slit_reveal': {
      const half = Math.max(0, 50 - eased * 50);
      base.clipPath = `inset(0% ${half.toFixed(1)}% 0% ${half.toFixed(1)}%)`;
      const edgeGlow = Math.round((1 - eased * 0.7) * 14 * intensity);
      if (edgeGlow > 1) {
        base.extraTextShadow.push(`0 0 ${edgeGlow}px rgba(34,211,238,0.75)`);
      }
      break;
    }
    case 'tracking_expand': {
      base.letterSpacingDeltaPx = (1 - eased) * 14 * intensity;
      base.opacityMultiplier = Math.min(1, raw * 1.9);
      const sx = 1 + (1 - eased) * 0.14 * intensity;
      base.transformSuffix = ` scaleX(${sx.toFixed(3)})`;
      break;
    }
    case 'god_rays': {
      const glow = Math.round((1 - eased * 0.65) * 32 * intensity);
      base.opacityMultiplier = Math.min(1, raw * 1.7);
      base.extraTextShadow.push(
        `0 0 ${Math.max(4, glow)}px rgba(255,255,255,0.85)`,
        `0 0 ${Math.max(10, glow * 2)}px rgba(56,189,248,0.65)`,
      );
      base.extraFilter = `brightness(${(1 + (1 - eased) * 0.85 * intensity).toFixed(2)})`;
      break;
    }
    case 'vhs_sync': {
      const instab = (1 - eased) * intensity;
      const jitter = Math.sin(raw * 130) * 10 * instab;
      const skew = Math.cos(raw * 95) * 8 * instab;
      base.transformSuffix = ` translateX(${jitter.toFixed(1)}px) skewX(${skew.toFixed(1)}deg)`;
      base.opacityMultiplier = Math.min(1, 0.35 + raw * 1.1);
      const split = Math.round(5 * instab);
      if (split > 0) {
        base.extraTextShadow.push(
          `${-split}px 0 0 rgba(255,0,120,0.75)`,
          `${split}px 0 0 rgba(0,255,230,0.75)`,
        );
      }
      break;
    }
    case 'perspective_tilt': {
      const rotX = (1 - eased) * 58 * intensity;
      const rotY = (1 - eased) * -28 * intensity;
      base.transformSuffix = ` perspective(620px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`;
      base.opacityMultiplier = Math.min(1, raw * 2.0);
      break;
    }
    case 'shockwave': {
      const scale = 0.88 + 0.12 * eased;
      base.transformSuffix = ` scale(${scale.toFixed(3)})`;
      base.opacityMultiplier = Math.min(1, raw * 2.1);
      base.showShockwaveRing = true;
      base.shockwaveScale = 0.4 + eased * (1.8 * intensity);
      base.shockwaveOpacity = Math.max(0, (1 - eased) * 0.85);
      break;
    }
    default:
      break;
  }

  return base;
}

export function buildIntroSpanStyle(intro: IntroPreviewComputation): CSSProperties {
  const style: CSSProperties = {};
  if (intro.extraFilter) style.filter = intro.extraFilter;
  if (intro.clipPath) style.clipPath = intro.clipPath;
  return style;
}
