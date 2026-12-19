# PanelForge exact source archive — v1.6.223

Exact complete file contents read back from branch phase-23/jinky-blender-sphere-task. These snapshots are historical evidence; current source remains in the corresponding project paths.


## `server/services/jinky-blender-presets.ts`

````text
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getJinkyProjectAssetsRoot, getJinkyProjectRecord, writeJinkyProjectRecord } from './jinky-project-services.ts';
import { registerCreativeAssetFile } from './creative-asset-services.ts';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./scripts/jinky_blender_primitive.py', import.meta.url));
let busy = false;

export async function blenderPresetStatus() {
  const executable = process.env.BLENDER_PATH;
  if (!executable || !path.isAbsolute(executable)) return { available: false, reason: 'Set BLENDER_PATH to the absolute Blender executable path.' };
  try {
    const stat = await fs.stat(executable);
    if (!stat.isFile()) throw new Error('Not a file');
    return { available: true, reason: 'Executable found; runtime compatibility is not yet verified.' };
  } catch { return { available: false, reason: 'Configured Blender executable was not found.' }; }
}

export async function createBlenderPreset(projectId: string, mode: unknown, signal?: AbortSignal) {
  if (mode !== '2d_sprite' && mode !== '3d_glb' && mode !== 'both') throw new Error('Invalid preset mode.');
  if (busy) throw new Error('Another Blender preset is running.');
  busy = true;
  try {
    if (signal?.aborted) throw new Error('Blender preset was cancelled before dispatch.');
    const status = await blenderPresetStatus();
    if (!status.available) throw new Error(status.reason);
    const project = await getJinkyProjectRecord(projectId);
    const expectedOutputs = mode === 'both' ? 2 : 1;
    if (project.assets.length + expectedOutputs > 500) throw new Error('Project asset limit would be exceeded by this Blender preset.');
    const root = await getJinkyProjectAssetsRoot(projectId);
    const jobId = randomUUID();
    const directory = path.join(root, 'blender-' + jobId);
    await fs.mkdir(directory);
    await run(process.env.BLENDER_PATH!, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', script, '--', directory, mode], {
      timeout: 180000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...(signal ? { signal } : {}),
    });
    if (signal?.aborted) throw new Error('Blender preset was cancelled before asset registration.');
    const outputs = mode === 'both' ? ['sphere.png', 'sphere.glb'] : mode === '2d_sprite' ? ['sphere.png'] : ['sphere.glb'];
    const records = [];
    for (const name of outputs) {
      const outputPath = path.join(directory, name);
      const outputStat = await fs.lstat(outputPath);
      if (!outputStat.isFile() || outputStat.isSymbolicLink() || outputStat.size < 1 || outputStat.size > 50 * 1024 * 1024) throw new Error('Blender produced an invalid or oversized preset asset.');
      const record = await registerCreativeAssetFile(outputPath, root, {
        name, mediaFamily: name.endsWith('.png') ? 'image' : 'other', origin: 'generated',
        source: { studio: 'blender', projectId, jobId, operation: 'sphere-' + mode },
        licensing: { status: 'unverified', warning: 'Review asset and Blender add-on terms before publishing.' },
      });
      records.push(record);
    }
    const latest = await getJinkyProjectRecord(projectId);
    if (latest.assets.length + records.length > 500) throw new Error('Project asset limit reached; generated assets remain in the registry.');
    await writeJinkyProjectRecord(projectId, { ...latest, dirty: true, assets: [...latest.assets, ...records.map(r => ({ assetId: r.assetId, version: r.version }))] });
    return { jobId, assets: records };
  } finally { busy = false; }
}

````


## `server/services/scripts/jinky_blender_primitive.py`

````text
"""Fixed, non-interactive PanelForge Blender sphere preset.

This script is invoked only by jinky-blender-presets.ts with:
  blender --background --factory-startup --disable-autoexec --python-exit-code 1
It accepts one generated output directory and one enumerated preset mode.
No user-authored Python, shell commands, add-ons, network calls or arbitrary paths are evaluated.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

def parse_args():
    if "--" not in sys.argv:
        raise RuntimeError("Missing preset arguments.")
    args = sys.argv[sys.argv.index("--") + 1:]
    if len(args) != 2:
        raise RuntimeError("Expected exactly output directory and preset mode.")
    output_dir = os.path.abspath(args[0])
    mode = args[1]
    if mode not in {"2d_sprite", "3d_glb", "both"}:
        raise RuntimeError("Unsupported preset mode.")
    os.makedirs(output_dir, exist_ok=True)
    return output_dir, mode

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)

def create_sphere():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0, location=(0.0, 0.0, 0.0))
    sphere = bpy.context.object
    sphere.name = "PanelForge_Sphere"
    sphere.data.name = "PanelForge_Sphere_Mesh"
    for polygon in sphere.data.polygons:
        polygon.use_smooth = True
    material = bpy.data.materials.new(name="PanelForge_Sphere_Material")
    material.diffuse_color = (0.16, 0.42, 0.82, 1.0)
    material.use_nodes = True
    principled = material.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = (0.16, 0.42, 0.82, 1.0)
        principled.inputs["Metallic"].default_value = 0.12
        principled.inputs["Roughness"].default_value = 0.32
    sphere.data.materials.append(material)
    return sphere

def create_camera_and_lighting(scene):
    camera_data = bpy.data.cameras.new("PanelForge_Camera")
    camera = bpy.data.objects.new("PanelForge_Camera", camera_data)
    scene.collection.objects.link(camera)
    camera.location = (3.8, -5.0, 3.0)
    direction = Vector((0.0, 0.0, 0.0)) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    camera_data.type = "ORTHO"
    camera_data.ortho_scale = 3.25
    scene.camera = camera

    light_data = bpy.data.lights.new("PanelForge_Key_Light", type="AREA")
    light = bpy.data.objects.new("PanelForge_Key_Light", light_data)
    scene.collection.objects.link(light)
    light.location = (2.5, -3.5, 4.5)
    light_data.energy = 450.0
    light_data.shape = "DISK"
    light_data.size = 4.0
    light_direction = Vector((0.0, 0.0, 0.0)) - light.location
    light.rotation_euler = light_direction.to_track_quat("-Z", "Y").to_euler()

def render_sprite(scene, output_dir):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = os.path.join(output_dir, "sphere.png")
    bpy.ops.render.render(write_still=True)

def export_glb(sphere, output_dir):
    bpy.ops.object.select_all(action="DESELECT")
    sphere.select_set(True)
    bpy.context.view_layer.objects.active = sphere
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(output_dir, "sphere.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )

def main():
    output_dir, mode = parse_args()
    clear_scene()
    sphere = create_sphere()
    scene = bpy.context.scene
    create_camera_and_lighting(scene)
    if mode in {"2d_sprite", "both"}:
        render_sprite(scene, output_dir)
    if mode in {"3d_glb", "both"}:
        export_glb(sphere, output_dir)

if __name__ == "__main__":
    main()

````


## `server/services/jinky-blender-sphere-preset-adapter.ts`

````text
import { createBlenderPreset } from './jinky-blender-presets.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface JinkyBlenderSpherePresetInputs { projectId: string; mode: '2d_sprite' | '3d_glb' | 'both'; }
const INPUT_KEYS = new Set(['projectId', 'mode']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateJinkyBlenderSpherePresetInputs(value: unknown): JinkyBlenderSpherePresetInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size ||
      Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('Blender preset inputs must contain only projectId and mode.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid Jinky project ID is required.');
  if (value.mode !== '2d_sprite' && value.mode !== '3d_glb' && value.mode !== 'both') throw new Error('Choose one supported Blender sphere preset mode.');
  return { projectId: value.projectId, mode: value.mode };
}
export type BlenderPresetRunner = (projectId: string, mode: unknown, signal?: AbortSignal) => Promise<{
  jobId: string;
  assets: Array<{
    assetId: string; version: number; name: string; mediaFamily: string; sizeBytes: number; sha256: string;
    licensing?: { status: string; warning?: string };
  }>;
}>;
/** Generate only the fixed sphere preset; user approval is enforced by the task gateway. */
export function createJinkyBlenderSpherePresetExecutor(runPreset: BlenderPresetRunner = createBlenderPreset): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateJinkyBlenderSpherePresetInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Blender sphere preset was cancelled before dispatch.');
    context.onProgress('Checking the configured local Blender executable and preparing the fixed sphere preset. No arbitrary Blender script or add-on is accepted.');
    const result = await runPreset(inputs.projectId, inputs.mode, context.signal);
    if (!result || typeof result.jobId !== 'string' || !UUID.test(result.jobId) ||
        !Array.isArray(result.assets) || result.assets.length !== (inputs.mode === 'both' ? 2 : 1) ||
        result.assets.some(asset => !asset || typeof asset.assetId !== 'string' || !UUID.test(asset.assetId) ||
          !Number.isSafeInteger(asset.version) || asset.version < 1 ||
          typeof asset.name !== 'string' || !['sphere.png', 'sphere.glb'].includes(asset.name) ||
          !['image', 'other'].includes(asset.mediaFamily) ||
          !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 1 || asset.sizeBytes > 50 * 1024 * 1024 ||
          typeof asset.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(asset.sha256) ||
          (asset.licensing !== undefined && (!isPlainRecord(asset.licensing) || asset.licensing.status !== 'unverified')))) {
      throw new Error('Blender returned invalid or unexpected sphere preset asset metadata.');
    }
    const assets = result.assets.map(asset => ({
      assetId: asset.assetId, version: asset.version, name: asset.name, mediaFamily: asset.mediaFamily,
      sizeBytes: asset.sizeBytes, sha256: asset.sha256,
      licensing: { status: 'unverified' as const, warning: asset.licensing?.warning?.slice(0, 300) || 'Review asset and Blender add-on terms before publishing.' },
    }));
    context.onProgress(`Registered ${assets.length} fixed Blender sphere asset(s) in the selected Jinky project. Source file paths were not returned.`);
    return {
      jobId: result.jobId,
      assets,
      message: 'The fixed local Blender sphere preset completed and its exact asset versions were linked to the selected project. Rights remain Unverified; review asset and Blender add-on terms before publishing. No arbitrary code or add-ons were run.',
    };
  };
}
export function registerJinkyBlenderSpherePresetExecutor(): () => void {
  return registerJinkyTaskExecutor('blender', 'create-sphere-preset', createJinkyBlenderSpherePresetExecutor());
}

````


## `server/services/jinky-task-services.ts`

````text
import type { Express, Request, Response } from 'express';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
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
import { registerJinkyBlenderSpherePresetExecutor } from './jinky-blender-sphere-preset-adapter.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, createJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs } from './jinky-task-job-store.ts';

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
let blenderSpherePresetExecutorUnregister: (() => void) | null = null;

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
  if (!blenderSpherePresetExecutorUnregister) blenderSpherePresetExecutorUnregister = registerJinkyBlenderSpherePresetExecutor();
  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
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
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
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
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}

````


## `server/services/jinky-creative-capabilities.ts`

````text
import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';
import { inspectComfyUi } from './jinky-studio-adapters.ts';
import { listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities, type CreativeCapability } from './jinky-capability-registry.ts';

const capability = (
  id: string, purpose: string, operations: string[], outputs: string[], accepts: CreativeAssetMediaFamily[],
  resource: CreativeCapability['resource'], availability: CreativeCapability['availability'],
  permission: CreativeCapability['permission'], execution: CreativeCapability['execution'],
  dependencies: string[], notes: string, demand: CreativeCapability['resourceDemand'] = { canRunSequentially: true },
): CreativeCapability => ({ id, purpose, operations, outputs, accepts, resource, availability, permission, execution, dependencies, notes, resourceDemand: demand });

export const CREATIVE_CAPABILITIES: readonly CreativeCapability[] = [
  capability('website-draft', 'Original static website draft and export', ['website'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video'], 'low', 'partial', 'user-review', 'in-process', ['local-jinky'], 'Review content, external assets and rights before publishing.'),
  capability('website-builder', 'Project-scoped website proposal, pinned media preview and ZIP export', ['web-app'], ['html', 'css', 'zip'], ['image', 'animation', 'audio', 'music', 'video', 'text'], 'moderate', 'partial', 'project-write', 'local-service', ['local-jinky', 'creative-asset-registry'], 'Publishing and automatic external deployment are not enabled.'),
  capability('music-studio', 'Music generation, source transformation and stem workflows', ['music', 'soundtrack', 'audio'], ['wav', 'audio'], ['audio', 'music'], 'high', 'implemented', 'user-review', 'local-service', ['ACE-Step', 'MusicGen'], 'Requires the configured local music engine.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('audio-deck-read', 'Read-only AudioDeck project index, outline, generation-job and backup-recovery status', ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], [], 'low', 'partial', 'read', 'local-service', [], 'Returns bounded project identity/counts, scene and script-row references, safe speaker metadata and job progress only; spoken text, voice IDs, reference samples, generation input, events, errors, backup contents and asset paths are excluded.', { estimatedRamMb: 256, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio', 'create-project', 'add-scene', 'add-script-row', 'add-speaker', 'mark-script-row-ready', 'generate-script-row'], ['wav', 'audio', 'project', 'scene', 'script-row', 'speaker', 'job-status'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked; scene, draft script-row, metadata-only speaker creation and script-row readiness changes and local Kokoro generation are separately approved operations.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }),
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale', 'generate'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
  capability('gif-story', 'Storyboard stills, animation, interpolation and GIF/MP4/APNG export', ['animation', 'storyboard', 'gif', 'animated-story'], ['gif', 'mp4', 'apng', 'png'], ['image', 'animation', 'audio', 'text'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry'], ['csv', 'panelforge-workspace'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'),
  capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset'], ['svg', 'png'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'),
  capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'),
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  capability('blender', 'Fixed local Blender sphere asset preset', ['3d', 'model', '3d-asset', 'create-sphere-preset'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Only the fixed sphere preset is implemented; arbitrary Blender scripts and add-ons are not accepted.', { estimatedRamMb: 4096, canRunSequentially: true }),
  capability('game-builder', 'Fixed offline 2D platformer starter', ['game', '2d-game'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Starter template only; arbitrary model-generated execution is not enabled.'),
  capability('github-research', 'Read-only repository, commit, issue and pull-request inspection', ['repository-research', 'github-review'], ['research-report'], ['text', 'document'], 'low', 'implemented', 'read', 'external-provider', ['GitHub REST API'], 'Read-only research. This is separate from authorised Jinky development/delivery operations.'),
  capability('project-workspace', 'Managed project files, history, checkpoints and reviewed patch application', ['project-files', 'project-history', 'coding'], ['project-files', 'patch'], ['text', 'document', 'image', 'audio', 'video'], 'moderate', 'partial', 'project-write', 'local-service', ['managed-project-storage'], 'Writes remain bounded and approval-gated; no arbitrary shell or code execution.'),
  capability('creative-asset-registry', 'Versioned creative asset registration and exact-version references', ['asset-management', 'asset-routing'], ['asset-reference'], ['text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other'], 'low', 'implemented', 'asset-write', 'local-service', ['local-asset-registry'], 'Preserves originals and exact asset lineage.'),
  capability('video-studio', 'Future full video production workspace', ['video', 'video-production'], ['mp4', 'mov'], ['video', 'image', 'audio', 'music'], 'high', 'deferred', 'user-review', 'local-service', [], 'Deferred by roadmap; do not activate or implement ahead of its phase gate.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('computer-use', 'Screen-aware operating-system interaction', ['computer-use', 'desktop-automation'], ['action-audit'], ['image', 'text'], 'high', 'deferred', 'desktop-control', 'desktop', ['approved screen capture', 'OS input adapter'], 'Final implementation stage only; high-stakes confirmation, interruption and audit are mandatory.', { estimatedRamMb: 1024, canRunSequentially: true }),
];

for (const item of CREATIVE_CAPABILITIES) registerCreativeCapability(item);

/** Backwards-compatible suggestion API used by the current route-planner panel. */
export function findCreativeCapabilities(operation: string): CreativeCapability[] {
  const key = operation.trim().toLowerCase();
  return listRegisteredCreativeCapabilities().filter(item => item.operations.includes(key));
}

/** Keyword suggestions only; this does not execute tools or grant permission. */
export function planCreativeRequest(request: string): CreativeCapability[] {
  const rules: Array<[RegExp, string]> = [
    [/\b(blender)\b.*\b(sphere|primitive)\b.*\b(preset|asset|sprite|glb|model)\b|\b(create|generate|make)\b.*\b(blender)\b.*\b(sphere|primitive)\b/i, 'create-sphere-preset'],
    [/\b(website|web page|webpage|landing page)\b/i, 'website'],
    [/\b(music|song|soundtrack)\b/i, 'music'],
    [/\b(narration|audiobook|voiceover|voice-over)\b/i, 'narration'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(backup|recovery)\b.*\b(status|check|available)\b|\b(backup|recovery)\b.*\b(status|check|available)\b.*\b(audio ?deck|unified audio deck)\b/i, 'recovery-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(job|take)\b.*\b(status|progress)\b|\b(job|take)\b.*\b(status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'job-status'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(outline|structure|scene ids|script-row ids)\b|\b(outline|structure)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-outline'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(projects|list|index)\b|\b(projects|list|index)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-index'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(speaker|voice profile|character voice)\b|\b(add|create)\b.*\b(speaker|voice profile|character voice)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-speaker'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(mark|set|approve)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(audio ?deck|unified audio deck)\b.*\b(script row|script line)\b.*\bready\b|\b(mark|set)\b.*\b(script row|script line)\b.*\bready\b.*\b(audio ?deck|unified audio deck)\b/i, 'mark-script-row-ready'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(audio ?deck|unified audio deck)\b.*\b(take|speech|audio|script row|script line)\b|\b(generate|synthesi[sz]e|create)\b.*\b(take|speech|audio|script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'generate-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\b(script row|script line|script text)\b|\b(add|create)\b.*\b(script row|script line)\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-script-row'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(add|create)\b.*\bscene\b|\b(add|create)\b.*\bscene\b.*\b(audio ?deck|unified audio deck)\b/i, 'add-scene'],
    [/\b(audio ?deck|unified audio deck)\b.*\b(summary|status|progress)\b|\b(summary|status|progress)\b.*\b(audio ?deck|unified audio deck)\b/i, 'project-summary'],
    [/\b(mix|multitrack)\b/i, 'mix'],
    [/\b(image|illustration|picture)\b/i, 'image'],
    [/\b(3d model|blender|glb)\b/i, '3d'],
    [/\b(game|platformer)\b/i, 'game'],
    [/\b(video|movie)\b/i, 'video-production'],
    [/\b(gif|animation|animated story|storyboard)\b/i, 'animation'],
    [/\b(sensor|telemetry|dashboard)\b/i, 'hardware-monitoring'],
    [/\b(github|repository|pull request|commit)\b/i, 'repository-research'],
    [/\b(file|folder|project workspace|edit code)\b/i, 'project-files'],
  ];
  const operations = rules.filter(([pattern]) => pattern.test(request)).map(([, operation]) => operation);
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const item of resolveCreativeCapabilities(operations, true)) {
    if (!ids.has(item.id)) { ids.add(item.id); result.push(item); }
  }
  return result;
}

````


## `src/data/featureCatalog.ts`

````text
export type FeatureCatalogSection =
  | 'Workspaces'
  | 'Widgets & Bezels'
  | 'Sensor Categories'
  | 'Jinky Modes & Roles'
  | 'Slash Commands'
  | 'API Routes'
  | 'Scripts & Tools'
  | 'Troubleshooting';

export interface FeatureCatalogEntry {
  id: string;
  section: FeatureCatalogSection;
  name: string;
  whatItIs: string;
  whatItDoes: string;
  howToUseIt: string;
  example: string;
}

export const FEATURE_CATALOG_SECTIONS: readonly FeatureCatalogSection[] = [
  'Workspaces',
  'Widgets & Bezels',
  'Sensor Categories',
  'Jinky Modes & Roles',
  'Slash Commands',
  'API Routes',
  'Scripts & Tools',
  'Troubleshooting',
];

export const FEATURE_CATALOG_ENTRIES: FeatureCatalogEntry[] = [
  // Workspaces
  {
    id: 'ws-audio-deck',
    section: 'Workspaces',
    name: 'Unified AudioDeck (Audio Production)',
    whatItIs: 'A local-first production workspace for narration, audiobooks, multi-character dialogue, voiceovers and hybrid audio projects.',
    whatItDoes: 'Creates local narration, audiobook, dialogue, voiceover and hybrid audio projects. Organises scenes, script rows and reusable speakers; generates separate Kokoro CPU WAV takes with resumable chunks; arranges shared audio assets on a non-destructive multitrack timeline with waveform seeking, gain, fades, mute/solo, undo/redo and synchronized mix preview; exports master, track and clip audio plus portable ZIP project bundles; imports audio and reopens bundles; and restores validated project backups. Engine and export capability checks report actual local readiness. Accent and delivery notes are saved as production metadata but are not applied by the current Kokoro engine. Exact model/voice rights remain Unverified unless the asset metadata says otherwise.',
    howToUseIt: "Create a project in AudioDeck, or ask Jinky to prepare a new empty project with a name and production type; review and explicitly approve the one-use task before creation. Then ask Jinky to add a scene or create a draft script row in a selected scene (each requires a one-use approval); organise remaining script rows and ask Jinky to inspect the project outline when it needs exact scene, script-row or speaker IDs (read-only; spoken text and voice IDs are excluded); after reviewing the script text in AudioDeck, ask Jinky to mark the selected row Ready (one-use approval required; this does not start synthesis); once a row is Ready, ask Jinky to generate a local Kokoro speech take (separate one-use approval; job progress is reported without returning script text or voice IDs; model/voice rights remain Unverified); ask Jinky to create a metadata-only speaker profile if needed (one-use approval required), then separately choose an installed voice or add rights-confirmed reference samples before any generation. Check Engines & Resources and the Unverified licence warning. Use Generate take on a Ready row; the local CPU queue checkpoints chunks and keeps each take separate. Insert audio from the shared registry or import a local file, arrange tracks and clips on Audio Timeline, preview the mix, then export WAV/MP3/FLAC when encoders are detected or create a portable ZIP bundle. Import a bundle or restore a validated backup when reopening or recovering work. Music Studio tracks can be sent directly to AudioDeck. Current Kokoro synthesis uses the selected installed voice ID, supported language and pronunciation substitutions; free-text accent and delivery notes do not alter the generated performance.",
    example: 'Create an audiobook project, add Chapter 1, write paragraph rows, create a Narrator speaker and assign it to each row.',
  },
  {
    id: 'ws-designer',
    section: 'Workspaces',
    name: 'Sensor Panel -> Designer',
    whatItIs: 'Drag-and-drop canvas editor inside the Sensor Panel tab for PC hardware sensor panels with Telemetry Pods & Full Workspace Backup.',
    whatItDoes: 'Lets you compose multi-widget dashboards sized for QHD/FHD monitors or secondary USB/HDMI LCD screens, drop 1-click grouped Telemetry Pods & panel themes, bind live sensors, configure units/thresholds, save templates to IndexedDB, and export/restore .panelforge-workspace.json bundles.',
    howToUseIt: 'Open Sensor Panel -> Designer, pick a template, theme preset, or resolution, drop widgets, Quick Adds, or Telemetry Pods from the left sidebar, and use Backup Workspace / Restore Workspace in Templates.',
    example: 'Pick 1920x480 8.8" Case Bar, drop a CPU Core Pod, and click Backup Workspace to save templates, packs, fonts, bridge mappings & alert rules.',
  },
  {
    id: 'ws-display',
    section: 'Workspaces',
    name: 'Display Window (Multi-Page Auto-Cycle)',
    whatItIs: 'Dedicated borderless popup window synced to Designer templates with hover Page Cycler HUD.',
    whatItDoes: 'Renders the active template independently in a separate window (with its own LHM/RTSS polling loops), pins via Windows SetWindowPos, applies live SensorThresholdRule alert rims, and lets you switch or auto-cycle pages every 10s–60s.',
    howToUseIt: 'Click "Open Display Window" in the top bar, hover the top-left corner for Prev/Next/Cycle/Interval controls (or press Left/Right arrow keys), and toggle Always on Top.',
    example: 'Enable 20s Cycle in Display Window to alternate between CPU/GPU Telemetry and Storage/Network pages on a case LCD.',
  },
  {
    id: 'ws-sensors',
    section: 'Workspaces',
    name: 'Sensor Panel -> Sensors & Live Threshold Alerts',
    whatItIs: 'Live tabular telemetry monitor inside the Sensor Panel tab with Warning/Critical Threshold Alert Rules and CSV exporter.',
    whatItDoes: 'Shows live current, min, max, average, unit, source provenance, and update timestamp for every sensor reported by LHM and RTSS/PresentMon, and highlights breached widgets with crisp alert rims.',
    howToUseIt: 'Open Sensor Panel -> Sensors, filter by category, switch network units (KB/s, Mbps, MB/s), or expand Live Threshold Alert Rules to set Warn Above/Below and Crit Above/Below bounds.',
    example: 'Set cpu.package_temp Warn >= 80°C and Crit >= 90°C so Designer & Display Window widgets flag hot runs automatically.',
  },
  {
    id: 'ws-gauges',
    section: 'Workspaces',
    name: 'Sensor Panel -> Gauge Studio (100-State Maker)',
    whatItIs: '100-state animated gauge pack browser, custom matrix generator, and image-sequence/sprite-sheet slicer inside Sensor Panel.',
    whatItDoes: 'Generates 100 SVG matrix variations (5 geometries x 5 indicators x 2 scales x 2 themes, defaulting to transparent backgrounds) or converts 101 custom PNG frames / sprite sheets into Designer gauges.',
    howToUseIt: 'Open Sensor Panel -> Gauge Studio, select any pack to test states 0–100, customize Matrix geometry/cluster mode/background, or import a PNG sprite sheet and click Use in Designer.',
    example: 'Choose 270° Arc + Gradient + Traffic-Light + Transparent canvas and click Save & Use in Designer.',
  },
  {
    id: 'ws-vector',
    section: 'Workspaces',
    name: 'Sensor Panel -> Vector & Textures + Jinkymark Render Studio',
    whatItIs: 'Three-tab panel asset creation suite inside Sensor Panel: Parametric Vector Bezels, Jinkymark Render Studio (SD WebUI Forge), and Procedural Raster Textures.',
    whatItDoes: 'Exports precision SVG/CSS/React/Vue/Python/DXF bezels, runs local SDXL/SD1.5 generation (txt2img, img2img inpainting, ControlNet image prompts, InsightFace ReActor) via SD WebUI Forge, and extracts transparent PNG decals with Cutout & Add Layer. The active Forge checkpoint, optional refiner and active LoRAs show licence status in the model controls; unknown files remain Unverified. Check each checkpoint, VAE, LoRA, ControlNet extension and asset licence in MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Sensor Panel -> Vector & Textures to adjust bezel notches/ticks and bake 101-state packs, or open Jinkymark Render Studio after launching Forge with --api and click Cutout & Add Layer (Tol) to place transparent sprites.',
    example: 'Ping http://127.0.0.1:7860 in Render Studio, generate an emblem, and click Cutout & Add Layer to place it cleanly without background box edges.',
  },
  {
    id: 'ws-image-studio',
    section: 'Workspaces',
    name: 'Image Studio (ComfyUI + Local Vision)',
    whatItIs: 'Top-level ComfyUI diffusion studio with 4-Tab Settings, 109 visual styles, Inpainting, 4-Slot References, Describe Image, Flat BG Remover, and VRAM History Graph.',
    whatItDoes: 'Runs SDXL checkpoints, FLUX UNET, and GGUF models tuned for RTX 3070 Ti (8 GB) with Quality/Speed/Extreme Speed/Lightning/Hyper-SD presets, 14 aspect ratios, Multi-LoRA stack, PyraCanny/CPDS/IP-Adapter/FaceSwap references, live WS previews + measured it/s, CUDA OOM guard, and Jinky Vision auto-prompting. The Model tab shows per-file licence status for the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE; unknown files remain Unverified and are not commercially cleared. Check MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Image Studio in the top bar, start ComfyUI, enter a prompt, pick a Checkpoint/UNET/GGUF model, optionally paint an Inpaint mask or stage References, and click Generate Image.',
    example: 'Describe an uploaded photo via Qwen2.5-VL/Qwen3.5/Gemma Vision, apply a Photoreal or Transparent Cutout profile, and run BG Remover to place a cutout layer in Designer.',
  },
  {
    id: 'ws-fonts',
    section: 'Workspaces',
    name: 'Sensor Panel -> Font Studio',
    whatItIs: 'Curated Google Fonts and custom TTF/OTF/WOFF2 font manager inside Sensor Panel.',
    whatItDoes: 'Loads telemetry display and monospace fonts into both the Designer and the popup Display Window. Each font card shows its licence status before activation; uploaded and catalogue fonts remain Unverified until their exact font-file/source terms are audited.',
    howToUseIt: 'Open Sensor Panel -> Font Studio, toggle fonts Active in Designer, or upload a local .ttf/.otf/.woff2 file stored in IndexedDB.',
    example: 'Activate Orbitron or Chakra Petch and select it in a Designer Sensor Value widget.',
  },
  {
    id: 'ws-bridge',
    section: 'Workspaces',
    name: 'Sensor Panel -> PC Bridge',
    whatItIs: 'Hardware telemetry and frame-rate source configuration screen inside Sensor Panel.',
    whatItDoes: 'Configures LibreHardwareMonitor HTTP relay/WebSocket polling, custom sensor label mappings (including gpu.vram_used & gpu.vram_free), and switches live FPS/frame-time capture between RTSS Shared Memory and PresentMon 2.6.1.',
    howToUseIt: 'Open Sensor Panel -> PC Bridge, ensure LHM Remote Web Server runs on port 8085 and RTSS runs in the tray; inspect mapped sensors or switch to PresentMon + select a process PID.',
    example: 'Keep LHM relay at /api/telemetry/librehardwaremonitor and select RTSS (auto foreground 3D app).',
  },
  {
    id: 'ws-jinky',
    section: 'Workspaces',
    name: 'Jinky Local AI Workspace',
    whatItIs: 'Local llama.cpp (GGUF) assistant with General Assistant and isolated Project Workspace modes.',
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, switches local GGUFs, tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Project Workspace adds read-only GitHub repository research with recent commits, open pull requests and open issues, plus a separate user-linked local Git repository preflight that reports branch, HEAD, credential-redacted remote, upstream, ahead/behind counts, staged/unstaged/untracked counts and merge/rebase/cherry-pick state. The staged delivery workflow uses explicit review and one-use approvals: G2 stages only selected paths, G3B creates a dedicated delivery branch and PR, G3C inspects checks/reviews, and G3D can merge only the exact verified delivery PR after a fresh policy/check/review assessment and separate one-use approval. Merge is SHA-pinned, never blindly retried, and reported verified only after the resulting merge commit is confirmed on the target default branch. G3E adds separately approved cleanup of the exact verified merged delivery branch; G3F permits separately approved normal fast-forward delivery only when the default branch is explicitly unprotected and has no active rulesets. Protected or unknown policy remains on the PR route. G4 provides bounded, one-use-approved index-only recovery without changing the working tree. This is separate from GitHub research. The workspace also includes New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages the workspace, assets, history and checkpoints; Restore Backup creates a separate project and remaps asset references without overwriting the original. Backup excludes common secret files and build/cache folders and verifies ZIP/ SHA-256 integrity. General Assistant remains separate when no project is active. Selected GGUF and vision projector licence warnings are shown near model settings; unknown artefacts remain Unverified. The project workspace exposes approved bounded text-file list/read/create/edit/copy/move/rename/quarantine/restore, single-folder creation and text import/export through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Jinky has typed task-plan validation, sequential approval-gated execution, live progress/history, one Image Studio generation adapter, AudioDeck empty-project creation and approval-gated scene creation, plus read-only AudioDeck project-index, project-summary, generation-job status and backup-recovery status adapters. Broader studio executors, advanced Agent Flow editing, a one-use-approved fixed Blender sphere PNG/GLB preset (no arbitrary scripts or add-ons), dedicated Image/Mask Studio, complete Live Preview/3D inspection, automated asset routing from every studio and final-stage CUA remain outstanding.',
    howToUseIt: 'Use General Assistant for ordinary questions/research. For sustained work, choose New Project, name it, then use Load Project, Save Project, Continue, Export Backup and Restore Backup. In Project Workspace, ask Jinky for a supported creative task; inspect the typed plan and explicitly approve its one-use ticket before any write operation. Current direct task adapters include one Image Studio PNG generation and creation of a new empty AudioDeck project. Switch history sessions or delete a selected session (project files/assets are preserved). Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, import local assets or link exact-version assets from other studios, optionally attach project files or enable Web Search, and review diffs before Apply.',
    example: 'Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Story Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Story in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Story / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, choose a genre, mood, vocal style and tempo preset, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. ACE-Step must already be running; no models are started or downloaded automatically.',
    example: 'Import a WAV, select it in Song Cover and create a new arrangement with ACE-Step; or choose Edit and replace only the 30–45 second region. MusicGen Small instrumentals and cached Demucs stem separation remain available.'
  },
  // Widgets & Bezels
  {
    id: 'wg-gauges',
    section: 'Widgets & Bezels',
    name: 'Gauges (100-State, Radial, Multi-Ring HUD)',
    whatItIs: 'Circular and linear sensor dials bound to live hardware metrics.',
    whatItDoes: 'Maps min/max/warning/critical ranges to 101 discrete image states (custom_gauge), dynamic SVG sweeps (radial_gauge), or 3 nested concentric rings (multi_ring).',
    howToUseIt: 'Bind primary (and secondary/tertiary for Multi-Ring) sensors in the Inspector and choose transparent or colored backgrounds.',
    example: 'Multi-Ring HUD tracking GPU Load (outer), VRAM % (middle), and GPU Core Temp (inner).',
  },
  {
    id: 'wg-readouts',
    section: 'Widgets & Bezels',
    name: 'Readouts, Bars & Time (Sensor Value, Progress Bar, Date & Time, Drive SMART)',
    whatItIs: 'Numeric, bar, clock, and drive-health telemetry blocks.',
    whatItDoes: 'Displays live values with per-widget precision, unit conversions (°C/°F, MHz/GHz, KB/s/Mbps/MB/s, GB/MB), threshold warning tints, or local Windows date/time.',
    howToUseIt: 'Add from Add Widgets or Named Sensor Quick Adds and adjust decimals, unit conversion, and label overrides.',
    example: 'Use Named Quick Add "GPU VRAM Used" with GB/MB switcher.',
  },
  {
    id: 'wg-charts',
    section: 'Widgets & Bezels',
    name: 'History Graph & Bar Histogram',
    whatItIs: 'Time-series line/area/bar charts and column histograms.',
    whatItDoes: 'Plots timestamped history over selectable windows (15s–300s) in horizontal or vertical orientation with optional smoothing, grid ticks, warning/critical bands, and up to 2 comparison sensors.',
    howToUseIt: 'Place a History Graph, choose style (Line/Area/Bar), duration, and optional Compare Sensor #2/#3.',
    example: 'Plot GPU FPS over 60s with a comparison trace for GPU Package Power.',
  },
  {
    id: 'wg-frames',
    section: 'Widgets & Bezels',
    name: 'Structural Bezels, Frames & Trim (panel_box, label_plate, hardware_icon, image)',
    whatItIs: 'Procedural chassis plates, chamfered borders, neon rails, dial bezels, corner brackets, hex frames, riveted plates, angled header bars, and custom decals.',
    whatItDoes: 'Frames widget clusters with crisp metallic/carbon/LED accents and lets you replace preset images without losing coordinates or layering.',
    howToUseIt: 'Open Bezels, Frames & Trim in Add Widgets, place frames at low z-index behind gauges, and customize chamfer, fasteners, and rim thickness.',
    example: 'Place a Double-Rim LED Frame around CPU gauges with Transparent Center enabled.',
  },

  // Sensor Categories
  {
    id: 'sc-all',
    section: 'Sensor Categories',
    name: 'CPU, GPU, Memory, Cooling, Power, Storage & Network Categories',
    whatItIs: 'Ten structured telemetry groups normalizing LHM and frame-capture metrics.',
    whatItDoes: 'Separates built-in canonical IDs (e.g. cpu.package_temp, gpu.vram_used, gpu.fps, net.down_mbps) from dynamically discovered hardware-specific lhm.* IDs while hiding missing sensors as Unavailable.',
    howToUseIt: 'Browse in the Sensors page or Designer sensor dropdown; LHM must have Remote Web Server enabled on port 8085.',
    example: 'gpu.vram_used and gpu.vram_free map to LHM GPU Memory Used / Free (MB->GB conversion automatic).',
  },

  // Jinky Modes & Roles
  {
    id: 'jk-intents',
    section: 'Jinky Modes & Roles',
    name: 'Task Intents (Question · Explanation · Research · Plan · Build)',
    whatItIs: 'Deterministic prompt-routing modes governing system rules, search tools, and diff behavior.',
    whatItDoes: 'Keeps simple Q&A fast and lightweight, attaches live Tavily search results in Research mode, enforces plan-only output in Plan mode, and gates unified diff patching in Build mode.',
    howToUseIt: 'Pick the Intent matching your goal; Jinky remembers recent prompts and auto-adjusts token overhead.',
    example: 'Use Build + Plan first on attached files, then click Prepare patch to request a git unified diff.',
  },
  {
    id: 'jk-roles',
    section: 'Jinky Modes & Roles',
    name: 'Specialist Role Profiles (Analyst · Planner · Explorer · Frontend · Backend · Implementer · Verifier/Reviewer)',
    whatItIs: 'Focused system perspectives for a single loaded GGUF model.',
    whatItDoes: 'Shapes Jinky’s focus—from Verifier/Reviewer (strict execution trace + PF-007 symmetric bug verdict) to Implementer (clean unified diff generation).',
    howToUseIt: 'Leave on Analyst for general help, switch to Verifier/Reviewer to audit snippets without hallucinated bugs, or Implementer when preparing a patch.',
    example: 'Attach server.ts lines 1–120 with Verifier/Reviewer to trace edge cases.',
  },

  // Slash Commands
  {
    id: 'sl-deals',
    section: 'Slash Commands',
    name: '/deals · /sold · /compare (eBay UK & Shopping Comparison)',
    whatItIs: 'Isolated headless Edge/Chrome Playwright slash commands in scraper.ts.',
    whatItDoes: '/deals finds eBay UK ending-soonest landed GBP listings; /sold computes average/median/min/max GBP sold prices; /compare tabulates 2–3 product URLs via JSON-LD.',
    howToUseIt: 'Type / in Jinky prompt to open autocomplete and append search keywords or URLs.',
    example: '/deals rtx 3070 ti --max 350 --auction',
  },
  {
    id: 'sl-extract',
    section: 'Slash Commands',
    name: '/scrape · /table · /docs · /releases · /github · /lhm · /fps · /forge · /help-scrape (/?)',
    whatItIs: 'SSRF-guarded page extraction, GitHub Releases and bounded repository research, and 0-token local telemetry/Forge slash probes.',
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), and bounded read-only GitHub repository metadata/source/activity or pull-request commits, changed-file patch excerpts and related issues (/github), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?).',
    howToUseIt: 'Use /github <owner/repo> for repository research or /github <pull-request-url> for a bounded diff/commit/issue review; type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/github https://github.com/Whippet-UK/PanelForge/pull/5',
  },

  // API Routes
  {
    id: 'api-telemetry',
    section: 'API Routes',
    name: 'Telemetry & Display Routes (/api/health, /api/telemetry/*, /api/display/topmost)',
    whatItIs: 'Local Express endpoints feeding live hardware sensors and window pinning.',
    whatItDoes: 'Relays LHM port 8085 JSON with real OS CPU deltas, queries RTSSSharedMemoryV2, controls PresentMon processes, and pins Jinkymark Studio Display windows.',
    howToUseIt: 'Polled automatically by App.tsx and FullscreenDisplay.tsx (localhost-restricted for hardware/process actions).',
    example: 'GET http://127.0.0.1:3000/api/telemetry/fps/status',
  },
  {
    id: 'api-ai-debug',
    section: 'API Routes',
    name: 'Jinky, Image Studio, GIF Story, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Story orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Story + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Story local control, and Debug routes operate locally and never expose .env keys to the browser.',
    example: 'GET http://127.0.0.1:3000/api/debug/support-bundle?download=1',
  },

  // Scripts & Tools
  {
    id: 'sc-launchers',
    section: 'Scripts & Tools',
    name: 'Install-PanelForge.bat & Start-PanelForge.bat',
    whatItIs: 'Windows setup and startup launchers for Jinkymark Studio + SD WebUI Forge.',
    whatItDoes: 'Verifies Node/Git/Python, installs npm dependencies (checking every package.json entry), repairs Forge Python venv constraints (numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0), launches Forge + Jinkymark Studio, and opens the browser once HTTP 200 is ready.',
    howToUseIt: 'Run Install-PanelForge.bat once on a new PC, then double-click Start-PanelForge.bat for daily launches.',
    example: 'Double-click C:\\PanelForge\\Start-PanelForge.bat.',
  },
  {
    id: 'sc-voice',
    section: 'Scripts & Tools',
    name: 'tools/jinky_voice_chat.py & tools/PresentMon/PresentMon-2.6.1-x64.exe',
    whatItIs: 'Optional offline CPU voice chat script for Jinky and portable PresentMon fallback binary.',
    whatItDoes: 'jinky_voice_chat.py connects faster-whisper (CPU int8) + kokoro-onnx (CPU) to llama-server.exe with USE_MIC toggle while reserving 100% VRAM for the GGUF; PresentMon acts as ETW FPS fallback. The Local Voice Sidecar displays licence warnings for the Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model; exact current artefacts remain Unverified pending source/revision audit. Verify each asset in MODEL_AND_ENGINE_LICENSES.md before redistribution or commercial use.',
    howToUseIt: 'Follow pip setup instructions in tools/jinky_voice_chat.py header or DEPENDENCIES_AND_DOWNLOADS.md.',
    example: 'python tools\\jinky_voice_chat.py',
  },

  // Troubleshooting
  {
    id: 'licensing-rights',
    section: 'Troubleshooting',
    name: 'Licensing, Commercial-Use Warnings & Output Rights',
    whatItIs: 'Project-wide reference for PanelForge source/documentation licences and all third-party model, engine, font, binary and asset terms.',
    whatItDoes: 'PanelForge source code is MIT and original documentation is CC BY 4.0. Third-party models and assets keep separate licences. Non-commercial-only and unverified models must be clearly identified before download or activation. Generated outputs can have independent restrictions.',
    howToUseIt: 'Read LICENSE, LICENSES/DOCUMENTATION-LICENSE.md, MODEL_AND_ENGINE_LICENSES.md, THIRD_PARTY_NOTICES.md and OUTPUT_AND_CONTENT_RIGHTS.md before redistributing PanelForge, downloading a model or using generated media commercially. Unverified means commercial permission has not been established.',
    example: 'XTTS v2 is marked Non-commercial only under CPML; Bark is recorded as MIT-licensed. Always check the exact model revision and linked terms.'
  },
  {
    id: 'tr-lhm-rtss',
    section: 'Troubleshooting',
    name: 'LHM Unavailable / RTSS Shared Memory Inactive (0x0000DEAD)',
    whatItIs: 'Most common telemetry setup states on Windows.',
    whatItDoes: 'Explains why sensors show Unavailable when LHM HTTP server is stopped or why RTSS signature 0x0000DEAD occurs when another tool locks shared memory while RTSS is closed.',
    howToUseIt: 'In LHM: Options -> Remote Web Server -> Run (port 8085). For FPS: launch RivaTuner Statistics Server or MSI Afterburner and ensure Application detection level is Low/Medium.',
    example: 'Check Debug Log bar -> filter subsystem "LHM" or "RTSS/PresentMon FPS".',
  },
  {
    id: 'tr-jinky-search',
    section: 'Troubleshooting',
    name: 'Jinky Offline / Tavily HTTP 401 / Context Pressure Warnings',
    whatItIs: 'Common local LLM and web-search diagnostics.',
    whatItDoes: 'Guides fixing missing llama-server.exe paths, unquoted tvly-... keys in .env, Qwen3/Gemma 4 context fills on 4096-token slots, and git apply --check diff retries.',
    howToUseIt: 'Save .env (not .env.example) with TAVILY_API_KEY=tvly-..., use Last 6 chat history + line-range slices for long files, and click "Ask Jinky to fix diff formatting" on hunk mismatches.',
    example: 'Attach only lines 200–350 instead of a whole 2,800-line file when asking focused questions.',
  },
  {
    id: 'jinky-website-reference',
    section: 'Jinky Modes & Roles',
    name: 'Website Design Reference Inspection',
    whatItIs: 'A bounded design-research capability that inspects a permitted public website URL.',
    whatItDoes: 'Automatically recognises website build requests containing a URL and extracts page structure, computed layout and visual styles, typography, broad colours, navigation and image summaries for Jinky. It does not copy source assets or grant reuse rights.',
    howToUseIt: 'Ask Jinky to build or recreate a website and include its public URL plus your instructions. You can also use /site https://example.com. Select an authorised local folder using the Project Assets Import folder control; only that chosen folder is read. Use Website draft and responsive preview in a project to edit and preview structured copy. Preview linked media, request and review local Jinky copy proposals, and export a static website ZIP. Preview assets are limited to 32 MB each; review licences before publishing.',
    example: 'Build a responsive website inspired by https://example.com, but use my own branding and local product images. Do not copy the original text, logo or images.',
  },
  {
    id: 'jinky-audiodeck-project-index',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Index (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for discovering AudioDeck projects without reading their full documents.',
    whatItDoes: 'Returns up to 50 project IDs, names, production types, timestamps and bounded counts for scenes, script rows, speakers and generation jobs. Script text, speaker details, generation input, events, errors and asset paths are excluded.',
    howToUseIt: 'Ask Jinky to list your AudioDeck projects. The index is read-only and does not require write approval.',
    example: 'List my AudioDeck projects and show their scene and script-row counts.',
  },
  {
    id: 'jinky-audiodeck-project-summary',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Project Summary (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for inspecting one AudioDeck project by its exact project ID.',
    whatItDoes: 'Returns project identity, production type, timestamps and bounded counts for scenes, script rows, speakers, generation jobs, assets and timeline items. It omits script text, speaker details, asset IDs and storage paths.',
    howToUseIt: 'Ask Jinky to summarise the progress or status of an AudioDeck project and provide its project ID. The operation reads the existing local project API only; no write approval is needed because no project data is changed.',
    example: 'Summarise the selected AudioDeck project without exposing script text.',
  },
  {
    id: 'jinky-audiodeck-job-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Generation Job Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking one AudioDeck generation job by its exact project and job IDs.',
    whatItDoes: 'Returns the job state, creation/start/finish timestamps and completed/total chunk counts. It omits script text, voice input, speaker identifiers, event messages, errors, output asset references and storage paths.',
    howToUseIt: 'Ask Jinky to check an AudioDeck generation job and provide both the project ID and job ID. No write approval is needed because the operation only reads bounded progress metadata.',
    example: 'Check whether this AudioDeck generation job has finished and report its chunk progress.',
  },
  {
    id: 'jinky-audiodeck-recovery-status',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Backup Recovery Status (Read-only)',
    whatItIs: 'A local, read-only Jinky capability for checking whether an AudioDeck project backup exists and whether it passes restore validation.',
    whatItDoes: 'Returns backup availability, file timestamp, safe project name/count metadata and a bounded restore-allowed result. Backup contents are never returned. Oversized, malformed or unsafe backup files are not marked restorable.',
    howToUseIt: 'Ask Jinky to check the backup or recovery status for an AudioDeck project and provide its exact project ID. The check never restores or modifies a project and needs no write approval.',
    example: 'Check whether my AudioDeck project has a valid recovery backup without restoring it.',
  },
  {
    id: 'jinky-audiodeck-add-scene',
    section: 'Jinky Modes & Roles',
    name: 'AudioDeck Scene Creation (Approval-gated)',
    whatItIs: 'A local Jinky capability for adding one scene to an existing AudioDeck project after explicit user review.',
    whatItDoes: 'Adds one scene with a bounded title and optional notes, assigning the next scene order under AudioDeck’s per-project write lock. It does not edit script rows, speakers, media, timeline content or generation jobs.',
    howToUseIt: 'Ask Jinky to add a scene and provide the exact AudioDeck project ID, title and optional notes. Review the task preview and explicitly approve the one-use action before the scene is created.',
    example: 'Add a scene titled “Opening” to AudioDeck project 7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90.',
  }
];


// v1.6.129 AudioDeck capability clarification: accent and delivery notes are saved as project metadata; the current Kokoro adapter does not condition synthesis on free-text acting direction.

// v1.6.153: Project workspace files supports bounded text inspection and create-only files; existing files are never overwritten.

// v1.6.154: 2D platformer starter provides isolated preview and offline ZIP export; it uses fixed template logic.

// v1.6.156–v1.6.157: Project action feed shows persisted events; workspace list/read/create-only tools use a registered local API and strict allowlist. No shell or arbitrary code execution.

````


## `tests/jinky-blender-sphere-preset-adapter.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyBlenderSpherePresetExecutor, validateJinkyBlenderSpherePresetInputs } from '../server/services/jinky-blender-sphere-preset-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const assetId = '33333333-3333-4333-8333-333333333333';
const inputs = { projectId, mode: 'both' as const };
const asset = (name: string, mediaFamily: string) => ({ assetId, version: 1, name, mediaFamily, sizeBytes: 4096, sha256: 'a'.repeat(64), storagePath: 'C:/private/storage/sphere' , licensing: { status: 'unverified', warning: 'Review Blender add-on terms.' } });
const node = (value: unknown) => ({ id: 'blender-sphere', capabilityId: 'blender', operation: 'create-sphere-preset', purpose: 'Create the fixed Blender sphere preset.', dependsOn: [], inputAssets: [], outputFormats: ['png', 'glb'], inputs: value }) as JinkyTaskPlanNode;
test('ships the fixed Blender script and excludes arbitrary command execution', async () => {
  const { readFile } = await import('node:fs/promises');
  const script = await readFile(new URL('../server/services/scripts/jinky_blender_primitive.py', import.meta.url), 'utf8');
  assert.match(script, /primitive_uv_sphere_add/);
  assert.match(script, /export_scene\.gltf/);
  assert.match(script, /BLENDER_WORKBENCH/);
  assert.match(script, /mode not in \{"2d_sprite", "3d_glb", "both"\}/);
  assert.doesNotMatch(script, /os\.system|subprocess|eval\(|exec\(/);
});
test('validates exact project UUID and enumerated preset modes only', () => {
  assert.deepEqual(validateJinkyBlenderSpherePresetInputs(inputs), inputs);
  assert.throws(() => validateJinkyBlenderSpherePresetInputs({ ...inputs, script: 'import os' }), /only projectId and mode/);
  assert.throws(() => validateJinkyBlenderSpherePresetInputs({ projectId: '../project', mode: 'both' }), /project ID/);
  assert.throws(() => validateJinkyBlenderSpherePresetInputs({ projectId, mode: 'arbitrary' }), /supported Blender/);
});
test('runs only the selected fixed preset and returns public asset metadata without storage paths', async () => {
  const calls: unknown[][] = [];
  const executor = createJinkyBlenderSpherePresetExecutor(async (...args) => {
    calls.push(args);
    return { jobId, assets: [asset('sphere.png', 'image'), asset('sphere.glb', 'other')] as any };
  });
  const progress: string[] = [];
  const controller = new AbortController();
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message), signal: controller.signal }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], projectId);
  assert.equal(calls[0][1], 'both');
  assert.ok(calls[0][2] instanceof AbortSignal);
  assert.equal(result.jobId, jobId);
  assert.equal(result.assets.length, 2);
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private/storage'), false);
  assert.equal(result.assets[0].licensing.status, 'unverified');
  assert.match(result.message, /Unverified|Unverified|Rights remain Unverified/);
  assert.equal(progress.length, 2);
});
test('rejects unsafe output identities, unexpected filenames and pre-dispatch cancellation', async () => {
  const invalid = createJinkyBlenderSpherePresetExecutor(async () => ({ jobId, assets: [asset('../secret', 'image'), asset('sphere.glb', 'other')] as any }));
  await assert.rejects(invalid(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or unexpected/);
  const badJob = createJinkyBlenderSpherePresetExecutor(async () => ({ jobId: '../job', assets: [asset('sphere.png', 'image'), asset('sphere.glb', 'other')] as any }));
  await assert.rejects(badJob(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid or unexpected/);
  const cancelled = createJinkyBlenderSpherePresetExecutor(async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});

````


## `tests/jinky-creative-capabilities.test.ts`

````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('routes fixed Blender sphere preset requests to an approved, sequential local capability', () => {
  const routes = planCreativeRequest('Create a Blender sphere preset for this project');
  assert.deepEqual(routes.map(route => route.id), ['blender']);
  const blender = findCreativeCapabilities('create-sphere-preset').find(item => item.id === 'blender');
  assert.ok(blender);
  assert.equal(blender.permission, 'user-review');
  assert.equal(blender.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(blender.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck speech-generation requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Generate a speech take for this Ready AudioDeck script row');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  const audioDeck = findCreativeCapabilities('generate-script-row').find(item => item.id === 'audio-deck');
  assert.ok(audioDeck);
  assert.equal(audioDeck.permission, 'user-review');
  assert.equal(audioDeck.resourceDemand?.estimatedRamMb, 2048);
  assert.equal(audioDeck.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck mark-ready requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Mark this AudioDeck script row Ready');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('mark-script-row-ready').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck outline requests to the read-only AudioDeck capability', () => {
  const routes = planCreativeRequest('Show me the AudioDeck project outline and scene structure');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-read']);
  assert.ok(findCreativeCapabilities('project-outline').some(item => item.id === 'audio-deck-read'));
});
test('routes AudioDeck speaker creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Create a speaker profile in my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-speaker').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck script-row creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a script row to my AudioDeck scene');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-script-row').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck scene creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a scene to my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-scene').some(item => item.id === 'audio-deck'));
});

test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});

````


## `package.json`

````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-image-studio-task-plan": "tsx --test tests/jinky-image-studio-task-plan.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-job-store": "tsx --test tests/jinky-task-job-store.test.ts",
    "test:jinky-agent-flow-layout": "tsx --test tests/jinky-agent-flow-layout.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts",
    "test:jinky-git-repository": "tsx --test tests/jinky-git-repository-services.test.ts",
    "test:jinky-git-diff-preview": "tsx --test tests/jinky-git-diff-preview.test.ts",
    "test:jinky-git-stage-approval": "tsx --test tests/jinky-git-stage-approval.test.ts",
    "test:jinky-audio-deck-task-adapter": "tsx --test tests/jinky-audio-deck-task-adapter.test.ts",
    "test:jinky-audio-deck-project-summary": "tsx --test tests/jinky-audio-deck-project-summary-adapter.test.ts",
    "test:jinky-audio-deck-job-status": "tsx --test tests/jinky-audio-deck-job-status-adapter.test.ts",
    "test:jinky-audio-deck-project-index": "tsx --test tests/jinky-audio-deck-project-index-adapter.test.ts",
    "test:jinky-audio-deck-recovery-status": "tsx --test tests/jinky-audio-deck-recovery-status-adapter.test.ts",
    "test:jinky-audio-deck-add-scene": "tsx --test tests/jinky-audio-deck-add-scene-adapter.test.ts",
    "test:jinky-audio-deck-add-script-row": "tsx --test tests/jinky-audio-deck-add-script-row-adapter.test.ts",
    "test:jinky-audio-deck-add-speaker": "tsx --test tests/jinky-audio-deck-add-speaker-adapter.test.ts",
    "test:jinky-audio-deck-project-outline": "tsx --test tests/jinky-audio-deck-project-outline-adapter.test.ts",
    "test:jinky-audio-deck-mark-ready": "tsx --test tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts",
    "test:jinky-audio-deck-generate": "tsx --test tests/jinky-audio-deck-generate-script-row-adapter.test.ts",
    "test:jinky-blender-sphere": "tsx --test tests/jinky-blender-sphere-preset-adapter.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

````


## `.github/workflows/panelforge-validation.yml`

````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky local and remote Git preflight tests
        run: npm run test:jinky-git-repository
      - name: Jinky Git diff preview tests
        run: npm run test:jinky-git-diff-preview
      - name: Jinky Git staging approval tests
        run: npm run test:jinky-git-stage-approval
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test approval-gated AudioDeck project creation adapter
        run: npm run test:jinky-audio-deck-task-adapter
      - name: Test read-only AudioDeck project summary adapter
        run: npm run test:jinky-audio-deck-project-summary
      - name: Test read-only AudioDeck job status adapter
        run: npm run test:jinky-audio-deck-job-status
      - name: Test read-only AudioDeck project index adapter
        run: npm run test:jinky-audio-deck-project-index
      - name: Test read-only AudioDeck recovery status adapter
        run: npm run test:jinky-audio-deck-recovery-status
      - name: Test approval-gated AudioDeck add-scene adapter
        run: npm run test:jinky-audio-deck-add-scene
      - name: Test approval-gated AudioDeck add-script-row adapter
        run: npm run test:jinky-audio-deck-add-script-row
      - name: Test approval-gated AudioDeck add-speaker adapter
        run: npm run test:jinky-audio-deck-add-speaker
      - name: Test read-only AudioDeck project outline adapter
        run: npm run test:jinky-audio-deck-project-outline
      - name: Test approval-gated AudioDeck script-row readiness adapter
        run: npm run test:jinky-audio-deck-mark-ready
      - name: Test approval-gated AudioDeck speech generation adapter
        run: npm run test:jinky-audio-deck-generate
      - name: Test approval-gated fixed Blender sphere preset adapter
        run: npm run test:jinky-blender-sphere
      - name: Test multi-step Image Studio task plans
        run: npm run test:jinky-image-studio-task-plan
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test persistent Jinky task history
        run: npm run test:jinky-task-job-store
      - name: Test Jinky Agent Flow graph layout
        run: npm run test:jinky-agent-flow-layout
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

````
