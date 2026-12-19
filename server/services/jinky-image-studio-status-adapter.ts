import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
import { inspectComfyUi, StudioAdapterError, type ComfyUiInspection } from './jinky-studio-adapters.ts';

const MAX_CHECKPOINTS = 200;
const MAX_TIMEOUT_MS = 7_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

export function validateJinkyImageStudioStatusInputs(value: unknown): Record<string, never> {
  if (!isPlainRecord(value) || Object.keys(value).length !== 0) {
    throw new Error('Image Studio status inspection does not accept inputs.');
  }
  return {};
}

export interface JinkyImageStudioStatusExecutorOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  inspectImpl?: (options: {
    baseUrl?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  }) => Promise<ComfyUiInspection>;
}

/**
 * Read-only local ComfyUI Image Studio health, GPU VRAM, and checkpoint inventory.
 * Deliberately discards provider URLs (baseUrl), local model paths, and diagnostics.
 */
export function createJinkyImageStudioStatusExecutor(
  options: JinkyImageStudioStatusExecutorOptions = {},
): JinkyTaskNodeExecutor {
  const inspectImpl = options.inspectImpl ?? inspectComfyUi;
  const timeoutMs = Math.max(250, Math.min(MAX_TIMEOUT_MS, options.timeoutMs ?? 4_000));
  return async (node, context) => {
    validateJinkyImageStudioStatusInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Image Studio status inspection was cancelled before dispatch.');
    }
    context.onProgress('Checking local ComfyUI Image Studio health and checkpoint inventory. No workflows are queued or models loaded.');
    try {
      const inspection = await inspectImpl({
        baseUrl: options.baseUrl,
        signal: context.signal,
        timeoutMs,
        fetchImpl: options.fetchImpl,
      });
      const checkpoints = [...new Set(
        inspection.checkpoints
          .map((item) => safeString(item, 160))
          .filter((item): item is string => Boolean(item)),
      )].slice(0, MAX_CHECKPOINTS);
      const gpu = inspection.gpu
        ? {
            name: safeString(inspection.gpu.name, 160),
            vramTotalMb: typeof inspection.gpu.vramTotalMb === 'number' && Number.isFinite(inspection.gpu.vramTotalMb) && inspection.gpu.vramTotalMb >= 0
              ? Math.round(inspection.gpu.vramTotalMb)
              : null,
            vramFreeMb: typeof inspection.gpu.vramFreeMb === 'number' && Number.isFinite(inspection.gpu.vramFreeMb) && inspection.gpu.vramFreeMb >= 0
              ? Math.round(inspection.gpu.vramFreeMb)
              : null,
          }
        : null;
      context.onProgress(`ComfyUI responded; inspected ${checkpoints.length} checkpoint(s). No workflow was queued.`);
      return {
        status: {
          available: Boolean(inspection.available),
          checkedAt: inspection.checkedAt,
          checkpoints,
          checkpointCount: inspection.checkpoints.length,
          checkpointsTruncated: inspection.checkpoints.length > checkpoints.length,
          gpu,
        },
        message: 'Read-only Image Studio (ComfyUI) status. This inspection did not queue prompts, upload files, switch models, expose provider URLs, or transfer data. A checkpoint being present does not establish licence, commercial-use or redistribution rights.',
      };
    } catch (error) {
      if (error instanceof StudioAdapterError && error.code === 'cancelled') {
        throw new Error('Image Studio status inspection was cancelled.');
      }
      if (error instanceof StudioAdapterError && (error.code === 'unavailable' || error.code === 'timeout' || error.code === 'upstream-error')) {
        context.onProgress('ComfyUI Image Studio is currently offline or unreachable.');
        return {
          status: {
            available: false,
            checkedAt: new Date().toISOString(),
            error: error.code === 'timeout'
              ? 'Local ComfyUI Image Studio timed out.'
              : error.code === 'upstream-error'
                ? 'Local ComfyUI Image Studio returned an error status.'
                : 'Local ComfyUI Image Studio service is unavailable.',
          },
          message: 'Image Studio (ComfyUI) is not currently connected. No workflow was queued and no model was changed.',
        };
      }
      throw error;
    }
  };
}

export function registerJinkyImageStudioStatusExecutor(
  options: JinkyImageStudioStatusExecutorOptions = {},
): () => void {
  return registerJinkyTaskExecutor(
    'image-studio-read',
    'inspect-status',
    createJinkyImageStudioStatusExecutor(options),
  );
}
