const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;

export const BLENDER_PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus'] as const;
export type BlenderPrimitivePreset = (typeof BLENDER_PRIMITIVES)[number];
export const BLENDER_PRESET_MODES = ['2d_sprite', '3d_glb', 'both'] as const;
export type BlenderPresetMode = (typeof BLENDER_PRESET_MODES)[number];
export const INPAINT_METHODS = ['default', 'improve_detail', 'modify_content'] as const;
export type ImageStudioInpaintMethod = (typeof INPAINT_METHODS)[number];

export interface ExactAssetVersionInput {
  assetId: string;
  version: number;
}

function validateAssetRef(ref: ExactAssetVersionInput, label: string): ExactAssetVersionInput {
  const assetId = typeof ref?.assetId === 'string' ? ref.assetId.trim() : '';
  if (!assetId || !ASSET_ID_PATTERN.test(assetId)) {
    throw new Error(`${label} requires a valid assetId.`);
  }
  if (typeof ref?.version !== 'number' || !Number.isSafeInteger(ref.version) || ref.version < 1) {
    throw new Error(`${label} requires a positive integer version.`);
  }
  return { assetId, version: ref.version };
}

/**
 * Inert plan builder for approval-gated Image Studio inpainting using two exact-version
 * shared assets (source image, then PNG mask). Server validation and one-use approval
 * remain authoritative before execution.
 */
export function createJinkyImageStudioInpaintTaskPlan(params: {
  sourceAsset: ExactAssetVersionInput;
  maskAsset: ExactAssetVersionInput;
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  inpaintMethod?: ImageStudioInpaintMethod;
}) {
  const sourceRef = validateAssetRef(params.sourceAsset, 'Source image asset');
  const maskRef = validateAssetRef(params.maskAsset, 'Mask PNG asset');
  if (sourceRef.assetId === maskRef.assetId && sourceRef.version === maskRef.version) {
    throw new Error('Source image and mask must be distinct asset versions.');
  }
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) {
    throw new Error('Inpaint requires a prompt of 1–6000 characters.');
  }
  const negativePrompt = typeof params.negativePrompt === 'string' ? params.negativePrompt.trim() : '';
  if (negativePrompt.length > 4000) {
    throw new Error('Negative prompt must be at most 4000 characters.');
  }
  const width = params.width ?? 1024;
  const height = params.height ?? 1024;
  const steps = params.steps ?? 25;
  const cfg = params.cfg ?? 6.5;
  const inpaintMethod = params.inpaintMethod ?? 'default';
  if (!Number.isInteger(width) || width < 256 || width > 1536 || width % 8 !== 0) {
    throw new Error('Width must be a multiple of 8 between 256 and 1536.');
  }
  if (!Number.isInteger(height) || height < 256 || height > 1536 || height % 8 !== 0) {
    throw new Error('Height must be a multiple of 8 between 256 and 1536.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 50) {
    throw new Error('Steps must be an integer between 1 and 50.');
  }
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 25) {
    throw new Error('CFG must be between 1 and 25.');
  }
  if (!INPAINT_METHODS.includes(inpaintMethod)) {
    throw new Error('Choose a valid inpaint method.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Inpaint ${sourceRef.assetId} v${sourceRef.version} using mask ${maskRef.assetId} v${maskRef.version} (${inpaintMethod}).`,
    nodes: [{
      id: 'image-inpaint',
      capabilityId: 'image-studio' as const,
      operation: 'inpaint' as const,
      purpose: 'Apply the reviewed prompt and PNG mask to the exact source image version.',
      dependsOn: [] as string[],
      inputAssets: [sourceRef, maskRef],
      outputFormats: ['png' as const],
      inputs: {
        prompt,
        ...(negativePrompt ? { negativePrompt } : {}),
        width,
        height,
        steps,
        cfg,
        inpaintMethod,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated fixed local Blender primitive presets.
 * Arbitrary Blender scripts and add-ons are never accepted.
 */
export function createJinkyBlenderPresetTaskPlan(params: {
  projectId: string;
  primitive: BlenderPrimitivePreset;
  mode: BlenderPresetMode;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid active Jinky project UUID is required for Blender presets.');
  }
  if (!BLENDER_PRIMITIVES.includes(params.primitive)) {
    throw new Error('Choose one supported Blender primitive preset.');
  }
  if (!BLENDER_PRESET_MODES.includes(params.mode)) {
    throw new Error('Choose one supported Blender output mode.');
  }
  const outputFormats = params.mode === 'both'
    ? (['png', 'glb'] as const)
    : params.mode === '2d_sprite'
      ? (['png'] as const)
      : (['glb'] as const);
  return {
    schemaVersion: 1 as const,
    summary: `Generate fixed Blender ${params.primitive} preset (${params.mode}).`,
    nodes: [{
      id: 'blender-preset',
      capabilityId: 'blender' as const,
      operation: 'create-primitive-preset' as const,
      purpose: `Run the fixed local Blender ${params.primitive} preset and link exact output asset versions.`,
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: [...outputFormats],
      inputs: {
        projectId,
        primitive: params.primitive,
        mode: params.mode,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated local cached MusicGen Small instrumental generation.
 * Never downloads weights; duration is bounded to 1–30 seconds.
 */
export function createJinkyMusicStudioTaskPlan(params: {
  prompt: string;
  style?: string;
  mood?: string;
  tempo?: string;
  durationSeconds?: number;
}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 3000) {
    throw new Error('MusicGen requires a prompt of 1–3000 characters.');
  }
  const style = typeof params.style === 'string' ? params.style.trim() : '';
  const mood = typeof params.mood === 'string' ? params.mood.trim() : '';
  const tempo = typeof params.tempo === 'string' ? params.tempo.trim() : '';
  const durationSeconds = params.durationSeconds ?? 20;
  if (style.length > 250) throw new Error('Style must be at most 250 characters.');
  if (mood.length > 120) throw new Error('Mood must be at most 120 characters.');
  if (tempo.length > 40) throw new Error('Tempo must be at most 40 characters.');
  if (typeof durationSeconds !== 'number' || !Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 30) {
    throw new Error('Duration must be between 1 and 30 seconds.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Generate a ${durationSeconds}s cached MusicGen Small instrumental.`,
    nodes: [{
      id: 'musicgen-generate',
      capabilityId: 'music-studio' as const,
      operation: 'generate-local' as const,
      purpose: 'Generate one short instrumental WAV using already-cached MusicGen Small weights.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['wav' as const],
      inputs: {
        prompt,
        ...(style ? { style } : {}),
        ...(mood ? { mood } : {}),
        ...(tempo ? { tempo } : {}),
        durationSeconds,
      },
    }],
  };
}
