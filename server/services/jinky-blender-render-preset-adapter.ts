import {
  BLENDER_OUTPUT_MODES,
  BLENDER_STYLED_CAMERA_ANGLES,
  BLENDER_STYLED_MATERIALS,
  BLENDER_STYLED_MODIFIERS,
  BLENDER_STYLED_PRIMITIVES,
  BLENDER_STYLED_RESOLUTIONS,
  createBlenderStyledAsset,
  type BlenderOutputMode,
  type BlenderStyledAssetOptions,
  type BlenderStyledCameraAngle,
  type BlenderStyledMaterial,
  type BlenderStyledModifier,
  type BlenderStyledPrimitive,
  type BlenderStyledResolution,
} from './jinky-blender-presets.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface JinkyBlenderStyledAssetInputs extends BlenderStyledAssetOptions {
  projectId: string;
}

const INPUT_KEYS = new Set([
  'projectId',
  'primitive',
  'mode',
  'modifier',
  'material',
  'cameraAngle',
  'resolution',
]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

export function validateJinkyBlenderStyledAssetInputs(value: unknown): JinkyBlenderStyledAssetInputs {
  if (
    !isPlainRecord(value) ||
    Object.keys(value).length !== INPUT_KEYS.size ||
    Object.keys(value).some(key => !INPUT_KEYS.has(key))
  ) {
    throw new Error(
      'Blender styled asset inputs must contain only projectId, primitive, mode, modifier, material, cameraAngle and resolution.',
    );
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) {
    throw new Error('A valid Jinky project ID is required.');
  }
  if (!BLENDER_STYLED_PRIMITIVES.includes(value.primitive as BlenderStyledPrimitive)) {
    throw new Error('Choose one supported Blender primitive.');
  }
  if (!BLENDER_OUTPUT_MODES.includes(value.mode as BlenderOutputMode)) {
    throw new Error('Choose one supported Blender output mode.');
  }
  if (!BLENDER_STYLED_MODIFIERS.includes(value.modifier as BlenderStyledModifier)) {
    throw new Error('Choose one supported Blender modifier.');
  }
  if (!BLENDER_STYLED_MATERIALS.includes(value.material as BlenderStyledMaterial)) {
    throw new Error('Choose one supported Blender material preset.');
  }
  if (!BLENDER_STYLED_CAMERA_ANGLES.includes(value.cameraAngle as BlenderStyledCameraAngle)) {
    throw new Error('Choose one supported Blender camera angle.');
  }
  if (
    typeof value.resolution !== 'number' ||
    !BLENDER_STYLED_RESOLUTIONS.includes(value.resolution as BlenderStyledResolution)
  ) {
    throw new Error('Choose one supported Blender render resolution (256, 512 or 1024).');
  }
  return {
    projectId: value.projectId,
    primitive: value.primitive as BlenderStyledPrimitive,
    mode: value.mode as BlenderOutputMode,
    modifier: value.modifier as BlenderStyledModifier,
    material: value.material as BlenderStyledMaterial,
    cameraAngle: value.cameraAngle as BlenderStyledCameraAngle,
    resolution: value.resolution as BlenderStyledResolution,
  };
}

export type BlenderStyledAssetRunner = (
  projectId: string,
  options: BlenderStyledAssetOptions,
  signal?: AbortSignal,
) => Promise<{
  jobId: string;
  assets: Array<{
    assetId: string;
    version: number;
    name: string;
    mediaFamily: string;
    sizeBytes: number;
    sha256: string;
    licensing?: { status: string; warning?: string };
  }>;
}>;

/**
 * Generates a bounded styled Blender asset (primitive + modifier + material + camera angle + resolution).
 * User approval is enforced by the task gateway; arbitrary Blender scripts and add-ons are rejected.
 */
export function createJinkyBlenderStyledAssetExecutor(
  runStyled: BlenderStyledAssetRunner = createBlenderStyledAsset,
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateJinkyBlenderStyledAssetInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Blender styled asset generation was cancelled before dispatch.');
    }
    context.onProgress(
      'Checking the configured local Blender executable and preparing the bounded styled asset preset (no arbitrary scripts or add-ons).',
    );
    const result = await runStyled(
      inputs.projectId,
      {
        primitive: inputs.primitive,
        mode: inputs.mode,
        modifier: inputs.modifier,
        material: inputs.material,
        cameraAngle: inputs.cameraAngle,
        resolution: inputs.resolution,
      },
      context.signal,
    );
    const stem = `${inputs.primitive}_${inputs.modifier}_${inputs.material}`;
    const expectedNames =
      inputs.mode === 'both'
        ? new Set([`${stem}.png`, `${stem}.glb`])
        : inputs.mode === '2d_sprite'
          ? new Set([`${stem}.png`])
          : new Set([`${stem}.glb`]);

    if (
      !result ||
      typeof result.jobId !== 'string' ||
      !UUID.test(result.jobId) ||
      !Array.isArray(result.assets) ||
      result.assets.length !== expectedNames.size ||
      new Set(result.assets.map(a => a?.name)).size !== expectedNames.size ||
      result.assets.some(
        asset =>
          !asset ||
          typeof asset.assetId !== 'string' ||
          !UUID.test(asset.assetId) ||
          !Number.isSafeInteger(asset.version) ||
          asset.version < 1 ||
          typeof asset.name !== 'string' ||
          !expectedNames.has(asset.name) ||
          !['image', 'other'].includes(asset.mediaFamily) ||
          !Number.isSafeInteger(asset.sizeBytes) ||
          asset.sizeBytes < 1 ||
          asset.sizeBytes > 50 * 1024 * 1024 ||
          typeof asset.sha256 !== 'string' ||
          !/^[a-f0-9]{64}$/i.test(asset.sha256) ||
          (asset.licensing !== undefined &&
            (!isPlainRecord(asset.licensing) || asset.licensing.status !== 'unverified')),
      )
    ) {
      throw new Error('Blender returned invalid or unexpected styled asset metadata.');
    }

    const assets = result.assets.map(asset => ({
      assetId: asset.assetId,
      version: asset.version,
      name: asset.name,
      mediaFamily: asset.mediaFamily,
      sizeBytes: asset.sizeBytes,
      sha256: asset.sha256,
      licensing: {
        status: 'unverified' as const,
        warning:
          asset.licensing?.warning?.slice(0, 300) ||
          'Review asset and Blender add-on terms before publishing.',
      },
    }));
    context.onProgress(
      `Registered ${assets.length} styled Blender asset(s) in the selected Jinky project. Source file paths were not returned.`,
    );
    return {
      jobId: result.jobId,
      assets,
      message:
        `The bounded local Blender styled asset (${inputs.primitive}, ${inputs.modifier}, ${inputs.material}, ${inputs.cameraAngle}, ${inputs.resolution}px) completed and its exact asset versions were linked to the selected project. Rights remain Unverified; review asset and Blender add-on terms before publishing. No arbitrary code or add-ons were run.`,
    };
  };
}

export function registerJinkyBlenderStyledAssetExecutor(): () => void {
  return registerJinkyTaskExecutor(
    'blender',
    'create-styled-asset',
    createJinkyBlenderStyledAssetExecutor(),
  );
}
