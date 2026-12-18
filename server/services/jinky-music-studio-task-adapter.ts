import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MODELS = new Set(['facebook/musicgen-small', 'facebook/musicgen-medium', 'facebook/audiogen-medium']);
const INPUT_KEYS = new Set(['prompt', 'model', 'style', 'mood', 'tempo', 'negative', 'duration', 'guidance', 'temperature']);

function validateInputs(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value as Record<string, unknown>).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Music Studio task contains unsupported inputs.');
  }
  const input = value as Record<string, unknown>;
  if (typeof input.prompt !== 'string' || !input.prompt.trim() || input.prompt.length > 3000) throw new Error('Music Studio requires a prompt of 1–3000 characters.');
  const model = input.model === undefined ? 'facebook/musicgen-small' : input.model;
  if (typeof model !== 'string' || !MODELS.has(model)) throw new Error('Choose a supported local MusicGen or AudioGen model.');
  const duration = input.duration === undefined ? 20 : input.duration;
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 1 || duration > 120) throw new Error('Music duration must be between 1 and 120 seconds.');
  const guidance = input.guidance === undefined ? 3 : input.guidance;
  if (typeof guidance !== 'number' || !Number.isFinite(guidance) || guidance < 1 || guidance > 10) throw new Error('Music guidance must be between 1 and 10.');
  const temperature = input.temperature === undefined ? 1 : input.temperature;
  if (typeof temperature !== 'number' || !Number.isFinite(temperature) || temperature < 0.1 || temperature > 2) throw new Error('Music temperature must be between 0.1 and 2.');
  for (const key of ['style', 'mood', 'tempo', 'negative']) if (input[key] !== undefined && (typeof input[key] !== 'string' || input[key].length > (key === 'negative' ? 500 : 250))) throw new Error('Music Studio ' + key + ' input is too long or invalid.');
  return {
    prompt: input.prompt.trim(), model, duration, guidance, temperature,
    style: typeof input.style === 'string' ? input.style : '',
    mood: typeof input.mood === 'string' ? input.mood : '',
    tempo: typeof input.tempo === 'string' ? input.tempo : '',
    negative: typeof input.negative === 'string' ? input.negative : '',
  };
}

export function createJinkyMusicStudioGenerateExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = new URL(baseUrl);
  if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.username || origin.password) {
    throw new Error('Music Studio task adapter must use a local loopback HTTP origin.');
  }
  return async (node, context) => {
    if (node.outputFormats.some(format => format !== 'wav' && format !== 'audio')) throw new Error('Music Studio task executor currently produces WAV audio only.');
    const input = validateInputs(node.inputs);
    context.onProgress('Starting the approved local Music Studio generation job.');
    const response = await fetchImpl(origin.origin + '/api/music-studio/jobs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'generate', ...input }),
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json() as { id?: string; state?: string; error?: string };
    if (!response.ok || typeof payload.id !== 'string') throw new Error(payload.error || 'Music Studio did not accept the generation job.');
    const jobId = payload.id;
    const cancel = () => {
      void fetchImpl(origin.origin + '/api/music-studio/jobs/' + encodeURIComponent(jobId) + '/cancel', {
        method: 'POST', signal: AbortSignal.timeout(3000),
      }).catch(() => undefined);
    };
    context.signal?.addEventListener('abort', cancel, { once: true });
    if (context.signal?.aborted) cancel();
    const started = Date.now();
    try {
      while (Date.now() - started < 10 * 60 * 1000) {
        if (context.signal?.aborted) { cancel(); throw new Error('Music Studio generation was cancelled.'); }
        const statusResponse = await fetchImpl(origin.origin + '/api/music-studio/jobs/' + encodeURIComponent(jobId), {
          cache: 'no-store', ...(context.signal ? { signal: context.signal } : {}),
        });
        const job = await statusResponse.json() as { state?: string; stage?: string; progress?: number | null; logs?: string[]; outputFiles?: Array<{ name: string; url: string }>; outputAssets?: Array<{ assetId: string; version: number; name: string; sha256: string }>; error?: string };
        if (!statusResponse.ok) throw new Error(job.error || 'Music Studio job status could not be read.');
        context.onProgress('Music Studio: ' + String(job.stage || job.state || 'working') + (typeof job.progress === 'number' ? ' (' + job.progress + '%)' : '') + '.');
        if (job.state === 'completed') {
          if (!Array.isArray(job.outputFiles) || !job.outputFiles.length || !Array.isArray(job.outputAssets) || !job.outputAssets.length) throw new Error('Music Studio completed without a validated, registered shared audio asset.');
          return { jobId, outputs: job.outputFiles, assets: Array.isArray(job.outputAssets) ? job.outputAssets : [], assetReferences: Array.isArray(job.outputAssets) ? job.outputAssets.map(asset => ({ assetId: asset.assetId, version: asset.version })) : [], logs: Array.isArray(job.logs) ? job.logs.slice(-12) : [], assetRegistration: 'Music Studio publishes generated outputs to the shared Creative Asset Registry.' };
        }
        if (job.state === 'failed') throw new Error(job.error || 'Music Studio generation failed.');
        if (job.state === 'cancelled') throw new Error('Music Studio generation was cancelled.');
        await new Promise(resolve => setTimeout(resolve, 750));
      }
      cancel();
      throw new Error('Music Studio task exceeded the ten-minute orchestration limit.');
    } finally {
      context.signal?.removeEventListener('abort', cancel);
    }
  };
}

export function registerJinkyMusicStudioTaskExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('music-studio', 'music', createJinkyMusicStudioGenerateExecutor('http://127.0.0.1:' + port, fetchImpl), node => { if (node.inputAssets.length) throw new Error('MusicGen task does not consume source asset references yet.'); validateInputs(node.inputs); if (node.outputFormats.some(format => format !== 'wav' && format !== 'audio')) throw new Error('Music Studio task executor currently produces WAV audio only.'); });
}
