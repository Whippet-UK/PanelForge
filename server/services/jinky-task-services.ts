import type { Express, Request, Response } from 'express';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { buildJinkyContinuationPlan, compareJinkyTaskRuns, planJinkyTaskResume, type JinkyAssetIntegrityCheck } from './jinky-task-resume.ts';
import { resolveCreativeAssetFile } from './creative-asset-services.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth, listRegisteredCreativeCapabilities } from './jinky-capability-registry.ts';
import { registerJinkyAudioDeckTaskExecutor } from './jinky-audio-deck-task-adapter.ts';
import { registerJinkyAudioDeckProjectSummaryExecutor } from './jinky-audio-deck-project-summary-adapter.ts';
import { registerJinkyAudioDeckJobStatusExecutor } from './jinky-audio-deck-job-status-adapter.ts';
import { registerJinkyAudioDeckProjectIndexExecutor } from './jinky-audio-deck-project-index-adapter.ts';
import { registerJinkyAudioDeckRecoveryStatusExecutor } from './jinky-audio-deck-recovery-status-adapter.ts';
import { registerJinkyAudioDeckAddSceneExecutor } from './jinky-audio-deck-add-scene-adapter.ts';
import { registerJinkyAudioDeckAddScriptRowExecutor } from './jinky-audio-deck-add-script-row-adapter.ts';
import { registerJinkyAudioDeckAddSpeakerExecutor } from './jinky-audio-deck-add-speaker-adapter.ts';
import { registerJinkyAudioDeckProjectOutlineExecutor } from './jinky-audio-deck-project-outline-adapter.ts';
import { registerJinkyAudioDeckMarkScriptRowReadyExecutor } from './jinky-audio-deck-mark-script-row-ready-adapter.ts';
import { registerJinkyAudioDeckGenerateScriptRowExecutor } from './jinky-audio-deck-generate-script-row-adapter.ts';
import { registerJinkyAudioDeckCancelGenerationExecutor } from './jinky-audio-deck-cancel-generation-adapter.ts';
import { registerJinkyBlenderPrimitivePresetExecutor } from './jinky-blender-sphere-preset-adapter.ts';
import { registerJinkyBlenderStyledAssetExecutor } from './jinky-blender-render-preset-adapter.ts';
import { registerJinkyBlenderSceneExecutor } from './jinky-blender-scene-adapter.ts';
import { registerJinkyBlenderStatusExecutor } from './jinky-blender-status-adapter.ts';
import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { registerJinkyMusicStudioStatusExecutor } from './jinky-music-studio-status-adapter.ts';
import {
  createJinkyMusicStudioEnginesExecutor,
  createJinkyMusicStudioTracksExecutor,
  registerJinkyMusicStudioEnginesExecutor,
  registerJinkyMusicStudioTracksExecutor,
} from './jinky-music-studio-inventory-adapter.ts';
import { registerJinkyRenderStudioStatusExecutor } from './jinky-render-studio-status-adapter.ts';
import { registerJinkyRenderStudioGenerateExecutor } from './jinky-render-studio-generate-adapter.ts';
import { registerJinkyImageStudioStatusExecutor } from './jinky-image-studio-status-adapter.ts';
import { registerJinkyImageStudioTaskExecutor } from './jinky-image-studio-task-adapter.ts';
import { registerJinkyCreativeAssetInspectExecutor } from './jinky-creative-asset-inspect-adapter.ts';
import { registerJinkyCreativeAssetVerifyExecutor } from './jinky-creative-asset-verify-adapter.ts';
import { inspectAllStudiosHealth } from './jinky-studio-health.ts';
import {
  getActiveCuaSession,
  getCuaRuntimeStatusAsync,
  listPendingCuaConfirmations,
  resolvePendingCuaConfirmation,
  runCuaDryRunPreview,
  runLiveCuaSession,
  stopActiveCuaSession,
} from './cua/cua-orchestrator.ts';
import { clearCuaAuditEntries, listCuaAuditEntries } from './cua/cua-audit.ts';
import { registerJinkyGifStoryStatusExecutor } from './jinky-gif-story-status-adapter.ts';
import { registerJinkyGifStoryRunStatusExecutor } from './jinky-gif-story-run-status-adapter.ts';
import { registerJinkyGifStoryProjectsExecutor } from './jinky-gif-story-projects-adapter.ts';
import { registerJinkyGifStoryGeneratePanelExecutor } from './jinky-gif-story-generate-panel-adapter.ts';
import {
  createJinkyStreamInjectProjectsExecutor,
  createJinkyStreamInjectStatusExecutor,
  registerJinkyStreamInjectProjectsExecutor,
  registerJinkyStreamInjectStatusExecutor,
} from './jinky-stream-inject-adapter.ts';
import { registerJinkyMusicStudioGenerateExecutor } from './jinky-music-studio-generate-adapter.ts';
import { registerJinkyMusicStudioCancelExecutor } from './jinky-music-studio-cancel-adapter.ts';
import { registerJinkyImageStudioInpaintExecutor } from './jinky-image-studio-inpaint-adapter.ts';
import { registerJinkyImageStudioVectorizeExecutor } from './jinky-image-studio-vectorize-adapter.ts';
import { registerJinkyWebsiteBuilderExecutor } from './jinky-website-builder-adapter.ts';
import { registerJinkyGameBuilderExecutor } from './jinky-game-starter-adapter.ts';
import { registerJinkyRenderStudioEditExecutor } from './jinky-render-studio-edit-adapter.ts';
import { registerJinkyRenderStudioSetModelExecutor } from './jinky-render-studio-model-adapter.ts';
import { registerJinkyRenderStudioInpaintExecutor } from './jinky-render-studio-inpaint-adapter.ts';
import { registerJinkyGifStoryStoryboardExecutor } from './jinky-gif-story-storyboard-adapter.ts';
import { registerJinkyGifStoryExportExecutor } from './jinky-gif-story-export-adapter.ts';
import { registerJinkyGifStoryCancelExportExecutor } from './jinky-gif-story-cancel-adapter.ts';
import { registerJinkyGifStoryInterpolateExecutor } from './jinky-gif-story-interpolate-adapter.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, listRegisteredJinkyTaskExecutors } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, clearJinkyTaskJobs, createJinkyTaskJob, deleteJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs, recordJinkyTaskNodeOutput, sanitizeJinkyNodeOutputSummary } from './jinky-task-job-store.ts';

let audioDeckExecutorUnregister: (() => void) | null = null;
let audioDeckSummaryExecutorUnregister: (() => void) | null = null;
let audioDeckJobStatusExecutorUnregister: (() => void) | null = null;
let audioDeckProjectIndexExecutorUnregister: (() => void) | null = null;
let audioDeckRecoveryStatusExecutorUnregister: (() => void) | null = null;
let audioDeckAddSceneExecutorUnregister: (() => void) | null = null;
let audioDeckAddScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckAddSpeakerExecutorUnregister: (() => void) | null = null;
let audioDeckProjectOutlineExecutorUnregister: (() => void) | null = null;
let audioDeckMarkScriptRowReadyExecutorUnregister: (() => void) | null = null;
let audioDeckGenerateScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckCancelGenerationExecutorUnregister: (() => void) | null = null;
let blenderPrimitivePresetExecutorUnregister: (() => void) | null = null;
let blenderStyledAssetExecutorUnregister: (() => void) | null = null;
let blenderSceneExecutorUnregister: (() => void) | null = null;
let blenderStatusExecutorUnregister: (() => void) | null = null;
let musicStudioStatusExecutorUnregister: (() => void) | null = null;
let musicStudioEnginesExecutorUnregister: (() => void) | null = null;
let musicStudioTracksExecutorUnregister: (() => void) | null = null;
let renderStudioStatusExecutorUnregister: (() => void) | null = null;
let renderStudioGenerateExecutorUnregister: (() => void) | null = null;
let imageStudioStatusExecutorUnregister: (() => void) | null = null;
let imageStudioGenerateExecutorUnregister: (() => void) | null = null;
let creativeAssetInspectExecutorUnregister: (() => void) | null = null;
let creativeAssetVerifyExecutorUnregister: (() => void) | null = null;
let gifStoryStatusExecutorUnregister: (() => void) | null = null;
let gifStoryRunStatusExecutorUnregister: (() => void) | null = null;
let gifStoryProjectsExecutorUnregister: (() => void) | null = null;
let gifStoryGeneratePanelExecutorUnregister: (() => void) | null = null;
let streamInjectStatusExecutorUnregister: (() => void) | null = null;
let streamInjectProjectsExecutorUnregister: (() => void) | null = null;
let musicStudioGenerateExecutorUnregister: (() => void) | null = null;
let musicStudioCancelExecutorUnregister: (() => void) | null = null;
let imageStudioInpaintExecutorUnregister: (() => void) | null = null;
let imageStudioVectorizeExecutorUnregister: (() => void) | null = null;
let websiteBuilderExecutorUnregister: (() => void) | null = null;
let gameBuilderExecutorUnregister: (() => void) | null = null;
let renderStudioEditExecutorUnregister: (() => void) | null = null;
let renderStudioSetModelExecutorUnregister: (() => void) | null = null;
let renderStudioInpaintExecutorUnregister: (() => void) | null = null;
let gifStoryStoryboardExecutorUnregister: (() => void) | null = null;
let gifStoryExportExecutorUnregister: (() => void) | null = null;
let gifStoryCancelExportExecutorUnregister: (() => void) | null = null;
let gifStoryInterpolateExecutorUnregister: (() => void) | null = null;

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {
  if (!audioDeckExecutorUnregister) audioDeckExecutorUnregister = registerJinkyAudioDeckTaskExecutor();
  if (!audioDeckSummaryExecutorUnregister) audioDeckSummaryExecutorUnregister = registerJinkyAudioDeckProjectSummaryExecutor();
  if (!audioDeckJobStatusExecutorUnregister) audioDeckJobStatusExecutorUnregister = registerJinkyAudioDeckJobStatusExecutor();
  if (!audioDeckProjectIndexExecutorUnregister) audioDeckProjectIndexExecutorUnregister = registerJinkyAudioDeckProjectIndexExecutor();
  if (!audioDeckRecoveryStatusExecutorUnregister) audioDeckRecoveryStatusExecutorUnregister = registerJinkyAudioDeckRecoveryStatusExecutor();
  if (!audioDeckAddSceneExecutorUnregister) audioDeckAddSceneExecutorUnregister = registerJinkyAudioDeckAddSceneExecutor();
  if (!audioDeckAddScriptRowExecutorUnregister) audioDeckAddScriptRowExecutorUnregister = registerJinkyAudioDeckAddScriptRowExecutor();
  if (!audioDeckAddSpeakerExecutorUnregister) audioDeckAddSpeakerExecutorUnregister = registerJinkyAudioDeckAddSpeakerExecutor();
  if (!audioDeckProjectOutlineExecutorUnregister) audioDeckProjectOutlineExecutorUnregister = registerJinkyAudioDeckProjectOutlineExecutor();
  if (!audioDeckMarkScriptRowReadyExecutorUnregister) audioDeckMarkScriptRowReadyExecutorUnregister = registerJinkyAudioDeckMarkScriptRowReadyExecutor();
  if (!audioDeckGenerateScriptRowExecutorUnregister) audioDeckGenerateScriptRowExecutorUnregister = registerJinkyAudioDeckGenerateScriptRowExecutor();
  if (!audioDeckCancelGenerationExecutorUnregister) audioDeckCancelGenerationExecutorUnregister = registerJinkyAudioDeckCancelGenerationExecutor();
  if (!blenderPrimitivePresetExecutorUnregister) blenderPrimitivePresetExecutorUnregister = registerJinkyBlenderPrimitivePresetExecutor();
  if (!blenderStyledAssetExecutorUnregister) blenderStyledAssetExecutorUnregister = registerJinkyBlenderStyledAssetExecutor();
  if (!blenderSceneExecutorUnregister) blenderSceneExecutorUnregister = registerJinkyBlenderSceneExecutor();
  if (!blenderStatusExecutorUnregister) blenderStatusExecutorUnregister = registerJinkyBlenderStatusExecutor();
  if (!gifStoryStatusExecutorUnregister) gifStoryStatusExecutorUnregister = registerJinkyGifStoryStatusExecutor();
  if (!gifStoryRunStatusExecutorUnregister) gifStoryRunStatusExecutorUnregister = registerJinkyGifStoryRunStatusExecutor();
  if (!gifStoryProjectsExecutorUnregister) gifStoryProjectsExecutorUnregister = registerJinkyGifStoryProjectsExecutor();
  if (!gifStoryGeneratePanelExecutorUnregister) gifStoryGeneratePanelExecutorUnregister = registerJinkyGifStoryGeneratePanelExecutor();
  if (!streamInjectStatusExecutorUnregister) streamInjectStatusExecutorUnregister = registerJinkyStreamInjectStatusExecutor();
  if (!streamInjectProjectsExecutorUnregister) streamInjectProjectsExecutorUnregister = registerJinkyStreamInjectProjectsExecutor();
  if (!renderStudioStatusExecutorUnregister) renderStudioStatusExecutorUnregister = registerJinkyRenderStudioStatusExecutor();
  if (!renderStudioGenerateExecutorUnregister) renderStudioGenerateExecutorUnregister = registerJinkyRenderStudioGenerateExecutor();
  if (!imageStudioStatusExecutorUnregister) imageStudioStatusExecutorUnregister = registerJinkyImageStudioStatusExecutor();
  if (!imageStudioGenerateExecutorUnregister) imageStudioGenerateExecutorUnregister = registerJinkyImageStudioTaskExecutor();
  if (!creativeAssetInspectExecutorUnregister) creativeAssetInspectExecutorUnregister = registerJinkyCreativeAssetInspectExecutor();
  if (!creativeAssetVerifyExecutorUnregister) creativeAssetVerifyExecutorUnregister = registerJinkyCreativeAssetVerifyExecutor();
  if (!musicStudioStatusExecutorUnregister) musicStudioStatusExecutorUnregister = registerJinkyMusicStudioStatusExecutor();
  if (!musicStudioEnginesExecutorUnregister) musicStudioEnginesExecutorUnregister = registerJinkyMusicStudioEnginesExecutor();
  if (!musicStudioTracksExecutorUnregister) musicStudioTracksExecutorUnregister = registerJinkyMusicStudioTracksExecutor();
  if (!musicStudioGenerateExecutorUnregister) musicStudioGenerateExecutorUnregister = registerJinkyMusicStudioGenerateExecutor();
  if (!musicStudioCancelExecutorUnregister) musicStudioCancelExecutorUnregister = registerJinkyMusicStudioCancelExecutor();
  if (!imageStudioInpaintExecutorUnregister) imageStudioInpaintExecutorUnregister = registerJinkyImageStudioInpaintExecutor();
  if (!imageStudioVectorizeExecutorUnregister) imageStudioVectorizeExecutorUnregister = registerJinkyImageStudioVectorizeExecutor();
  if (!websiteBuilderExecutorUnregister) websiteBuilderExecutorUnregister = registerJinkyWebsiteBuilderExecutor();
  if (!gameBuilderExecutorUnregister) gameBuilderExecutorUnregister = registerJinkyGameBuilderExecutor();
  if (!renderStudioEditExecutorUnregister) renderStudioEditExecutorUnregister = registerJinkyRenderStudioEditExecutor();
  if (!renderStudioSetModelExecutorUnregister) renderStudioSetModelExecutorUnregister = registerJinkyRenderStudioSetModelExecutor();
  if (!renderStudioInpaintExecutorUnregister) renderStudioInpaintExecutorUnregister = registerJinkyRenderStudioInpaintExecutor();
  if (!gifStoryStoryboardExecutorUnregister) gifStoryStoryboardExecutorUnregister = registerJinkyGifStoryStoryboardExecutor();
  if (!gifStoryExportExecutorUnregister) gifStoryExportExecutorUnregister = registerJinkyGifStoryExportExecutor();
  if (!gifStoryCancelExportExecutorUnregister) gifStoryCancelExportExecutorUnregister = registerJinkyGifStoryCancelExportExecutor();
  if (!gifStoryInterpolateExecutorUnregister) gifStoryInterpolateExecutorUnregister = registerJinkyGifStoryInterpolateExecutor();
  app.get('/api/jinky/tasks/catalogue', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task route catalogue is available only on this PC.' });
    const registeredExecutors = listRegisteredJinkyTaskExecutors();
    const executorKeys = new Set(registeredExecutors.map(item => `${item.capabilityId}:${item.operation}`));
    const capabilities = await Promise.all(listRegisteredCreativeCapabilities().map(async capability => ({
      id: capability.id,
      health: await inspectCapabilityHealth(capability),
      purpose: capability.purpose,
      availability: capability.availability,
      permission: capability.permission,
      dependencies: capability.dependencies,
      notes: capability.notes,
      operations: capability.operations.map(operation => ({
        id: operation,
        executorRegistered: executorKeys.has(`${capability.id}:${operation}`),
      })),
    })));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ checkedAt: new Date().toISOString(), capabilities, registeredExecutorCount: registeredExecutors.length });
  });

  app.get('/api/jinky/blender/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Blender status inspection is available only on this PC.' });
    try {
      const status = await blenderPresetStatus();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status });
    } catch {
      return res.status(503).json({ error: 'Blender status inspection is unavailable.' });
    }
  });

  app.get('/api/jinky/studios/health', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Studio health inspection is available only on this PC.' });
    try {
      const health = await inspectAllStudiosHealth();
      res.setHeader('Cache-Control', 'no-store');
      return res.json(health);
    } catch {
      return res.status(503).json({ error: 'Studio health inspection is unavailable.' });
    }
  });

  app.get('/api/jinky/stream-inject/summary', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'StreamInject summary inspection is available only on this PC.' });
    const parsedPort = Number(process.env.PORT || 3000);
    const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
    const baseUrl = `http://127.0.0.1:${port}`;
    const statusExec = createJinkyStreamInjectStatusExecutor(baseUrl);
    const projectsExec = createJinkyStreamInjectProjectsExecutor(baseUrl);
    const noopProgress = () => undefined;
    const [statusSettled, projectsSettled] = await Promise.allSettled([
      statusExec({ id: 'stream-inject-status', capabilityId: 'stream-inject-read', operation: 'stream-inject-status', purpose: 'Inspect StreamInject FFmpeg readiness', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['status'] }, { dependencyResults: new Map(), onProgress: noopProgress }),
      projectsExec({ id: 'stream-inject-projects', capabilityId: 'stream-inject-read', operation: 'stream-inject-projects', purpose: 'Inspect StreamInject project index', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['project-index'] }, { dependencyResults: new Map(), onProgress: noopProgress }),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      checkedAt: new Date().toISOString(),
      status: statusSettled.status === 'fulfilled' ? (statusSettled.value as Record<string, unknown>).status ?? null : null,
      canRenderMp4: statusSettled.status === 'fulfilled' ? Boolean((statusSettled.value as Record<string, unknown>).canRenderMp4) : false,
      statusError: statusSettled.status === 'rejected' ? 'StreamInject capabilities are unavailable.' : null,
      projects: projectsSettled.status === 'fulfilled' ? (projectsSettled.value as Record<string, unknown>).projects ?? [] : [],
      totalProjects: projectsSettled.status === 'fulfilled' ? Number((projectsSettled.value as Record<string, unknown>).totalCount ?? 0) : 0,
      seeded: projectsSettled.status === 'fulfilled' ? Boolean((projectsSettled.value as Record<string, unknown>).seeded) : false,
      projectsTruncated: projectsSettled.status === 'fulfilled' ? Boolean((projectsSettled.value as Record<string, unknown>).truncated) : false,
      projectsError: projectsSettled.status === 'rejected' ? 'StreamInject project index is unavailable.' : null,
    });
  });

  app.get('/api/jinky/music-studio/inventory', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Music Studio inventory inspection is available only on this PC.' });
    const parsedPort = Number(process.env.PORT || 3000);
    const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
    const baseUrl = `http://127.0.0.1:${port}`;
    const enginesExec = createJinkyMusicStudioEnginesExecutor(baseUrl);
    const tracksExec = createJinkyMusicStudioTracksExecutor(baseUrl);
    const noopProgress = () => undefined;
    const [enginesSettled, tracksSettled] = await Promise.allSettled([
      enginesExec({ id: 'music-engines', capabilityId: 'music-studio-read', operation: 'inspect-engines', purpose: 'Inspect cached Music Studio engines', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['model-inventory'] }, { dependencyResults: new Map(), onProgress: noopProgress }),
      tracksExec({ id: 'music-tracks', capabilityId: 'music-studio-read', operation: 'inspect-tracks', purpose: 'Inspect Music Studio track library', dependsOn: [], inputAssets: [], inputs: { limit: 30 }, outputFormats: ['track-inventory'] }, { dependencyResults: new Map(), onProgress: noopProgress }),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      checkedAt: new Date().toISOString(),
      engines: enginesSettled.status === 'fulfilled' ? (enginesSettled.value as Record<string, unknown>).engines ?? null : null,
      enginesError: enginesSettled.status === 'rejected' ? 'Music Studio engine status is unavailable.' : null,
      tracks: tracksSettled.status === 'fulfilled' ? (tracksSettled.value as Record<string, unknown>).tracks ?? [] : [],
      totalTracks: tracksSettled.status === 'fulfilled' ? Number((tracksSettled.value as Record<string, unknown>).totalCount ?? 0) : 0,
      tracksTruncated: tracksSettled.status === 'fulfilled' ? Boolean((tracksSettled.value as Record<string, unknown>).truncated) : false,
      tracksError: tracksSettled.status === 'rejected' ? 'Music Studio track library is unavailable.' : null,
    });
  });

  app.get('/api/jinky/cua/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA status inspection is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    const forceRefresh = req.query.refresh === '1';
    return res.json(await getCuaRuntimeStatusAsync(forceRefresh));
  });

  app.get('/api/jinky/cua/audit', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA audit history is available only on this PC.' });
    const limit = Number(req.query.limit);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ entries: listCuaAuditEntries(Number.isFinite(limit) && limit > 0 ? limit : 50) });
  });

  app.post('/api/jinky/cua/stop', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA emergency stop is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json(stopActiveCuaSession());
  });

  app.post('/api/jinky/cua/dry-run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA dry-run verification is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      const result = await runCuaDryRunPreview({
        goal: typeof req.body?.goal === 'string' ? req.body.goal : undefined,
        windowTitle: typeof req.body?.windowTitle === 'string' ? req.body.windowTitle : undefined,
        x: typeof req.body?.x === 'number' ? req.body.x : undefined,
        y: typeof req.body?.y === 'number' ? req.body.y : undefined,
      });
      return res.json(result);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to run CUA dry-run preview.' });
    }
  });

  app.post('/api/jinky/cua/audit/clear', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA audit controls are available only on this PC.' });
    clearCuaAuditEntries();
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ cleared: true });
  });

  app.get('/api/jinky/cua/confirmations', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA confirmations are available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ confirmations: listPendingCuaConfirmations() });
  });

  app.post('/api/jinky/cua/confirmations/:id', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'CUA confirmations are available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    const approved = req.body?.approved;
    if (typeof approved !== 'boolean') {
      return res.status(400).json({ error: 'Confirmation decision requires boolean approved: true or false.' });
    }
    const result = resolvePendingCuaConfirmation(String(req.params.id || ''), approved);
    if (!result.resolved) {
      return res.status(404).json({ error: 'Pending CUA confirmation was not found or has expired.' });
    }
    return res.json(result);
  });

  app.post('/api/jinky/cua/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Live CUA desktop control is available only on this PC.' });
    res.setHeader('Cache-Control', 'no-store');
    if (req.body?.confirmLiveControl !== true) {
      return res.status(400).json({ error: 'Live desktop control requires explicit consent (confirmLiveControl: true).' });
    }
    const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim() : '';
    if (!goal) {
      return res.status(400).json({ error: 'Live CUA session requires a non-empty goal.' });
    }
    if (getActiveCuaSession()) {
      return res.status(409).json({ error: 'A CUA session is already active. Stop it before starting another.' });
    }
    try {
      const result = await runLiveCuaSession({
        goal,
        monitorId: typeof req.body?.monitorId === 'string' ? req.body.monitorId : undefined,
        maxSteps: typeof req.body?.maxSteps === 'number' ? req.body.maxSteps : undefined,
        confirmLiveControl: true,
      });
      if (result.status === 'unavailable') {
        return res.status(503).json(result);
      }
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to start live CUA session.';
      return res.status(400).json({ error: message });
    }
  });

  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.post('/api/jinky/tasks/jobs/clear', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history controls are available only on this PC.' });
    const result = await clearJinkyTaskJobs();
    deps.appendDebugLog?.('Jinky / Project tools', 'info', `Cleared ${result.clearedCount} task history record(s).`, result.keptRunningCount > 0 ? `Kept ${result.keptRunningCount} running job(s).` : undefined);
    return res.json({ cleared: true, ...result });
  });

  app.delete('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history controls are available only on this PC.' });
    const result = await deleteJinkyTaskJob(req.params.jobId);
    if (result === 'not-found') return res.status(404).json({ error: 'Task history record was not found.' });
    if (result === 'running') return res.status(409).json({ error: 'Cannot delete a running task job.' });
    return res.json({ deleted: true, jobId: req.params.jobId });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
  });

  // Read-only: describes where an interrupted task stands. It never starts, re-runs or approves anything.
  app.get('/api/jinky/tasks/jobs/:jobId/resume-plan', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    res.setHeader('Cache-Control', 'no-store');
    const resumePlan = planJinkyTaskResume(job);
    return res.json({
      resumePlan: {
        ...resumePlan,
        hasPlanSnapshot: Boolean(job.planSnapshot),
        parentJobId: job.parentJobId ?? null,
        skippedNodeIds: job.skippedNodeIds ?? [],
      },
    });
  });

  // Verifies retained asset hashes, builds a fresh self-contained continuation DAG, and issues a
  // fresh one-use approval ticket. Never auto-executes any step.
  app.post('/api/jinky/tasks/jobs/:jobId/prepare-resume', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task continuation is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });

    const assetChecks = new Map<string, JinkyAssetIntegrityCheck>();
    if (job.nodeOutputs && typeof job.nodeOutputs === 'object') {
      for (const output of Object.values(job.nodeOutputs)) {
        for (const asset of output?.assets ?? []) {
          const key = `${asset.assetId}@${asset.version}`;
          if (assetChecks.has(key)) continue;
          try {
            const resolved = await resolveCreativeAssetFile(asset.assetId, asset.version);
            const matchesHash = resolved.record.sha256.toLowerCase() === asset.sha256.toLowerCase();
            assetChecks.set(key, {
              assetId: asset.assetId,
              version: asset.version,
              expectedSha256: asset.sha256,
              verified: matchesHash,
              ...(matchesHash ? {} : { reason: 'Recorded SHA-256 does not match the registered asset version.' }),
            });
          } catch (error) {
            assetChecks.set(key, {
              assetId: asset.assetId,
              version: asset.version,
              expectedSha256: asset.sha256,
              verified: false,
              reason: error instanceof Error ? error.message.slice(0, 200) : 'Asset could not be verified.',
            });
          }
        }
      }
    }

    const retryNodeIds = Array.isArray(req.body?.retryNodeIds)
      ? req.body.retryNodeIds.filter((id: unknown): id is string => typeof id === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(id)).slice(0, 12)
      : undefined;
    const skipAssetlessCompleted = typeof req.body?.skipAssetlessCompleted === 'boolean' ? req.body.skipAssetlessCompleted : true;

    const continuation = buildJinkyContinuationPlan(job, {
      retryNodeIds,
      skipAssetlessCompleted,
      assetChecks,
    });
    if (!continuation.ok) {
      return res.status(409).json({ ok: false, error: continuation.reason, missingAssetRefs: continuation.missingAssetRefs ?? [] });
    }

    const preview = validateJinkyTaskPlan(continuation.plan);
    if (!preview.ok) {
      return res.status(400).json({ ok: false, error: 'Continuation plan failed validation.', errors: preview.errors });
    }

    try {
      const ticket = prepareJinkyTaskApproval(preview, Date.now(), {
        parentJobId: job.id,
        skippedNodeIds: continuation.skippedNodeIds,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({
        ...ticket,
        preview,
        continuation: {
          parentJobId: continuation.parentJobId,
          skippedNodeIds: continuation.skippedNodeIds,
          rerunNodeIds: continuation.rerunNodeIds,
          verifyFirstNodeIds: continuation.verifyFirstNodeIds,
          assetChecks: continuation.assetChecks,
          warnings: continuation.warnings,
          requiresFreshApproval: true,
          autoExecutes: false,
        },
      });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare continuation approval.' });
    }
  });

  // Read-only side-by-side comparison of two recorded task runs.
  app.get('/api/jinky/tasks/jobs/:baseJobId/compare/:candidateJobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const [base, candidate] = await Promise.all([
      getJinkyTaskJob(req.params.baseJobId),
      getJinkyTaskJob(req.params.candidateJobId),
    ]);
    if (!base || !candidate) return res.status(404).json({ error: 'One or both task history records were not found.' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ comparison: compareJinkyTaskRuns(base, candidate) });
  });

  app.post('/api/jinky/tasks/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const preview = validateJinkyTaskPlan(req.body?.plan);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  // Advisory All-in-One multi-stage DAG proposal enriched with live read-only health probes.
  app.post('/api/jinky/tasks/propose-dag', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky DAG planning is available only on this PC.' });
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length > 6000) {
      return res.status(400).json({ ok: false, error: 'A creative brief between 1 and 6000 characters is required.' });
    }
    const proposal = proposeJinkyAllInOneDag(prompt, listRegisteredJinkyTaskExecutors());
    const healthByCapability = new Map<string, 'available' | 'unavailable' | 'unknown'>();
    const enrichedReadiness = await Promise.all(proposal.nodeReadiness.map(async item => {
      let health = healthByCapability.get(item.capabilityId);
      if (!health) {
        const cap = getRegisteredCreativeCapability(item.capabilityId);
        health = cap ? await inspectCapabilityHealth(cap) : 'unknown';
        healthByCapability.set(item.capabilityId, health);
      }
      return { ...item, health };
    }));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(proposal.ok ? 200 : 422).json({
      ...proposal,
      nodeReadiness: enrichedReadiness,
    });
  });

  const approve = async (req: Request, res: Response, stream: boolean) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    let job;
    try {
      job = await createJinkyTaskJob({
        summary: approval.preview.plan.summary,
        capabilityIds: approval.preview.plan.nodes.map(node => node.capabilityId),
        nodeIds: approval.preview.executionOrder,
        parentJobId: approval.metadata?.parentJobId,
        skippedNodeIds: approval.metadata?.skippedNodeIds,
        planSnapshot: approval.preview.plan,
      });
    } catch (error) {
      deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to create the local task history record.', error instanceof Error ? error.message : 'task-history-error');
      return res.status(503).json({ error: 'Task history storage is unavailable; no task nodes were started.', code: 'task-history-unavailable' });
    }

    if (stream) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (!stream || res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvent('job', { jobId: job.id, status: job.status, createdAt: job.createdAt });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    const allowLowResources = req.body?.allowLowResources === true;
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        allowLowResources,
        signal: controller.signal,
        onNodeComplete: info => {
          const summary = sanitizeJinkyNodeOutputSummary(info);
          void recordJinkyTaskNodeOutput(job.id, info.nodeId, summary).catch(error =>
            deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist completed node output summary.', error instanceof Error ? error.message : 'task-output-write-error'),
          );
        },
        onProgress: progress => {
          void appendJinkyTaskJobProgress(job.id, progress).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist task progress.', error instanceof Error ? error.message : 'task-history-write-error'));
          deps.appendDebugLog?.(
            'Jinky / Project tools',
            progress.stage === 'failed' ? 'error' : 'info',
            progress.message,
            JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
          );
          sendEvent('progress', progress);
        },
      });
      await finishJinkyTaskJob(job.id, 'completed', { completedNodeIds: result.completedNodeIds, message: 'Task execution completed.' }).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist the completed task state.', error instanceof Error ? error.message : 'task-history-write-error'));
      const payload = { ok: true, approved: true, jobId: job.id, result };
      if (stream) {
        sendEvent('complete', payload);
        res.end();
        return;
      }
      return res.json(payload);
    } catch (error) {
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        await finishJinkyTaskJob(job.id, 'cancelled', { errorCode: 'cancelled', message: 'Task cancelled after the client disconnected.' }).catch(() => undefined);
        return;
      }
      await finishJinkyTaskJob(job.id, taskError?.code === 'cancelled' ? 'cancelled' : 'failed', {
        errorCode: taskError?.code || 'execution-failed',
        message: taskError?.message || 'Jinky task execution failed.',
      }).catch(() => undefined);
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      const canOverrideResources = Boolean(taskError?.code === 'resource-unavailable' && taskError.canOverrideResources);
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed', canOverrideResources });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed', canOverrideResources });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}
