import {
  BLENDER_LIGHTING_PRESETS,
  BLENDER_OUTPUT_MODES,
  BLENDER_STYLED_CAMERA_ANGLES,
  BLENDER_STYLED_MATERIALS,
  BLENDER_STYLED_MODIFIERS,
  BLENDER_STYLED_PRIMITIVES,
  BLENDER_STYLED_RESOLUTIONS,
  createBlenderScenePreset,
  type BlenderLightingPreset,
  type BlenderOutputMode,
  type BlenderSceneObjectSpec,
  type BlenderSceneOptions,
  type BlenderStyledCameraAngle,
  type BlenderStyledMaterial,
  type BlenderStyledModifier,
  type BlenderStyledPrimitive,
  type BlenderStyledResolution,
} from './jinky-blender-presets.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface JinkyBlenderSceneInputs extends BlenderSceneOptions {
  projectId: string;
}

const INPUT_KEYS = new Set(['projectId', 'mode', 'cameraAngle', 'lightingPreset', 'resolution', 'groundPlane', 'objects']);
const OBJECT_KEYS = new Set(['primitive', 'modifier', 'material', 'location', 'rotationDeg', 'scale']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

function validateVec3(value: unknown, fallback: [number, number, number], low: number, high: number, label: string): [number, number, number] {
  if (value === undefined) return fallback;
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error(`Blender scene object ${label} must be a 3-number array.`);
  }
  const out: number[] = [];
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isFinite(item) || item < low || item > high) {
      throw new Error(`Blender scene object ${label} values must be finite numbers between ${low} and ${high}.`);
    }
    out.push(item);
  }
  return [out[0], out[1], out[2]];
}

export function validateJinkyBlenderSceneInputs(value: unknown): JinkyBlenderSceneInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Blender scene preset accepts only projectId, mode, cameraAngle, lightingPreset, resolution, groundPlane and objects.');
  }
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) {
    throw new Error('A valid Jinky project ID is required.');
  }
  const mode = (value.mode ?? 'both') as BlenderOutputMode;
  if (!BLENDER_OUTPUT_MODES.includes(mode)) throw new Error('Choose one supported Blender output mode.');
  const cameraAngle = (value.cameraAngle ?? 'iso') as BlenderStyledCameraAngle;
  if (!BLENDER_STYLED_CAMERA_ANGLES.includes(cameraAngle)) throw new Error('Choose one supported Blender camera angle.');
  const lightingPreset = (value.lightingPreset ?? 'studio') as BlenderLightingPreset;
  if (!BLENDER_LIGHTING_PRESETS.includes(lightingPreset)) throw new Error('Choose one supported Blender lighting preset.');
  const resolution = (value.resolution ?? 512) as BlenderStyledResolution;
  if (typeof resolution !== 'number' || !BLENDER_STYLED_RESOLUTIONS.includes(resolution)) {
    throw new Error('Choose one supported Blender render resolution (256, 512 or 1024).');
  }
  const groundPlane = value.groundPlane === undefined ? true : value.groundPlane;
  if (typeof groundPlane !== 'boolean') throw new Error('Blender scene groundPlane must be a boolean.');
  if (!Array.isArray(value.objects) || value.objects.length < 1 || value.objects.length > 8) {
    throw new Error('Blender scene preset requires between 1 and 8 objects.');
  }

  const objects: BlenderSceneObjectSpec[] = value.objects.map((entry, idx) => {
    if (!isPlainRecord(entry) || Object.keys(entry).some(key => !OBJECT_KEYS.has(key))) {
      throw new Error(`Blender scene object ${idx + 1} contains unsupported fields.`);
    }
    if (!BLENDER_STYLED_PRIMITIVES.includes(entry.primitive as BlenderStyledPrimitive)) {
      throw new Error(`Blender scene object ${idx + 1} has an unsupported primitive.`);
    }
    const modifier = (entry.modifier ?? 'none') as BlenderStyledModifier;
    if (!BLENDER_STYLED_MODIFIERS.includes(modifier)) {
      throw new Error(`Blender scene object ${idx + 1} has an unsupported modifier.`);
    }
    const material = (entry.material ?? 'matte_slate') as BlenderStyledMaterial;
    if (!BLENDER_STYLED_MATERIALS.includes(material)) {
      throw new Error(`Blender scene object ${idx + 1} has an unsupported material.`);
    }
    return {
      primitive: entry.primitive as BlenderStyledPrimitive,
      modifier,
      material,
      location: validateVec3(entry.location, [0, 0, 0], -10, 10, 'location'),
      rotationDeg: validateVec3(entry.rotationDeg, [0, 0, 0], -360, 360, 'rotationDeg'),
      scale: validateVec3(entry.scale, [1, 1, 1], 0.05, 5, 'scale'),
    };
  });

  return {
    projectId: value.projectId,
    mode,
    cameraAngle,
    lightingPreset,
    resolution,
    groundPlane,
    objects,
  };
}

export type BlenderSceneRunner = (
  projectId: string,
  options: BlenderSceneOptions,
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
 * Generates a bounded multi-object Blender composed scene (1–8 primitives, transforms,
 * modifiers, materials, lighting preset, ground plane, camera angle, resolution).
 * Arbitrary Blender scripts and add-ons are never accepted.
 */
export function createJinkyBlenderSceneExecutor(
  runScene: BlenderSceneRunner = createBlenderScenePreset,
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateJinkyBlenderSceneInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Blender scene preset was cancelled before dispatch.');
    }
    context.onProgress(`Preparing bounded Blender scene (${inputs.objects.length} object(s), ${inputs.lightingPreset} lighting, no arbitrary scripts).`);
    const result = await runScene(
      inputs.projectId,
      {
        mode: inputs.mode,
        cameraAngle: inputs.cameraAngle,
        lightingPreset: inputs.lightingPreset,
        resolution: inputs.resolution,
        groundPlane: inputs.groundPlane,
        objects: inputs.objects,
      },
      context.signal,
    );

    const expectedNames = inputs.mode === 'both'
      ? new Set(['scene.png', 'scene.glb'])
      : inputs.mode === '2d_sprite'
        ? new Set(['scene.png'])
        : new Set(['scene.glb']);

    if (
      !result ||
      typeof result.jobId !== 'string' ||
      !UUID.test(result.jobId) ||
      !Array.isArray(result.assets) ||
      result.assets.length !== expectedNames.size ||
      new Set(result.assets.map(a => a?.name)).size !== expectedNames.size ||
      result.assets.some(asset =>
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
        (asset.licensing !== undefined && (!isPlainRecord(asset.licensing) || asset.licensing.status !== 'unverified')),
      )
    ) {
      throw new Error('Blender returned invalid or unexpected scene asset metadata.');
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
        warning: asset.licensing?.warning?.slice(0, 300) || 'Review asset and Blender add-on terms before publishing.',
      },
    }));
    context.onProgress(`Registered ${assets.length} Blender scene asset(s) in the selected Jinky project.`);
    return {
      jobId: result.jobId,
      objectCount: inputs.objects.length,
      assets,
      message: `Composed a ${inputs.objects.length}-object Blender scene (${inputs.lightingPreset} lighting, ${inputs.cameraAngle}, ${inputs.resolution}px) and linked exact asset versions. Rights remain Unverified.`,
    };
  };
}

export function registerJinkyBlenderSceneExecutor(): () => void {
  return registerJinkyTaskExecutor('blender', 'create-scene-preset', createJinkyBlenderSceneExecutor());
}
