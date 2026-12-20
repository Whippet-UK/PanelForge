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

/**
 * Inert plan builder for approval-gated single-image SD WebUI Forge generation
 * (render-studio:render-image). Model switches, img2img, Hires.fix and batch jobs are excluded.
 */
export function createJinkyRenderStudioTaskPlan(params: {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  seed?: number;
}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) {
    throw new Error('Render Studio requires a prompt of 1–6000 characters.');
  }
  const negativePrompt = typeof params.negativePrompt === 'string' ? params.negativePrompt.trim() : '';
  if (negativePrompt.length > 4000) {
    throw new Error('Render Studio negative prompt must be at most 4000 characters.');
  }
  const width = params.width ?? 768;
  const height = params.height ?? 768;
  const steps = params.steps ?? 6;
  const cfg = params.cfg ?? 2;
  const seed = params.seed;
  if (!Number.isInteger(width) || width < 256 || width > 1024 || width % 8 !== 0) {
    throw new Error('Render Studio width must be a multiple of 8 between 256 and 1024.');
  }
  if (!Number.isInteger(height) || height < 256 || height > 1024 || height % 8 !== 0) {
    throw new Error('Render Studio height must be a multiple of 8 between 256 and 1024.');
  }
  if (!Number.isInteger(steps) || steps < 1 || steps > 40) {
    throw new Error('Render Studio steps must be an integer between 1 and 40.');
  }
  if (typeof cfg !== 'number' || !Number.isFinite(cfg) || cfg < 1 || cfg > 20) {
    throw new Error('Render Studio CFG must be between 1 and 20.');
  }
  if (seed !== undefined && (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000)) {
    throw new Error('Render Studio seed must be an integer between 0 and 2000000000.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Generate one prompt-only PNG image using Jinkymark Render Studio (SD WebUI Forge).',
    nodes: [{
      id: 'render-studio-image',
      capabilityId: 'render-studio' as const,
      operation: 'render-image' as const,
      purpose: 'Generate one bounded txt2img PNG via local SD WebUI Forge and register it as a shared asset.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['png' as const],
      inputs: {
        prompt,
        ...(negativePrompt ? { negativePrompt } : {}),
        width,
        height,
        steps,
        cfg,
        ...(typeof seed === 'number' ? { seed } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated single still-panel generation in GIF Story / GIF Maker
 * (gif-story:generate-panel). Animation, interpolation and export remain native GIF Maker workflows.
 */
export function createJinkyGifStoryPanelTaskPlan(params: {
  prompt: string;
  width?: number;
  height?: number;
  seed?: number;
}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 3000) {
    throw new Error('GIF Story requires a prompt of 1–3000 characters.');
  }
  const width = params.width ?? 512;
  const height = params.height ?? 512;
  const seed = params.seed ?? 424242;
  if (!Number.isInteger(width) || width < 256 || width > 768 || width % 64 !== 0) {
    throw new Error('GIF Story width must be a multiple of 64 between 256 and 768.');
  }
  if (!Number.isInteger(height) || height < 256 || height > 768 || height % 64 !== 0) {
    throw new Error('GIF Story height must be a multiple of 64 between 256 and 768.');
  }
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_000_000_000) {
    throw new Error('GIF Story seed must be an integer between 0 and 2000000000.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Generate one bounded still panel PNG in GIF Maker / GIF Story.',
    nodes: [{
      id: 'gif-story-panel',
      capabilityId: 'gif-story' as const,
      operation: 'generate-panel' as const,
      purpose: 'Generate one still panel PNG (no animation/video export) and register it as a shared asset.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['png' as const],
      inputs: {
        prompt,
        width,
        height,
        seed,
      },
    }],
  };
}

export const AUDIO_DECK_PRODUCTION_TYPES = [
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
] as const;
export type AudioDeckProductionType = (typeof AUDIO_DECK_PRODUCTION_TYPES)[number];

/**
 * Inert plan builder for approval-gated empty AudioDeck project creation
 * (audio-deck:create-project). Never adds scripts, speakers, media or jobs.
 */
export function createJinkyAudioDeckCreateProjectTaskPlan(params: {
  name: string;
  productionType: AudioDeckProductionType;
}) {
  const name = typeof params.name === 'string' ? params.name.trim() : '';
  if (!name || name.length > 120) {
    throw new Error('AudioDeck project name must contain 1–120 characters.');
  }
  if (!AUDIO_DECK_PRODUCTION_TYPES.includes(params.productionType)) {
    throw new Error('Choose a supported AudioDeck production type.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Create empty AudioDeck project "${name}" (${params.productionType}).`,
    nodes: [{
      id: 'audiodeck-create-project',
      capabilityId: 'audio-deck' as const,
      operation: 'create-project' as const,
      purpose: 'Create a new empty Unified AudioDeck project without adding scenes, scripts, speakers or generation jobs.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['project' as const],
      inputs: {
        name,
        productionType: params.productionType,
      },
    }],
  };
}


