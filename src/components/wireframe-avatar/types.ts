export interface Anchor {
  /** Normalised 0..1 across the portrait image width. */
  x: number;
  /** Normalised 0..1 down the portrait image height. */
  y: number;
  /** Radius as a fraction of the portrait image width. */
  r: number;
}

export interface Calibration {
  mouth: Anchor;
  leftEye: Anchor;
  rightEye: Anchor;
}

export interface AvatarSettings extends Calibration {
  /** Microphone/TTS gain applied to the speech-band level (0.25..4). */
  sensitivity: number;
  /** How far the jaw drops at full volume (0.2..1.6). */
  jaw: number;
  /** Strength of the additive cyan lip/cheek glow (0..1.5). */
  glow: number;
  /** Strength of the radial edge vignette (0..1). */
  vignette: number;
  /** Blend the portrait with `screen` so black backgrounds disappear. */
  screenBlend: boolean;
}

export type AvatarMode = 'docked' | 'floating';

export const DEFAULT_SETTINGS: AvatarSettings = {
  mouth: { x: 0.5, y: 0.608, r: 0.11 },
  leftEye: { x: 0.39, y: 0.435, r: 0.06 },
  rightEye: { x: 0.61, y: 0.435, r: 0.06 },
  sensitivity: 1.4,
  jaw: 0.9,
  glow: 0.8,
  vignette: 0.85,
  screenBlend: false,
};

export const DEFAULT_IMAGE_SRC = '/assets/wireframe-avatar.png';
export const AVATAR_BG = '#060b14';
