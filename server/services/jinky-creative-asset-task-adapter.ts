import { resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface AssetReference {
  assetId: string;
  version: number;
}

/** Verify the exact asset emitted by a dependency without copying or modifying its bytes. */
export function createJinkyCreativeAssetVerifyExecutor(
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    if (Object.keys(node.inputs || {}).length) throw new Error('Asset verification accepts no user-supplied file path or input fields.');
    const references: AssetReference[] = [];
    for (const dependencyId of node.dependsOn) {
      const output = context.dependencyResults.get(dependencyId);
      if (!output || typeof output !== 'object') continue;
      const candidates = (output as { assetReferences?: unknown }).assetReferences;
      if (!Array.isArray(candidates)) continue;
      for (const candidate of candidates) {
        if (candidate && typeof candidate === 'object') references.push(candidate as AssetReference);
      }
    }
    if (references.length !== 1) throw new Error('Asset verification requires exactly one registered asset reference from its completed dependency.');
    const reference = references[0];
    if (!UUID_PATTERN.test(reference.assetId) || !Number.isSafeInteger(reference.version) || reference.version < 1) {
      throw new Error('The dependency returned an invalid exact creative asset reference.');
    }
    if (context.signal?.aborted) throw new Error('Creative asset verification was cancelled before it started.');
    context.onProgress('Verifying the generated asset version, managed path, file size and SHA-256.');
    const resolved = await resolveAsset(reference.assetId, reference.version);
    if (context.signal?.aborted) throw new Error('Creative asset verification was cancelled.');
    const asset = resolved.record;
    context.onProgress('Creative asset integrity verification passed.');
    return {
      verified: true,
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      asset: {
        assetId: asset.assetId,
        version: asset.version,
        name: asset.name,
        sha256: asset.sha256,
        sizeBytes: asset.sizeBytes,
        mediaFamily: asset.mediaFamily,
      },
    };
  };
}

export function registerJinkyCreativeAssetVerifyExecutor(): () => void {
  return registerJinkyTaskExecutor('creative-asset-verification', 'verify', createJinkyCreativeAssetVerifyExecutor());
}
