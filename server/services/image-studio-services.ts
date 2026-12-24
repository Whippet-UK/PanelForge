/**
 * Phase 18 Image Studio backend services:
 * - Discovers ComfyUI checkpoints, UNET/GGUF lanes, CLIP/DualCLIP, LoRAs, ControlNets, IP-Adapters,
 *   ReActor FaceSwap, Upscalers, samplers, and schedulers via /object_info.
 * - Executes modular txt2img / img2img / inpaint / vary / upscale / 4-slot reference ComfyUI workflows
 *   with pre-run VRAM purging, real WS progress + it/s + ETA tracking, and CUDA OOM auto-detection.
 * - Runs multimodal image description using the user's active local llama-server + vision --mmproj GGUF.
 */
import fs from 'node:fs/promises';
import path from 'path';
import type { Express, Request, Response } from 'express';
import { inspectComfyUi, StudioAdapterError } from './jinky-studio-adapters.ts';
import { vectorizeImageToSvg, type SvgVectorizeMode } from './svg-vectorizer.ts';
import { registerCreativeAssetBuffer } from './creative-asset-services.ts';
import {
  getImageToBlenderStatus,
  openBlenderJobInGui,
  resolveBlenderJobFilePath,
  sendImageStudioAssetToBlender,
} from './jinky-blender-image-bridge.ts';
import {
  getMesh3dEngineStatus,
  resolveMesh3dJobFilePath,
  runImageTo3dMeshJob,
  sendMesh3dJobToBlender,
  startTriposrSidecar,
  stopTriposrSidecar,
  unloadTriposrVram,
  downloadTriposrWeights,
} from './image-to-3d-mesh.ts';

type LogSource = 'service' | 'comfy' | 'graph' | 'vision';
type LogLevel = 'info' | 'warn' | 'error' | 'success';

export interface ImageStudioServicesDeps {
  appendDebugLog: (subsystem: any, severity: any, message: string, detail?: string) => unknown;
  isLocalRequest: (req: Request) => boolean;
  getJinkyVisionSummary: () => Promise<{
    ready: boolean;
    host: string;
    port: number;
    activeModel: string | null;
    mmprojPath: string | null;
    availableModels: Array<{
      fileName: string;
      path: string;
      sizeBytes: number;
      hasMmprojMatch: boolean;
    }>;
  }>;
}

interface ImageStudioLog {
  seq: number;
  t: number;
  source: LogSource;
  level: LogLevel;
  text: string;
}

const COMFY_CLIENT_ID = 'jinkymark-imagestudio';
const MAX_LOGS = 800;

const NODE_LABELS: Record<string, string> = {
  CheckpointLoaderSimple: 'Loading checkpoint',
  UNETLoader: 'Loading diffusion UNET',
  UnetLoaderGGUF: 'Loading GGUF UNET',
  CLIPLoader: 'Loading CLIP',
  CLIPLoaderGGUF: 'Loading GGUF CLIP',
  DualCLIPLoader: 'Loading Dual CLIP',
  DualCLIPLoaderGGUF: 'Loading Dual GGUF CLIP',
  VAELoader: 'Loading VAE',
  LoraLoader: 'Applying LoRA',
  LoraLoaderModelOnly: 'Applying model LoRA',
  CLIPTextEncode: 'Encoding prompt',
  FluxGuidance: 'Applying FLUX guidance',
  EmptyLatentImage: 'Preparing latent',
  EmptySD3LatentImage: 'Preparing 16-ch latent',
  LoadImage: 'Loading input image',
  LoadImageMask: 'Loading mask',
  VAEEncode: 'Encoding reference image',
  VAEEncodeForInpaint: 'Encoding inpaint latent',
  Canny: 'Extracting Canny edges',
  ControlNetLoader: 'Loading ControlNet',
  ControlNetApplyAdvanced: 'Applying ControlNet guidance',
  IPAdapterUnifiedLoader: 'Loading IP-Adapter',
  IPAdapterApply: 'Applying ImagePrompt style',
  KSampler: 'Sampling image',
  VAEDecode: 'Decoding pixels',
  UpscaleModelLoader: 'Loading upscaler model',
  ImageUpscaleWithModel: 'Upscaling image',
  ImageScaleBy: 'Scaling image',
  ReActorFaceSwap: 'Swapping face reference',
  ImageSharpen: 'Sharpening detail',
  SaveImage: 'Saving output PNG',
};

const isSafeDataImageUrl = (v: unknown): v is string =>
  typeof v === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v) && v.length <= 28 * 1024 * 1024;

export interface ParsedVisionDescription {
  description: string;
  negativeHint: string;
  suggestedPreset: 'quality' | 'speed' | 'extreme_speed';
}

export function extractVisionTextContent(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => {
      if (typeof part === 'string') return part;
      if (!part || typeof part !== 'object') return '';
      const item = part as Record<string, unknown>;
      return typeof item.text === 'string' ? item.text : '';
    }).filter(Boolean).join('\n').trim();
  }
  if (content && typeof content === 'object' && typeof (content as Record<string, unknown>).text === 'string') {
    return String((content as Record<string, unknown>).text).trim();
  }
  return '';
}

export function parseVisionDescription(rawContent: string): ParsedVisionDescription {
  const cleaned = rawContent
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|channel>thought[\s\S]*?<channel\|>/gi, '')
    .replace(/^\s*```(?:json|text|markdown)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error('The vision model returned an empty description. Check that the selected model supports vision and its matching --mmproj projector loaded, then retry.');
  }

  const jsonMatch = /\{[\s\S]*\}/.exec(cleaned);
  if (jsonMatch) {
    try {
      const value = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      const description = typeof value.prompt === 'string' ? value.prompt.trim() : '';
      if (!description) {
        throw new Error('The vision model returned structured output without a usable prompt. Try another compatible vision model or retry the image description.');
      }
      return {
        description,
        negativeHint: typeof value.negative === 'string' ? value.negative.trim() : '',
        suggestedPreset: value.suggestedPreset === 'speed' || value.suggestedPreset === 'extreme_speed'
          ? value.suggestedPreset
          : 'quality',
      };
    } catch (error) {
      if (error instanceof Error && /without a usable prompt/.test(error.message)) throw error;
      // Some vision models return prose containing JSON-like braces; preserve usable prose.
    }
  }

  return { description: cleaned, negativeHint: '', suggestedPreset: 'quality' };
}

const snap8 = (n: unknown, fallback: number): number => {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(256, Math.min(2048, Math.round(num)));
  return Math.max(256, Math.round(clamped / 8) * 8);
};

const clampNum = (n: unknown, min: number, max: number, fallback: number): number => {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
};

const resolveComfyUrl = (): string => {
  const raw = (process.env.COMFYUI_URL || 'http://127.0.0.1:8188').trim().replace(/\/$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'http://127.0.0.1:8188';
    return parsed.origin;
  } catch {
    return 'http://127.0.0.1:8188';
  }
};

export function registerImageStudioServices(app: Express, deps: ImageStudioServicesDeps): void {
  const { appendDebugLog, isLocalRequest, getJinkyVisionSummary } = deps;
  const base = '/api/image-studio';

  let logSeq = 0;
  const logs: ImageStudioLog[] = [];
  const sseClients = new Set<Response>();
  let latestPreview: { seq: number; src: string } | null = null;
  let previewSeq = 0;
  let lastPreviewAt = 0;
  let stepSamples: Array<{ step: number; t: number }> = [];
  let ws: any = null;
  let wsConnecting = false;
  let activePromptId: string | null = null;
  const graphNodeTypes = new Map<string, Record<string, string>>();

  const live = {
    comfyOnline: false,
    comfyWs: false,
    comfyUrl: resolveComfyUrl(),
    run: {
      active: false,
      cancelling: false,
      promptId: null as string | null,
      stageLabel: '',
      nodeLabel: '',
      step: 0,
      steps: 0,
      iterPerSec: null as number | null,
      secPerIter: null as number | null,
      stepEtaSec: null as number | null,
      startedAt: null as number | null,
      finishedAt: null as number | null,
      error: null as string | null,
      oomDetected: false,
      oomDetail: null as string | null,
    },
    vram: {
      gpuName: null as string | null,
      vramTotalMb: null as number | null,
      vramUsedMb: null as number | null,
      vramFreeMb: null as number | null,
      gpuTempC: null as number | null,
    },
  };

  const guard = (req: Request, res: Response): boolean => {
    if (isLocalRequest(req)) return true;
    res.status(403).json({ error: 'Image Studio controls are available only on this PC.' });
    return false;
  };

  const sendSse = (res: Response, event: string, data: unknown) => {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      sseClients.delete(res);
    }
  };

  const broadcast = (event: string, data: unknown) => {
    for (const c of sseClients) sendSse(c, event, data);
  };

  let stateTimer: NodeJS.Timeout | null = null;
  const pushState = (immediate = false) => {
    const flush = () => {
      stateTimer = null;
      broadcast('state', live);
    };
    if (immediate) {
      if (stateTimer) clearTimeout(stateTimer);
      flush();
    } else if (!stateTimer) {
      stateTimer = setTimeout(flush, 100);
    }
  };

  const pushLog = (source: LogSource, level: LogLevel, text: string) => {
    const clean = text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim();
    if (!clean) return;
    const entry: ImageStudioLog = {
      seq: ++logSeq,
      t: Date.now(),
      source,
      level,
      text: clean.slice(0, 1800),
    };
    logs.push(entry);
    if (logs.length > MAX_LOGS) logs.splice(0, logs.length - MAX_LOGS);
    broadcast('log', entry);
    if (level === 'warn' || level === 'error') {
      appendDebugLog('Image Studio', level, clean);
    }
  };

  const resetStepMetrics = () => {
    stepSamples = [];
    live.run.iterPerSec = null;
    live.run.secPerIter = null;
    live.run.stepEtaSec = null;
  };

  const recordStepProgress = (step: number, steps: number) => {
    const now = Date.now();
    if (stepSamples.length > 0 && step < stepSamples[stepSamples.length - 1].step) {
      stepSamples = [];
    }
    if (stepSamples.length === 0 || step > stepSamples[stepSamples.length - 1].step) {
      stepSamples.push({ step, t: now });
      if (stepSamples.length > 6) stepSamples.shift();
    }
    if (stepSamples.length >= 2) {
      const first = stepSamples[0];
      const last = stepSamples[stepSamples.length - 1];
      const dSteps = last.step - first.step;
      const dtSec = (last.t - first.t) / 1000;
      if (dSteps > 0 && dtSec >= 0.05) {
        const itPerSec = dSteps / dtSec;
        live.run.iterPerSec = Number(itPerSec.toFixed(3));
        live.run.secPerIter = Number((1 / itPerSec).toFixed(2));
        live.run.stepEtaSec = steps > step ? Math.max(0, Math.round((steps - step) / itPerSec)) : 0;
      }
    }
  };

  const probeVramStats = async () => {
    const comfyUrl = resolveComfyUrl();
    live.comfyUrl = comfyUrl;
    let comfyOnline = false;
    let gpuName: string | null = null;
    let vramTotalMb: number | null = null;
    let vramFreeMb: number | null = null;

    try {
      const resp = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) {
        const stats: any = await resp.json();
        comfyOnline = true;
        const dev = Array.isArray(stats?.devices) ? stats.devices[0] : null;
        if (dev) {
          gpuName = typeof dev.name === 'string' ? dev.name : null;
          if (typeof dev.vram_total === 'number') vramTotalMb = Math.round(dev.vram_total / (1024 * 1024));
          if (typeof dev.vram_free === 'number') vramFreeMb = Math.round(dev.vram_free / (1024 * 1024));
        }
      }
    } catch {
      comfyOnline = false;
    }

    let gpuTempC: number | null = null;
    const lhmUrl = process.env.LHM_URL || 'http://127.0.0.1:8085/data.json';
    try {
      const lhmResp = await fetch(lhmUrl, { signal: AbortSignal.timeout(900) });
      if (lhmResp.ok) {
        const tree: any = await lhmResp.json();
        const findTemp = (node: any, insideGpu = false): number | null => {
          if (!node || typeof node !== 'object') return null;
          const text = String(node.Text || '');
          const sid = String(node.SensorId || '').toLowerCase();
          const inGpu = insideGpu || /gpu|nvidia|rtx|geforce|radeon/i.test(text) || sid.includes('gpu');
          if (inGpu && /temperature/i.test(sid) && typeof node.Value === 'string') {
            const m = /(-?\d+(?:\.\d+)?)/.exec(node.Value);
            if (m && /core|gpu/i.test(text)) return Number(m[1]);
          }
          if (Array.isArray(node.Children)) {
            for (const ch of node.Children) {
              const hit = findTemp(ch, inGpu);
              if (hit !== null) return hit;
            }
          }
          return null;
        };
        gpuTempC = findTemp(tree);
      }
    } catch {
      gpuTempC = null;
    }

    live.comfyOnline = comfyOnline;
    live.vram = {
      gpuName,
      vramTotalMb,
      vramFreeMb,
      vramUsedMb: vramTotalMb !== null && vramFreeMb !== null ? Math.max(0, vramTotalMb - vramFreeMb) : null,
      gpuTempC,
    };
    return live.vram;
  };

  const handleComfyWsMessage = (msg: { type?: string; data?: any }) => {
    const d = msg?.data || {};
    const msgPromptId = typeof d.prompt_id === 'string' ? d.prompt_id : null;
    // Ignore progress frames belonging to unrelated GIF Story prompt IDs when both share ComfyUI
    if (activePromptId && msgPromptId && msgPromptId !== activePromptId) return;
    if (!activePromptId && !live.run.active) return;

    switch (msg.type) {
      case 'execution_start':
        live.run.step = 0;
        live.run.steps = 0;
        live.run.stageLabel = 'Running ComfyUI workflow';
        resetStepMetrics();
        pushLog('graph', 'info', `ComfyUI started prompt ${String(msgPromptId || '').slice(0, 8)}`);
        pushState(true);
        break;
      case 'executing': {
        if (d.node == null) {
          live.run.nodeLabel = '';
        } else {
          const nid = String(d.node);
          const cls = (activePromptId && graphNodeTypes.get(activePromptId)?.[nid]) || '';
          const label = NODE_LABELS[cls] || cls || `Node ${nid}`;
          live.run.nodeLabel = label;
          live.run.step = 0;
          live.run.steps = 0;
          resetStepMetrics();
          pushLog('graph', 'info', `▶ ${label}`);
        }
        pushState(true);
        break;
      }
      case 'progress': {
        const val = Number(d.value) || 0;
        const max = Number(d.max) || 0;
        live.run.step = val;
        live.run.steps = max;
        if (val > 0) recordStepProgress(val, max);
        pushState();
        break;
      }
      case 'execution_error': {
        const errMsg = String(d.exception_message || 'ComfyUI execution error').trim();
        const exceptionType = typeof d.exception_type === 'string' ? d.exception_type.trim() : '';
        const nodeId = d.node_id == null ? '' : String(d.node_id);
        const nodeType = typeof d.node_type === 'string' ? d.node_type.trim() : '';
        const nodeLabel = nodeType || (nodeId ? `node ${nodeId}` : 'unknown node');
        const isOom = /(cuda out of memory|outofmemoryerror|allocation on device|not enough memory)/i.test(errMsg);
        live.run.error = `${exceptionType ? exceptionType + ': ' : ''}${errMsg}`.slice(0, 320);
        if (isOom) {
          live.run.oomDetected = true;
          live.run.oomDetail = errMsg.slice(0, 320);
        }

        // ComfyUI's execution_error WebSocket event includes the Python traceback.
        // Surface it in the same live feed as node progress so users do not need a
        // separately visible ComfyUI console to diagnose a failed generation.
        pushLog(
          'graph',
          'error',
          `${isOom ? 'CUDA OOM: ' : ''}${nodeLabel}${nodeId ? ` (#${nodeId})` : ''}: ${exceptionType ? exceptionType + ': ' : ''}${errMsg}`,
        );
        const tracebackLines = Array.isArray(d.traceback)
          ? d.traceback.map((line: unknown) => String(line))
          : typeof d.traceback === 'string'
            ? d.traceback.split(/\r?\n/)
            : [];
        const maxTracebackLines = 120;
        tracebackLines.slice(0, maxTracebackLines).forEach((line: string) => {
          if (line.trim()) pushLog('graph', 'error', `Traceback: ${line}`);
        });
        if (tracebackLines.length > maxTracebackLines) {
          pushLog('graph', 'warn', `Traceback truncated in feed: ${tracebackLines.length - maxTracebackLines} additional lines omitted.`);
        }
        pushState(true);
        break;
      }
      case 'execution_interrupted':
        pushLog('graph', 'warn', 'ComfyUI execution interrupted.');
        pushState(true);
        break;
      default:
        break;
    }
  };

  const handleComfyBinary = (buf: Buffer) => {
    if (!live.run.active || buf.length < 12) return;
    const type = buf.readUInt32BE(0);
    let image: Buffer | null = null;
    if (type === 1) image = buf.subarray(8);
    else if (type === 4) {
      const metaLen = buf.readUInt32BE(4);
      image = buf.subarray(8 + metaLen);
    }
    if (!image || image.length < 100) return;
    const now = Date.now();
    if (now - lastPreviewAt < 140) return;
    lastPreviewAt = now;
    const mime =
      image.length > 3 && image[0] === 0x89 && image[1] === 0x50
        ? 'image/png'
        : image.length > 12 && image.toString('ascii', 0, 4) === 'RIFF'
          ? 'image/webp'
          : 'image/jpeg';
    latestPreview = { seq: ++previewSeq, src: `data:${mime};base64,${image.toString('base64')}` };
    broadcast('preview', latestPreview);
  };

  const connectComfyWs = () => {
    if (ws || wsConnecting) return;
    const WS: any = (globalThis as any).WebSocket;
    if (!WS) return;
    wsConnecting = true;
    try {
      const url = resolveComfyUrl().replace(/^http/i, 'ws') + '/ws?clientId=' + encodeURIComponent(COMFY_CLIENT_ID);
      const sock = new WS(url);
      sock.binaryType = 'arraybuffer';
      sock.onopen = () => {
        ws = sock;
        wsConnecting = false;
        live.comfyWs = true;
        pushState(true);
      };
      sock.onmessage = (ev: { data: unknown }) => {
        try {
          if (typeof ev.data === 'string') handleComfyWsMessage(JSON.parse(ev.data));
          else if (ev.data instanceof ArrayBuffer) handleComfyBinary(Buffer.from(ev.data));
        } catch {
          // ignore malformed frames
        }
      };
      const onGone = () => {
        wsConnecting = false;
        if (ws === sock || ws === null) {
          ws = null;
          live.comfyWs = false;
          pushState(true);
        }
      };
      sock.onclose = onGone;
      sock.onerror = onGone;
    } catch {
      wsConnecting = false;
    }
  };

  const monitorTimer = setInterval(async () => {
    const comfyUrl = resolveComfyUrl();
    let online = false;
    try {
      const r = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(1000) });
      online = r.ok;
    } catch {
      online = false;
    }
    if (online !== live.comfyOnline) {
      live.comfyOnline = online;
      if (!online) {
        try { ws?.close(); } catch { /* ignore */ }
        ws = null;
        live.comfyWs = false;
      }
      pushState(true);
    }
    if (online && !ws) connectComfyWs();
  }, 3500);
  monitorTimer.unref?.();

  const uploadBase64ToComfy = async (dataUrl: string, prefix: string): Promise<string> => {
    const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/i.exec(dataUrl);
    if (!match) throw new Error('Invalid base64 image data.');
    const mime = match[1].toLowerCase();
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const raw = Buffer.from(match[2], 'base64');
    const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const form = new FormData();
    form.append('image', new Blob([raw], { type: mime }), filename);
    form.append('overwrite', 'true');
    const resp = await fetch(`${resolveComfyUrl()}/upload/image`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`ComfyUI image upload failed (HTTP ${resp.status}): ${txt.slice(0, 180)}`);
    }
    const payload: any = await resp.json();
    const name = typeof payload?.name === 'string' && payload.name ? payload.name : filename;
    const subfolder = typeof payload?.subfolder === 'string' && payload.subfolder ? `${payload.subfolder}/` : '';
    return `${subfolder}${name}`;
  };

  // Query ComfyUI /object_info in parallel for catalog & workflow schema auto-fill
  const fetchObjectInfos = async (nodeNames: string[]): Promise<Record<string, any>> => {
    const comfyUrl = resolveComfyUrl();
    const results = await Promise.all(
      nodeNames.map(async (name): Promise<[string, any]> => {
        try {
          const r = await fetch(`${comfyUrl}/object_info/${encodeURIComponent(name)}`, {
            signal: AbortSignal.timeout(4000),
          });
          if (!r.ok) return [name, null];
          const j: any = await r.json();
          return [name, j?.[name] ?? null];
        } catch {
          return [name, null];
        }
      }),
    );
    return Object.fromEntries(results);
  };

  const choicesFrom = (infos: Record<string, any>, node: string, field: string): string[] => {
    const info = infos[node];
    if (!info) return [];
    const spec = info?.input?.required?.[field] ?? info?.input?.optional?.[field];
    if (!Array.isArray(spec) || !Array.isArray(spec[0])) return [];
    return spec[0].map((v: unknown) => String(v));
  };

  const uniqSorted = (...lists: string[][]): string[] => {
    const s = new Set<string>();
    for (const l of lists) for (const item of l) if (item) s.add(item);
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  };

  app.get(`${base}/adapter/inspect`, async (req, res) => {
    if (!guard(req, res)) return;
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const inspection = await inspectComfyUi({
        baseUrl: resolveComfyUrl(),
        signal: controller.signal,
        timeoutMs: 4000,
        onProgress: event => pushLog('comfy', 'info', event.message),
      });
      return res.json({ ok: true, inspection });
    } catch (error) {
      if (controller.signal.aborted) return;
      const adapterError = error instanceof StudioAdapterError ? error : null;
      const status = adapterError?.code === 'timeout' ? 504
        : adapterError?.code === 'unavailable' ? 503
          : adapterError?.code === 'upstream-error' ? (adapterError.status || 502)
            : 502;
      const message = adapterError?.message || 'ComfyUI inspection failed.';
      pushLog('comfy', 'warn', message);
      return res.status(status).json({ ok: false, error: message, code: adapterError?.code || 'upstream-error' });
    } finally {
      res.off('close', abortIfClosed);
    }
  });

  app.get(`${base}/catalog`, async (req, res) => {
    if (!guard(req, res)) return;
    const comfyUrl = resolveComfyUrl();
    const jinky = await getJinkyVisionSummary();
    let online = false;
    try {
      const r = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(1500) });
      online = r.ok;
    } catch {
      online = false;
    }

    if (!online) {
      return res.json({
        ok: true,
        online: false,
        comfyuiUrl: comfyUrl,
        checkpoints: [],
        unets: [],
        ggufUnets: [],
        weightDtypes: ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'],
        clips: [],
        ggufClips: [],
        vaes: [],
        loras: [],
        controlnets: [],
        ipadapters: [],
        clipVisions: [],
        upscalers: [],
        samplers: ['dpmpp_2m_sde', 'dpmpp_2m', 'dpmpp_sde', 'euler', 'euler_ancestral', 'uni_pc'],
        schedulers: ['karras', 'normal', 'sgm_uniform', 'simple', 'beta', 'exponential'],
        jinkyModels: jinky.availableModels,
        jinkyActiveModel: jinky.activeModel,
        jinkyReady: jinky.ready,
        jinkyMmprojPath: jinky.mmprojPath,
        capabilities: {
          unetLoader: false,
          unetGguf: false,
          dualClip: false,
          clipGguf: false,
          lora: false,
          controlnet: false,
          ipadapter: false,
          reactor: false,
          upscaler: false,
          canny: false,
          depth: false,
          sharpen: false,
          fluxGuidance: false,
        },
      });
    }

    const infos = await fetchObjectInfos([
      'CheckpointLoaderSimple',
      'UNETLoader',
      'UnetLoaderGGUF',
      'CLIPLoader',
      'CLIPLoaderGGUF',
      'DualCLIPLoader',
      'DualCLIPLoaderGGUF',
      'VAELoader',
      'LoraLoader',
      'ControlNetLoader',
      'IPAdapterModelLoader',
      'IPAdapterUnifiedLoader',
      'CLIPVisionLoader',
      'ReActorFaceSwap',
      'UpscaleModelLoader',
      'KSampler',
      'FluxGuidance',
      'Canny',
      'DepthAnythingPreprocessor',
      'MiDaS-DepthMapPreprocessor',
      'ImageSharpen',
    ]);

    const checkpoints = uniqSorted(choicesFrom(infos, 'CheckpointLoaderSimple', 'ckpt_name'));
    const unets = uniqSorted(choicesFrom(infos, 'UNETLoader', 'unet_name'));
    const ggufUnets = uniqSorted(choicesFrom(infos, 'UnetLoaderGGUF', 'unet_name'));
    const weightDtypes = choicesFrom(infos, 'UNETLoader', 'weight_dtype');
    const clips = uniqSorted(
      choicesFrom(infos, 'CLIPLoader', 'clip_name'),
      choicesFrom(infos, 'DualCLIPLoader', 'clip_name1'),
      choicesFrom(infos, 'DualCLIPLoader', 'clip_name2'),
      choicesFrom(infos, 'CLIPLoaderGGUF', 'clip_name'),
      choicesFrom(infos, 'DualCLIPLoaderGGUF', 'clip_name1'),
      choicesFrom(infos, 'DualCLIPLoaderGGUF', 'clip_name2'),
    );
    const ggufClips = uniqSorted(
      choicesFrom(infos, 'CLIPLoaderGGUF', 'clip_name'),
      choicesFrom(infos, 'DualCLIPLoaderGGUF', 'clip_name1'),
      choicesFrom(infos, 'DualCLIPLoaderGGUF', 'clip_name2'),
    );
    const vaes = uniqSorted(choicesFrom(infos, 'VAELoader', 'vae_name'));
    const loras = uniqSorted(choicesFrom(infos, 'LoraLoader', 'lora_name'));
    const controlnets = uniqSorted(choicesFrom(infos, 'ControlNetLoader', 'control_net_name'));
    const ipadapters = uniqSorted(
      choicesFrom(infos, 'IPAdapterModelLoader', 'ipadapter_file'),
      choicesFrom(infos, 'IPAdapterUnifiedLoader', 'preset'),
    );
    const clipVisions = uniqSorted(choicesFrom(infos, 'CLIPVisionLoader', 'clip_name'));
    const upscalers = uniqSorted(choicesFrom(infos, 'UpscaleModelLoader', 'model_name'));
    const samplers = choicesFrom(infos, 'KSampler', 'sampler_name');
    const schedulers = choicesFrom(infos, 'KSampler', 'scheduler');

    return res.json({
      ok: true,
      online: true,
      comfyuiUrl: comfyUrl,
      checkpoints,
      unets,
      ggufUnets,
      weightDtypes: weightDtypes.length ? weightDtypes : ['default', 'fp8_e4m3fn', 'fp8_e4m3fn_fast', 'fp8_e5m2'],
      clips,
      ggufClips,
      vaes,
      loras,
      controlnets,
      ipadapters,
      clipVisions,
      upscalers,
      samplers: samplers.length ? samplers : ['dpmpp_2m_sde', 'dpmpp_2m', 'euler', 'dpmpp_sde'],
      schedulers: schedulers.length ? schedulers : ['karras', 'normal', 'sgm_uniform', 'beta'],
      jinkyModels: jinky.availableModels,
      jinkyActiveModel: jinky.activeModel,
      jinkyReady: jinky.ready,
      jinkyMmprojPath: jinky.mmprojPath,
      capabilities: {
        unetLoader: Boolean(infos.UNETLoader),
        unetGguf: Boolean(infos.UnetLoaderGGUF),
        dualClip: Boolean(infos.DualCLIPLoader || infos.DualCLIPLoaderGGUF),
        clipGguf: Boolean(infos.CLIPLoaderGGUF || infos.DualCLIPLoaderGGUF),
        lora: Boolean(infos.LoraLoader),
        controlnet: Boolean(infos.ControlNetLoader && controlnets.length > 0),
        ipadapter: Boolean(infos.IPAdapterUnifiedLoader || infos.IPAdapterModelLoader),
        reactor: Boolean(infos.ReActorFaceSwap),
        upscaler: Boolean(infos.UpscaleModelLoader && upscalers.length > 0),
        canny: Boolean(infos.Canny),
        depth: Boolean(infos.DepthAnythingPreprocessor || infos['MiDaS-DepthMapPreprocessor']),
        sharpen: Boolean(infos.ImageSharpen),
        fluxGuidance: Boolean(infos.FluxGuidance),
      },
    });
  });

  app.get(`${base}/vram`, async (req, res) => {
    if (!guard(req, res)) return;
    const vram = await probeVramStats();
    return res.json({ ok: true, comfyOnline: live.comfyOnline, vram });
  });

  app.post(`${base}/purge`, async (req, res) => {
    if (!guard(req, res)) return;
    const comfyUrl = resolveComfyUrl();
    try {
      const r = await fetch(`${comfyUrl}/free`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unload_models: true, free_memory: true }),
        signal: AbortSignal.timeout(5000),
      });
      if (!r.ok) return res.status(r.status).json({ ok: false, error: `ComfyUI returned HTTP ${r.status}` });
      live.run.oomDetected = false;
      live.run.oomDetail = null;
      await probeVramStats();
      pushLog('service', 'success', 'VRAM Purged: unloaded ComfyUI models and freed CUDA cache.');
      pushState(true);
      return res.json({ ok: true, purged: true, vram: live.vram });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach ComfyUI /free';
      pushLog('service', 'warn', `VRAM Purge failed: ${msg}`);
      return res.status(503).json({ ok: false, error: msg });
    }
  });

  app.post(`${base}/oom/ack`, (req, res) => {
    if (!guard(req, res)) return;
    live.run.oomDetected = false;
    live.run.oomDetail = null;
    pushState(true);
    return res.json({ ok: true });
  });

  app.get(`${base}/stream`, (req, res) => {
    if (!guard(req, res)) return;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    sendSse(res, 'snapshot', { state: live, logs: logs.slice(-250), preview: latestPreview });
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
  });

  app.post(`${base}/cancel`, async (req, res) => {
    if (!guard(req, res)) return;
    const comfyUrl = resolveComfyUrl();
    live.run.cancelling = live.run.active;
    pushLog('service', 'warn', 'Cancelling active Image Studio generation...');
    pushState(true);
    try {
      await fetch(`${comfyUrl}/interrupt`, { method: 'POST', signal: AbortSignal.timeout(3000) });
      await fetch(`${comfyUrl}/queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true }),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // ignore if offline
    }
    live.run.active = false;
    live.run.cancelling = false;
    live.run.finishedAt = Date.now();
    live.run.stageLabel = 'Cancelled';
    live.run.nodeLabel = '';
    resetStepMetrics();
    activePromptId = null;
    pushState(true);
    return res.json({ ok: true });
  });

  app.post(`${base}/generate`, async (req, res) => {
    if (!guard(req, res)) return;
    if (live.run.active) {
      return res.status(409).json({ error: 'An Image Studio generation is already running. Cancel or wait for it to finish.' });
    }

    const comfyUrl = resolveComfyUrl();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const negativePrompt = typeof req.body?.negativePrompt === 'string' ? req.body.negativePrompt.trim() : '';
    if (!prompt) return res.status(400).json({ error: 'Enter a prompt before generating.' });
    if (prompt.length > 6000 || negativePrompt.length > 4000) {
      return res.status(400).json({ error: 'Prompt text exceeds safe maximum length.' });
    }

    const width = snap8(req.body?.width, 1024);
    const height = snap8(req.body?.height, 1024);
    const batchSize = Math.round(clampNum(req.body?.imageNumber ?? req.body?.batchSize, 1, 4, 1));
    const steps = Math.round(clampNum(req.body?.steps, 1, 80, 25));
    const cfg = Number(clampNum(req.body?.cfg, 1, 25, 6.5).toFixed(2));
    const denoise = Number(clampNum(req.body?.denoise, 0.05, 1, 1.0).toFixed(2));
    const sharpening = Number(clampNum(req.body?.sharpening, 0, 1.5, 0).toFixed(2));
    const fluxGuidance = Number(clampNum(req.body?.fluxGuidance, 1, 10, 3.5).toFixed(2));
    const seedInput = Number(req.body?.seed);
    const seed = Number.isFinite(seedInput) && seedInput >= 0 ? Math.floor(seedInput) : Math.floor(Math.random() * 2_000_000_000);
    const sampler = typeof req.body?.sampler === 'string' && req.body.sampler.trim() ? req.body.sampler.trim() : 'dpmpp_2m_sde';
    const scheduler = typeof req.body?.scheduler === 'string' && req.body.scheduler.trim() ? req.body.scheduler.trim() : 'karras';
    const modelLane = req.body?.modelLane === 'unet' || req.body?.modelLane === 'gguf' ? req.body.modelLane : 'checkpoint';
    const prePurgeVram = req.body?.prePurgeVram !== false;
    const varyUpscaleMode = typeof req.body?.varyUpscaleMode === 'string' ? req.body.varyUpscaleMode : 'disabled';
    const enhancementOrder = req.body?.enhancementOrder === 'before' ? 'before' : 'after';
    const inpaintMethod =
      req.body?.inpaintMethod === 'improve_detail' || req.body?.inpaintMethod === 'modify_content'
        ? req.body.inpaintMethod
        : 'default';

    const loraSlots: Array<{ name: string; weight: number }> = Array.isArray(req.body?.loraSlots)
      ? req.body.loraSlots
          .filter((s: any) => s?.enabled !== false && typeof s?.name === 'string' && s.name.trim())
          .slice(0, 4)
          .map((s: any) => ({ name: s.name.trim(), weight: clampNum(s.weight, -2, 2, 0.75) }))
      : [];

    const references: Array<{ mode: string; imageDataUrl: string; weight: number; stopAt: number }> = Array.isArray(req.body?.references)
      ? req.body.references
          .filter((r: any) => r?.enabled !== false && isSafeDataImageUrl(r?.imageDataUrl))
          .slice(0, 4)
          .map((r: any) => ({
            mode: typeof r.mode === 'string' ? r.mode : 'ImagePrompt',
            imageDataUrl: r.imageDataUrl,
            weight: clampNum(r.weight, 0.05, 1.5, 0.7),
            stopAt: clampNum(r.stopAt, 0.05, 1.0, 0.85),
          }))
      : [];

    const inpaintImage = isSafeDataImageUrl(req.body?.inpaintImageDataUrl) ? req.body.inpaintImageDataUrl : null;
    const inpaintMask = isSafeDataImageUrl(req.body?.inpaintMaskDataUrl) ? req.body.inpaintMaskDataUrl : null;

    // Check ComfyUI reachability first
    try {
      const check = await fetch(`${comfyUrl}/system_stats`, { signal: AbortSignal.timeout(2000) });
      if (!check.ok) throw new Error(`HTTP ${check.status}`);
      live.comfyOnline = true;
    } catch {
      return res.status(503).json({
        error: 'ComfyUI is offline on http://127.0.0.1:8188. Start ComfyUI from the Image Studio header bar first.',
      });
    }

    connectComfyWs();

    live.run = {
      active: true,
      cancelling: false,
      promptId: null,
      stageLabel: 'Preparing ComfyUI workflow',
      nodeLabel: '',
      step: 0,
      steps,
      iterPerSec: null,
      secPerIter: null,
      stepEtaSec: null,
      startedAt: Date.now(),
      finishedAt: null,
      error: null,
      oomDetected: false,
      oomDetail: null,
    };
    latestPreview = null;
    broadcast('preview', null);
    resetStepMetrics();
    pushState(true);

    const startedMs = Date.now();
    let vramPeakMb: number | null = null;

    try {
      if (prePurgeVram) {
        pushLog('service', 'info', 'Pre-queue VRAM Purge requested — clearing cached ComfyUI models...');
        await fetch(`${comfyUrl}/free`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unload_models: true, free_memory: true }),
          signal: AbortSignal.timeout(4000),
        }).catch(() => undefined);
      }

      const preVram = await probeVramStats();
      if (preVram.vramUsedMb !== null) vramPeakMb = preVram.vramUsedMb;

      const infos = await fetchObjectInfos([
        'CheckpointLoaderSimple',
        'UNETLoader',
        'UnetLoaderGGUF',
        'CLIPLoader',
        'CLIPLoaderGGUF',
        'DualCLIPLoader',
        'DualCLIPLoaderGGUF',
        'VAELoader',
        'LoraLoader',
        'ControlNetLoader',
        'ControlNetApplyAdvanced',
        'IPAdapterUnifiedLoader',
        'IPAdapterApply',
        'ReActorFaceSwap',
        'UpscaleModelLoader',
        'ImageUpscaleWithModel',
        'ImageScaleBy',
        'ImageSharpen',
        'Canny',
        'FluxGuidance',
        'EmptySD3LatentImage',
        'KSampler',
      ]);

      const firstChoice = (node: string, field: string): string => choicesFrom(infos, node, field)[0] || '';
      const workflow: Record<string, { class_type: string; inputs: Record<string, unknown> }> = {};
      let nextId = 1;
      const addNode = (classType: string, inputs: Record<string, unknown>): string => {
        const id = String(nextId++);
        workflow[id] = { class_type: classType, inputs };
        return id;
      };

      // 1. Model / CLIP / VAE setup
      let modelOut: [string, number];
      let clipOut: [string, number];
      let vaeOut: [string, number];
      let resolvedModelName = '';
      let isFluxFamily = false;

      if (modelLane === 'checkpoint') {
        const ckpts = choicesFrom(infos, 'CheckpointLoaderSimple', 'ckpt_name');
        const requestedCkpt = typeof req.body?.checkpoint === 'string' ? req.body.checkpoint.trim() : '';
        const ckptName = (requestedCkpt && ckpts.includes(requestedCkpt) ? requestedCkpt : ckpts[0]) || '';
        if (!ckptName) throw new Error('No checkpoints found in ComfyUI CheckpointLoaderSimple.');
        resolvedModelName = ckptName;
        isFluxFamily = /flux/i.test(ckptName);
        const ckptId = addNode('CheckpointLoaderSimple', { ckpt_name: ckptName });
        modelOut = [ckptId, 0];
        clipOut = [ckptId, 1];
        vaeOut = [ckptId, 2];
        const reqVae = typeof req.body?.vae === 'string' ? req.body.vae.trim() : '';
        if (reqVae && infos.VAELoader) {
          const vaeId = addNode('VAELoader', { vae_name: reqVae });
          vaeOut = [vaeId, 0];
        }
      } else {
        const unetChoice = typeof req.body?.unet === 'string' ? req.body.unet.trim() : '';
        const ggufList = choicesFrom(infos, 'UnetLoaderGGUF', 'unet_name');
        const stdList = choicesFrom(infos, 'UNETLoader', 'unet_name');
        const useGguf = modelLane === 'gguf';
        if (useGguf && !infos.UnetLoaderGGUF) {
          throw new Error('The GGUF UNET loader is not available in ComfyUI. Select the UNET lane or install/enable the GGUF loader.');
        }
        if (!useGguf && !infos.UNETLoader) {
          throw new Error('The standard UNET loader is not available in ComfyUI. Select the GGUF lane only if you intend to use a GGUF model.');
        }
        const laneModels = useGguf ? ggufList : stdList;
        const chosenUnet = unetChoice && laneModels.includes(unetChoice) ? unetChoice : laneModels[0] || '';
        if (!chosenUnet) {
          throw new Error(useGguf ? 'No GGUF UNET models are available in ComfyUI.' : 'No standard UNET models are available in ComfyUI.');
        }
        resolvedModelName = chosenUnet;
        if (/wan.*t2v|t2v.*wan/i.test(chosenUnet)) {
          throw new Error('This Wan Text-to-Video (T2V) model is not supported by Image Studio still-image workflows. Use a Wan video workflow in Video Studio instead.');
        }
        isFluxFamily = /flux/i.test(chosenUnet);

        if (useGguf) {
          const unetId = addNode('UnetLoaderGGUF', { unet_name: chosenUnet });
          modelOut = [unetId, 0];
        } else {
          const weightDtype = typeof req.body?.weightDtype === 'string' && req.body.weightDtype ? req.body.weightDtype : 'fp8_e4m3fn';
          const unetId = addNode('UNETLoader', { unet_name: chosenUnet, weight_dtype: weightDtype });
          modelOut = [unetId, 0];
        }

        const clip1 = typeof req.body?.clip1 === 'string' ? req.body.clip1.trim() : '';
        const clip2 = typeof req.body?.clip2 === 'string' ? req.body.clip2.trim() : '';
        const dualClipType = typeof req.body?.dualClipType === 'string' && req.body.dualClipType ? req.body.dualClipType : 'flux';
        const allDual = Boolean(clip1 && clip2 && (infos.DualCLIPLoader || infos.DualCLIPLoaderGGUF));
        if (allDual) {
          const isGgufClip = clip1.toLowerCase().endsWith('.gguf') || clip2.toLowerCase().endsWith('.gguf');
          const dualCls = isGgufClip && infos.DualCLIPLoaderGGUF ? 'DualCLIPLoaderGGUF' : 'DualCLIPLoader';
          const clipId = addNode(dualCls, { clip_name1: clip1, clip_name2: clip2, type: dualClipType });
          clipOut = [clipId, 0];
        } else {
          const fallbackClip = clip1 || clip2 || firstChoice('CLIPLoader', 'clip_name') || firstChoice('CLIPLoaderGGUF', 'clip_name');
          if (!fallbackClip) throw new Error('Select at least one CLIP encoder for UNET/GGUF generation.');
          const clipCls = fallbackClip.toLowerCase().endsWith('.gguf') && infos.CLIPLoaderGGUF ? 'CLIPLoaderGGUF' : 'CLIPLoader';
          const clipId = addNode(clipCls, { clip_name: fallbackClip, type: isFluxFamily ? 'flux' : 'stable_diffusion' });
          clipOut = [clipId, 0];
        }

        const chosenVae = (typeof req.body?.vae === 'string' && req.body.vae.trim()) || firstChoice('VAELoader', 'vae_name');
        if (!chosenVae) throw new Error('Select a VAE for UNET/GGUF generation.');
        const vaeId = addNode('VAELoader', { vae_name: chosenVae });
        vaeOut = [vaeId, 0];
      }

      // 2. LoRA stack
      for (const lora of loraSlots) {
        if (!infos.LoraLoader) break;
        const loraId = addNode('LoraLoader', {
          model: modelOut,
          clip: clipOut,
          lora_name: lora.name,
          strength_model: lora.weight,
          strength_clip: lora.weight,
        });
        modelOut = [loraId, 0];
        clipOut = [loraId, 1];
      }

      // 3. Prompt conditioning
      const posId = addNode('CLIPTextEncode', { text: prompt, clip: clipOut });
      let posCond: [string, number] = [posId, 0];
      if (isFluxFamily && infos.FluxGuidance) {
        const fgId = addNode('FluxGuidance', { conditioning: posCond, guidance: fluxGuidance });
        posCond = [fgId, 0];
      }
      const negId = addNode('CLIPTextEncode', { text: cfg <= 1.05 ? '' : negativePrompt, clip: clipOut });
      let negCond: [string, number] = [negId, 0];

      // 4. Optional image input / inpaint / vary latent preparation
      let latentOut: [string, number];
      let effectiveDenoise = denoise;
      let uploadedBaseFilename: string | null = null;
      const firstImgRef = references.find((r) => r.mode === 'ImagePrompt');

      if (inpaintImage && inpaintMask) {
        uploadedBaseFilename = await uploadBase64ToComfy(inpaintImage, 'inpaint_base');
        const maskFile = await uploadBase64ToComfy(inpaintMask, 'inpaint_mask');
        const loadBaseId = addNode('LoadImage', { image: uploadedBaseFilename });
        const loadMaskId = addNode('LoadImageMask', { image: maskFile, channel: 'alpha' });
        const growBy = inpaintMethod === 'modify_content' ? 12 : inpaintMethod === 'improve_detail' ? 4 : 6;
        const vaeInpaintId = addNode('VAEEncodeForInpaint', {
          pixels: [loadBaseId, 0],
          vae: vaeOut,
          mask: [loadMaskId, 0],
          grow_mask_by: growBy,
        });
        latentOut = [vaeInpaintId, 0];
        if (inpaintMethod === 'improve_detail' && effectiveDenoise > 0.65) {
          effectiveDenoise = 0.55;
        }
        pushLog('service', 'info', `Inpaint mask prepared (${inpaintMethod}, grow=${growBy}px, denoise=${effectiveDenoise}).`);
      } else if (inpaintImage && (varyUpscaleMode === 'vary_subtle' || varyUpscaleMode === 'vary_strong')) {
        uploadedBaseFilename = await uploadBase64ToComfy(inpaintImage, 'vary_base');
        const loadBaseId = addNode('LoadImage', { image: uploadedBaseFilename });
        const vaeEncId = addNode('VAEEncode', { pixels: [loadBaseId, 0], vae: vaeOut });
        latentOut = [vaeEncId, 0];
        effectiveDenoise = varyUpscaleMode === 'vary_subtle' ? Math.min(denoise, 0.35) : Math.min(Math.max(denoise, 0.5), 0.68);
        pushLog('service', 'info', `Vary pass active (${varyUpscaleMode}, denoise=${effectiveDenoise}).`);
      } else if (isFluxFamily && infos.EmptySD3LatentImage) {
        const emptyId = addNode('EmptySD3LatentImage', { width, height, batch_size: batchSize });
        latentOut = [emptyId, 0];
        if (effectiveDenoise < 0.99) {
          pushLog('service', 'warn', `Fresh txt2img run (no inpaint/vary base image): overriding denoise ${effectiveDenoise} → 1.00 to avoid blank grey noise.`);
          effectiveDenoise = 1.0;
        }
      } else {
        const emptyId = addNode('EmptyLatentImage', { width, height, batch_size: batchSize });
        latentOut = [emptyId, 0];
        if (effectiveDenoise < 0.99) {
          pushLog('service', 'warn', `Fresh txt2img run (no inpaint/vary base image): overriding denoise ${effectiveDenoise} → 1.00 to avoid blank grey noise.`);
          effectiveDenoise = 1.0;
        }
      }

      // 5. Optional 4-Slot References (PyraCanny / CPDS / ImagePrompt / FaceSwap)
      const pendingFaceSwaps: string[] = [];
      for (let i = 0; i < references.length; i++) {
        const ref = references[i];
        if (ref.mode === 'FaceSwap') {
          const uploadedFace = await uploadBase64ToComfy(ref.imageDataUrl, `faceswap_${i + 1}`);
          pendingFaceSwaps.push(uploadedFace);
          continue;
        }

        if (ref.mode === 'ImagePrompt') {
          if (infos.IPAdapterUnifiedLoader && infos.IPAdapterApply) {
            const up = await uploadBase64ToComfy(ref.imageDataUrl, `ipadapter_${i + 1}`);
            const loadRefId = addNode('LoadImage', { image: up });
            const ipaLoaderId = addNode('IPAdapterUnifiedLoader', { model: modelOut, preset: 'PLUS (high strength)' });
            const ipaApplyId = addNode('IPAdapterApply', {
              image: [loadRefId, 0],
              ipadapter: [ipaLoaderId, 1],
              model: [ipaLoaderId, 0],
              weight: ref.weight,
              start_at: 0.0,
              end_at: ref.stopAt,
            });
            modelOut = [ipaApplyId, 0];
            pushLog('graph', 'info', `Slot ${i + 1}: IP-Adapter ImagePrompt attached (weight ${ref.weight}).`);
          } else {
            pushLog('service', 'warn', `Slot ${i + 1} (${ref.mode}): IP-Adapter custom nodes not installed in ComfyUI — skipped without failing.`);
          }
          continue;
        }

        // PyraCanny / CPDS edge/depth guidance
        if (infos.ControlNetLoader && infos.ControlNetApplyAdvanced) {
          const cnets = choicesFrom(infos, 'ControlNetLoader', 'control_net_name');
          const preferred =
            ref.mode === 'PyraCanny'
              ? cnets.find((c) => /canny|union/i.test(c))
              : cnets.find((c) => /depth|cpds|union/i.test(c));
          const cnetModel = preferred || cnets[0];
          if (cnetModel) {
            const up = await uploadBase64ToComfy(ref.imageDataUrl, `${ref.mode.toLowerCase()}_${i + 1}`);
            const loadRefId = addNode('LoadImage', { image: up });
            let condImageOut: [string, number] = [loadRefId, 0];
            if (ref.mode === 'PyraCanny' && infos.Canny) {
              const cannyId = addNode('Canny', { image: condImageOut, low_threshold: 0.35, high_threshold: 0.8 });
              condImageOut = [cannyId, 0];
            }
            const cnetLoaderId = addNode('ControlNetLoader', { control_net_name: cnetModel });
            const cnetApplyId = addNode('ControlNetApplyAdvanced', {
              positive: posCond,
              negative: negCond,
              control_net: [cnetLoaderId, 0],
              image: condImageOut,
              strength: ref.weight,
              start_percent: 0.0,
              end_percent: ref.stopAt,
            });
            posCond = [cnetApplyId, 0];
            negCond = [cnetApplyId, 1];
            pushLog('graph', 'info', `Slot ${i + 1}: ${ref.mode} via ${cnetModel} attached.`);
          } else {
            pushLog('service', 'warn', `Slot ${i + 1} (${ref.mode}): No ControlNet weights found in ComfyUI models/controlnet.`);
          }
        } else {
          pushLog('service', 'warn', `Slot ${i + 1} (${ref.mode}): ControlNet custom node not installed in ComfyUI — skipped.`);
        }
      }
      void firstImgRef;

      // 6. Sampler + Decode
      const kSamplerId = addNode('KSampler', {
        model: modelOut,
        positive: posCond,
        negative: negCond,
        latent_image: latentOut,
        seed,
        steps,
        cfg,
        sampler_name: sampler,
        scheduler,
        denoise: effectiveDenoise,
      });
      const vaeDecodeId = addNode('VAEDecode', { samples: [kSamplerId, 0], vae: vaeOut });
      let imageOut: [string, number] = [vaeDecodeId, 0];

      // 7. Upscale, FaceSwap, Sharpen helpers
      const applyUpscalePass = () => {
        if (
          varyUpscaleMode !== 'upscale_1_5x' &&
          varyUpscaleMode !== 'upscale_2x' &&
          varyUpscaleMode !== 'upscale_fast_2x'
        ) {
          return;
        }
        const scale = varyUpscaleMode === 'upscale_1_5x' ? 1.5 : 2.0;
        const upscalers = choicesFrom(infos, 'UpscaleModelLoader', 'model_name');
        if (
          varyUpscaleMode !== 'upscale_fast_2x' &&
          infos.UpscaleModelLoader &&
          infos.ImageUpscaleWithModel &&
          upscalers.length > 0
        ) {
          const loaderId = addNode('UpscaleModelLoader', { model_name: upscalers[0] });
          const upId = addNode('ImageUpscaleWithModel', { upscale_model: [loaderId, 0], image: imageOut });
          imageOut = [upId, 0];
          if (varyUpscaleMode === 'upscale_1_5x') {
            const resizeId = addNode('ImageScaleBy', { image: imageOut, upscale_method: 'lanczos', scale_by: 0.75 });
            imageOut = [resizeId, 0];
          }
          pushLog('graph', 'info', `Upscaling ${scale}x via ${upscalers[0]}.`);
        } else {
          const scaleId = addNode('ImageScaleBy', { image: imageOut, upscale_method: 'lanczos', scale_by: scale });
          imageOut = [scaleId, 0];
          pushLog('graph', 'info', `Fast Lanczos upscale ${scale}x applied.`);
        }
      };

      const applyEnhancements = () => {
        for (const faceFile of pendingFaceSwaps) {
          if (infos.ReActorFaceSwap) {
            const loadFaceId = addNode('LoadImage', { image: faceFile });
            const swapId = addNode('ReActorFaceSwap', {
              enabled: true,
              input_image: imageOut,
              source_image: [loadFaceId, 0],
              swap_model: 'inswapper_128.onnx',
              facedetection: 'retinaface_resnet50',
              face_restore_model: 'none',
              face_restore_visibility: 1.0,
              codeformer_weight: 0.5,
              detect_gender_input: 'no',
              detect_gender_source: 'no',
              input_faces_index: '0',
              source_faces_index: '0',
              console_log_level: 1,
            });
            imageOut = [swapId, 0];
            pushLog('graph', 'info', 'FaceSwap applied via ReActor.');
          } else {
            pushLog('service', 'warn', 'FaceSwap slot active, but ReActorFaceSwap node is not installed in ComfyUI.');
          }
        }
        if (sharpening > 0 && infos.ImageSharpen) {
          const shpId = addNode('ImageSharpen', {
            image: imageOut,
            sharpen_radius: 1,
            sigma: 1.0,
            alpha: sharpening,
          });
          imageOut = [shpId, 0];
        }
      };

      if (enhancementOrder === 'before') {
        applyEnhancements();
        applyUpscalePass();
      } else {
        applyUpscalePass();
        applyEnhancements();
      }

      addNode('SaveImage', { images: imageOut, filename_prefix: 'Jinkymark_ImageStudio' });

      // Queue workflow
      pushLog('service', 'info', `Queueing ${Object.keys(workflow).length}-node graph (${resolvedModelName}, ${width}×${height}, ${steps} steps, CFG ${cfg})...`);
      const qResp = await fetch(`${comfyUrl}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, client_id: COMFY_CLIENT_ID }),
        signal: AbortSignal.timeout(15000),
      });
      if (!qResp.ok) {
        const errBody = await qResp.text().catch(() => '');
        throw new Error(`ComfyUI rejected workflow (HTTP ${qResp.status}): ${errBody.slice(0, 400)}`);
      }
      const qJson: any = await qResp.json();
      const promptId = typeof qJson?.prompt_id === 'string' ? qJson.prompt_id : '';
      if (!promptId) throw new Error('ComfyUI did not return a prompt_id.');

      activePromptId = promptId;
      live.run.promptId = promptId;
      live.run.stageLabel = 'Sampling in ComfyUI';
      const nodeMap: Record<string, string> = {};
      for (const [nid, node] of Object.entries(workflow)) nodeMap[nid] = node.class_type;
      graphNodeTypes.set(promptId, nodeMap);
      if (graphNodeTypes.size > 20) graphNodeTypes.delete(graphNodeTypes.keys().next().value as string);
      pushState(true);

      // FLUX models on low-VRAM GPUs can legitimately take longer than the
      // standard 10-minute window. Give FLUX a 20-minute completion window;
      // all other image workflows retain the 10-minute limit.
      const generationTimeoutMs = isFluxFamily ? 1_200_000 : 600_000;
      pushLog('service', 'info', `Waiting up to ${Math.round(generationTimeoutMs / 60_000)} minutes for ${isFluxFamily ? 'FLUX' : 'image'} workflow completion.`);
      const deadline = Date.now() + generationTimeoutMs;
      let historyEntry: any = null;
      let lastVramCheckAt = 0;

      while (Date.now() < deadline) {
        if (!live.run.active) {
          throw new Error('Generation cancelled.');
        }
        await new Promise((r) => setTimeout(r, 450));
        if (Date.now() - lastVramCheckAt > 1800) {
          lastVramCheckAt = Date.now();
          const stats = await probeVramStats();
          if (stats.vramUsedMb !== null) {
            vramPeakMb = vramPeakMb === null ? stats.vramUsedMb : Math.max(vramPeakMb, stats.vramUsedMb);
          }
          pushState();
        }
        if (live.run.error) {
          throw new Error(live.run.error);
        }
        try {
          const hResp = await fetch(`${comfyUrl}/history/${encodeURIComponent(promptId)}`, {
            signal: AbortSignal.timeout(4000),
          });
          if (hResp.ok) {
            const hJson: any = await hResp.json();
            if (hJson?.[promptId]) {
              const statusStr = hJson[promptId]?.status?.status_str;
              if (statusStr === 'error') {
                throw new Error(live.run.error || 'ComfyUI reported workflow execution failure.');
              }
              if (hJson[promptId]?.outputs && Object.keys(hJson[promptId].outputs).length > 0) {
                historyEntry = hJson[promptId];
                break;
              }
            }
          }
        } catch (pollErr) {
          if (pollErr instanceof Error && /execution failure|ComfyUI/i.test(pollErr.message)) throw pollErr;
        }
      }

      if (!historyEntry) throw new Error('Timed out waiting for ComfyUI output.');

      const outputs = historyEntry.outputs || {};
      const collectedImages: Array<{ dataUrl: string; filename: string }> = [];
      for (const nodeOut of Object.values<any>(outputs)) {
        if (!Array.isArray(nodeOut?.images)) continue;
        for (const imgMeta of nodeOut.images) {
          if (!imgMeta?.filename || imgMeta?.type === 'temp') continue;
          const qs = new URLSearchParams({
            filename: String(imgMeta.filename),
            subfolder: String(imgMeta.subfolder || ''),
            type: String(imgMeta.type || 'output'),
          });
          const viewResp = await fetch(`${comfyUrl}/view?${qs.toString()}`, { signal: AbortSignal.timeout(15000) });
          if (!viewResp.ok) continue;
          const arrBuf = await viewResp.arrayBuffer();
          const imageBytes = Buffer.from(arrBuf);
          const b64 = imageBytes.toString('base64');
          const filename = path.basename(String(imgMeta.filename));
          let assetRef: { assetId: string; assetVersion: number } | undefined;
          try {
            const registered = await registerCreativeAssetBuffer(imageBytes, {
              name: path.basename(filename, path.extname(filename)).slice(0, 100) || 'Image Studio generated image',
              mediaFamily: 'image',
              source: { studio: 'image-studio', operation: 'generate' },
              origin: 'generated',
              originalFileName: filename,
              technical: { width, height },
              licensing: {
                status: 'unverified',
                engineId: resolvedModelName || undefined,
                warning: 'Confirm the selected checkpoint, LoRA, VAE and custom-node terms before redistribution or commercial use.',
              },
            });
            assetRef = { assetId: registered.assetId, assetVersion: registered.version };
            pushLog('service', 'success', `Registered ${filename} in the shared Creative Asset Registry (${registered.assetId}@v${registered.version}).`);
          } catch (registrationError) {
            pushLog('service', 'warn', `Image generated, but shared asset registration failed for ${filename}: ${registrationError instanceof Error ? registrationError.message : 'unknown registry error'}`);
          }
          collectedImages.push({
            dataUrl: `data:image/png;base64,${b64}`,
            filename,
            ...assetRef,
          });
        }
      }

      if (collectedImages.length === 0) {
        throw new Error('ComfyUI finished, but returned zero saved output images.');
      }

      const elapsedSec = Number(((Date.now() - startedMs) / 1000).toFixed(2));
      const measuredIt = live.run.iterPerSec;
      live.run.active = false;
      live.run.finishedAt = Date.now();
      live.run.stageLabel = 'Completed';
      live.run.nodeLabel = '';
      activePromptId = null;
      await probeVramStats();
      pushLog(
        'service',
        'success',
        `Generated ${collectedImages.length} image(s) in ${elapsedSec}s${measuredIt ? ` (${measuredIt} it/s)` : ''}${vramPeakMb ? ` · Peak VRAM ${vramPeakMb} MB` : ''}.`,
      );
      pushState(true);

      return res.json({
        ok: true,
        images: collectedImages,
        meta: {
          prompt,
          negativePrompt,
          seed,
          width,
          height,
          steps,
          cfg,
          sampler,
          scheduler,
          modelName: resolvedModelName,
          elapsedSec,
          iterPerSec: measuredIt,
          vramPeakMb,
        },
        vram: live.vram,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image generation failed.';
      const isOom = /(cuda out of memory|outofmemoryerror|allocation on device|not enough memory)/i.test(msg);
      live.run.active = false;
      live.run.cancelling = false;
      live.run.finishedAt = Date.now();
      live.run.stageLabel = 'Failed';
      live.run.nodeLabel = '';
      live.run.error = msg.slice(0, 320);
      if (isOom) {
        live.run.oomDetected = true;
        live.run.oomDetail = msg.slice(0, 320);
      }
      activePromptId = null;
      resetStepMetrics();
      pushLog('service', 'error', msg);
      pushState(true);
      return res.status(500).json({ error: msg, oomDetected: live.run.oomDetected });
    }
  });

  app.post(`${base}/describe`, async (req, res) => {
    if (!guard(req, res)) return;
    const imageDataUrl = req.body?.imageDataUrl;
    const mode = req.body?.mode === 'anime' ? 'anime' : 'photo';
    const rawFocusHint = typeof req.body?.focusHint === 'string' ? req.body.focusHint.trim() : '';
    const focusHint = rawFocusHint.replace(/\s+/g, ' ').slice(0, 180);
    if (!isSafeDataImageUrl(imageDataUrl)) {
      return res.status(400).json({ error: 'Upload or select a valid PNG, JPEG, or WebP image to describe.' });
    }

    const jinky = await getJinkyVisionSummary();
    if (!jinky.ready) {
      return res.status(503).json({
        error: 'Jinky local LLM is not running. Start Jinky with a vision model + matching --mmproj (e.g., Qwen2.5-VL-7B, Qwen3.5-9B, Gemma-4-E4B, or Gemma-3-12B) first.',
      });
    }
    if (!jinky.mmprojPath) {
      return res.status(400).json({
        error: `Active model (${jinky.activeModel ?? 'unknown'}) was started without a vision --mmproj projector. Switch to Qwen2.5-VL-7B, Qwen3.5-9B, Gemma-4-E4B, or Gemma-3-12B in the Jinky workspace so --mmproj auto-attaches, then click Start Jinky.`,
      });
    }

    pushLog('vision', 'info', `Describing image (${mode} mode) via ${jinky.activeModel} + ${path.basename(jinky.mmprojPath)}...`);

    const accuracyRules = 'Describe ONLY clearly visible elements. Do not invent names, brands, locations, or unreadable text. Do not include markdown fences or commentary.';
    const systemPrompt =
      mode === 'anime'
        ? `You are a precise image-to-prompt analyst for SDXL/FLUX anime & illustration models. ${accuracyRules} Output clean JSON ONLY with keys: "prompt" (single descriptive paragraph capturing character, pose, outfit, colors, cel shading/art style, lighting, background), "negative" (short comma-separated flaws to avoid), and "suggestedPreset" (one of "quality", "speed", "extreme_speed").`
        : `You are a precise image-to-prompt analyst for SDXL/FLUX photoreal models. ${accuracyRules} Output clean JSON ONLY with keys: "prompt" (single descriptive paragraph capturing subject, pose/composition, colors, camera lens/focal feel, lighting, materials, environment), "negative" (short comma-separated artifacts to avoid), and "suggestedPreset" (one of "quality", "speed", "extreme_speed").`;
    const userInstruction = focusHint
      ? `Describe this ${mode} reference image into a clean image-generation prompt, paying extra attention to: ${focusHint}.`
      : `Describe this ${mode} reference image into a clean image-generation prompt.`;

    try {
      const upstream = await fetch(`http://${jinky.host}:${jinky.port}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          model: jinky.activeModel || 'local-vision-model',
          temperature: 0.2,
          max_tokens: 480,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userInstruction },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
        }),
      });
      if (!upstream.ok) {
        const detail = (await upstream.text()).slice(0, 400);
        throw new Error(`llama-server returned HTTP ${upstream.status}: ${detail}`);
      }
      const payload: any = await upstream.json();
      const rawContent = extractVisionTextContent(payload?.choices?.[0]?.message?.content);
      const parsed = parseVisionDescription(rawContent);

      pushLog('vision', 'success', `Image described cleanly (${parsed.description.length} chars) via ${jinky.activeModel}.`);
      return res.json({
        ok: true,
        description: parsed.description,
        negativeHint: parsed.negativeHint,
        suggestedPreset: parsed.suggestedPreset,
        modelUsed: jinky.activeModel,
        mmprojUsed: path.basename(jinky.mmprojPath),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vision description failed.';
      pushLog('vision', 'error', msg);
      return res.status(500).json({ error: msg });
    }
  });

  app.post(`${base}/vectorize`, async (req, res) => {
    if (!guard(req, res)) return;
    const imageDataUrl = req.body?.imageDataUrl;
    if (!isSafeDataImageUrl(imageDataUrl)) {
      return res.status(400).json({ error: 'Provide a valid PNG, JPEG, or WebP image data URL to vectorize.' });
    }
    const commaIdx = imageDataUrl.indexOf(',');
    if (commaIdx < 0) {
      return res.status(400).json({ error: 'Malformed image data URL.' });
    }
    const rawBuffer = Buffer.from(imageDataUrl.slice(commaIdx + 1), 'base64');
    if (rawBuffer.length === 0) {
      return res.status(400).json({ error: 'Decoded image buffer is empty.' });
    }
    const rawMode = typeof req.body?.mode === 'string' ? req.body.mode.trim().toLowerCase() : 'smooth';
    const mode: SvgVectorizeMode = rawMode === 'crisp' ? 'crisp' : 'smooth';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : 'image-studio-vector';
    const safeStem = rawName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'image-studio-vector';

    pushLog('service', 'info', `Vectorizing active image to SVG (${mode} mode, ${req.body?.colors ?? 8} colors)...`);
    try {
      const result = await vectorizeImageToSvg(rawBuffer, {
        colors: req.body?.colors,
        maxSize: req.body?.maxSize,
        minArea: req.body?.minArea,
        simplifyTolerance: req.body?.simplifyTolerance,
        alphaThreshold: req.body?.alphaThreshold,
        mode,
      });
      const filename = safeStem.toLowerCase().endsWith('.svg') ? safeStem : `${safeStem}.svg`;
      const dataUrl = `data:image/svg+xml;base64,${Buffer.from(result.svg, 'utf8').toString('base64')}`;
      pushLog(
        'service',
        'success',
        `Vectorized SVG ready: ${result.colorCount} colors, ${result.pathCount} paths, ${result.nodeCount} nodes (${(result.svgBytes / 1024).toFixed(1)} KB, ${result.elapsedMs}ms).`,
      );
      return res.json({
        ok: true,
        svg: result.svg,
        dataUrl,
        filename,
        stats: {
          svgBytes: result.svgBytes,
          width: result.width,
          height: result.height,
          tracedWidth: result.tracedWidth,
          tracedHeight: result.tracedHeight,
          colorCount: result.colorCount,
          palette: result.palette,
          pathCount: result.pathCount,
          nodeCount: result.nodeCount,
          mode: result.mode,
          elapsedMs: result.elapsedMs,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SVG vectorization failed.';
      const isClientErr = /no visible opaque pixels|no vector shapes|already SVG|valid raster|exceeds|non-empty/i.test(msg);
      pushLog('service', isClientErr ? 'warn' : 'error', `SVG vectorization failed: ${msg}`);
      return res.status(isClientErr ? 422 : 500).json({ error: msg });
    }
  });

  app.get(`${base}/blender/status`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      return res.json(await getImageToBlenderStatus());
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to inspect Blender status.' });
    }
  });

  app.post(`${base}/blender/send`, async (req, res) => {
    if (!guard(req, res)) return;
    const imageDataUrl = req.body?.imageDataUrl;
    if (!isSafeDataImageUrl(imageDataUrl)) {
      return res.status(400).json({ error: 'Provide a valid PNG, JPEG, or WebP image data URL.' });
    }
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'reference_plane';
    pushLog('service', 'info', `Sending active image to Blender (${mode})...`);
    try {
      const result = await sendImageStudioAssetToBlender({
        imageDataUrl,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        mode: mode as any,
        alphaCutout: Boolean(req.body?.alphaCutout),
        heightMeters: req.body?.heightMeters !== undefined ? Number(req.body.heightMeters) : undefined,
        depthMeters: req.body?.depthMeters !== undefined ? Number(req.body.depthMeters) : undefined,
        saveBlend: req.body?.saveBlend !== undefined ? Boolean(req.body.saveBlend) : true,
        openInBlender: Boolean(req.body?.openInBlender),
      });
      if (result.blenderExecuted) {
        pushLog(
          'service',
          'success',
          `Blender export ready (${result.glbFilename ?? result.pngFilename}${result.blendFilename ? ` + ${result.blendFilename}` : ''}, ${result.elapsedMs}ms).`,
        );
      } else {
        pushLog('service', 'warn', result.note);
      }
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Send to Blender failed.';
      const isClientErr = /invalid|unsupported|must be between|exceeds|empty|only base64|already running/i.test(msg);
      pushLog('service', isClientErr ? 'warn' : 'error', `Send to Blender failed: ${msg}`);
      return res.status(isClientErr ? 400 : 500).json({ error: msg });
    }
  });

  app.get(`${base}/blender/jobs/:jobId/file/:filename`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const filePath = resolveBlenderJobFilePath(String(req.params.jobId), String(req.params.filename));
      const stat = await fs.lstat(filePath);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        return res.status(404).json({ error: 'Requested Blender file not found.' });
      }
      const lower = path.basename(filePath).toLowerCase();
      const contentType = lower.endsWith('.glb')
        ? 'model/gltf-binary'
        : lower.endsWith('.blend')
          ? 'application/x-blender'
          : lower.endsWith('.png')
            ? 'image/png'
            : lower.endsWith('.webp')
              ? 'image/webp'
              : 'image/jpeg';
      const bytes = await fs.readFile(filePath);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File not found.';
      const code = /invalid|escapes/i.test(msg) ? 400 : 404;
      return res.status(code).json({ error: msg });
    }
  });

  app.post(`${base}/blender/jobs/:jobId/open`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const filename = typeof req.body?.filename === 'string' ? req.body.filename : '';
      const result = await openBlenderJobInGui(String(req.params.jobId), filename);
      pushLog('service', 'success', `Launched Blender with ${result.filename}.`);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not open Blender.';
      pushLog('service', 'warn', msg);
      return res.status(400).json({ error: msg });
    }
  });

  app.get(`${base}/mesh3d/status`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      return res.json(await getMesh3dEngineStatus());
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Could not inspect 3D mesher status.' });
    }
  });

  app.post(`${base}/mesh3d/triposr/start`, async (req, res) => {
    if (!guard(req, res)) return;
    pushLog('service', 'info', 'Starting local TripoSR 360° AI sidecar...');
    try {
      const result = await startTriposrSidecar();
      pushLog('service', result.ok ? 'success' : 'warn', result.note || result.error || 'TripoSR start returned.');
      return res.status(result.ok ? 200 : 400).json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start TripoSR sidecar.';
      pushLog('service', 'error', msg);
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post(`${base}/mesh3d/triposr/stop`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const result = await stopTriposrSidecar();
      pushLog('service', 'info', result.note);
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Could not stop TripoSR.' });
    }
  });

  app.post(`${base}/mesh3d/triposr/unload`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const result = await unloadTriposrVram();
      pushLog('service', result.ok ? 'info' : 'warn', result.note || result.error || 'Unload complete.');
      return res.status(result.ok ? 200 : 503).json(result);
    } catch (err) {
      return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Could not unload TripoSR VRAM.' });
    }
  });

  app.post(`${base}/mesh3d/triposr/download-weights`, async (req, res) => {
    if (!guard(req, res)) return;
    pushLog('service', 'info', 'Downloading stabilityai/TripoSR weights (~1.7 GB) into local model folder...');
    try {
      const result = await downloadTriposrWeights();
      pushLog('service', result.ok ? 'success' : 'warn', result.note || result.error || 'Weight download finished.');
      return res.status(result.ok ? 200 : 500).json(result);
    } catch (err) {
      return res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Could not download TripoSR weights.' });
    }
  });

  app.post(`${base}/mesh3d/generate`, async (req, res) => {
    if (!guard(req, res)) return;
    const imageDataUrl = req.body?.imageDataUrl;
    if (!isSafeDataImageUrl(imageDataUrl)) {
      return res.status(400).json({ error: 'Provide a valid PNG, JPEG, or WebP image data URL.' });
    }
    const engine = typeof req.body?.engine === 'string' ? req.body.engine : 'builtin';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'inflated_character';
    pushLog(
      'service',
      'info',
      engine === 'triposr'
        ? `Generating TripoSR 360° AI mesh (MC res ${req.body?.mcResolution ?? 256})...`
        : `Meshing active image to 3D GLB (${mode}, grid ${req.body?.resolution ?? 72})...`,
    );
    try {
      const result = await runImageTo3dMeshJob({
        imageDataUrl,
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        engine: engine as any,
        mode: mode as any,
        resolution: req.body?.resolution !== undefined ? Number(req.body.resolution) : undefined,
        heightMeters: req.body?.heightMeters !== undefined ? Number(req.body.heightMeters) : undefined,
        thickness: req.body?.thickness !== undefined ? Number(req.body.thickness) : undefined,
        reliefStrength: req.body?.reliefStrength !== undefined ? Number(req.body.reliefStrength) : undefined,
        removeBackground: req.body?.removeBackground !== undefined ? Boolean(req.body.removeBackground) : true,
        bgTolerance: req.body?.bgTolerance !== undefined ? Number(req.body.bgTolerance) : undefined,
        doubleSided: req.body?.doubleSided !== undefined ? Boolean(req.body.doubleSided) : true,
        invertRelief: Boolean(req.body?.invertRelief),
        smoothPasses: req.body?.smoothPasses !== undefined ? Number(req.body.smoothPasses) : undefined,
        mcResolution: req.body?.mcResolution !== undefined ? Number(req.body.mcResolution) : undefined,
        foregroundRatio: req.body?.foregroundRatio !== undefined ? Number(req.body.foregroundRatio) : undefined,
        chunkSize: req.body?.chunkSize !== undefined ? Number(req.body.chunkSize) : undefined,
      });
      pushLog('service', 'success', result.note);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '3D mesh generation failed.';
      const isClientErr = /invalid|unsupported|must be between|exceeds|empty|only base64|foreground pixels/i.test(msg);
      const isSidecarOffline = /not reachable|not installed|exited/i.test(msg);
      pushLog('service', isClientErr || isSidecarOffline ? 'warn' : 'error', `Image to 3D failed: ${msg}`);
      return res.status(isClientErr ? 400 : isSidecarOffline ? 503 : 500).json({ error: msg });
    }
  });

  app.get(`${base}/mesh3d/jobs/:jobId/file/:filename`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const filePath = resolveMesh3dJobFilePath(String(req.params.jobId), String(req.params.filename));
      const stat = await fs.lstat(filePath);
      if (!stat.isFile() || stat.isSymbolicLink()) {
        return res.status(404).json({ error: 'Requested 3D mesh file not found.' });
      }
      const lower = path.basename(filePath).toLowerCase();
      const contentType = lower.endsWith('.glb')
        ? 'model/gltf-binary'
        : lower.endsWith('.blend')
          ? 'application/x-blender'
          : lower.endsWith('.obj')
            ? 'text/plain; charset=utf-8'
            : 'image/png';
      const bytes = await fs.readFile(filePath);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(bytes);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'File not found.';
      const code = /invalid|escapes/i.test(msg) ? 400 : 404;
      return res.status(code).json({ error: msg });
    }
  });

  app.post(`${base}/mesh3d/jobs/:jobId/send-to-blender`, async (req, res) => {
    if (!guard(req, res)) return;
    const filename = typeof req.body?.glbFilename === 'string' ? req.body.glbFilename.trim() : '';
    pushLog('service', 'info', `Opening 3D mesh ${filename} in Blender (Material Preview)...`);
    try {
      const result = await sendMesh3dJobToBlender(String(req.params.jobId), filename);
      pushLog('service', result.opened ? 'success' : 'warn', result.note);
      return res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send 3D mesh to Blender.';
      pushLog('service', 'warn', msg);
      return res.status(400).json({ error: msg });
    }
  });
}
