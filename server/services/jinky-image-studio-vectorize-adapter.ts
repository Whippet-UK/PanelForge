import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
import { vectorizeImageToSvg, type SvgVectorizeMode } from './svg-vectorizer.ts';

export interface ImageStudioVectorizeInputs {
  colors: number;
  maxSize: number;
  minArea: number;
  simplifyTolerance: number;
  alphaThreshold: number;
  mode: SvgVectorizeMode;
}

const INPUT_KEYS = new Set(['colors', 'maxSize', 'minArea', 'simplifyTolerance', 'alphaThreshold', 'mode']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

function resolveDefaultOutputDir(): string {
  const configured = (process.env.PANELFORGE_VECTORIZE_DIR || '').trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'data', 'vectorized-svgs');
}

export function validateImageStudioVectorizeInputs(value: unknown): ImageStudioVectorizeInputs {
  if (value === undefined) {
    return {
      colors: 8,
      maxSize: 256,
      minArea: 2,
      simplifyTolerance: 0.75,
      alphaThreshold: 128,
      mode: 'smooth',
    };
  }
  if (!isPlainRecord(value) || Object.keys(value).some((key) => !INPUT_KEYS.has(key))) {
    throw new Error('Image Studio vectorize accepts only colors, maxSize, minArea, simplifyTolerance, alphaThreshold and mode.');
  }
  const colors = value.colors === undefined ? 8 : Number(value.colors);
  if (!Number.isInteger(colors) || colors < 2 || colors > 16) {
    throw new Error('Vectorize colors must be an integer between 2 and 16.');
  }
  const maxSize = value.maxSize === undefined ? 256 : Number(value.maxSize);
  if (!Number.isInteger(maxSize) || maxSize < 32 || maxSize > 512) {
    throw new Error('Vectorize maxSize must be an integer between 32 and 512.');
  }
  const minArea = value.minArea === undefined ? 2 : Number(value.minArea);
  if (!Number.isInteger(minArea) || minArea < 1 || minArea > 64) {
    throw new Error('Vectorize minArea must be an integer between 1 and 64.');
  }
  const simplifyTolerance = value.simplifyTolerance === undefined ? 0.75 : Number(value.simplifyTolerance);
  if (!Number.isFinite(simplifyTolerance) || simplifyTolerance < 0 || simplifyTolerance > 4) {
    throw new Error('Vectorize simplifyTolerance must be a number between 0 and 4.');
  }
  const alphaThreshold = value.alphaThreshold === undefined ? 128 : Number(value.alphaThreshold);
  if (!Number.isInteger(alphaThreshold) || alphaThreshold < 1 || alphaThreshold > 254) {
    throw new Error('Vectorize alphaThreshold must be an integer between 1 and 254.');
  }
  const rawMode = value.mode === undefined ? 'smooth' : String(value.mode).trim().toLowerCase();
  if (rawMode !== 'smooth' && rawMode !== 'crisp') {
    throw new Error('Vectorize mode must be smooth or crisp.');
  }
  return {
    colors,
    maxSize,
    minArea,
    simplifyTolerance,
    alphaThreshold,
    mode: rawMode,
  };
}

export interface ImageStudioVectorizeExecutorOptions {
  outputDir?: string;
}

/**
 * Approval-gated Image Studio SVG vectorization executor (`image-studio:vectorize`).
 * Requires exactly one pinned exact-version raster `image` Shared Creative Asset,
 * vectorizes it into safe static SVG paths preserving parent lineage and inherited
 * licence warnings, and strips all local filesystem paths from returned outputs.
 */
export function createJinkyImageStudioVectorizeExecutor(
  options: ImageStudioVectorizeExecutorOptions = {},
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateImageStudioVectorizeInputs(node.inputs);
    if (context.signal?.aborted) {
      const err = new Error('SVG vectorization was cancelled before dispatch.');
      err.name = 'AbortError';
      throw err;
    }

    if (!Array.isArray(node.inputAssets) || node.inputAssets.length !== 1) {
      throw new Error('Image Studio vectorize requires exactly one pinned raster image input asset.');
    }
    const ref = node.inputAssets[0];
    if (!ref || typeof ref.assetId !== 'string' || !Number.isSafeInteger(ref.version) || ref.version < 1) {
      throw new Error('Image Studio vectorize requires a valid exact-version input asset reference.');
    }

    context.onProgress(`Verifying pinned source asset ${ref.assetId.slice(0, 8)}…@v${ref.version}.`);
    const resolved = await resolveCreativeAssetFile(ref.assetId, ref.version);
    if (resolved.record.mediaFamily !== 'image') {
      throw new Error(`Image Studio vectorize requires an image asset (got ${resolved.record.mediaFamily}).`);
    }
    if (resolved.record.mimeType === 'image/svg+xml' || resolved.filePath.toLowerCase().endsWith('.svg')) {
      throw new Error('Source asset is already SVG; select a raster PNG, JPEG, or WebP image.');
    }

    const inputBytes = await fs.promises.readFile(resolved.filePath);
    if (context.signal?.aborted) {
      const err = new Error('SVG vectorization was cancelled before tracing.');
      err.name = 'AbortError';
      throw err;
    }

    context.onProgress(`Tracing ${resolved.record.name} to SVG (${inputs.colors} colors, ${inputs.mode} mode, max ${inputs.maxSize}px).`);
    const result = await vectorizeImageToSvg(inputBytes, inputs);

    const outputDir = path.resolve(options.outputDir || resolveDefaultOutputDir());
    await fs.promises.mkdir(outputDir, { recursive: true });
    const outputFileName = `vector_${inputs.colors}c_${inputs.mode}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}.svg`;
    const outputPath = path.join(outputDir, outputFileName);
    await fs.promises.writeFile(outputPath, result.svg, 'utf8');

    try {
      const inheritedStatus = resolved.record.licensing?.status === 'non-commercial-only'
        ? 'non-commercial-only'
        : 'unverified';
      const inheritedWarning = resolved.record.licensing?.status === 'non-commercial-only'
        ? 'Source asset is marked non-commercial-only; vectorized SVG derivative inherits that restriction.'
        : 'Derived vectorized SVG inherits source image licence requirements; review before commercial use.';

      const registered = await registerCreativeAssetFile(outputPath, outputDir, {
        name: `${resolved.record.name.slice(0, 60)} (SVG ${result.colorCount}c)`,
        mediaFamily: 'image',
        origin: 'derived',
        parent: { assetId: resolved.record.assetId, version: resolved.record.version },
        source: {
          studio: 'image-studio',
          operation: 'vectorize',
        },
        technical: {
          width: result.width,
          height: result.height,
        },
        licensing: {
          status: inheritedStatus,
          warning: inheritedWarning,
        },
        originalFileName: outputFileName,
      });

      context.onProgress(`Registered vectorized SVG asset ${registered.assetId.slice(0, 8)}…@v${registered.version} (${result.colorCount} colors, ${result.nodeCount} nodes).`);
      return {
        assetId: registered.assetId,
        version: registered.version,
        name: registered.name,
        mediaFamily: registered.mediaFamily,
        mimeType: registered.mimeType,
        width: result.width,
        height: result.height,
        colorCount: result.colorCount,
        palette: result.palette,
        pathCount: result.pathCount,
        nodeCount: result.nodeCount,
        mode: result.mode,
        svgBytes: result.svgBytes,
        elapsedMs: result.elapsedMs,
        message: `Vectorized ${resolved.record.name} into ${result.colorCount}-color ${result.mode} SVG (${result.pathCount} paths, ${result.nodeCount} nodes, ${result.svgBytes} B) as ${registered.assetId.slice(0, 8)}…@v${registered.version}.`,
      };
    } catch (err) {
      await fs.promises.unlink(outputPath).catch(() => undefined);
      throw err;
    }
  };
}

export function registerJinkyImageStudioVectorizeExecutor(
  options: ImageStudioVectorizeExecutorOptions = {},
): () => void {
  return registerJinkyTaskExecutor(
    'image-studio',
    'vectorize',
    createJinkyImageStudioVectorizeExecutor(options),
  );
}
