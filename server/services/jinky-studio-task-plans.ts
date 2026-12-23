const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;

export const BLENDER_PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus'] as const;
export type BlenderPrimitivePreset = (typeof BLENDER_PRIMITIVES)[number];
export const BLENDER_STYLED_PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus', 'plane', 'icosphere'] as const;
export type BlenderStyledPrimitivePreset = (typeof BLENDER_STYLED_PRIMITIVES)[number];
export const BLENDER_STYLED_MODIFIERS = ['none', 'bevel', 'subdivide', 'wireframe'] as const;
export type BlenderStyledModifierPreset = (typeof BLENDER_STYLED_MODIFIERS)[number];
export const BLENDER_STYLED_MATERIALS = ['cobalt_satin', 'crimson_carbon', 'brushed_steel', 'amber_gold', 'matte_slate', 'emerald_glass'] as const;
export type BlenderStyledMaterialPreset = (typeof BLENDER_STYLED_MATERIALS)[number];
export const BLENDER_STYLED_CAMERA_ANGLES = ['iso', 'front', 'top', 'side'] as const;
export type BlenderStyledCameraAnglePreset = (typeof BLENDER_STYLED_CAMERA_ANGLES)[number];
export const BLENDER_STYLED_RESOLUTIONS = [256, 512, 1024] as const;
export type BlenderStyledResolutionPreset = (typeof BLENDER_STYLED_RESOLUTIONS)[number];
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
 * Inert plan builder for approval-gated bounded local Blender styled assets
 * (primitive + modelling modifier + material preset + camera angle + resolution).
 * Arbitrary Blender scripts and add-ons are never accepted.
 */
export function createJinkyBlenderStyledAssetTaskPlan(params: {
  projectId: string;
  primitive: BlenderStyledPrimitivePreset;
  mode: BlenderPresetMode;
  modifier: BlenderStyledModifierPreset;
  material: BlenderStyledMaterialPreset;
  cameraAngle: BlenderStyledCameraAnglePreset;
  resolution: BlenderStyledResolutionPreset;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid active Jinky project UUID is required for Blender styled assets.');
  }
  if (!BLENDER_STYLED_PRIMITIVES.includes(params.primitive)) {
    throw new Error('Choose one supported Blender primitive.');
  }
  if (!BLENDER_PRESET_MODIFIERS_CHECK(params.modifier)) {
    throw new Error('Choose one supported Blender modifier.');
  }
  if (!BLENDER_STYLED_MATERIALS.includes(params.material)) {
    throw new Error('Choose one supported Blender material preset.');
  }
  if (!BLENDER_STYLED_CAMERA_ANGLES.includes(params.cameraAngle)) {
    throw new Error('Choose one supported Blender camera angle.');
  }
  if (!BLENDER_STYLED_RESOLUTIONS.includes(params.resolution)) {
    throw new Error('Choose one supported Blender render resolution (256, 512 or 1024).');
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
    summary: `Generate bounded Blender styled asset (${params.primitive}, ${params.modifier}, ${params.material}, ${params.cameraAngle}, ${params.resolution}px).`,
    nodes: [{
      id: 'blender-styled-asset',
      capabilityId: 'blender' as const,
      operation: 'create-styled-asset' as const,
      purpose: `Run the bounded local Blender styled asset workflow and link exact output asset versions.`,
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: [...outputFormats],
      inputs: {
        projectId,
        primitive: params.primitive,
        mode: params.mode,
        modifier: params.modifier,
        material: params.material,
        cameraAngle: params.cameraAngle,
        resolution: params.resolution,
      },
    }],
  };
}

function BLENDER_PRESET_MODIFIERS_CHECK(value: unknown): value is BlenderStyledModifierPreset {
  return BLENDER_STYLED_MODIFIERS.includes(value as BlenderStyledModifierPreset);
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

/**
 * Inert plan builder for approval-gated AudioDeck scene creation (audio-deck:add-scene).
 * Never modifies scripts, speakers, media or generation jobs.
 */
export function createJinkyAudioDeckAddSceneTaskPlan(params: {
  projectId: string;
  title: string;
  notes?: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  if (!title || title.length > 160) {
    throw new Error('Scene title must contain 1–160 characters.');
  }
  const notes = typeof params.notes === 'string' ? params.notes.trim() : '';
  if (notes.length > 1000) {
    throw new Error('Scene notes must be 1,000 characters or fewer.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Add scene "${title}" to AudioDeck project.`,
    nodes: [{
      id: 'audiodeck-add-scene',
      capabilityId: 'audio-deck' as const,
      operation: 'add-scene' as const,
      purpose: 'Append one scene to the specified AudioDeck project without changing scripts, speakers or media.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['scene' as const],
      inputs: {
        projectId,
        title,
        ...(notes ? { notes } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated AudioDeck draft script-row creation
 * (audio-deck:add-script-row). Text is capped at 6,000 chars to satisfy the task
 * orchestrator's per-field safety limit; never starts synthesis.
 */
export function createJinkyAudioDeckAddScriptRowTaskPlan(params: {
  projectId: string;
  sceneId: string;
  text: string;
  speakerId?: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const sceneId = typeof params.sceneId === 'string' ? params.sceneId.trim() : '';
  if (!UUID_PATTERN.test(sceneId)) {
    throw new Error('A valid AudioDeck scene ID is required.');
  }
  const text = typeof params.text === 'string' ? params.text : '';
  if (!text.trim() || text.length > 6000) {
    throw new Error('Script text must contain 1–6,000 characters for a Jinky task plan.');
  }
  const speakerId = typeof params.speakerId === 'string' ? params.speakerId.trim() : '';
  if (speakerId && !UUID_PATTERN.test(speakerId)) {
    throw new Error('A valid AudioDeck speaker ID is required when selecting a speaker.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Add one draft script row to an AudioDeck scene.',
    nodes: [{
      id: 'audiodeck-add-script-row',
      capabilityId: 'audio-deck' as const,
      operation: 'add-script-row' as const,
      purpose: 'Append one draft script row to the specified AudioDeck scene without starting speech synthesis.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['script-row' as const],
      inputs: {
        projectId,
        sceneId,
        text,
        ...(speakerId ? { speakerId } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated metadata-only AudioDeck speaker creation
 * (audio-deck:add-speaker). Voice selection, reference samples and synthesis remain separate.
 */
export function createJinkyAudioDeckAddSpeakerTaskPlan(params: {
  projectId: string;
  name: string;
  language?: string;
  accent?: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const name = typeof params.name === 'string' ? params.name.trim() : '';
  if (!name || name.length > 120) {
    throw new Error('Speaker name must contain 1–120 characters.');
  }
  const language = params.language === undefined ? '' : (typeof params.language === 'string' ? params.language.trim() : '');
  if (params.language !== undefined && (!language || language.length > 80)) {
    throw new Error('Speaker language must contain 1–80 characters when supplied.');
  }
  const accent = params.accent === undefined ? '' : (typeof params.accent === 'string' ? params.accent.trim() : '');
  if (params.accent !== undefined && (!accent || accent.length > 160)) {
    throw new Error('Speaker accent/voice notes must contain 1–160 characters when supplied.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Create metadata-only AudioDeck speaker "${name}".`,
    nodes: [{
      id: 'audiodeck-add-speaker',
      capabilityId: 'audio-deck' as const,
      operation: 'add-speaker' as const,
      purpose: 'Create one metadata-only speaker profile without voice samples, engine selection or synthesis.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['speaker' as const],
      inputs: {
        projectId,
        name,
        ...(language ? { language } : {}),
        ...(accent ? { accent } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated AudioDeck script-row readiness
 * (audio-deck:mark-script-row-ready). Never starts synthesis.
 */
export function createJinkyAudioDeckMarkScriptRowReadyTaskPlan(params: {
  projectId: string;
  rowId: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const rowId = typeof params.rowId === 'string' ? params.rowId.trim() : '';
  if (!UUID_PATTERN.test(rowId)) {
    throw new Error('A valid AudioDeck script-row ID is required.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Mark one AudioDeck script row as Ready.',
    nodes: [{
      id: 'audiodeck-mark-row-ready',
      capabilityId: 'audio-deck' as const,
      operation: 'mark-script-row-ready' as const,
      purpose: 'Mark the selected non-empty AudioDeck script row Ready without starting speech synthesis.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['script-row' as const],
      inputs: {
        projectId,
        rowId,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated local Kokoro speech generation on one Ready
 * AudioDeck script row (audio-deck:generate-script-row). Model/voice rights remain Unverified.
 */
export function createJinkyAudioDeckGenerateScriptRowTaskPlan(params: {
  projectId: string;
  rowId: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const rowId = typeof params.rowId === 'string' ? params.rowId.trim() : '';
  if (!UUID_PATTERN.test(rowId)) {
    throw new Error('A valid AudioDeck script-row ID is required.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Queue local Kokoro speech generation for one Ready AudioDeck script row (rights Unverified).',
    nodes: [{
      id: 'audiodeck-generate-row',
      capabilityId: 'audio-deck' as const,
      operation: 'generate-script-row' as const,
      purpose: 'Queue one Ready AudioDeck script row for local Kokoro synthesis after fresh user approval; rights remain Unverified.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['job-status' as const],
      inputs: {
        projectId,
        rowId,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated cancellation of a queued or running local
 * AudioDeck speech job (audio-deck-control:cancel-generation).
 */
export function createJinkyAudioDeckCancelGenerationTaskPlan(params: {
  projectId: string;
  jobId: string;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!UUID_PATTERN.test(projectId)) {
    throw new Error('A valid AudioDeck project ID is required.');
  }
  const jobId = typeof params.jobId === 'string' ? params.jobId.trim() : '';
  if (!UUID_PATTERN.test(jobId)) {
    throw new Error('A valid AudioDeck generation-job ID is required.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Cancel one queued or running AudioDeck generation job.',
    nodes: [{
      id: 'audiodeck-cancel-job',
      capabilityId: 'audio-deck-control' as const,
      operation: 'cancel-generation' as const,
      purpose: 'Request cancellation of the selected local AudioDeck generation job without modifying completed checkpoints.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['job-status' as const],
      inputs: {
        projectId,
        jobId,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated cancellation of an active local MusicGen Small
 * worker process (music-studio-control:cancel-musicgen-generation).
 */
export function createJinkyMusicStudioCancelTaskPlan(params: {
  jobId: string;
}) {
  const jobId = typeof params.jobId === 'string' ? params.jobId.trim() : '';
  if (!UUID_PATTERN.test(jobId)) {
    throw new Error('A valid Music Studio job UUID is required.');
  }
  return {
    schemaVersion: 1 as const,
    summary: 'Cancel one active local MusicGen Small generation worker.',
    nodes: [{
      id: 'musicgen-cancel-job',
      capabilityId: 'music-studio-control' as const,
      operation: 'cancel-musicgen-generation' as const,
      purpose: 'Terminate the exact local MusicGen Small worker process and wait for confirmed exit.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['job-status' as const],
      inputs: {
        jobId,
      },
    }],
  };
}

export const WEBSITE_BUILDER_THEMES = ['slate', 'crimson', 'forest', 'sunset', 'midnight'] as const;
export type WebsiteBuilderTheme = (typeof WEBSITE_BUILDER_THEMES)[number];
export const WEBSITE_BUILDER_LAYOUTS = ['editorial', 'cards', 'split'] as const;
export type WebsiteBuilderLayout = (typeof WEBSITE_BUILDER_LAYOUTS)[number];

/**
 * Inert plan builder for approval-gated static website starter generation
 * (website-builder:web-app). Outputs a versioned ZIP asset in the Creative Asset Registry.
 */
export function createJinkyWebsiteBuilderTaskPlan(params: {
  title: string;
  tagline?: string;
  theme?: WebsiteBuilderTheme;
  layout?: WebsiteBuilderLayout;
  sections?: Array<{ heading: string; body: string }>;
  inputAssets?: ExactAssetVersionInput[];
}) {
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  if (!title || title.length > 160) {
    throw new Error('Website builder requires a title of 1–160 characters.');
  }
  const tagline = typeof params.tagline === 'string' ? params.tagline.trim() : '';
  if (tagline.length > 400) {
    throw new Error('Website tagline must be at most 400 characters.');
  }
  const theme = params.theme ?? 'slate';
  if (!WEBSITE_BUILDER_THEMES.includes(theme)) {
    throw new Error(`Website theme must be one of: ${WEBSITE_BUILDER_THEMES.join(', ')}.`);
  }
  const layout = params.layout ?? 'editorial';
  if (!WEBSITE_BUILDER_LAYOUTS.includes(layout)) {
    throw new Error(`Website layout must be one of: ${WEBSITE_BUILDER_LAYOUTS.join(', ')}.`);
  }
  const inputAssets = (params.inputAssets ?? []).map((ref, idx) => validateAssetRef(ref, `Website input asset #${idx + 1}`));
  return {
    schemaVersion: 1 as const,
    summary: `Build static website starter "${title}" (${theme} / ${layout}).`,
    nodes: [{
      id: 'website-build',
      capabilityId: 'website-builder' as const,
      operation: 'web-app' as const,
      purpose: 'Generate a static HTML/CSS website bundle (ZIP) with optional pinned media assets.',
      dependsOn: [] as string[],
      inputAssets,
      outputFormats: ['html' as const, 'css' as const, 'zip' as const],
      inputs: {
        title,
        ...(tagline ? { tagline } : {}),
        theme,
        layout,
        ...(params.sections && params.sections.length ? { sections: params.sections } : {}),
      },
    }],
  };
}

export const GAME_BUILDER_TEMPLATES = ['platformer', 'arena-dodger', 'brick-breaker'] as const;
export type GameBuilderTemplate = (typeof GAME_BUILDER_TEMPLATES)[number];
export const GAME_BUILDER_PALETTES = ['sky', 'crimson', 'forest', 'sunset', 'midnight'] as const;
export type GameBuilderPalette = (typeof GAME_BUILDER_PALETTES)[number];
export const GAME_BUILDER_DIFFICULTIES = ['chill', 'normal', 'hard'] as const;
export type GameBuilderDifficulty = (typeof GAME_BUILDER_DIFFICULTIES)[number];

/**
 * Inert plan builder for approval-gated offline HTML5 2D game starter generation
 * (game-builder:game). Supports platformer, arena-dodger and brick-breaker templates.
 */
export function createJinkyGameBuilderTaskPlan(params: {
  template?: GameBuilderTemplate;
  title: string;
  palette?: GameBuilderPalette;
  difficulty?: GameBuilderDifficulty;
  speedScale?: number;
  objectiveCount?: number;
  inputAssets?: ExactAssetVersionInput[];
}) {
  const title = typeof params.title === 'string' ? params.title.trim() : '';
  if (!title || title.length > 100) {
    throw new Error('Game builder requires a title of 1–100 characters.');
  }
  const template = params.template ?? 'platformer';
  if (!GAME_BUILDER_TEMPLATES.includes(template)) {
    throw new Error(`Game template must be one of: ${GAME_BUILDER_TEMPLATES.join(', ')}.`);
  }
  const palette = params.palette ?? 'midnight';
  if (!GAME_BUILDER_PALETTES.includes(palette)) {
    throw new Error(`Game palette must be one of: ${GAME_BUILDER_PALETTES.join(', ')}.`);
  }
  const difficulty = params.difficulty ?? 'normal';
  if (!GAME_BUILDER_DIFFICULTIES.includes(difficulty)) {
    throw new Error(`Game difficulty must be one of: ${GAME_BUILDER_DIFFICULTIES.join(', ')}.`);
  }
  if (params.speedScale !== undefined && (typeof params.speedScale !== 'number' || !Number.isFinite(params.speedScale) || params.speedScale < 0.5 || params.speedScale > 2.0)) {
    throw new Error('Game speedScale must be between 0.5 and 2.0.');
  }
  if (params.objectiveCount !== undefined && (typeof params.objectiveCount !== 'number' || !Number.isInteger(params.objectiveCount) || params.objectiveCount < 1 || params.objectiveCount > 50)) {
    throw new Error('Game objectiveCount must be an integer between 1 and 50.');
  }
  const inputAssets = (params.inputAssets ?? []).map((ref, idx) => validateAssetRef(ref, `Game input asset #${idx + 1}`));
  return {
    schemaVersion: 1 as const,
    summary: `Build offline HTML5 ${template} game "${title}" (${palette}, ${difficulty}).`,
    nodes: [{
      id: 'game-build',
      capabilityId: 'game-builder' as const,
      operation: 'game' as const,
      purpose: 'Generate a deterministic offline HTML5 Canvas game bundle (ZIP) with optional pinned media assets.',
      dependsOn: [] as string[],
      inputAssets,
      outputFormats: ['html' as const, 'javascript' as const, 'zip' as const],
      inputs: {
        template,
        title,
        palette,
        difficulty,
        ...(params.speedScale !== undefined ? { speedScale: params.speedScale } : {}),
        ...(params.objectiveCount !== undefined ? { objectiveCount: params.objectiveCount } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated SD WebUI Forge img2img / Hires.fix editing
 * (render-studio:image-edit). Pins exact source asset version when editing.
 */
export function createJinkyRenderStudioEditTaskPlan(params: {
  prompt: string;
  sourceAsset?: ExactAssetVersionInput;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  denoisingStrength?: number;
  enableHr?: boolean;
  hrScale?: number;
}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) {
    throw new Error('Render Studio edit requires a prompt of 1–6000 characters.');
  }
  const sourceAsset = params.sourceAsset ? validateAssetRef(params.sourceAsset, 'Source image asset') : undefined;
  const enableHr = params.enableHr ?? false;
  if (!sourceAsset && !enableHr) {
    throw new Error('Render Studio image-edit requires a pinned source image asset or enableHr: true.');
  }
  return {
    schemaVersion: 1 as const,
    summary: sourceAsset
      ? `Edit ${sourceAsset.assetId} v${sourceAsset.version} via Render Studio img2img.`
      : 'Generate a Hires.fix image via Render Studio.',
    nodes: [{
      id: 'render-studio-edit',
      capabilityId: 'render-studio' as const,
      operation: 'image-edit' as const,
      purpose: sourceAsset
        ? 'Run bounded img2img editing in local SD WebUI Forge and register a derived PNG asset.'
        : 'Run bounded Hires.fix generation in local SD WebUI Forge and register a PNG asset.',
      dependsOn: [] as string[],
      inputAssets: sourceAsset ? [sourceAsset] : ([] as ExactAssetVersionInput[]),
      outputFormats: ['png' as const, 'asset-reference' as const],
      inputs: {
        prompt,
        ...(params.negativePrompt ? { negativePrompt: params.negativePrompt.trim() } : {}),
        width: params.width ?? 768,
        height: params.height ?? 768,
        steps: params.steps ?? 12,
        cfg: params.cfg ?? 5,
        denoisingStrength: params.denoisingStrength ?? 0.55,
        enableHr,
        hrScale: params.hrScale ?? 1.5,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated GIF Story storyboard script splitting or bounded panel generation
 * (gif-story:storyboard). Defaults to generateFrames: false (script specs only).
 */
export function createJinkyGifStoryStoryboardTaskPlan(params: {
  script: string;
  generateFrames?: boolean;
  width?: number;
  height?: number;
  seed?: number;
}) {
  const script = typeof params.script === 'string' ? params.script.trim() : '';
  if (!script || script.length > 6000) {
    throw new Error('GIF Story storyboard requires a script of 1–6000 characters.');
  }
  const generateFrames = params.generateFrames ?? false;
  return {
    schemaVersion: 1 as const,
    summary: generateFrames
      ? 'Generate a bounded multi-panel GIF Story storyboard.'
      : 'Split a script into structured GIF Story storyboard panel specs (no GPU rendering).',
    nodes: [{
      id: 'gif-storyboard',
      capabilityId: 'gif-story' as const,
      operation: 'storyboard' as const,
      purpose: 'Convert a creative script into ordered storyboard panel specs via local GIF Story bridge.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['png' as const, 'asset-reference' as const],
      inputs: {
        script,
        generateFrames,
        width: params.width ?? 512,
        height: params.height ?? 512,
        seed: params.seed ?? 424242,
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated GIF Story animation/export jobs
 * (gif-story:animation). Supports gif, mp4, webm, mov, whatsapp, webp and apng.
 */
export function createJinkyGifStoryExportTaskPlan(params: {
  projectId: string;
  format?: 'gif' | 'mp4' | 'webm' | 'mov' | 'whatsapp' | 'webp' | 'apng';
  width?: number;
  height?: number;
  targetSizeMb?: number;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(projectId)) {
    throw new Error('GIF Story export requires a safe projectId (1–120 characters).');
  }
  const format = params.format ?? 'mp4';
  const outputFormat = format === 'gif' || format === 'apng' || format === 'mp4' ? format : 'mp4';
  return {
    schemaVersion: 1 as const,
    summary: `Export GIF Story project ${projectId} as ${format.toUpperCase()}.`,
    nodes: [{
      id: 'gif-story-export',
      capabilityId: 'gif-story' as const,
      operation: 'animation' as const,
      purpose: `Start and monitor a cancellable ${format.toUpperCase()} export worker for GIF Story project ${projectId}.`,
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: [outputFormat],
      inputs: {
        projectId,
        format,
        ...(params.width !== undefined ? { width: params.width } : {}),
        ...(params.height !== undefined ? { height: params.height } : {}),
        ...(params.targetSizeMb !== undefined ? { targetSizeMb: params.targetSizeMb } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated GIF Story frame interpolation
 * (gif-story:interpolate). Requires exactly one pinned exact-version video or animation asset.
 */
export function createJinkyGifStoryInterpolateTaskPlan(params: {
  inputAsset: ExactAssetVersionInput;
  multiplier?: 2 | 4;
  targetFps?: number;
  format?: 'mp4' | 'gif' | 'webp';
}) {
  const asset = params.inputAsset;
  if (!asset || typeof asset.assetId !== 'string' || !Number.isSafeInteger(asset.version) || asset.version < 1) {
    throw new Error('GIF Story interpolation requires a valid exact-version inputAsset.');
  }
  const multiplier = params.multiplier === 4 ? 4 : 2;
  const format = params.format ?? 'mp4';
  const outputFormat = format === 'gif' ? 'gif' : 'mp4';
  return {
    schemaVersion: 1 as const,
    summary: `Interpolate asset ${asset.assetId.slice(0, 8)}… v${asset.version} ${multiplier}x as ${format.toUpperCase()}.`,
    nodes: [{
      id: 'gif-story-interpolate',
      capabilityId: 'gif-story' as const,
      operation: 'interpolate' as const,
      purpose: `Run ${multiplier}x optical-flow frame interpolation (FFmpeg minterpolate) on pinned asset ${asset.assetId.slice(0, 8)}… v${asset.version}.`,
      dependsOn: [] as string[],
      inputAssets: [{ assetId: asset.assetId, version: asset.version }],
      outputFormats: [outputFormat],
      inputs: {
        multiplier,
        format,
        ...(params.targetFps !== undefined ? { targetFps: params.targetFps } : {}),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated Image Studio raster-to-SVG vectorization
 * (image-studio:vectorize). Requires exactly one pinned exact-version raster image asset.
 */
export function createJinkyImageStudioVectorizeTaskPlan(params: {
  inputAsset: ExactAssetVersionInput;
  colors?: number;
  maxSize?: number;
  minArea?: number;
  simplifyTolerance?: number;
  alphaThreshold?: number;
  mode?: 'smooth' | 'crisp';
}) {
  const asset = params.inputAsset;
  if (!asset || typeof asset.assetId !== 'string' || !Number.isSafeInteger(asset.version) || asset.version < 1) {
    throw new Error('Image Studio vectorize requires a valid exact-version inputAsset.');
  }
  const colors = params.colors ?? 8;
  const maxSize = params.maxSize ?? 256;
  const minArea = params.minArea ?? 2;
  const simplifyTolerance = params.simplifyTolerance ?? 0.75;
  const alphaThreshold = params.alphaThreshold ?? 128;
  const mode = params.mode === 'crisp' ? 'crisp' : 'smooth';
  return {
    schemaVersion: 1 as const,
    summary: `Vectorize image asset ${asset.assetId.slice(0, 8)}… v${asset.version} to ${colors}-color ${mode} SVG.`,
    nodes: [{
      id: 'image-studio-vectorize',
      capabilityId: 'image-studio' as const,
      operation: 'vectorize' as const,
      purpose: `Trace pinned raster image ${asset.assetId.slice(0, 8)}… v${asset.version} into safe static SVG paths.`,
      dependsOn: [] as string[],
      inputAssets: [{ assetId: asset.assetId, version: asset.version }],
      outputFormats: ['svg' as const],
      inputs: {
        colors,
        maxSize,
        minArea,
        simplifyTolerance,
        alphaThreshold,
        mode,
      },
    }],
  };
}

/**
 * Inert plan builder for low-resource approval-gated GIF Story export cancellation
 * (gif-story-control:cancel-export).
 */
export function createJinkyGifStoryCancelExportTaskPlan(params: { jobId: string }) {
  const jobId = typeof params.jobId === 'string' ? params.jobId.trim() : '';
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(jobId)) {
    throw new Error('GIF Story cancel-export requires a safe jobId (1–120 characters).');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Cancel GIF Story export job ${jobId}.`,
    nodes: [{
      id: 'gif-story-cancel-export',
      capabilityId: 'gif-story-control' as const,
      operation: 'cancel-export' as const,
      purpose: `Stop the local FFmpeg export worker for GIF Story job ${jobId}.`,
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['job-status' as const],
      inputs: { jobId },
    }],
  };
}

/**
 * Inert plan builder for bounded multi-object Blender scene composition
 * (blender:create-scene-preset). Supports 1–8 primitive objects with transforms,
 * modifiers, materials, lighting preset, ground plane, camera angle and resolution.
 */
export function createJinkyBlenderSceneTaskPlan(params: {
  projectId: string;
  mode?: '2d_sprite' | '3d_glb' | 'both';
  cameraAngle?: 'iso' | 'front' | 'top' | 'side';
  lightingPreset?: 'studio' | 'dramatic' | 'soft';
  resolution?: 256 | 512 | 1024;
  groundPlane?: boolean;
  objects: Array<{
    primitive: 'sphere' | 'cube' | 'cylinder' | 'cone' | 'torus' | 'plane' | 'icosphere';
    modifier?: 'none' | 'bevel' | 'subdivide' | 'wireframe';
    material?: 'cobalt_satin' | 'crimson_carbon' | 'brushed_steel' | 'amber_gold' | 'matte_slate' | 'emerald_glass';
    location?: [number, number, number];
    rotationDeg?: [number, number, number];
    scale?: [number, number, number];
  }>;
}) {
  const projectId = typeof params.projectId === 'string' ? params.projectId.trim() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    throw new Error('A valid Jinky project ID is required.');
  }
  if (!Array.isArray(params.objects) || params.objects.length < 1 || params.objects.length > 8) {
    throw new Error('Blender scene preset requires 1 to 8 objects.');
  }
  const mode = params.mode ?? 'both';
  const outputFormats = mode === 'both' ? (['glb', 'png'] as const) : mode === '2d_sprite' ? (['png'] as const) : (['glb'] as const);
  return {
    schemaVersion: 1 as const,
    summary: `Compose a ${params.objects.length}-object Blender scene (${params.lightingPreset ?? 'studio'} lighting).`,
    nodes: [{
      id: 'blender-scene',
      capabilityId: 'blender' as const,
      operation: 'create-scene-preset' as const,
      purpose: 'Render and/or export a bounded multi-object Blender scene with no arbitrary scripts.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: [...outputFormats],
      inputs: {
        projectId,
        mode,
        cameraAngle: params.cameraAngle ?? 'iso',
        lightingPreset: params.lightingPreset ?? 'studio',
        resolution: params.resolution ?? 512,
        groundPlane: params.groundPlane ?? true,
        objects: params.objects.map(obj => ({
          primitive: obj.primitive,
          modifier: obj.modifier ?? 'none',
          material: obj.material ?? 'matte_slate',
          location: obj.location ?? [0, 0, 0],
          rotationDeg: obj.rotationDeg ?? [0, 0, 0],
          scale: obj.scale ?? [1, 1, 1],
        })),
      },
    }],
  };
}

/**
 * Inert plan builder for approval-gated SD WebUI Forge checkpoint switching
 * (render-studio:set-model).
 */
export function createJinkyRenderStudioSetModelTaskPlan(params: { model: string }) {
  const model = typeof params.model === 'string' ? params.model.trim() : '';
  if (!model || model.length > 260 || /[\u0000-\u001f\u007f]/.test(model)) {
    throw new Error('Render Studio set-model requires a safe checkpoint title of 1–260 characters.');
  }
  return {
    schemaVersion: 1 as const,
    summary: `Switch Render Studio (SD WebUI Forge) checkpoint to "${model}".`,
    nodes: [{
      id: 'render-studio-set-model',
      capabilityId: 'render-studio' as const,
      operation: 'set-model' as const,
      purpose: 'Switch the active checkpoint in local SD WebUI Forge after explicit review.',
      dependsOn: [] as string[],
      inputAssets: [] as ExactAssetVersionInput[],
      outputFormats: ['status' as const],
      inputs: { model },
    }],
  };
}

/**
 * Inert plan builder for approval-gated SD WebUI Forge masked inpainting
 * (render-studio:inpaint). Pins both exact source image and PNG mask asset versions.
 */
export function createJinkyRenderStudioInpaintTaskPlan(params: {
  prompt: string;
  sourceAsset: ExactAssetVersionInput;
  maskAsset: ExactAssetVersionInput;
  negativePrompt?: string;
  width?: number;
  height?: number;
  steps?: number;
  cfg?: number;
  denoisingStrength?: number;
  maskBlur?: number;
  inpaintingFill?: 0 | 1 | 2 | 3;
  inpaintFullRes?: boolean;
}) {
  const prompt = typeof params.prompt === 'string' ? params.prompt.trim() : '';
  if (!prompt || prompt.length > 6000) {
    throw new Error('Render Studio inpaint requires a prompt of 1–6000 characters.');
  }
  const sourceAsset = validateAssetRef(params.sourceAsset, 'Source image asset');
  const maskAsset = validateAssetRef(params.maskAsset, 'PNG mask asset');
  return {
    schemaVersion: 1 as const,
    summary: `Inpaint ${sourceAsset.assetId} v${sourceAsset.version} with mask ${maskAsset.assetId} v${maskAsset.version} via Render Studio.`,
    nodes: [{
      id: 'render-studio-inpaint',
      capabilityId: 'render-studio' as const,
      operation: 'inpaint' as const,
      purpose: 'Run masked inpainting in local SD WebUI Forge and register a derived PNG asset.',
      dependsOn: [] as string[],
      inputAssets: [sourceAsset, maskAsset],
      outputFormats: ['png' as const, 'asset-reference' as const],
      inputs: {
        prompt,
        ...(params.negativePrompt ? { negativePrompt: params.negativePrompt.trim() } : {}),
        width: params.width ?? 768,
        height: params.height ?? 768,
        steps: params.steps ?? 16,
        cfg: params.cfg ?? 5.5,
        denoisingStrength: params.denoisingStrength ?? 0.65,
        maskBlur: params.maskBlur ?? 6,
        inpaintingFill: params.inpaintingFill ?? 1,
        inpaintFullRes: params.inpaintFullRes ?? true,
      },
    }],
  };
}




