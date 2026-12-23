import crypto from 'node:crypto';
import os from 'node:os';
import type { Express, Request } from 'express';
import { getCreativeAssetRegistryStats } from './creative-asset-services.ts';
import { getJinkyResourceSchedulerSnapshot } from './jinky-resource-scheduler.ts';

export interface SystemHubEvent {
  id: string;
  timestamp: string;
  severity: 'info' | 'success' | 'warn' | 'error';
  stage: string;
  message: string;
  detail?: string;
}

export interface VramGuardState {
  cooldownMs: number;
  lastTriggeredAt: string | null;
  lastReason: string | null;
  cooldownUntilMs: number;
  triggerCount: number;
}

export interface Phase24SystemHubDeps {
  isLocalRequest: (req: Request) => boolean;
  getDebugLogCounts?: () => { info: number; warn: number; error: number; total: number };
}

const MAX_SYSTEM_EVENTS = 100;
const VRAM_GUARD_COOLDOWN_MS = 5000;

const systemEvents: SystemHubEvent[] = [];
const vramGuardState: VramGuardState = {
  cooldownMs: VRAM_GUARD_COOLDOWN_MS,
  lastTriggeredAt: null,
  lastReason: null,
  cooldownUntilMs: 0,
  triggerCount: 0,
};

export function recordSystemHubEvent(
  event: Omit<SystemHubEvent, 'id' | 'timestamp'>,
): SystemHubEvent {
  const entry: SystemHubEvent = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    severity: event.severity,
    stage: event.stage.slice(0, 64),
    message: event.message.slice(0, 300),
    ...(event.detail ? { detail: event.detail.slice(0, 1000) } : {}),
  };
  systemEvents.push(entry);
  if (systemEvents.length > MAX_SYSTEM_EVENTS) {
    systemEvents.splice(0, systemEvents.length - MAX_SYSTEM_EVENTS);
  }
  return entry;
}

export function getSystemHubEvents(limit = 50): SystemHubEvent[] {
  const bounded = Math.max(1, Math.min(MAX_SYSTEM_EVENTS, Math.floor(limit) || 50));
  return systemEvents.slice(-bounded).reverse();
}

export function clearSystemHubEvents(): void {
  systemEvents.length = 0;
}

export function getVramGuardSnapshot(nowMs = Date.now()) {
  const remainingMs = Math.max(0, vramGuardState.cooldownUntilMs - nowMs);
  return {
    cooldownMs: vramGuardState.cooldownMs,
    active: remainingMs > 0,
    remainingMs,
    lastTriggeredAt: vramGuardState.lastTriggeredAt,
    lastReason: vramGuardState.lastReason,
    triggerCount: vramGuardState.triggerCount,
    hardwareProfile: 'RTX 3070 Ti 8 GB · Ryzen 5 5600X · 32 GB RAM (recommended single-heavy-engine discipline)',
  };
}

export function triggerVramGuardBreath(reason?: string, nowMs = Date.now()) {
  const cleanReason = (reason ?? 'Manual model-swap cooldown').trim().slice(0, 160) || 'Manual model-swap cooldown';
  vramGuardState.lastTriggeredAt = new Date(nowMs).toISOString();
  vramGuardState.lastReason = cleanReason;
  vramGuardState.cooldownUntilMs = nowMs + VRAM_GUARD_COOLDOWN_MS;
  vramGuardState.triggerCount += 1;
  recordSystemHubEvent({
    severity: 'info',
    stage: 'VRAMGuard',
    message: `Started ${VRAM_GUARD_COOLDOWN_MS / 1000}s breath cooldown`,
    detail: cleanReason,
  });
  return getVramGuardSnapshot(nowMs);
}

export async function collectSystemHubStatus() {
  const memory = process.memoryUsage();
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes);
  const cpus = os.cpus();
  const assetStats = await getCreativeAssetRegistryStats().catch(() => null);

  return {
    checkedAt: new Date().toISOString(),
    runtime: {
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      pid: process.pid,
      processUptimeSeconds: Math.floor(process.uptime()),
      hostUptimeSeconds: Math.floor(os.uptime()),
      cpuModel: cpus[0]?.model ?? null,
      cpuCount: cpus.length,
    },
    memory: {
      hostTotalBytes: totalMemBytes,
      hostFreeBytes: freeMemBytes,
      hostUsedBytes: usedMemBytes,
      processRssBytes: memory.rss,
      processHeapUsedBytes: memory.heapUsed,
      processHeapTotalBytes: memory.heapTotal,
      processExternalBytes: memory.external,
    },
    gpu: {
      available: false,
      source: 'unavailable',
      note: 'Live GPU VRAM is reported only when a local engine probe (e.g., ComfyUI /system_stats) responds. Run Check studio health to query engines truthfully.',
    },
    vramGuard: getVramGuardSnapshot(),
    gpuQueue: getJinkyResourceSchedulerSnapshot(),
    assetRegistry: assetStats,
  };
}

export async function buildPrometheusMetrics(
  debugCounts?: { info: number; warn: number; error: number; total: number },
): Promise<string> {
  const status = await collectSystemHubStatus();
  const lines: string[] = [
    '# HELP panelforge_process_uptime_seconds Node.js server process uptime in seconds.',
    '# TYPE panelforge_process_uptime_seconds gauge',
    `panelforge_process_uptime_seconds ${status.runtime.processUptimeSeconds}`,
    '# HELP panelforge_host_memory_total_bytes Total host OS memory in bytes.',
    '# TYPE panelforge_host_memory_total_bytes gauge',
    `panelforge_host_memory_total_bytes ${status.memory.hostTotalBytes}`,
    '# HELP panelforge_host_memory_free_bytes Free host OS memory in bytes.',
    '# TYPE panelforge_host_memory_free_bytes gauge',
    `panelforge_host_memory_free_bytes ${status.memory.hostFreeBytes}`,
    '# HELP panelforge_host_memory_used_bytes Used host OS memory in bytes.',
    '# TYPE panelforge_host_memory_used_bytes gauge',
    `panelforge_host_memory_used_bytes ${status.memory.hostUsedBytes}`,
    '# HELP panelforge_process_resident_memory_bytes Process RSS memory in bytes.',
    '# TYPE panelforge_process_resident_memory_bytes gauge',
    `panelforge_process_resident_memory_bytes ${status.memory.processRssBytes}`,
    '# HELP panelforge_process_heap_used_bytes Process heap used in bytes.',
    '# TYPE panelforge_process_heap_used_bytes gauge',
    `panelforge_process_heap_used_bytes ${status.memory.processHeapUsedBytes}`,
    '# HELP panelforge_host_cpu_count Logical CPU cores reported by OS.',
    '# TYPE panelforge_host_cpu_count gauge',
    `panelforge_host_cpu_count ${status.runtime.cpuCount}`,
    '# HELP panelforge_vram_guard_active Whether the 5s VRAMGuard Breath cooldown is active (0 or 1).',
    '# TYPE panelforge_vram_guard_active gauge',
    `panelforge_vram_guard_active ${status.vramGuard.active ? 1 : 0}`,
    '# HELP panelforge_vram_guard_cooldown_remaining_ms Remaining VRAMGuard Breath cooldown in milliseconds.',
    '# TYPE panelforge_vram_guard_cooldown_remaining_ms gauge',
    `panelforge_vram_guard_cooldown_remaining_ms ${status.vramGuard.remainingMs}`,
    '# HELP panelforge_vram_guard_triggers_total Total VRAMGuard Breath cooldown triggers since server start.',
    '# TYPE panelforge_vram_guard_triggers_total counter',
    `panelforge_vram_guard_triggers_total ${status.vramGuard.triggerCount}`,
    '# HELP panelforge_exclusive_gpu_lease_active Whether the in-process exclusive GPU task lease is currently held (0 or 1).',
    '# TYPE panelforge_exclusive_gpu_lease_active gauge',
    `panelforge_exclusive_gpu_lease_active ${status.gpuQueue.exclusiveGpuActive ? 1 : 0}`,
    '# HELP panelforge_exclusive_gpu_queue_depth Number of approved task plans waiting for the exclusive GPU lease.',
    '# TYPE panelforge_exclusive_gpu_queue_depth gauge',
    `panelforge_exclusive_gpu_queue_depth ${status.gpuQueue.exclusiveGpuQueueDepth}`,
  ];

  if (status.assetRegistry) {
    lines.push(
      '# HELP panelforge_creative_assets_total Total registered Creative Asset versions.',
      '# TYPE panelforge_creative_assets_total gauge',
      `panelforge_creative_assets_total ${status.assetRegistry.totalAssets}`,
      '# HELP panelforge_creative_assets_bytes Total size of registered Creative Assets in bytes.',
      '# TYPE panelforge_creative_assets_bytes gauge',
      `panelforge_creative_assets_bytes ${status.assetRegistry.totalBytes}`,
    );
    for (const [family, count] of Object.entries(status.assetRegistry.byMediaFamily)) {
      const safeFamily = family.replace(/[^a-zA-Z0-9_-]/g, '_');
      lines.push(`panelforge_creative_assets_by_family{family="${safeFamily}"} ${count}`);
    }
  }

  if (debugCounts) {
    lines.push(
      '# HELP panelforge_debug_log_entries Current ring-buffer debug log entries by severity.',
      '# TYPE panelforge_debug_log_entries gauge',
      `panelforge_debug_log_entries{severity="info"} ${debugCounts.info}`,
      `panelforge_debug_log_entries{severity="warn"} ${debugCounts.warn}`,
      `panelforge_debug_log_entries{severity="error"} ${debugCounts.error}`,
    );
  }

  return lines.join('\n') + '\n';
}

export function buildOpenApiSpec() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Jinkymark Studio Local API',
      version: '1.6.325',
      description: 'Local-only REST API powering Jinkymark Studio Creative Asset Library, System Hub, Licensing Register, Observability, StreamInject, AudioDeck, GIF Story, Jinky, and CUA adapters.',
    },
    servers: [{ url: 'http://127.0.0.1:3000', description: 'Local Jinkymark Studio server' }],
    paths: {
      '/api/health': {
        get: { summary: 'Server health probe', tags: ['Core'], responses: { '200': { description: 'OK' } } },
      },
      '/api/creative-assets': {
        get: {
          summary: 'List shared creative assets',
          tags: ['Asset Library'],
          parameters: [
            { name: 'mediaFamily', in: 'query', schema: { type: 'string' } },
            { name: 'sourceStudio', in: 'query', schema: { type: 'string' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Sanitized asset list (no storagePath)' } },
        },
      },
      '/api/creative-assets/stats': {
        get: { summary: 'Creative Asset Registry counts and bytes', tags: ['Asset Library'], responses: { '200': { description: 'Registry statistics' } } },
      },
      '/api/creative-assets/annotations': {
        get: { summary: 'List non-destructive favorites, tags, and notes sidecar', tags: ['Asset Library'], responses: { '200': { description: 'Annotation map' } } },
      },
      '/api/creative-assets/{assetId}/{version}/annotation': {
        put: { summary: 'Save non-destructive favorite, tags, and notes for an asset version', tags: ['Asset Library'], responses: { '200': { description: 'Updated annotation' } } },
      },
      '/api/creative-assets/{assetId}/{version}/verify': {
        get: { summary: 'Verify asset SHA-256 integrity', tags: ['Asset Library'], responses: { '200': { description: 'Integrity valid' }, '409': { description: 'Mismatch or missing' } } },
      },
      '/api/creative-assets/{assetId}/{version}/dependencies': {
        get: { summary: 'Inspect downstream derived assets and exact-version AudioDeck, StreamInject, Jinky project, and Jinky task-job references', tags: ['Asset Library'], responses: { '200': { description: 'Dependency graph slice' } } },
      },
      '/api/creative-assets/{assetId}/{version}/content': {
        get: { summary: 'Stream exact immutable asset bytes', tags: ['Asset Library'], responses: { '200': { description: 'Binary media content' } } },
      },
      '/api/system-hub/status': {
        get: { summary: 'Measured host OS runtime, memory, asset stats, and VRAMGuard state', tags: ['System Hub'], responses: { '200': { description: 'System status snapshot' } } },
      },
      '/api/system-hub/vram-guard/trigger': {
        post: { summary: 'Start the 5s VRAMGuard Breath cooldown between heavy model swaps', tags: ['System Hub'], responses: { '200': { description: 'Updated VRAMGuard state' } } },
      },
      '/api/system-hub/events': {
        get: { summary: 'Read recent System Hub Live Action Feed events', tags: ['System Hub'], responses: { '200': { description: 'Event list' } } },
      },
      '/api/system-hub/events/clear': {
        post: { summary: 'Clear in-memory System Hub Live Action Feed events', tags: ['System Hub'], responses: { '200': { description: 'Cleared confirmation' } } },
      },
      '/api/license-register': {
        get: { summary: 'List model, engine, font, and asset licensing register entries and summary', tags: ['Licensing'], responses: { '200': { description: 'Licensing register snapshot' } } },
      },
      '/api/license-register/entries': {
        post: { summary: 'Add a validated entry to the local licensing register', tags: ['Licensing'], responses: { '201': { description: 'Created entry' } } },
      },
      '/api/license-register/entries/{id}': {
        put: { summary: 'Update a licensing register entry after upstream verification', tags: ['Licensing'], responses: { '200': { description: 'Updated entry' } } },
        delete: { summary: 'Delete a user-added licensing register entry (baseline entries protected)', tags: ['Licensing'], responses: { '200': { description: 'Deleted confirmation' }, '409': { description: 'Baseline protected' } } },
      },
      '/api/license-register/export': {
        get: { summary: 'Download JSON snapshot of the licensing register with disclaimer', tags: ['Licensing'], responses: { '200': { description: 'JSON export' } } },
      },
      '/api/metrics': {
        get: { summary: 'Prometheus text-format measured runtime & registry metrics', tags: ['Observability'], responses: { '200': { description: 'Prometheus exposition format' } } },
      },
      '/api/openapi.json': {
        get: { summary: 'OpenAPI 3.1.0 specification for local routes', tags: ['Observability'], responses: { '200': { description: 'OpenAPI JSON document' } } },
      },
      '/api/jinky/studios/health': {
        get: { summary: 'Unified live health snapshot across all 7 local studios and Asset Registry', tags: ['Jinky'], responses: { '200': { description: 'Studio health snapshot' } } },
      },
      '/api/jinky/stream-inject/summary': {
        get: { summary: 'Sanitized StreamInject FFmpeg readiness and bounded project summary', tags: ['Jinky'], responses: { '200': { description: 'StreamInject summary' } } },
      },
      '/api/jinky/music-studio/inventory': {
        get: { summary: 'Read-only cached Music Studio engine & track inventory', tags: ['Jinky'], responses: { '200': { description: 'Music inventory snapshot' } } },
      },
      '/api/jinky/blender/status': {
        get: { summary: 'Read-only local Blender executable configuration status', tags: ['Jinky'], responses: { '200': { description: 'Blender status' } } },
      },
      '/api/jinky/cua/status': {
        get: { summary: 'CUA native package, display, and vision-provider readiness', tags: ['CUA'], responses: { '200': { description: 'CUA status' } } },
      },
      '/api/jinky/cua/audit': {
        get: { summary: 'Read recent redacted CUA audit log entries', tags: ['CUA'], responses: { '200': { description: 'Audit entries' } } },
      },
      '/api/jinky/cua/audit/clear': {
        post: { summary: 'Clear in-memory CUA audit log entries', tags: ['CUA'], responses: { '200': { description: 'Cleared confirmation' } } },
      },
      '/api/jinky/cua/dry-run': {
        post: { summary: 'Run zero-OS-input safeguard dry-run preview', tags: ['CUA'], responses: { '200': { description: 'Dry-run summary and audit entries' } } },
      },
      '/api/jinky/cua/stop': {
        post: { summary: 'Emergency Stop active CUA session', tags: ['CUA'], responses: { '200': { description: 'Stop result' } } },
      },
      '/api/jinky/cua/run': {
        post: { summary: 'Start consent-gated live desktop CUA session (fails closed without Windows GUI and vision provider)', tags: ['CUA'], responses: { '200': { description: 'Session outcome' }, '400': { description: 'Missing consent or goal' }, '409': { description: 'Session already active' }, '503': { description: 'Drivers or vision provider unavailable' } } },
      },
      '/api/jinky/cua/confirmations': {
        get: { summary: 'List pending high-impact CUA action confirmations', tags: ['CUA'], responses: { '200': { description: 'Pending confirmations' } } },
      },
      '/api/jinky/cua/confirmations/{id}': {
        post: { summary: 'Approve or decline a pending high-impact CUA action', tags: ['CUA'], responses: { '200': { description: 'Decision applied' }, '404': { description: 'Confirmation not found or expired' } } },
      },
      '/api/image-studio/vectorize': {
        post: { summary: 'Vectorize a raster PNG/JPEG/WebP image into safe static SVG paths using deterministic k-means quantization and contour tracing', tags: ['Image Studio'], responses: { '200': { description: 'Vectorized SVG markup, data URL and stats' }, '400': { description: 'Invalid image payload' }, '422': { description: 'Image could not be traced' } } },
      },
      '/api/video-studio/mux-audio': {
        post: { summary: 'Non-destructively mux a pinned Video Studio MP4 with a pinned AudioDeck/shared audio asset into a derived MP4 with preserved lineage', tags: ['Video Studio'], responses: { '200': { description: 'Derived MP4 asset reference and metadata' }, '400': { description: 'Invalid asset reference or options' } } },
      },
      '/api/gif-story/media/analyze': {
        post: { summary: 'Read-only FFprobe media analysis with warnings and recommended export format', tags: ['GIF Story'], responses: { '200': { description: 'Media analysis snapshot' }, '400': { description: 'Invalid upload or media payload' } } },
      },
      '/api/creative-assets/capabilities': {
        get: { summary: 'Read the 10-studio Shared Creative Asset capability matrix', tags: ['Creative Assets'], responses: { '200': { description: 'Studio capability matrix' } } },
      },
      '/api/creative-assets/verify-all': {
        post: { summary: 'Batch SHA-256 integrity scan across all registered Shared Creative Assets', tags: ['Creative Assets'], responses: { '200': { description: 'Aggregate health counts and per-asset results' } } },
      },
      '/api/unified-audio-deck/engines/kokoro-onnx-cpu/preview': {
        post: { summary: 'Local Kokoro CPU voice audition preview returning WAV audio bytes', tags: ['AudioDeck'], responses: { '200': { description: 'Audition WAV audio' }, '503': { description: 'Kokoro engine unavailable' } } },
      },
      '/api/stream-inject/capabilities': {
        get: { summary: 'Probe local FFmpeg encoders and filters for StreamInject rendering', tags: ['StreamInject'], responses: { '200': { description: 'FFmpeg capabilities' } } },
      },
      '/api/stream-inject/projects': {
        get: { summary: 'List saved StreamInject compositor projects', tags: ['StreamInject'], responses: { '200': { description: 'Project list' } } },
      },
      '/api/stream-inject/projects/{id}': {
        get: { summary: 'Read one StreamInject compositor project', tags: ['StreamInject'], responses: { '200': { description: 'Project record' } } },
        put: { summary: 'Create or update a StreamInject compositor project', tags: ['StreamInject'], responses: { '200': { description: 'Saved project' } } },
        delete: { summary: 'Delete a StreamInject compositor project', tags: ['StreamInject'], responses: { '200': { description: 'Deleted confirmation' } } },
      },
      '/api/stream-inject/preview-filtergraph': {
        post: { summary: 'Build preview FFmpeg filtergraph and SRT subtitles without rendering', tags: ['StreamInject'], responses: { '200': { description: 'Filtergraph preview' } } },
      },
      '/api/stream-inject/render': {
        post: { summary: 'Start a headless StreamInject MP4 render job', tags: ['StreamInject'], responses: { '202': { description: 'Queued render job' } } },
      },
      '/api/stream-inject/jobs': {
        get: { summary: 'List StreamInject render jobs and statuses', tags: ['StreamInject'], responses: { '200': { description: 'Render job list' } } },
      },
      '/api/stream-inject/jobs/{id}/cancel': {
        post: { summary: 'Cancel an active StreamInject render job', tags: ['StreamInject'], responses: { '200': { description: 'Cancellation result' } } },
      },
      '/api/stream-inject/events': {
        get: { summary: 'Read StreamInject Live Action Feed events', tags: ['StreamInject'], responses: { '200': { description: 'Event list' } } },
      },
      '/api/stream-inject/events/clear': {
        post: { summary: 'Clear StreamInject Live Action Feed events', tags: ['StreamInject'], responses: { '200': { description: 'Cleared confirmation' } } },
      },
      '/api/stream-inject/renders/{id}/download': {
        get: { summary: 'Download a completed StreamInject MP4 render', tags: ['StreamInject'], responses: { '200': { description: 'MP4 video stream' } } },
      },
      '/api/gif-story/projects/index': {
        get: { summary: 'Read-only bounded index of GIF Story projects', tags: ['GIF Story'], responses: { '200': { description: 'Project index' } } },
      },
      '/api/gif-story/live/run-status': {
        get: { summary: 'Read-only bounded GIF Story live generation progress', tags: ['GIF Story'], responses: { '200': { description: 'Run progress snapshot' } } },
      },
      '/api/unified-audio-deck/projects/index': {
        get: { summary: 'Read-only bounded index of AudioDeck projects (no script text)', tags: ['AudioDeck'], responses: { '200': { description: 'Project index' } } },
      },
      '/api/unified-audio-deck/projects/{id}/summary': {
        get: { summary: 'Read-only AudioDeck project counts and job-state totals', tags: ['AudioDeck'], responses: { '200': { description: 'Project summary' } } },
      },
      '/api/unified-audio-deck/projects/{id}/outline': {
        get: { summary: 'Read-only paginated AudioDeck scene, row-status, and speaker outline', tags: ['AudioDeck'], responses: { '200': { description: 'Project outline' } } },
      },
      '/api/unified-audio-deck/projects/{id}/recovery': {
        get: { summary: 'Read-only AudioDeck backup recovery validation status', tags: ['AudioDeck'], responses: { '200': { description: 'Recovery status' } } },
      },
      '/api/unified-audio-deck/projects/{id}/jobs/{jobId}': {
        get: { summary: 'Read-only AudioDeck speech-generation job metadata', tags: ['AudioDeck'], responses: { '200': { description: 'Job status' } } },
      },
      '/api/debug/logs': {
        get: { summary: 'Redacted debug log ring buffer', tags: ['Diagnostics'], responses: { '200': { description: 'Log entries and counts' } } },
      },
      '/api/debug/support-bundle': {
        get: { summary: 'Download redacted diagnostics support bundle', tags: ['Diagnostics'], responses: { '200': { description: 'JSON bundle' } } },
      },
      '/api/jinky/tasks/catalogue': {
        get: { summary: 'List registered Jinky task executors and capability readiness', tags: ['Jinky'], responses: { '200': { description: 'Executor catalogue' } } },
      },
      '/api/jinky/tasks/jobs/{baseJobId}/compare/{candidateJobId}': {
        get: { summary: 'Read-only side-by-side comparison of two persisted Jinky task job runs', tags: ['Jinky'], responses: { '200': { description: 'Run comparison delta' }, '404': { description: 'Job not found' } } },
      },
      '/api/stream-inject/upload': {
        post: { summary: 'Validated multipart media/audio upload registered as a pinned Creative Asset', tags: ['StreamInject'], responses: { '200': { description: 'Registered upload metadata' } } },
      },
    },
  };
}

export function registerPhase24SystemHubServices(app: Express, deps: Phase24SystemHubDeps): void {
  app.get('/api/system-hub/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'System Hub access is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      const status = await collectSystemHubStatus();
      return res.json(status);
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'System Hub status unavailable.' });
    }
  });

  app.post('/api/system-hub/vram-guard/trigger', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'VRAMGuard control is available only on this PC.' });
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const state = triggerVramGuardBreath(reason);
    res.setHeader('Cache-Control', 'no-store');
    return res.json(state);
  });

  app.get('/api/system-hub/events', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'System Hub events are available only on this PC.' });
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ events: getSystemHubEvents(limit) });
  });

  app.post('/api/system-hub/events/clear', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'System Hub events are available only on this PC.' });
    clearSystemHubEvents();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ cleared: true });
  });

  app.get('/api/metrics', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).type('text/plain').send('Metrics are available only on this PC.\n');
    try {
      const metrics = await buildPrometheusMetrics(deps.getDebugLogCounts?.());
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
      return res.send(metrics);
    } catch (error) {
      return res.status(503).type('text/plain').send(`# ERROR: ${error instanceof Error ? error.message : 'Metrics unavailable'}\n`);
    }
  });

  app.get('/api/openapi.json', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'OpenAPI spec is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json(buildOpenApiSpec());
  });
}
