export type JinkyPhotoRole = 'base' | 'face-ref' | 'style-ref' | 'structure';

export interface JinkyAttachedPhoto {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  dataUrl: string;
  role: JinkyPhotoRole;
}

export interface JinkyPhotoSummary {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  role: JinkyPhotoRole;
  /** Stripped when saving to localStorage to stay well under browser quota. */
  dataUrl?: string;
}

export const MAX_JINKY_ATTACHED_PHOTOS = 4;
export const MAX_JINKY_PHOTO_RAW_BYTES = 12 * 1024 * 1024;
export const ALLOWED_JINKY_PHOTO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export const JINKY_PHOTO_ROLE_LABELS: Record<JinkyPhotoRole, string> = {
  base: 'Base photo',
  'face-ref': 'Face ref',
  'style-ref': 'Style / Ref',
  structure: 'Structure',
};

export const JINKY_PHOTO_ROLE_SHORT_LABELS: Record<JinkyPhotoRole, string> = {
  base: 'Base',
  'face-ref': 'Face',
  'style-ref': 'Ref',
  structure: 'Edges',
};

export function isSafeJinkyImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(value) &&
    value.length <= 28 * 1024 * 1024
  );
}

const FACE_SWAP_INTENT_RE =
  /\b(face|faceswap|face[- ]?swap|likeness|identity|look\s+like|same\s+person|her\s+face|his\s+face|their\s+face|my\s+face|swap\s+(?:the\s+)?face|head\s*swap)\b/i;

const PURE_ANALYSIS_INTENT_RE =
  /^\s*(what|who|where|when|why|how many|describe|explain|read|transcribe|ocr|identify|caption|summarise|summarize|list|tell me about)\b/i;

const EDIT_ACTION_INTENT_RE =
  /\b(edit|change|make|swap|face|look\s+like|replace|remove|add|restyle|retouch|turn|give|put|match|blend|color|colour|hair|eyes|outfit|clothes|dress|background|lighting|fix|adjust|tweak|modify|slightly|enhance|upscale|apply|transfer|borrow|keep|style|look|pose|expression|smile)\b/i;

/**
 * Pick a sensible default role for newly attached photos:
 *  - First photo becomes `base` (unless a base already exists).
 *  - Additional photos default to `face-ref` when the prompt mentions faces/likeness,
 *    otherwise `style-ref`.
 */
export function inferPhotoRoleForUpload(
  existingPhotos: ReadonlyArray<{ role: JinkyPhotoRole }>,
  promptText: string,
): JinkyPhotoRole {
  const hasBase = existingPhotos.some((p) => p.role === 'base');
  if (!hasBase) return 'base';
  if (FACE_SWAP_INTENT_RE.test(promptText)) return 'face-ref';
  return 'style-ref';
}

/**
 * Compute ComfyUI-safe dimensions (multiples of 8, 512–1024) preserving natural aspect ratio.
 */
export function computeMatchedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxSide = 1024,
): { width: number; height: number } {
  const safeMax = Math.max(512, Math.min(1024, Math.round(maxSide / 8) * 8));
  if (!Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) || naturalWidth <= 0 || naturalHeight <= 0) {
    return { width: safeMax, height: safeMax };
  }
  const scale = safeMax / Math.max(naturalWidth, naturalHeight);
  const snap = (n: number) => Math.max(512, Math.min(safeMax, Math.round((n * scale) / 8) * 8));
  return {
    width: snap(naturalWidth),
    height: snap(naturalHeight),
  };
}

export interface BuildImageStudioEditOptions {
  prompt: string;
  negativePrompt?: string;
  strength: number;
  referenceWeight: number;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  seed?: number;
}

export interface ImageStudioEditRequestPayload {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  cfg: number;
  denoise: number;
  imageNumber: 1;
  prePurgeVram: false;
  inpaintImageDataUrl?: string;
  varyUpscaleMode?: 'vary_subtle' | 'vary_strong';
  seed?: number;
  references: Array<{
    enabled: true;
    mode: 'FaceSwap' | 'ImagePrompt' | 'PyraCanny';
    imageDataUrl: string;
    weight: number;
    stopAt: number;
  }>;
}

/**
 * Build the exact payload accepted by `POST /api/image-studio/generate`
 * using the user's attached photos and assigned roles.
 */
export function buildImageStudioEditPayload(
  photos: ReadonlyArray<JinkyAttachedPhoto>,
  options: BuildImageStudioEditOptions,
): ImageStudioEditRequestPayload {
  const basePhoto = photos.find((p) => p.role === 'base') ?? null;
  const clampedStrength = Math.max(0.15, Math.min(0.68, Number(options.strength) || 0.35));
  const clampedRefWeight = Math.max(0.1, Math.min(1.2, Number(options.referenceWeight) || 0.7));
  const width = Math.max(256, Math.min(1536, Math.round((Number(options.width) || 1024) / 8) * 8));
  const height = Math.max(256, Math.min(1536, Math.round((Number(options.height) || 1024) / 8) * 8));
  const steps = Math.max(1, Math.min(50, Math.round(Number(options.steps) || 25)));
  const cfg = Math.max(1, Math.min(25, Number(options.cfg) || 6.5));

  const references: ImageStudioEditRequestPayload['references'] = [];
  for (const photo of photos) {
    if (basePhoto && photo.id === basePhoto.id) continue;
    if (!isSafeJinkyImageDataUrl(photo.dataUrl)) continue;
    if (photo.role === 'face-ref') {
      references.push({
        enabled: true,
        mode: 'FaceSwap',
        imageDataUrl: photo.dataUrl,
        weight: 1.0,
        stopAt: 1.0,
      });
    } else if (photo.role === 'structure') {
      references.push({
        enabled: true,
        mode: 'PyraCanny',
        imageDataUrl: photo.dataUrl,
        weight: clampedRefWeight,
        stopAt: 0.85,
      });
    } else {
      references.push({
        enabled: true,
        mode: 'ImagePrompt',
        imageDataUrl: photo.dataUrl,
        weight: clampedRefWeight,
        stopAt: 0.85,
      });
    }
  }

  return {
    prompt: options.prompt.trim(),
    negativePrompt: (options.negativePrompt ?? '').trim(),
    width,
    height,
    steps,
    cfg,
    denoise: basePhoto ? Number(clampedStrength.toFixed(2)) : 1.0,
    imageNumber: 1,
    prePurgeVram: false,
    ...(basePhoto && isSafeJinkyImageDataUrl(basePhoto.dataUrl)
      ? {
          inpaintImageDataUrl: basePhoto.dataUrl,
          varyUpscaleMode: clampedStrength <= 0.42 ? 'vary_subtle' : 'vary_strong',
        }
      : {}),
    ...(typeof options.seed === 'number' && Number.isSafeInteger(options.seed) && options.seed >= 0
      ? { seed: options.seed }
      : {}),
    references: references.slice(0, MAX_JINKY_ATTACHED_PHOTOS),
  };
}

/**
 * Decide whether an attached-photo turn should open the interactive Photo Edit card.
 * Pure analysis questions (e.g. "describe this photo") stay in vision chat unless
 * the user explicitly picked Image Editing / Image Generation mode.
 */
export function shouldOpenPhotoEditCard(
  photoCount: number,
  promptText: string,
  jobMode: string,
): boolean {
  if (photoCount <= 0) return false;
  if (jobMode === 'image-editing' || jobMode === 'image-generation') return true;
  if (jobMode === 'general-chat' || jobMode === 'research') return false;
  if (EDIT_ACTION_INTENT_RE.test(promptText)) return true;
  if (PURE_ANALYSIS_INTENT_RE.test(promptText)) return false;
  return true;
}

/**
 * Suggest a default edit strength based on how strongly the user asked to change the photo.
 */
export function inferDefaultEditStrength(promptText: string): number {
  if (/\b(slightly|subtle|little|tiny|minor|barely|gentle|softly|just)\b/i.test(promptText)) return 0.30;
  if (/\b(dramatic|completely|totally|strong|major|transform|restyle|turn\s+into)\b/i.test(promptText)) return 0.58;
  return 0.35;
}

/**
 * Strip base64 image payloads before writing chat history to browser localStorage
 * so large photo uploads never hit the storage quota.
 */
export function stripPhotoDataUrlsFromMessage<T extends {
  attachedPhotos?: JinkyPhotoSummary[];
  photoEdit?: { photos: JinkyPhotoSummary[]; prompt: string; strength: number };
}>(message: T): T {
  if (!message.attachedPhotos && !message.photoEdit) return message;
  const stripList = (list: JinkyPhotoSummary[]): JinkyPhotoSummary[] =>
    list.map(({ dataUrl: _drop, ...meta }) => meta);
  return {
    ...message,
    ...(message.attachedPhotos ? { attachedPhotos: stripList(message.attachedPhotos) } : {}),
    ...(message.photoEdit ? { photoEdit: { ...message.photoEdit, photos: stripList(message.photoEdit.photos) } } : {}),
  };
}
