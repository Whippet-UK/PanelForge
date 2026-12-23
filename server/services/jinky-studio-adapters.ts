export type StudioAdapterProgressStage = 'connecting' | 'reading-models' | 'complete';

export interface StudioAdapterProgress {
  stage: StudioAdapterProgressStage;
  message: string;
}

export interface ComfyUiInspection {
  available: boolean;
  baseUrl: string;
  checkedAt: string;
  checkpoints: string[];
  gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null } | null;
}

export type StudioAdapterErrorCode = 'cancelled' | 'timeout' | 'unavailable' | 'upstream-error' | 'invalid-response';

export class StudioAdapterError extends Error {
  public readonly code: StudioAdapterErrorCode;
  public readonly status?: number;

  constructor(code: StudioAdapterErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'StudioAdapterError';
    this.code = code;
    this.status = status;
  }
}

export interface ComfyUiInspectionOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  onProgress?: (progress: StudioAdapterProgress) => void;
}

export function resolveComfyUiBaseUrl(value = process.env.COMFYUI_URL || 'http://127.0.0.1:8188'): string {
  let parsed: URL;
  try { parsed = new URL(value.trim()); }
  catch { throw new StudioAdapterError('invalid-response', 'ComfyUI URL is not a valid absolute URL.'); }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password ||
      parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== '')) {
    throw new StudioAdapterError('invalid-response', 'ComfyUI URL must be an HTTP(S) origin without credentials, query, fragment or path.');
  }
  return parsed.origin;
}

function abortError(signal?: AbortSignal): StudioAdapterError {
  return signal?.aborted
    ? new StudioAdapterError('cancelled', 'ComfyUI inspection was cancelled.')
    : new StudioAdapterError('timeout', 'ComfyUI inspection timed out.');
}

function parseCheckpoints(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new StudioAdapterError('invalid-response', 'ComfyUI returned an invalid model catalogue.');
  }
  const node = (payload as Record<string, unknown>).CheckpointLoaderSimple;
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
  const input = (node as Record<string, any>).input;
  const choices = input?.required?.ckpt_name?.[0];
  if (choices === undefined) return [];
  if (!Array.isArray(choices) || choices.length > 5000 ||
      choices.some(item => typeof item !== 'string' || item.length > 512)) {
    throw new StudioAdapterError('invalid-response', 'ComfyUI returned malformed checkpoint choices.');
  }
  return [...new Set(choices as string[])].sort((a, b) => a.localeCompare(b));
}

function parseGpu(payload: unknown): ComfyUiInspection['gpu'] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new StudioAdapterError('invalid-response', 'ComfyUI returned invalid system statistics.');
  }
  const devices = (payload as Record<string, unknown>).devices;
  if (!Array.isArray(devices)) return null;
  const device = devices[0];
  if (!device || typeof device !== 'object' || Array.isArray(device)) return null;
  const data = device as Record<string, unknown>;
  const bytesToMb = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value / (1024 * 1024)) : null;
  return {
    name: typeof data.name === 'string' ? data.name.slice(0, 160) : null,
    vramTotalMb: bytesToMb(data.vram_total),
    vramFreeMb: bytesToMb(data.vram_free),
  };
}

/** Read-only ComfyUI inspection. It never queues prompts, uploads files, or mutates models. */
export async function inspectComfyUi(options: ComfyUiInspectionOptions = {}): Promise<ComfyUiInspection> {
  const baseUrl = resolveComfyUiBaseUrl(options.baseUrl);
  const timeoutMs = Math.max(250, Math.min(15000, options.timeoutMs ?? 4000));
  const fetchImpl = options.fetchImpl ?? fetch;
  const requestController = new AbortController();
  const signal = requestController.signal;
  const onCallerAbort = () => requestController.abort(options.signal?.reason);
  if (options.signal?.aborted) onCallerAbort();
  else options.signal?.addEventListener('abort', onCallerAbort, { once: true });
  // Keep a referenced timer so Node test runners and server processes reliably
  // observe the deadline even when the injected fetch has no active handles.
  const timeout = setTimeout(() => {
    requestController.abort(new DOMException('ComfyUI inspection timed out.', 'TimeoutError'));
  }, timeoutMs);
  const report = (stage: StudioAdapterProgressStage, message: string) => options.onProgress?.({ stage, message });

  try {
    if (options.signal?.aborted) throw abortError(options.signal);
    report('connecting', 'Checking ComfyUI service status.');
    const statusResponse = await fetchImpl(`${baseUrl}/system_stats`, { signal });
    if (!statusResponse.ok) {
      throw new StudioAdapterError('upstream-error', `ComfyUI status endpoint returned HTTP ${statusResponse.status}.`, statusResponse.status);
    }
    const status = await statusResponse.json();
    const gpu = parseGpu(status);

    report('reading-models', 'Reading the available checkpoint catalogue.');
    const modelResponse = await fetchImpl(`${baseUrl}/object_info/CheckpointLoaderSimple`, { signal });
    if (!modelResponse.ok) {
      throw new StudioAdapterError('upstream-error', `ComfyUI model catalogue returned HTTP ${modelResponse.status}.`, modelResponse.status);
    }
    const checkpoints = parseCheckpoints(await modelResponse.json());
    report('complete', `ComfyUI responded; found ${checkpoints.length} checkpoint option(s).`);
    return { available: true, baseUrl, checkedAt: new Date().toISOString(), checkpoints, gpu };
  } catch (error) {
    if (error instanceof StudioAdapterError) throw error;
    if (signal.aborted || (error instanceof Error && error.name === 'TimeoutError')) throw abortError(options.signal);
    if (error instanceof SyntaxError) throw new StudioAdapterError('invalid-response', 'ComfyUI returned invalid JSON.');
    if (error instanceof TypeError) throw new StudioAdapterError('unavailable', 'Unable to connect to the configured ComfyUI service.');
    throw new StudioAdapterError('upstream-error', error instanceof Error ? error.message.slice(0, 300) : 'ComfyUI inspection failed.');
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', onCallerAbort);
  }
}
