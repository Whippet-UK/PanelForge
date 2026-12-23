import { createBlenderPreset } from './jinky-blender-presets.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface JinkyBlenderPrimitivePresetInputs { projectId: string; primitive: 'sphere' | 'cube' | 'cylinder' | 'cone' | 'torus'; mode: '2d_sprite' | '3d_glb' | 'both'; }
const INPUT_KEYS = new Set(['projectId', 'primitive', 'mode']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateJinkyBlenderPrimitivePresetInputs(value: unknown): JinkyBlenderPrimitivePresetInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size ||
      Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('Blender preset inputs must contain only projectId, primitive and mode.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid Jinky project ID is required.');
  if (!['sphere', 'cube', 'cylinder', 'cone', 'torus'].includes(String(value.primitive))) throw new Error('Choose one supported Blender primitive.');
  if (value.mode !== '2d_sprite' && value.mode !== '3d_glb' && value.mode !== 'both') throw new Error('Choose one supported Blender primitive preset mode.');
  return { projectId: value.projectId, primitive: value.primitive as JinkyBlenderPrimitivePresetInputs['primitive'], mode: value.mode };
}
export type BlenderPresetRunner = (projectId: string, mode: unknown, signal?: AbortSignal, primitive?: unknown) => Promise<{
  jobId: string;
  assets: Array<{
    assetId: string; version: number; name: string; mediaFamily: string; sizeBytes: number; sha256: string;
    licensing?: { status: string; warning?: string };
  }>;
}>;
/** Generate only the fixed primitive preset; user approval is enforced by the task gateway. */
export function createJinkyBlenderPrimitivePresetExecutor(runPreset: BlenderPresetRunner = createBlenderPreset): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateJinkyBlenderPrimitivePresetInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Blender primitive preset was cancelled before dispatch.');
    context.onProgress('Checking the configured local Blender executable and preparing the fixed primitive preset. No arbitrary Blender script or add-on is accepted.');
    const result = await runPreset(inputs.projectId, inputs.mode, context.signal, inputs.primitive);
    if (!result || typeof result.jobId !== 'string' || !UUID.test(result.jobId) ||
        !Array.isArray(result.assets) || result.assets.length !== (inputs.mode === 'both' ? 2 : 1) ||
        result.assets.some(asset => !asset || typeof asset.assetId !== 'string' || !UUID.test(asset.assetId) ||
          !Number.isSafeInteger(asset.version) || asset.version < 1 ||
          typeof asset.name !== 'string' || ![`${inputs.primitive}.png`, `${inputs.primitive}.glb`].includes(asset.name) ||
          !['image', 'other'].includes(asset.mediaFamily) ||
          !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 1 || asset.sizeBytes > 50 * 1024 * 1024 ||
          typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(asset.sha256) ||
          (asset.licensing !== undefined && (!isPlainRecord(asset.licensing) || asset.licensing.status !== 'unverified')))) {
      throw new Error('Blender returned invalid or unexpected primitive preset asset metadata.');
    }
    const assets = result.assets.map(asset => ({
      assetId: asset.assetId, version: asset.version, name: asset.name, mediaFamily: asset.mediaFamily,
      sizeBytes: asset.sizeBytes, sha256: asset.sha256,
      licensing: { status: 'unverified' as const, warning: asset.licensing?.warning?.slice(0, 300) || 'Review asset and Blender add-on terms before publishing.' },
    }));
    context.onProgress(`Registered ${assets.length} fixed Blender primitive asset(s) in the selected Jinky project. Source file paths were not returned.`);
    return {
      jobId: result.jobId,
      assets,
      message: 'The fixed local Blender primitive preset completed and its exact asset versions were linked to the selected project. Rights remain Unverified; review asset and Blender add-on terms before publishing. No arbitrary code or add-ons were run.',
    };
  };
}
export function registerJinkyBlenderPrimitivePresetExecutor(): () => void {
  return registerJinkyTaskExecutor('blender', 'create-primitive-preset', createJinkyBlenderPrimitivePresetExecutor());
}
