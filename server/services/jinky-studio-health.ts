import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { inspectComfyUi, type ComfyUiInspection } from './jinky-studio-adapters.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
const PROBE_TIMEOUT_MS = 4_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Studio health aggregator must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function safeFfmpegVersion(value: unknown): string | null {
  const raw = safeString(value, 160);
  if (!raw) return null;
  const match = raw.match(/ffmpeg\s+version\s+[^\s,;]+/i);
  return match ? match[0].slice(0, 80) : raw.replace(/[A-Za-z]:\\[^\s]+|\/[^\s]+/g, '').trim().slice(0, 80) || null;
}

async function fetchJsonBounded(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) {
    throw new Error('Studio health response exceeded the safe inspection limit.');
  }
  const data: unknown = JSON.parse(raw);
  return { ok: response.ok, status: response.status, data };
}

export interface SafeStudioHealthItem {
  online: boolean;
  summary: string;
  detail?: string;
}

export interface AggregatedStudiosHealth {
  checkedAt: string;
  renderStudio: SafeStudioHealthItem & { activeModel: string | null; modelCount: number; loraCount: number };
  imageStudio: SafeStudioHealthItem & { checkpointCount: number; gpuName: string | null; vramFreeMb: number | null; vramTotalMb: number | null };
  musicStudio: SafeStudioHealthItem & { modelCount: number; loadedModel: string | null };
  voiceGenerator: SafeStudioHealthItem & { barkReady: boolean; xttsReady: boolean; databaseReady: boolean; coquiTermsAccepted: boolean };
  gifStory: SafeStudioHealthItem & { comfyUiOnline: boolean; bridgeHealthy: boolean; websocketConnected: boolean };
  blender: SafeStudioHealthItem;
  streamInject: SafeStudioHealthItem & { canRenderMp4: boolean; ffmpegVersion: string | null };
  audioDeck: SafeStudioHealthItem & { projectCount: number | null; truncated: boolean; unreadableProjectFiles: number };
  assetRegistry: SafeStudioHealthItem & { assetCount: number | null };
}

export interface StudiosHealthDeps {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  inspectComfyImpl?: () => Promise<ComfyUiInspection>;
  blenderStatusImpl?: () => Promise<{ available: boolean; reason: string }>;
}

/**
 * On-demand, read-only local studio health snapshot.
 * Never fabricates readings, starts services, loads models, or exposes local file paths/provider URLs.
 */
export async function inspectAllStudiosHealth(deps: StudiosHealthDeps = {}): Promise<AggregatedStudiosHealth> {
  const parsedPort = Number(process.env.PORT || 3000);
  const defaultPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  const origin = validateLoopbackOrigin(deps.baseUrl ?? `http://127.0.0.1:${defaultPort}`);
  const fetchImpl = deps.fetchImpl ?? fetch;
  const inspectComfyImpl = deps.inspectComfyImpl ?? (() => inspectComfyUi({ timeoutMs: 2_500 }));
  const blenderStatusImpl = deps.blenderStatusImpl ?? blenderPresetStatus;

  const [renderResult, imageResult, musicResult, voiceGeneratorResult, gifResult, blenderResult, streamInjectResult, audioDeckResult, assetsResult] = await Promise.allSettled([
    fetchJsonBounded(`${origin}/api/local-sd/status`, fetchImpl),
    inspectComfyImpl(),
    fetchJsonBounded(`${origin}/api/music-studio/status`, fetchImpl),
    fetchJsonBounded(`${origin}/api/voice-generator/diagnostics`, fetchImpl, 8_000),
    fetchJsonBounded(`${origin}/api/gif-story/services/status`, fetchImpl),
    blenderStatusImpl(),
    fetchJsonBounded(`${origin}/api/stream-inject/capabilities`, fetchImpl),
    fetchJsonBounded(`${origin}/api/unified-audio-deck/projects/index`, fetchImpl),
    fetchJsonBounded(`${origin}/api/creative-assets`, fetchImpl),
  ]);

  let renderStudio: AggregatedStudiosHealth['renderStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local SD WebUI Forge service is offline.',
    activeModel: null,
    modelCount: 0,
    loraCount: 0,
  };
  if (renderResult.status === 'fulfilled' && isPlainRecord(renderResult.value.data) && renderResult.value.data.connected === true) {
    const models = Array.isArray(renderResult.value.data.models) ? renderResult.value.data.models.length : 0;
    const loras = Array.isArray(renderResult.value.data.loras) ? renderResult.value.data.loras.length : 0;
    const activeModel = safeString(renderResult.value.data.activeModel, 120);
    renderStudio = {
      online: true,
      summary: `${models} model${models === 1 ? '' : 's'} · ${loras} LoRA${loras === 1 ? '' : 's'}`,
      detail: activeModel ? `Active: ${activeModel}` : undefined,
      activeModel,
      modelCount: models,
      loraCount: loras,
    };
  }

  let imageStudio: AggregatedStudiosHealth['imageStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local ComfyUI service is offline.',
    checkpointCount: 0,
    gpuName: null,
    vramFreeMb: null,
    vramTotalMb: null,
  };
  if (imageResult.status === 'fulfilled' && imageResult.value.available) {
    const checkpointCount = imageResult.value.checkpoints.length;
    const gpuName = safeString(imageResult.value.gpu?.name, 120);
    const vramFreeMb = typeof imageResult.value.gpu?.vramFreeMb === 'number' ? Math.round(imageResult.value.gpu.vramFreeMb) : null;
    const vramTotalMb = typeof imageResult.value.gpu?.vramTotalMb === 'number' ? Math.round(imageResult.value.gpu.vramTotalMb) : null;
    imageStudio = {
      online: true,
      summary: `${checkpointCount} checkpoint${checkpointCount === 1 ? '' : 's'}`,
      detail: gpuName
        ? `${gpuName}${vramFreeMb !== null && vramTotalMb !== null ? ` · ${vramFreeMb}/${vramTotalMb} MB free` : ''}`
        : undefined,
      checkpointCount,
      gpuName,
      vramFreeMb,
      vramTotalMb,
    };
  }

  let musicStudio: AggregatedStudiosHealth['musicStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local ACE-Step service is offline.',
    modelCount: 0,
    loadedModel: null,
  };
  if (musicResult.status === 'fulfilled' && isPlainRecord(musicResult.value.data) && musicResult.value.data.connected === true) {
    const health = isPlainRecord(musicResult.value.data.health) ? musicResult.value.data.health : null;
    const inv = isPlainRecord(musicResult.value.data.inventory) ? musicResult.value.data.inventory : null;
    const modelCount = inv && Array.isArray(inv.models) ? inv.models.length : 0;
    const loadedModel = health ? safeString(health.loadedModel, 120) : null;
    musicStudio = {
      online: true,
      summary: `${modelCount} model${modelCount === 1 ? '' : 's'}`,
      detail: loadedModel ? `Loaded: ${loadedModel}` : undefined,
      modelCount,
      loadedModel,
    };
  }

  let voiceGenerator: AggregatedStudiosHealth['voiceGenerator'] = {
    online: false,
    summary: 'No local voice engine ready',
    detail: 'Voice Generator diagnostics are unavailable.',
    barkReady: false,
    xttsReady: false,
    databaseReady: false,
    coquiTermsAccepted: false,
  };
  if (voiceGeneratorResult.status === 'fulfilled' && isPlainRecord(voiceGeneratorResult.value.data)) {
    const data = voiceGeneratorResult.value.data;
    const engines = isPlainRecord(data.engines) ? data.engines : {};
    const bark = isPlainRecord(engines.bark) ? engines.bark : {};
    const xtts = isPlainRecord(engines.xtts_v2) ? engines.xtts_v2 : {};
    const barkReady = bark.ready === true;
    const xttsReady = xtts.ready === true;
    const databaseReady = data.databaseReady === true;
    const coquiTermsAccepted = data.coquiTermsAccepted === true;
    voiceGenerator = {
      online: barkReady || xttsReady,
      summary: (barkReady ? 'Bark ready' : 'Bark unavailable') + ' · ' + (xttsReady ? 'XTTS v2 ready' : 'XTTS v2 unavailable'),
      detail: 'Voice DB ' + (databaseReady ? 'ready' : 'unavailable') + ' · Coqui terms ' + (coquiTermsAccepted ? 'acknowledged' : 'not acknowledged'),
      barkReady,
      xttsReady,
      databaseReady,
      coquiTermsAccepted,
    };
  }

  let gifStory: AggregatedStudiosHealth['gifStory'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'GIF Maker services are offline.',
    comfyUiOnline: false,
    bridgeHealthy: false,
    websocketConnected: false,
  };
  if (
    gifResult.status === 'fulfilled'
    && isPlainRecord(gifResult.value.data)
    && gifResult.value.data.ok === true
    && typeof gifResult.value.data.comfyui_online === 'boolean'
    && typeof gifResult.value.data.bridge_ok === 'boolean'
    && typeof gifResult.value.data.comfyui_ws === 'boolean'
  ) {
    const comfyUiOnline = gifResult.value.data.comfyui_online;
    const bridgeHealthy = gifResult.value.data.bridge_ok;
    const websocketConnected = gifResult.value.data.comfyui_ws;
    gifStory = {
      online: comfyUiOnline && bridgeHealthy,
      summary: comfyUiOnline && bridgeHealthy ? 'Connected' : 'Partial / Offline',
      detail: `Bridge ${bridgeHealthy ? 'ok' : 'down'} · ComfyUI ${comfyUiOnline ? 'ok' : 'down'} · WS ${websocketConnected ? 'ok' : 'down'}`,
      comfyUiOnline,
      bridgeHealthy,
      websocketConnected,
    };
  }

  let blender: AggregatedStudiosHealth['blender'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Unable to check configured Blender executable.',
  };
  if (blenderResult.status === 'fulfilled') {
    const available = Boolean(blenderResult.value.available);
    blender = {
      online: available,
      summary: available ? 'Executable found' : 'Not configured',
      detail: safeString(blenderResult.value.reason, 180) ?? undefined,
    };
  }

  let streamInject: AggregatedStudiosHealth['streamInject'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'StreamInject FFmpeg capabilities are unavailable.',
    canRenderMp4: false,
    ffmpegVersion: null,
  };
  if (streamInjectResult.status === 'fulfilled' && streamInjectResult.value.ok && isPlainRecord(streamInjectResult.value.data) && typeof streamInjectResult.value.data.ffmpegAvailable === 'boolean') {
    const enc = isPlainRecord(streamInjectResult.value.data.encoders) ? streamInjectResult.value.data.encoders : {};
    const hasX264 = Boolean(enc.libx264);
    const hasMpeg4 = Boolean(enc.mpeg4);
    const canRenderMp4 = streamInjectResult.value.data.ffmpegAvailable && (hasX264 || hasMpeg4);
    const ffmpegVersion = safeFfmpegVersion(streamInjectResult.value.data.ffmpegVersion);
    streamInject = {
      online: canRenderMp4,
      summary: canRenderMp4 ? `Ready (${hasX264 ? 'libx264' : 'mpeg4'})` : 'No MP4 encoder',
      detail: ffmpegVersion ?? (streamInjectResult.value.data.ffmpegAvailable ? 'FFmpeg detected without MP4 encoder' : 'FFmpeg not detected'),
      canRenderMp4,
      ffmpegVersion,
    };
  }

  let audioDeck: AggregatedStudiosHealth['audioDeck'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'AudioDeck project index is unavailable.',
    projectCount: null,
    truncated: false,
    unreadableProjectFiles: 0,
  };
  if (audioDeckResult.status === 'fulfilled' && audioDeckResult.value.ok && isPlainRecord(audioDeckResult.value.data) && Array.isArray(audioDeckResult.value.data.projects)) {
    const count = audioDeckResult.value.data.projects.length;
    const truncated = Boolean(audioDeckResult.value.data.truncated);
    const unreadable = typeof audioDeckResult.value.data.unreadableProjectFiles === 'number' && Number.isFinite(audioDeckResult.value.data.unreadableProjectFiles)
      ? Math.max(0, Math.round(audioDeckResult.value.data.unreadableProjectFiles))
      : 0;
    audioDeck = {
      online: true,
      summary: `${count}${truncated ? '+' : ''} project${count === 1 && !truncated ? '' : 's'}`,
      detail: unreadable > 0
        ? `${unreadable} unreadable project file${unreadable === 1 ? '' : 's'}`
        : 'Local project index online (read-only)',
      projectCount: count,
      truncated,
      unreadableProjectFiles: unreadable,
    };
  }

  let assetRegistry: AggregatedStudiosHealth['assetRegistry'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Shared asset registry is unavailable.',
    assetCount: null,
  };
  if (assetsResult.status === 'fulfilled' && assetsResult.value.ok && isPlainRecord(assetsResult.value.data) && Array.isArray(assetsResult.value.data.assets)) {
    const count = assetsResult.value.data.assets.length;
    assetRegistry = {
      online: true,
      summary: `${count} asset${count === 1 ? '' : 's'}`,
      detail: 'Exact-version shared registry online',
      assetCount: count,
    };
  }

  return {
    checkedAt: new Date().toISOString(),
    renderStudio,
    imageStudio,
    musicStudio,
    voiceGenerator,
    gifStory,
    blender,
    streamInject,
    audioDeck,
    assetRegistry,
  };
}
