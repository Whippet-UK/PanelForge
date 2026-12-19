# PanelForge exact source archive — v1.6.224

Exact complete file contents read back from branch phase-23/jinky-audiodeck-cancel-generation-current-main after porting AudioDeck speech-job cancellation onto the current Phase 23 mainline. Includes the merged AudioDeck generation and Blender preset baselines plus the new cancellation implementation. These snapshots are historical evidence; current source remains in the corresponding project paths.


## `server/services/unified-audio-deck-services.ts`

````text
import express, { type Express, type Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { UnifiedAudioDeckProject, UnifiedAudioProductionType } from '../../src/types/unifiedAudioDeck.ts';
import { getCreativeAssetRecord, registerCreativeAssetFile } from './creative-asset-services.ts';
import { enqueueAudioDeckTask } from './audiodeck-resource-manager.ts';
import { getAudioDeckSpeechAdapter } from './audiodeck-engine-adapters.ts';

export interface UnifiedAudioDeckServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_SCHEMA_VERSION = 1;
const PRODUCTION_TYPES = new Set<UnifiedAudioProductionType>([
  'narration',
  'audiobook',
  'multi-character-dialogue',
  'voiceover',
  'hybrid',
]);

function projectsRoot(): string {
  return path.resolve(process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'projects'));
}

function isProjectId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function ensureProjectsRoot(): Promise<string> {
  await fs.promises.mkdir(projectsRoot(), { recursive: true });
  return fs.promises.realpath(projectsRoot());
}

function projectPath(root: string, id: string): string {
  if (!isProjectId(id)) throw new Error('Invalid AudioDeck project ID.');
  const target = path.resolve(root, `${id}.json`);
  if (path.dirname(target) !== root) throw new Error('Invalid AudioDeck project path.');
  return target;
}

async function readProject(root: string, id: string): Promise<UnifiedAudioDeckProject | null> {
  try {
    const file = projectPath(root, id);
    const realFile = await fs.promises.realpath(file);
    if (realFile !== file) throw new Error('Project file resolved outside its managed location.');
    const parsed = JSON.parse(await fs.promises.readFile(realFile, 'utf8')) as UnifiedAudioDeckProject;
    if (!parsed || parsed.id !== id || parsed.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      throw new Error('AudioDeck project schema is invalid or unsupported; the original file was preserved.');
    }
    return { ...parsed, scriptRows: Array.isArray(parsed.scriptRows) ? parsed.scriptRows : [], generationJobs: Array.isArray(parsed.generationJobs) ? parsed.generationJobs : [] };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

const projectLocks = new Map<string, Promise<void>>();
async function withProjectLock<T>(id: string, action: () => Promise<T>): Promise<T> {
  const previous = projectLocks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  const tail = previous.then(() => current);
  projectLocks.set(id, tail);
  await previous;
  try { return await action(); }
  finally { release(); if (projectLocks.get(id) === tail) projectLocks.delete(id); }
}

async function writeProjectUnsafe(root: string, project: UnifiedAudioDeckProject): Promise<void> {
  const target = projectPath(root, project.id);
  const temporary = path.join(root, `.${project.id}.${crypto.randomUUID()}.tmp`);
  const backup = `${target}.bak`;
  try { await fs.promises.copyFile(target, backup); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  await fs.promises.writeFile(temporary, JSON.stringify(project, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try { await fs.promises.rename(temporary, target); }
  catch (error) { await fs.promises.rm(temporary, { force: true }).catch(() => undefined); throw error; }
}

async function writeProject(root: string, project: UnifiedAudioDeckProject, preserveLatestJobs = false): Promise<void> {
  await withProjectLock(project.id, async () => {
    const latest = preserveLatestJobs ? await readProject(root, project.id) : null;
    const safeProject = latest ? { ...project, generationJobs: latest.generationJobs, assets: [...(project.assets || []), ...(latest.assets || [])].filter((reference, index, all) => all.findIndex(item => item.assetId === reference.assetId && item.version === reference.version) === index) } : project;
    await writeProjectUnsafe(root, safeProject);
  });
}

const outputRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'outputs'));
const workRoot = () => path.resolve(process.env.UNIFIED_AUDIO_DECK_WORK_DIR || path.join(__dirname, 'storage', 'unified-audio-deck', 'work'));
async function mutateStoredProject(id: string, mutate: (project: UnifiedAudioDeckProject) => void): Promise<UnifiedAudioDeckProject> {
  return withProjectLock(id, async () => {
    const root = await ensureProjectsRoot(); const project = await readProject(root, id);
    if (!project) throw new Error('AudioDeck project was not found.');
    mutate(project); project.updatedAt = new Date().toISOString(); await writeProjectUnsafe(root, project); return project;
  });
}
function splitForSpeech(value: string, limit = 600): string[] {
  const words = value.split(/\s+/).map(word => word.trim()).filter(Boolean); const result: string[] = []; let current = '';
  for (const word of words) { if (current && current.length + word.length + 1 > limit) { result.push(current); current = ''; }
    if (word.length > limit) { if (current) { result.push(current); current = ''; } for (let i = 0; i < word.length; i += limit) result.push(word.slice(i, i + limit)); }
    else current = current ? current + ' ' + word : word; }
  if (current) result.push(current); return result;
}
function readWav(buffer: Buffer): { channels: number; rate: number; bits: number; data: Buffer } {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Voice engine did not return a WAV file.');
  let offset = 12, format = 0, channels = 0, rate = 0, bits = 0; let data: Buffer | undefined;
  while (offset + 8 <= buffer.length) { const id = buffer.toString('ascii', offset, offset + 4); const size = buffer.readUInt32LE(offset + 4); const start = offset + 8; const end = start + size; if (end > buffer.length) throw new Error('Voice engine returned a truncated WAV file.');
    if (id === 'fmt ' && size >= 16) { format = buffer.readUInt16LE(start); channels = buffer.readUInt16LE(start + 2); rate = buffer.readUInt32LE(start + 4); bits = buffer.readUInt16LE(start + 14); }
    if (id === 'data') data = buffer.subarray(start, end); offset = end + (size % 2); }
  if (format !== 1 || !channels || !rate || !bits || !data) throw new Error('AudioDeck currently requires uncompressed PCM WAV from the voice engine.');
  return { channels, rate, bits, data };
}
function makeWav(format: { channels: number; rate: number; bits: number }, data: Buffer): Buffer {
  const header = Buffer.alloc(44); header.write('RIFF',0); header.writeUInt32LE(36 + data.length,4); header.write('WAVE',8); header.write('fmt ',12); header.writeUInt32LE(16,16); header.writeUInt16LE(1,20); header.writeUInt16LE(format.channels,22); header.writeUInt32LE(format.rate,24); header.writeUInt32LE(format.rate * format.channels * format.bits / 8,28); header.writeUInt16LE(format.channels * format.bits / 8,32); header.writeUInt16LE(format.bits,34); header.write('data',36); header.writeUInt32LE(data.length,40); return Buffer.concat([header,data]);
}
const speechJobAbortControllers = new Map<string, AbortController>();
const speechJobFinalizing = new Set<string>();
const speechJobControllerKey = (projectId: string, jobId: string) => projectId + ':' + jobId;
function assertSpeechJobActive(signal: AbortSignal): void {
  if (signal.aborted) { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; }
}
async function runSpeechJob(projectId: string, jobId: string, signal: AbortSignal): Promise<void> {
  const controllerKey = speechJobControllerKey(projectId, jobId);
  try {
    assertSpeechJobActive(signal);
    const root = await ensureProjectsRoot(); const project = await readProject(root, projectId); if (!project) throw new Error('AudioDeck project was not found.');
    const job = project.generationJobs.find(item => item.id === jobId); if (!job || job.state === 'completed' || job.state === 'cancelled') return;
    const row = project.scriptRows.find(item => item.id === job.scriptRowId);
    const speaker = project.speakers.find(item => item.id === row?.speakerId);
    const input = job.generationInput;
    const sourceText = input?.text ?? row?.text ?? '';
    if (!sourceText.trim()) throw new Error('The script row is missing or empty.');
    let speech = sourceText;
    for (const [word, spoken] of Object.entries(input?.pronunciationOverrides ?? row?.pronunciationOverrides ?? {})) {
      if (!word.trim() || !spoken.trim()) continue;
      const lower = speech.toLocaleLowerCase(); const needle = word.toLocaleLowerCase();
      let cursor = 0; let rebuilt = ''; let index = lower.indexOf(needle, cursor);
      while (index >= 0) {
        const before = index > 0 ? speech[index - 1] : '';
        const after = speech[index + word.length] ?? '';
        const isWord = (character: string) => Boolean(character) && /[\p{L}\p{N}_]/u.test(character);
        rebuilt += speech.slice(cursor, index);
        if (!isWord(before) && !isWord(after)) rebuilt += spoken;
        else rebuilt += speech.slice(index, index + word.length);
        cursor = index + word.length;
        index = lower.indexOf(needle, cursor);
      }
      speech = rebuilt + speech.slice(cursor);
    }
    const chunks = splitForSpeech(speech); if (!chunks.length) throw new Error('No speakable text was found.');
    const adapter = getAudioDeckSpeechAdapter(job.engineId || 'kokoro-onnx-cpu'); const work = path.join(workRoot(), projectId, jobId); await fs.promises.mkdir(work, { recursive: true });
    assertSpeechJobActive(signal);
    await mutateStoredProject(projectId, stored => { if (signal.aborted) { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; } const target = stored.generationJobs.find(item => item.id === jobId); if (target?.state === 'cancelled') { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; } if (target) { target.state = 'running'; target.startedAt ||= new Date().toISOString(); target.totalChunks = chunks.length; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'synthesis', message: 'Local CPU speech synthesis started.' }); } });
    const parts: Array<{ channels: number; rate: number; bits: number; data: Buffer }> = [];
    for (let index = 0; index < chunks.length; index++) {
      assertSpeechJobActive(signal);
      const partPath = path.join(work, 'chunk-' + String(index + 1).padStart(4, '0') + '.wav'); let bytes: Buffer; let parsed: ReturnType<typeof readWav> | undefined;
      try { bytes = await fs.promises.readFile(partPath); parsed = readWav(bytes); }
      catch {
        await fs.promises.rm(partPath, { force: true });
        assertSpeechJobActive(signal);
        bytes = await adapter.synthesize({ text: chunks[index], voice: input?.voiceId || speaker?.voiceProfileId || process.env.KOKORO_VOICE || 'bf_emma', language: input?.language || row?.language || speaker?.language || process.env.KOKORO_LANG || 'en-gb', speed: 1.0 }, { signal });
        assertSpeechJobActive(signal);
        parsed = readWav(bytes); if (!parsed.data.length) throw new Error('Kokoro returned an empty audio chunk.');
        await fs.promises.writeFile(partPath, bytes, { flag: 'wx' });
        assertSpeechJobActive(signal);
      }
      parts.push(parsed); assertSpeechJobActive(signal);
      await mutateStoredProject(projectId, stored => { if (signal.aborted) { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; } const target = stored.generationJobs.find(item => item.id === jobId); if (target?.state === 'cancelled') { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; } if (target) { target.completedChunks = index + 1; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'synthesis', message: 'Completed speech chunk ' + (index + 1) + ' of ' + chunks.length + '; checkpoint saved locally.' }); } });
    }
    assertSpeechJobActive(signal);
    const first = parts[0]; if (parts.some(part => part.channels !== first.channels || part.rate !== first.rate || part.bits !== first.bits)) throw new Error('Audio chunks have incompatible PCM formats.');
    let pcm = Buffer.concat(parts.map(part => part.data)); const pauseAfterMs = job.generationInput?.pauseAfterMs ?? row?.pauseAfterMs ?? 0; if (pauseAfterMs) pcm = Buffer.concat([pcm, Buffer.alloc(Math.floor(first.rate * pauseAfterMs / 1000) * first.channels * first.bits / 8)]);
    await withProjectLock(projectId, async () => { assertSpeechJobActive(signal); const current = await readProject(root, projectId); const currentJob = current?.generationJobs.find(item => item.id === jobId); if (!currentJob || currentJob.state === 'cancelled') { const error = new Error('Speech generation was cancelled.'); error.name = 'AbortError'; throw error; } speechJobFinalizing.add(controllerKey); });
    const baseOut = outputRoot(); const projectOut = path.join(baseOut, projectId); await fs.promises.mkdir(projectOut, { recursive: true });
    const finalPath = path.join(projectOut, job.takeId + '.wav'); let existingOutput = false; try { readWav(await fs.promises.readFile(finalPath)); existingOutput = true; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    if (!existingOutput) {
      const tempPath = finalPath + '.' + crypto.randomUUID() + '.tmp';
      await fs.promises.writeFile(tempPath, makeWav(first, pcm), { flag: 'wx' });
      try { assertSpeechJobActive(signal); await fs.promises.rename(tempPath, finalPath); }
      catch (error) { await fs.promises.rm(tempPath, { force: true }).catch(() => undefined); throw error; }
    }
    assertSpeechJobActive(signal);
    const asset = await registerCreativeAssetFile(finalPath, baseOut, { name: project.name + ' — ' + (job.generationInput?.speakerName || speaker?.name || 'Narration') + ' — Take ' + job.takeId.slice(0,8), mediaFamily: 'audio', origin: 'generated', source: { studio: 'unified-audio-deck', projectId, jobId, takeId: job.takeId, operation: 'kokoro-speech-generation' }, technical: { sampleRateHz: first.rate, channels: first.channels, bitDepth: first.bits, codec: 'pcm_s16le', durationMs: Math.round(pcm.length / (first.rate * first.channels * first.bits / 8) * 1000) }, licensing: { status: 'unverified', engineId: 'kokoro-onnx-cpu', warning: 'Exact model and voice-pack rights have not been audited; do not assume commercial-use or redistribution permission.' } });
    await mutateStoredProject(projectId, stored => { const target = stored.generationJobs.find(item => item.id === jobId); if (target && target.state !== 'cancelled') { target.state = 'completed'; target.finishedAt = new Date().toISOString(); target.outputAsset = { assetId: asset.assetId, version: asset.version }; target.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'success', stage: 'complete', message: 'Take completed and registered as a shared creative asset.' }); if (!stored.assets.some(ref => ref.assetId === asset.assetId && ref.version === asset.version)) stored.assets.push({ assetId: asset.assetId, version: asset.version }); } });
  } catch (error) {
    const cancelled = signal.aborted || (error instanceof Error && error.name === 'AbortError');
    const message = cancelled ? 'Speech generation was cancelled.' : error instanceof Error ? error.message : 'Speech generation failed.';
    await (async () => { const root = await ensureProjectsRoot(); await withProjectLock(projectId, async () => { const stored = await readProject(root, projectId); if (!stored) return; const target = stored.generationJobs.find(item => item.id === jobId); if (target && target.state !== 'completed' && target.state !== 'cancelled') { const timestamp = new Date().toISOString(); target.state = cancelled ? 'cancelled' : 'failed'; target.finishedAt = timestamp; if (cancelled) delete target.error; else target.error = message; target.events.push({ id: crypto.randomUUID(), timestamp, severity: cancelled ? 'warning' : 'error', stage: cancelled ? 'cancelled' : 'failed', message: cancelled ? 'Generation cancelled; completed chunk files were retained locally.' : 'Generation failed; completed chunk files were retained.', ...(cancelled ? {} : { details: message }) }); stored.updatedAt = timestamp; await writeProjectUnsafe(root, stored); } }); })().catch(() => undefined);
  } finally {
    speechJobFinalizing.delete(controllerKey);
  }
}
function enqueueSpeechJob(projectId: string, jobId: string): void {
  const controllerKey = speechJobControllerKey(projectId, jobId);
  const controller = new AbortController();
  speechJobAbortControllers.set(controllerKey, controller);
  void enqueueAudioDeckTask('Speech generation · ' + jobId.slice(0, 8), () => runSpeechJob(projectId, jobId, controller.signal))
    .catch(() => undefined)
    .finally(() => { if (speechJobAbortControllers.get(controllerKey) === controller) speechJobAbortControllers.delete(controllerKey); });
}

async function validateProjectAssetReferences(project: Record<string, any>): Promise<string | null> {
  const references: Array<{ reference: unknown; expectedMedia?: string[]; sourceOutMs?: number }> = [];
  if (Array.isArray(project.assets)) references.push(...project.assets.map(reference => ({ reference })));
  if (Array.isArray(project.speakers)) {
    for (const speaker of project.speakers) if (Array.isArray(speaker?.referenceAssets)) references.push(...speaker.referenceAssets.map((reference: unknown) => ({ reference })));
  }
  if (Array.isArray(project.generationJobs)) for (const job of project.generationJobs) if (job?.outputAsset) references.push({ reference: job.outputAsset });
  for (const track of Array.isArray(project.timeline?.tracks) ? project.timeline.tracks : []) {
    for (const clip of Array.isArray(track?.clips) ? track.clips : []) if (clip?.asset !== undefined) references.push({ reference: clip.asset, expectedMedia: ['audio', 'music'], sourceOutMs: clip.sourceOutMs });
  }
  for (const item of references) {
    const reference = item.reference as any;
    if (!reference || typeof reference !== 'object' || typeof reference.assetId !== 'string'
      || !Number.isSafeInteger(reference.version) || reference.version < 1) return 'Project contains an invalid shared asset reference.';
    const resolved = await getCreativeAssetRecord(reference.assetId, reference.version);
    if (!resolved) return `Referenced creative asset ${reference.assetId} v${reference.version} was not found; no project changes were saved.`;
    if (item.expectedMedia && !item.expectedMedia.includes(resolved.mediaFamily)) return 'Timeline clips can reference audio or music assets only.';
    if (item.sourceOutMs !== undefined && resolved.technical?.durationMs !== undefined && item.sourceOutMs > resolved.technical.durationMs + 100) return 'A timeline clip source-out point exceeds the registered audio duration.';
  }
  return null;
}

function validateTimelineStructure(project: Record<string, any>): string | null {
  const tracks = Array.isArray(project.timeline?.tracks) ? project.timeline.tracks : [];
  if (tracks.length > 200) return 'A project can contain at most 200 timeline tracks.';
  const trackIds = new Set<string>(); const clipIds = new Set<string>(); let totalClips = 0;
  const roles = new Set(['narration', 'dialogue', 'music', 'ambience', 'effects', 'other']);
  for (const track of tracks) {
    if (!track || typeof track.id !== 'string' || !track.id.trim() || trackIds.has(track.id)) return 'Timeline track IDs must be present and unique.';
    trackIds.add(track.id);
    if (typeof track.name !== 'string' || !track.name.trim() || track.name.length > 120 || !roles.has(track.role)) return 'Timeline tracks need a valid name and supported role.';
    if (!Array.isArray(track.clips) || track.clips.length > 5000) return 'Timeline track clips are invalid or exceed the supported limit.';
    totalClips += track.clips.length; if (totalClips > 20000) return 'A project can contain at most 20,000 timeline clips.';
    if (['muted','solo','locked'].some(key => track[key] !== undefined && typeof track[key] !== 'boolean')) return 'Timeline track mute, solo and lock values must be boolean.';
    if (track.gainDb !== undefined && (!Number.isFinite(track.gainDb) || track.gainDb < -60 || track.gainDb > 12)) return 'Track gain must be between -60 dB and +12 dB.';
    for (const clip of track.clips) {
      if (!clip || typeof clip.id !== 'string' || !clip.id.trim() || clipIds.has(clip.id)) return 'Timeline clip IDs must be present and unique.';
      clipIds.add(clip.id);
      if (!Number.isSafeInteger(clip.startMs) || clip.startMs < 0 || clip.startMs > 86400000) return 'Timeline clip positions must be non-negative whole milliseconds.';
      if (clip.sourceInMs !== undefined && (!Number.isSafeInteger(clip.sourceInMs) || clip.sourceInMs < 0 || clip.sourceInMs > 86400000)) return 'Clip source-in points must be non-negative whole milliseconds.';
      if (clip.sourceOutMs !== undefined && (!Number.isSafeInteger(clip.sourceOutMs) || clip.sourceOutMs < 1 || clip.sourceOutMs > 86400000 || (clip.sourceInMs ?? 0) >= clip.sourceOutMs)) return 'Clip source-out must be after its source-in point.';
      if (clip.gainDb !== undefined && (!Number.isFinite(clip.gainDb) || clip.gainDb < -60 || clip.gainDb > 12)) return 'Clip gain must be between -60 dB and +12 dB.';
      for (const fade of [clip.fadeInMs, clip.fadeOutMs]) if (fade !== undefined && (!Number.isSafeInteger(fade) || fade < 0 || fade > 600000)) return 'Clip fades must be between 0 and 600,000 milliseconds.';
    }
  }
  return null;
}

function validateScriptStructure(project: Record<string, any>): string | null {
  const scenes = Array.isArray(project.scenes) ? project.scenes : [];
  const rows = Array.isArray(project.scriptRows) ? project.scriptRows : [];
  const speakers = Array.isArray(project.speakers) ? project.speakers : [];
  const jobs = Array.isArray(project.generationJobs) ? project.generationJobs : [];
  if (scenes.length > 1000 || rows.length > 20000 || speakers.length > 500 || jobs.length > 1000) return 'The project contains more scenes, script rows or speakers than supported.';
  const unique = (items: any[]) => items.every((item, index) => item && typeof item.id === 'string' && item.id.trim() && items.findIndex(other => other?.id === item.id) === index);
  if (!unique(scenes)) return 'Scene IDs must be present and unique.';
  if (!unique(rows)) return 'Script row IDs must be present and unique.';
  if (!unique(speakers)) return 'Speaker IDs must be present and unique.';
  if (!unique(jobs)) return 'Generation job IDs must be present and unique.';
  const sceneIds = new Set(scenes.map(scene => scene.id));
  const speakerIds = new Set(speakers.map(speaker => speaker.id));
  const sceneOrders = scenes.map(scene => scene.order).sort((a, b) => a - b);
  if (sceneOrders.some((order, index) => order !== index)) return 'Scene order must be unique and continuous, starting at 0.';
  for (const scene of scenes) {
    if (typeof scene.title !== 'string' || !scene.title.trim() || scene.title.length > 160 || !Number.isSafeInteger(scene.order) || scene.order < 0) return 'Each scene needs a title and a valid non-negative order.';
  }
  for (const speaker of speakers) {
    if (typeof speaker.name !== 'string' || !speaker.name.trim() || speaker.name.length > 120) return 'Each speaker needs a name of 1–120 characters.';
    if (speaker.language !== undefined && (typeof speaker.language !== 'string' || speaker.language.length > 80)) return 'Speaker language must be 80 characters or fewer.';
    if (speaker.voiceProfileId !== undefined && (typeof speaker.voiceProfileId !== 'string' || speaker.voiceProfileId.length > 80)) return 'Speaker engine voice IDs must be 80 characters or fewer.';
    if (speaker.referenceAssets !== undefined && (!Array.isArray(speaker.referenceAssets) || speaker.referenceAssets.length > 50)) return 'A speaker can have at most 50 reference assets.';
    if (speaker.accent !== undefined && (typeof speaker.accent !== 'string' || speaker.accent.length > 160)) return 'Speaker accent/voice notes must be 160 characters or fewer.';
    if (speaker.referenceAssets?.length && (!speaker.referenceConsent || speaker.referenceConsent.statement !== 'rights-and-consent-v1' || typeof speaker.referenceConsent.confirmedAt !== 'string' || !Number.isFinite(Date.parse(speaker.referenceConsent.confirmedAt)))) return 'Voice reference samples require a recorded rights-and-consent confirmation.';
  }
  const rowOrders = new Map<string, number[]>();
  for (const row of rows) {
    if (!sceneIds.has(row.sceneId)) return 'A script row refers to a scene that no longer exists.';
    if (!Number.isSafeInteger(row.order) || row.order < 0) return 'Every script row needs a valid non-negative order.';
    if (typeof row.text !== 'string' || row.text.length > 100000) return 'Script text must be 100,000 characters or fewer.';
    if (row.speakerId !== undefined && row.speakerId !== '' && !speakerIds.has(row.speakerId)) return 'A script row refers to a speaker that no longer exists.';
    if (row.pauseAfterMs !== undefined && (!Number.isSafeInteger(row.pauseAfterMs) || row.pauseAfterMs < 0 || row.pauseAfterMs > 60000)) return 'Pause-after values must be between 0 and 60,000 milliseconds.';
    if (row.status !== 'draft' && row.status !== 'ready') return 'A script row has an unsupported status.';
    if (row.deliveryNotes !== undefined && (typeof row.deliveryNotes !== 'string' || row.deliveryNotes.length > 2000)) return 'Delivery notes must be 2,000 characters or fewer.';
    const orders = rowOrders.get(row.sceneId) ?? [];
    orders.push(row.order);
    rowOrders.set(row.sceneId, orders);
    if (row.pronunciationOverrides !== undefined) {
      if (!row.pronunciationOverrides || typeof row.pronunciationOverrides !== 'object' || Array.isArray(row.pronunciationOverrides)) return 'Pronunciation overrides must be a word-to-pronunciation map.';
      const entries = Object.entries(row.pronunciationOverrides);
      if (entries.length > 200 || entries.some(([word, pronunciation]) => !word.trim() || word.length > 120 || typeof pronunciation !== 'string' || !pronunciation.trim() || pronunciation.length > 240)) return 'Pronunciation overrides contain an invalid or oversized entry.';
    }
  }
  for (const job of jobs) {
    if (!['queued','preparing','running','completed','failed','cancelled'].includes(job.state)) return 'A generation job has an unsupported state.';
    if (!Array.isArray(job.events) || job.events.length > 500) return 'Generation job event history is invalid or exceeds the supported limit.';
    if (job.engineLicenseStatus !== undefined && !['unverified','non-commercial-only','reviewed'].includes(job.engineLicenseStatus)) return 'Generation job licence status is invalid.';
    if (job.totalChunks !== undefined && (!Number.isSafeInteger(job.totalChunks) || job.totalChunks < 0 || job.totalChunks > 1000)) return 'Generation job chunk count is invalid.';
    if (job.completedChunks !== undefined && (!Number.isSafeInteger(job.completedChunks) || job.completedChunks < 0 || job.completedChunks > (job.totalChunks ?? 1000))) return 'Generation job completed chunk count is invalid.';
    if (job.generationInput !== undefined && (!job.generationInput || typeof job.generationInput.text !== 'string' || job.generationInput.text.length > 100000 || typeof job.generationInput.voiceId !== 'string' || job.generationInput.voiceId.length > 80 || typeof job.generationInput.language !== 'string' || job.generationInput.language.length > 80)) return 'Generation job input snapshot is invalid.';
  }
  for (const orders of rowOrders.values()) {
    orders.sort((a, b) => a - b);
    if (orders.some((order, index) => order !== index)) return 'Script row order must be unique and continuous within each scene.';
  }
  return null;
}

function importCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1); }
  return (crc ^ 0xffffffff) >>> 0;
}
function readStoredZip(buffer: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('The uploaded file is not a supported ZIP project bundle.');
  const count = buffer.readUInt16LE(eocd + 10);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  if (!count || count > 5000 || centralOffset >= eocd) throw new Error('The ZIP directory is invalid or contains too many entries.');
  const entries = new Map<string, Buffer>();
  let cursor = centralOffset; let totalBytes = 0;
  for (let index = 0; index < count; index++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('The ZIP central directory is malformed.');
    const method = buffer.readUInt16LE(cursor + 10); const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20); const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28); const extraLength = buffer.readUInt16LE(cursor + 30); const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + extraLength + commentLength;
    if (method !== 0 || compressedSize !== size) throw new Error('This project bundle uses an unsupported ZIP compression method.');
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) throw new Error('The project bundle contains an unsafe file path.');
    if (!['project.json', 'assets-manifest.json'].includes(name) && !/^assets\/[0-9a-f-]+-v[1-9][0-9]*(\.[a-z0-9]{1,10})?$/i.test(name)) throw new Error('The project bundle contains an unexpected file: ' + name);
    if (entries.has(name)) throw new Error('The project bundle contains duplicate file entries.');
    if (totalBytes + size > 512 * 1024 * 1024) throw new Error('The expanded project bundle exceeds the 512 MB import safety limit.');
    if (buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ZIP local file header is malformed.');
    const localNameLength = buffer.readUInt16LE(localOffset + 26); const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.toString('utf8', localOffset + 30, localOffset + 30 + localNameLength);
    if (localName !== name) throw new Error('ZIP local and central file names do not match.');
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + size > centralOffset) throw new Error('ZIP asset data overlaps the central directory.');
    const data = buffer.subarray(dataOffset, dataOffset + size);
    if (data.length !== size || importCrc32(data) !== crc) throw new Error('The project bundle failed a ZIP integrity check for ' + name + '.');
    entries.set(name, data); totalBytes += size;
  }
  return entries;
}
function remapAssetReference(reference: any, mapping: Map<string, {assetId:string;version:number}>): {assetId:string;version:number} {
  const mapped = reference && mapping.get(reference.assetId + '@' + reference.version);
  if (!mapped) throw new Error('The project bundle is missing a referenced creative asset version.');
  return mapped;
}

export function registerUnifiedAudioDeckServices(app: Express, deps: UnifiedAudioDeckServicesDeps): void {
  app.post('/api/unified-audio-deck/projects/:id/import-audio', express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '250mb' }), async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Audio import is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Choose a non-empty audio file to import.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const requestedName = typeof req.query.filename === 'string' ? path.basename(req.query.filename).slice(0, 180) : 'Audio import.wav';
      const extension = path.extname(requestedName).toLowerCase();
      const allowed = new Set(['.wav','.mp3','.flac','.ogg','.m4a','.aac','.opus','.aif','.aiff']);
      if (!allowed.has(extension)) return res.status(415).json({ error: 'Supported imports are WAV, MP3, FLAC, OGG, M4A, AAC, OPUS, AIFF and AIF.' });
      const importRoot = path.join(path.dirname(projectsRoot()), 'imports', 'audio');
      await fs.promises.mkdir(importRoot, { recursive: true });
      const filePath = path.join(importRoot, crypto.randomUUID() + extension);
      await fs.promises.writeFile(filePath, req.body, { flag: 'wx' });
      let technical: Record<string, string | number> | undefined;
      if (extension === '.wav') { try { const wav = readWav(req.body); technical = { sampleRateHz: wav.rate, channels: wav.channels, bitDepth: wav.bits, codec: 'pcm', durationMs: Math.round(wav.data.length / (wav.rate * wav.channels * wav.bits / 8) * 1000) }; } catch { /* retain the original WAV; metadata can be inspected later */ } }
      const asset = await registerCreativeAssetFile(filePath, importRoot, {
        name: path.parse(requestedName).name || 'Audio import',
        originalFileName: requestedName,
        mediaFamily: 'audio',
        origin: 'imported',
        source: { studio: 'unified-audio-deck', projectId: project.id, operation: 'local-audio-import' },
        technical,
      });
      await mutateStoredProject(project.id, stored => {
        if (!stored.assets.some(ref => ref.assetId === asset.assetId && ref.version === asset.version)) stored.assets.push({ assetId: asset.assetId, version: asset.version });
      });
      return res.status(201).json({ asset, message: 'Audio imported locally and registered as an exact-version creative asset.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'Audio import failed.' }); }
  });

  app.post('/api/unified-audio-deck/import-bundle', express.raw({ type: ['application/zip', 'application/octet-stream'], limit: '512mb' }), async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck bundle import is available only on this PC.' });
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'Choose a valid AudioDeck ZIP bundle to import.' });
      const entries = readStoredZip(req.body);
      const projectBytes = entries.get('project.json'); const manifestBytes = entries.get('assets-manifest.json');
      if (!projectBytes || !manifestBytes) return res.status(400).json({ error: 'The bundle is missing project.json or its creative asset manifest.' });
      const project = JSON.parse(projectBytes.toString('utf8')) as UnifiedAudioDeckProject;
      const manifest = JSON.parse(manifestBytes.toString('utf8')) as { schemaVersion?: number; assets?: Array<{assetId:string;version:number;name:string;originalFileName:string;mediaFamily:string;technical?:Record<string,unknown>;licensing?:{status:'unverified'|'non-commercial-only'|'reviewed';engineId?:string;warning?:string;checkedAt?:string};entryName:string}> };
      if (!project || project.schemaVersion !== PROJECT_SCHEMA_VERSION || !isProjectId(project.id) || manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets) || manifest.assets.length > 2000) return res.status(409).json({ error: 'The project bundle schema or asset manifest is invalid or unsupported.' });
      if (typeof project.name !== 'string' || !project.name.trim() || project.name.length > 120 || !Array.isArray(project.scenes) || !Array.isArray(project.scriptRows) || !Array.isArray(project.speakers) || !Array.isArray(project.assets) || !Array.isArray(project.generationJobs) || !project.timeline || !Array.isArray(project.timeline.tracks)) return res.status(409).json({ error: 'The project document is missing required AudioDeck collections or a valid name.' });
      const mediaFamilies = new Set(['text','image','animation','audio','music','video','document','other']);
      const mapping = new Map<string,{assetId:string;version:number}>();
      const manifestKeys = new Set(manifest.assets.map(item => item.assetId + '@' + item.version));
      if (manifestKeys.size !== manifest.assets.length) return res.status(409).json({ error: 'The asset manifest contains duplicate asset versions.' });
      const requiredKeys = new Set<string>();
      for (const ref of project.assets) requiredKeys.add(ref.assetId + '@' + ref.version);
      for (const speaker of project.speakers) for (const ref of speaker.referenceAssets || []) requiredKeys.add(ref.assetId + '@' + ref.version);
      for (const track of project.timeline.tracks) for (const clip of track.clips || []) requiredKeys.add(clip.asset.assetId + '@' + clip.asset.version);
      for (const job of project.generationJobs) if (job.outputAsset) requiredKeys.add(job.outputAsset.assetId + '@' + job.outputAsset.version);
      for (const key of requiredKeys) if (!manifestKeys.has(key)) return res.status(409).json({ error: 'The bundle manifest is missing referenced asset version ' + key + '.' });
      const zipAssetNames = [...entries.keys()].filter(name => name.startsWith('assets/'));
      if (zipAssetNames.length !== manifest.assets.length || manifest.assets.some(item => !entries.has(item.entryName))) return res.status(409).json({ error: 'The ZIP asset entries do not match the asset manifest.' });
      const newId = crypto.randomUUID(); const importDir = path.join(path.dirname(projectsRoot()), 'imports', newId);
      await fs.promises.mkdir(importDir, { recursive: true });
      for (const item of manifest.assets) {
        const expectedEntry = 'assets/' + item.assetId + '-v' + item.version + path.extname(item.originalFileName || item.entryName);
        const data = entries.get(item.entryName);
        if (!data || !mediaFamilies.has(item.mediaFamily) || item.entryName !== expectedEntry || !isProjectId(item.assetId) || !Number.isSafeInteger(item.version) || item.version < 1 || (item.licensing !== undefined && !['unverified','non-commercial-only','reviewed'].includes(item.licensing.status))) return res.status(400).json({ error: 'The asset manifest contains an invalid or missing asset entry.' });
        const extension = path.extname(item.entryName).toLowerCase();
        if (!/^\.[a-z0-9]{1,10}$/.test(extension)) return res.status(400).json({ error: 'The bundle contains an unsupported asset extension.' });
        const target = path.join(importDir, item.assetId + '-v' + item.version + extension);
        await fs.promises.writeFile(target, data, { flag: 'wx' });
        const registered = await registerCreativeAssetFile(target, importDir, {
          name: item.name || item.originalFileName,
          originalFileName: item.originalFileName,
          mediaFamily: item.mediaFamily as any,
          origin: 'imported',
          source: { studio: 'unified-audio-deck', projectId: newId, operation: 'portable-project-bundle-import' },
          technical: item.technical as any,
          licensing: item.licensing,
        });
        mapping.set(item.assetId + '@' + item.version, { assetId: registered.assetId, version: registered.version });
      }
      const referenced = new Set<string>();
      for (const ref of project.assets || []) referenced.add(ref.assetId + '@' + ref.version);
      for (const speaker of project.speakers || []) for (const ref of speaker.referenceAssets || []) referenced.add(ref.assetId + '@' + ref.version);
      for (const track of project.timeline?.tracks || []) for (const clip of track.clips || []) referenced.add(clip.asset.assetId + '@' + clip.asset.version);
      for (const job of project.generationJobs || []) if (job.outputAsset) referenced.add(job.outputAsset.assetId + '@' + job.outputAsset.version);
      for (const key of referenced) if (!mapping.has(key)) return res.status(409).json({ error: 'The project references asset ' + key + ' but the bundle does not contain that exact version.' });
      project.id = newId; project.name = (project.name + ' (Imported)').slice(0, 120); project.createdAt = new Date().toISOString(); project.updatedAt = project.createdAt;
      project.assets = (project.assets || []).map(ref => remapAssetReference(ref, mapping));
      project.speakers = (project.speakers || []).map(speaker => ({ ...speaker, referenceAssets: (speaker.referenceAssets || []).map(ref => remapAssetReference(ref, mapping)) }));
      project.timeline = { tracks: (project.timeline?.tracks || []).map(track => ({ ...track, clips: (track.clips || []).map(clip => ({ ...clip, asset: remapAssetReference(clip.asset, mapping) })) })) };
      project.generationJobs = (project.generationJobs || []).map(job => ({ ...job, ...(job.outputAsset ? { outputAsset: remapAssetReference(job.outputAsset, mapping) } : {}), ...(job.state === 'queued' || job.state === 'running' || job.state === 'preparing' ? { state: 'failed' as const, finishedAt: new Date().toISOString(), error: 'Imported bundles do not contain resumable generation chunk files; create a new take to continue.' } : {}) }));
      const scriptError = validateScriptStructure(project as unknown as Record<string, any>);
      const timelineError = validateTimelineStructure(project as unknown as Record<string, any>);
      const referenceError = await validateProjectAssetReferences(project as unknown as Record<string, any>);
      if (scriptError || timelineError || referenceError) return res.status(409).json({ error: scriptError || timelineError || referenceError || 'Imported project validation failed.' });
      const root = await ensureProjectsRoot(); await writeProject(root, project);
      return res.status(201).json({ project, importedAssetCount: mapping.size, message: 'Portable project bundle imported. All asset references were remapped to newly registered local versions.' });
    } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'AudioDeck bundle import failed.' }); }
  });

  app.get('/api/unified-audio-deck/projects/index', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project index is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      const candidates = entries.filter(entry => entry.isFile() && entry.name.endsWith('.json'));
      const boundedEntries = candidates.slice(0, 1000);
      const projects: Array<{
        id: string; name: string; productionType: UnifiedAudioProductionType;
        createdAt: string; updatedAt: string;
        counts: { scenes: number; scriptRows: number; speakers: number; generationJobs: number };
      }> = [];
      let unreadable = 0;
      for (const entry of boundedEntries.slice(0, 200)) {
        try {
          const id = entry.name.slice(0, -5);
          const stat = await fs.promises.stat(path.join(root, entry.name));
          if (stat.size > 8 * 1024 * 1024) { unreadable += 1; continue; }
          const project = await readProject(root, id);
          if (!project) continue;
          const collections = [project.scenes, project.scriptRows, project.speakers, project.generationJobs];
          if (!collections.every(value => Array.isArray(value) && value.length <= 20_000) ||
              typeof project.name !== 'string' || project.name.length > 120 ||
              !PRODUCTION_TYPES.has(project.productionType) ||
              typeof project.createdAt !== 'string' || !Number.isFinite(Date.parse(project.createdAt)) ||
              typeof project.updatedAt !== 'string' || !Number.isFinite(Date.parse(project.updatedAt))) {
            unreadable += 1;
            continue;
          }
          projects.push({
            id: project.id,
            name: project.name,
            productionType: project.productionType,
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
            counts: {
              scenes: project.scenes.length,
              scriptRows: project.scriptRows.length,
              speakers: project.speakers.length,
              generationJobs: project.generationJobs.length,
            },
          });
        } catch { unreadable += 1; }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      const truncated = candidates.length > boundedEntries.length || boundedEntries.length > 200 || projects.length > 50;
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        projects: projects.slice(0, 50),
        unreadableProjectFiles: unreadable,
        truncated,
      });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project index is unavailable.' });
    }
  });

  app.get('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      const projects: UnifiedAudioDeckProject[] = [];
      let unreadable = 0;
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        try {
          const id = entry.name.slice(0, -5);
          const project = await readProject(root, id);
          if (project) projects.push(project);
        } catch { unreadable += 1; }
      }
      projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ projects, unreadableProjectFiles: unreadable });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project storage is unavailable.' });
    }
  });

  app.post('/api/unified-audio-deck/projects', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project creation is available only on this PC.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : '';
    const productionType = req.body?.productionType as UnifiedAudioProductionType;
    if (!name) return res.status(400).json({ error: 'Enter a project name.' });
    if (!PRODUCTION_TYPES.has(productionType)) return res.status(400).json({ error: 'Choose a supported AudioDeck production type.' });
    try {
      const root = await ensureProjectsRoot();
      const now = new Date().toISOString();
      const project: UnifiedAudioDeckProject = {
        id: crypto.randomUUID(),
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        productionType,
        createdAt: now,
        updatedAt: now,
        settings: {},
        assets: [],
        scenes: [],
        scriptRows: [],
        speakers: [],
        generationJobs: [],
        timeline: { tracks: [] },
      };
      await writeProject(root, project);
      return res.status(201).json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be created.' });
    }
  });

  app.post('/api/unified-audio-deck/projects/:id/scenes', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck scene creation is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(key => !['title', 'notes'].includes(key))) {
      return res.status(400).json({ error: 'Scene inputs may contain only title and optional notes.' });
    }
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 160) {
      return res.status(400).json({ error: 'Scene title must contain 1–160 characters.' });
    }
    if (body.notes !== undefined && (typeof body.notes !== 'string' || body.notes.length > 1000)) {
      return res.status(400).json({ error: 'Scene notes must be 1,000 characters or fewer.' });
    }
    try {
      let created: { id: string; title: string; order: number; notes?: string } | undefined;
      const project = await mutateStoredProject(id, stored => {
        if (stored.scenes.length >= 1000) throw new Error('An AudioDeck project can contain at most 1,000 scenes.');
        created = {
          id: crypto.randomUUID(),
          title: body.title.trim(),
          order: stored.scenes.length,
          ...(typeof body.notes === 'string' && body.notes.trim() ? { notes: body.notes.trim() } : {}),
        };
        stored.scenes.push(created);
        const validation = validateScriptStructure(stored as unknown as Record<string, any>);
        if (validation) {
          stored.scenes.pop();
          created = undefined;
          throw new Error(validation);
        }
      });
      if (!created) return res.status(409).json({ error: 'AudioDeck scene could not be created.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({ scene: created, projectUpdatedAt: project.updatedAt });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AudioDeck scene could not be created.';
      const status = message === 'AudioDeck project was not found.' ? 404
        : /at most 1,000 scenes|Scene order|Scene IDs|scene needs/i.test(message) ? 409 : 400;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/unified-audio-deck/projects/:id/script-rows', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck script-row creation is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(key => !['sceneId', 'text', 'speakerId'].includes(key))) {
      return res.status(400).json({ error: 'Script-row inputs may contain only sceneId, text and optional speakerId.' });
    }
    if (typeof body.sceneId !== 'string' || !isProjectId(body.sceneId)) {
      return res.status(400).json({ error: 'A valid AudioDeck scene ID is required.' });
    }
    if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 100000) {
      return res.status(400).json({ error: 'Script text must contain 1–100,000 characters.' });
    }
    if (body.speakerId !== undefined && (typeof body.speakerId !== 'string' || !isProjectId(body.speakerId))) {
      return res.status(400).json({ error: 'A valid AudioDeck speaker ID is required when selecting a speaker.' });
    }
    try {
      let created: { id: string; sceneId: string; order: number; status: 'draft' } | undefined;
      const project = await mutateStoredProject(id, stored => {
        if (stored.scriptRows.length >= 20000) throw new Error('An AudioDeck project can contain at most 20,000 script rows.');
        if (!stored.scenes.some(scene => scene.id === body.sceneId)) throw new Error('The selected AudioDeck scene was not found.');
        if (body.speakerId !== undefined && !stored.speakers.some(speaker => speaker.id === body.speakerId)) {
          throw new Error('The selected AudioDeck speaker was not found.');
        }
        const order = stored.scriptRows.filter(row => row.sceneId === body.sceneId).length;
        created = { id: crypto.randomUUID(), sceneId: body.sceneId, order, status: 'draft' };
        stored.scriptRows.push({
          ...created,
          text: body.text,
          ...(typeof body.speakerId === 'string' ? { speakerId: body.speakerId } : {}),
        });
        const validation = validateScriptStructure(stored as unknown as Record<string, any>);
        if (validation) {
          stored.scriptRows.pop();
          created = undefined;
          throw new Error(validation);
        }
      });
      if (!created) return res.status(409).json({ error: 'AudioDeck script row could not be created.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({ scriptRow: created, projectUpdatedAt: project.updatedAt });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AudioDeck script row could not be created.';
      const status = message === 'AudioDeck project was not found.' || /scene was not found|speaker was not found/i.test(message) ? 404
        : /at most 20,000 script rows|Script row order|Script text|speaker that no longer exists/i.test(message) ? 409 : 400;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/unified-audio-deck/projects/:id/speakers', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck speaker creation is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) ||
        Object.keys(body).some(key => !['name', 'language', 'accent'].includes(key))) {
      return res.status(400).json({ error: 'Speaker inputs may contain only name, language and accent.' });
    }
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) {
      return res.status(400).json({ error: 'Speaker name must contain 1–120 characters.' });
    }
    if (body.language !== undefined && (typeof body.language !== 'string' || !body.language.trim() || body.language.trim().length > 80)) {
      return res.status(400).json({ error: 'Speaker language must contain 1–80 characters when supplied.' });
    }
    if (body.accent !== undefined && (typeof body.accent !== 'string' || !body.accent.trim() || body.accent.trim().length > 160)) {
      return res.status(400).json({ error: 'Speaker accent/voice notes must be 160 characters or fewer.' });
    }
    try {
      let created: { id: string; name: string; language?: string; accent?: string } | undefined;
      const project = await mutateStoredProject(id, stored => {
        if (stored.speakers.length >= 500) throw new Error('An AudioDeck project can contain at most 500 speakers.');
        const speaker = {
          id: crypto.randomUUID(),
          name: body.name.trim(),
          ...(typeof body.language === 'string' ? { language: body.language.trim() } : {}),
          ...(typeof body.accent === 'string' ? { accent: body.accent.trim() } : {}),
        };
        stored.speakers.push(speaker);
        const validation = validateScriptStructure(stored as unknown as Record<string, any>);
        if (validation) {
          stored.speakers.pop();
          throw new Error(validation);
        }
        created = speaker;
      });
      if (!created) return res.status(409).json({ error: 'AudioDeck speaker could not be created.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({ speaker: created, projectUpdatedAt: project.updatedAt });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AudioDeck speaker could not be created.';
      const status = message === 'AudioDeck project was not found.' ? 404
        : /at most 500 speakers/.test(message) ? 409 : 400;
      return res.status(status).json({ error: message });
    }
  });


  app.get('/api/unified-audio-deck/projects/:id/outline', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project outlines are available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const parseBoundedInteger = (value: unknown, fallback: number, maximum: number): number | null => {
      if (value === undefined) return fallback;
      if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) return null;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : null;
    };
    const rowOffset = parseBoundedInteger(req.query.rowOffset, 0, 20_000);
    const rowLimit = parseBoundedInteger(req.query.rowLimit, 250, 500);
    if (rowOffset === null || rowLimit === null || rowLimit < 1) {
      return res.status(400).json({ error: 'Outline rowOffset must be 0–20,000 and rowLimit must be 1–500.' });
    }
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      if (!Array.isArray(project.scenes) || project.scenes.length > 1_000 ||
          !Array.isArray(project.scriptRows) || project.scriptRows.length > 20_000 ||
          !Array.isArray(project.speakers) || project.speakers.length > 500) {
        return res.status(409).json({ error: 'AudioDeck project outline exceeds its supported collection bounds.' });
      }
      const sceneIds = new Set<string>();
      const scenes = project.scenes.map(scene => {
        if (!scene || !isProjectId(scene.id) || sceneIds.has(scene.id) ||
            typeof scene.title !== 'string' || !scene.title.trim() || scene.title.length > 160 ||
            !Number.isSafeInteger(scene.order) || scene.order < 0) throw new Error('AudioDeck scene metadata is invalid.');
        sceneIds.add(scene.id);
        return { id: scene.id, title: scene.title, order: scene.order };
      });
      const speakerIds = new Set<string>();
      const speakers = project.speakers.map(speaker => {
        if (!speaker || !isProjectId(speaker.id) || speakerIds.has(speaker.id) ||
            typeof speaker.name !== 'string' || !speaker.name.trim() || speaker.name.length > 120 ||
            (speaker.language !== undefined && (typeof speaker.language !== 'string' || speaker.language.length > 80)) ||
            (speaker.accent !== undefined && (typeof speaker.accent !== 'string' || speaker.accent.length > 160))) {
          throw new Error('AudioDeck speaker metadata is invalid.');
        }
        speakerIds.add(speaker.id);
        return {
          id: speaker.id, name: speaker.name,
          ...(speaker.language !== undefined ? { language: speaker.language } : {}),
          ...(speaker.accent !== undefined ? { accent: speaker.accent } : {}),
        };
      });
      const rowIds = new Set<string>();
      for (const row of project.scriptRows) {
        if (!row || !isProjectId(row.id) || rowIds.has(row.id) || !sceneIds.has(row.sceneId) ||
            (row.speakerId !== undefined && !speakerIds.has(row.speakerId)) ||
            !Number.isSafeInteger(row.order) || row.order < 0 || !['draft', 'ready'].includes(row.status)) {
          throw new Error('AudioDeck script-row outline metadata is invalid.');
        }
        rowIds.add(row.id);
      }
      const rows = project.scriptRows.slice(rowOffset, rowOffset + rowLimit).map(row => ({
        id: row.id, sceneId: row.sceneId, order: row.order,
        ...(row.speakerId ? { speakerId: row.speakerId } : {}),
        status: row.status,
      }));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        outline: {
          id: project.id, name: project.name, productionType: project.productionType, updatedAt: project.updatedAt,
          counts: { scenes: scenes.length, scriptRows: project.scriptRows.length, speakers: speakers.length },
          scenes, scriptRows: rows, speakers,
          scriptRowsPage: { offset: rowOffset, limit: rowLimit, total: project.scriptRows.length, hasMore: rowOffset + rows.length < project.scriptRows.length },
        },
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message.slice(0, 300) : 'AudioDeck project outline is invalid.' });
    }
  });


  app.post('/api/unified-audio-deck/projects/:id/script-rows/:rowId/ready', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck script-row review is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id) || !isProjectId(req.params.rowId)) return res.status(400).json({ error: 'Valid AudioDeck project and script-row IDs are required.' });
    if (req.body !== undefined && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length > 0)) {
      return res.status(400).json({ error: 'Script-row readiness does not accept request fields.' });
    }
    try {
      let result: { id: string; sceneId: string; order: number; status: 'ready' } | undefined;
      const root = await ensureProjectsRoot();
      const project = await withProjectLock(id, async () => {
        const stored = await readProject(root, id);
        if (!stored) throw new Error('AudioDeck project was not found.');
        const row = stored.scriptRows.find(item => item.id === req.params.rowId);
        if (!row) throw new Error('AudioDeck script row was not found.');
        if (typeof row.text !== 'string' || !row.text.trim()) throw new Error('Add spoken text before marking this script row Ready.');
        if (!stored.scenes.some(scene => scene.id === row.sceneId)) throw new Error('The script row references a missing AudioDeck scene.');
        if (row.speakerId && !stored.speakers.some(speaker => speaker.id === row.speakerId)) throw new Error('The script row references a missing AudioDeck speaker.');
        if (row.status !== 'ready') {
          row.status = 'ready';
          const validation = validateScriptStructure(stored as unknown as Record<string, any>);
          if (validation) throw new Error(validation);
          stored.updatedAt = new Date().toISOString();
          await writeProjectUnsafe(root, stored);
        }
        result = { id: row.id, sceneId: row.sceneId, order: row.order, status: 'ready' };
        return stored;
      });
      if (!result) return res.status(409).json({ error: 'AudioDeck script row could not be marked Ready.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ scriptRow: result, projectUpdatedAt: project.updatedAt });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AudioDeck script row could not be marked Ready.';
      const status = message === 'AudioDeck project was not found.' || /script row was not found|missing AudioDeck scene|missing AudioDeck speaker/.test(message) ? 404
        : /Add spoken text|Script row|speaker that no longer exists/i.test(message) ? 409 : 400;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/unified-audio-deck/projects/:id/script-rows/:rowId/generate', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck generation is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const row = project.scriptRows.find(item => item.id === req.params.rowId);
      if (!row) return res.status(404).json({ error: 'Script row was not found.' });
      if (row.status !== 'ready') return res.status(409).json({ error: 'Mark this script row Ready before generating a take.' });
      if (!row.text.trim()) return res.status(400).json({ error: 'Add spoken text before generating a take.' });
      const adapter = getAudioDeckSpeechAdapter('kokoro-onnx-cpu');
      const descriptor = await adapter.inspect();
      if (descriptor.status !== 'ready') return res.status(503).json({ error: descriptor.error || 'Kokoro is not ready. Check Engines & Resources.' });
      const speaker = project.speakers.find(item => item.id === row.speakerId); const voiceId = speaker?.voiceProfileId || process.env.KOKORO_VOICE || 'bf_emma'; if (descriptor.voices.length && !descriptor.voices.includes(voiceId)) return res.status(400).json({ error: 'The selected voice ID "' + voiceId + '" is not installed or available. Refresh Engines & Resources and choose one of the detected voice IDs.' }); const job = { id: crypto.randomUUID(), takeId: crypto.randomUUID(), sceneId: row.sceneId, scriptRowId: row.id, speakerId: row.speakerId, engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified' as const, engineLicenseWarning: 'Exact model and voice-pack rights have not been audited; do not assume commercial-use or redistribution permission.', generationInput: { text: row.text, voiceId, language: row.language || speaker?.language || process.env.KOKORO_LANG || 'en-gb', pauseAfterMs: row.pauseAfterMs ?? 0, pronunciationOverrides: row.pronunciationOverrides, speakerName: speaker?.name }, state: 'queued' as const, createdAt: new Date().toISOString(), totalChunks: 0, completedChunks: 0, events: [{ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info' as const, stage: 'queued', message: 'Take queued for the local CPU voice engine.' }] };
      await mutateStoredProject(id, stored => { stored.generationJobs.push(job); });
      enqueueSpeechJob(id, job.id);
      return res.status(202).json({ job });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck could not queue speech generation.' }); }
  });


  app.post('/api/unified-audio-deck/projects/:id/jobs/:jobId/retry', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job control is available only on this PC.' });
    try {
      const project = await mutateStoredProject(req.params.id, stored => {
        const job = stored.generationJobs.find(item => item.id === req.params.jobId);
        if (!job) throw new Error('AudioDeck generation job was not found.');
        if (job.state !== 'failed') throw new Error('Only a failed take can be resumed.');
        job.state = 'queued'; job.error = undefined; job.finishedAt = undefined; job.takeId = crypto.randomUUID();
        job.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'info', stage: 'retry', message: 'Retry queued. Existing completed chunk checkpoints will be reused.' });
      });
      const job = project.generationJobs.find(item => item.id === req.params.jobId);
      if (!job) return res.status(404).json({ error: 'AudioDeck generation job was not found.' });
      enqueueSpeechJob(req.params.id, job.id);
      return res.status(202).json({ job });
    } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck retry could not be queued.' }); }
  });

  app.get('/api/unified-audio-deck/projects/:id/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot(); const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const job = project.generationJobs.find(item => item.id === req.params.jobId);
      if (!job) return res.status(404).json({ error: 'AudioDeck generation job was not found.' });
      res.setHeader('Cache-Control', 'no-store'); return res.json({ job });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck job could not be read.' }); }
  });


  app.post('/api/unified-audio-deck/projects/:id/jobs/:jobId/cancel', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job cancellation is available only on this PC.' });
    const id = req.params.id;
    const jobId = req.params.jobId;
    if (!isProjectId(id) || !isProjectId(jobId)) return res.status(400).json({ error: 'Valid AudioDeck project and job IDs are required.' });
    if (req.body !== undefined && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) || Object.keys(req.body).length > 0)) {
      return res.status(400).json({ error: 'AudioDeck job cancellation does not accept request fields.' });
    }
    const controllerKey = speechJobControllerKey(id, jobId);
    try {
      const root = await ensureProjectsRoot();
      const project = await withProjectLock(id, async () => {
        if (speechJobFinalizing.has(controllerKey)) throw new Error('AudioDeck speech generation is finalizing; wait for its completion instead of cancelling.');
        speechJobAbortControllers.get(controllerKey)?.abort();
        const stored = await readProject(root, id);
        if (!stored) throw new Error('AudioDeck project was not found.');
        const job = stored.generationJobs.find(item => item.id === jobId);
        if (!job) throw new Error('AudioDeck generation job was not found.');
        if (['queued', 'preparing', 'running'].includes(job.state)) {
          const timestamp = new Date().toISOString();
          job.state = 'cancelled';
          job.finishedAt = timestamp;
          delete job.error;
          job.events.push({ id: crypto.randomUUID(), timestamp, severity: 'warning', stage: 'cancelled', message: 'Generation cancelled by the user; completed chunk checkpoints were retained locally.' });
          stored.updatedAt = timestamp;
          await writeProjectUnsafe(root, stored);
        }
        return stored;
      });
      const job = project.generationJobs.find(item => item.id === jobId)!;
      const totalChunks = job.totalChunks ?? 0;
      const completedChunks = job.completedChunks ?? 0;
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        jobStatus: {
          id: job.id, state: job.state, createdAt: job.createdAt,
          ...(job.startedAt ? { startedAt: job.startedAt } : {}),
          ...(job.finishedAt ? { finishedAt: job.finishedAt } : {}),
          totalChunks, completedChunks,
        },
        projectUpdatedAt: project.updatedAt,
        cancelled: job.state === 'cancelled',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AudioDeck generation job could not be cancelled.';
      const status = /project was not found|generation job was not found/.test(message) ? 404 : 409;
      return res.status(status).json({ error: message });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id/jobs/:jobId/summary', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck job status is available only on this PC.' });
    if (!isProjectId(req.params.id) || !isProjectId(req.params.jobId)) return res.status(400).json({ error: 'Invalid AudioDeck project or job ID.' });
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const job = project.generationJobs.find(item => item.id === req.params.jobId);
      if (!job) return res.status(404).json({ error: 'AudioDeck generation job was not found.' });
      const states = new Set(['queued', 'preparing', 'running', 'completed', 'failed', 'cancelled']);
      const totalChunks = job.totalChunks ?? 0;
      const completedChunks = job.completedChunks ?? 0;
      const validTimestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
      if (!states.has(job.state) || !validTimestamp(job.createdAt) ||
          (job.startedAt !== undefined && !validTimestamp(job.startedAt)) ||
          (job.finishedAt !== undefined && !validTimestamp(job.finishedAt)) ||
          !Number.isSafeInteger(totalChunks) || totalChunks < 0 || totalChunks > 20_000 ||
          !Number.isSafeInteger(completedChunks) || completedChunks < 0 || completedChunks > totalChunks) {
        return res.status(409).json({ error: 'AudioDeck generation job contains invalid status metadata.' });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        jobStatus: {
          id: job.id,
          state: job.state,
          createdAt: job.createdAt,
          ...(job.startedAt ? { startedAt: job.startedAt } : {}),
          ...(job.finishedAt ? { finishedAt: job.finishedAt } : {}),
          totalChunks,
          completedChunks,
        },
      });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck job status could not be read.' });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id/summary', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project summaries are available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const collections = [
        ['scenes', project.scenes],
        ['script rows', project.scriptRows],
        ['speakers', project.speakers],
        ['generation jobs', project.generationJobs],
        ['asset references', project.assets],
      ] as const;
      for (const [label, value] of collections) {
        if (!Array.isArray(value) || value.length > 20_000) return res.status(409).json({ error: 'AudioDeck project contains invalid or oversized ' + label + ' metadata.' });
      }
      const tracks = project.timeline?.tracks;
      if (!Array.isArray(tracks) || tracks.length > 20_000) return res.status(409).json({ error: 'AudioDeck project contains invalid or oversized timeline metadata.' });
      let timelineClips = 0;
      for (const track of tracks) {
        if (!track || !Array.isArray(track.clips) || track.clips.length > 20_000) return res.status(409).json({ error: 'AudioDeck project contains invalid timeline track metadata.' });
        timelineClips += track.clips.length;
        if (timelineClips > 20_000) return res.status(409).json({ error: 'AudioDeck project contains too many timeline clips.' });
      }
      const generationJobStates = { queued: 0, preparing: 0, running: 0, completed: 0, failed: 0, cancelled: 0 };
      for (const job of project.generationJobs) {
        if (!job || !Object.hasOwn(generationJobStates, job.state)) return res.status(409).json({ error: 'AudioDeck project contains an unknown generation-job state.' });
        generationJobStates[job.state as keyof typeof generationJobStates] += 1;
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        summary: {
          id: project.id,
          schemaVersion: project.schemaVersion,
          name: project.name,
          productionType: project.productionType,
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          counts: {
            scenes: project.scenes.length,
            scriptRows: project.scriptRows.length,
            speakers: project.speakers.length,
            generationJobs: project.generationJobs.length,
            assets: project.assets.length,
            timelineTracks: tracks.length,
            timelineClips,
          },
          generationJobStates,
        },
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck project summary could not be read.' });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project access is available only on this PC.' });
    try {
      const root = await ensureProjectsRoot();
      const project = await readProject(root, req.params.id);
      if (!project) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ project });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be read.' });
    }
  });

  app.get('/api/unified-audio-deck/projects/:id/recovery', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck recovery is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    try {
      const root = await ensureProjectsRoot(); const current = await readProject(root, req.params.id);
      if (!current) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      res.setHeader('Cache-Control', 'no-store');
      const backupPath = projectPath(root, req.params.id) + '.bak';
      try {
        const stat = await fs.promises.lstat(backupPath);
        if (!stat.isFile()) return res.json({ backupAvailable: true, backupUpdatedAt: stat.mtime.toISOString(), restoreAllowed: false, restoreBlockedReason: 'The backup is not a regular file.' });
        const realBackupPath = await fs.promises.realpath(backupPath);
        if (realBackupPath !== backupPath) return res.json({ backupAvailable: true, backupUpdatedAt: stat.mtime.toISOString(), restoreAllowed: false, restoreBlockedReason: 'The backup does not resolve to its managed storage file.' });
        if (stat.size > 8 * 1024 * 1024) return res.json({ backupAvailable: true, backupUpdatedAt: stat.mtime.toISOString(), restoreAllowed: false, restoreBlockedReason: 'The backup exceeds the 8 MiB recovery inspection limit.' });
        const backup = JSON.parse(await fs.promises.readFile(realBackupPath, 'utf8')) as UnifiedAudioDeckProject;
        const safeCollections = Array.isArray(backup.scenes) && backup.scenes.length <= 20_000
          && Array.isArray(backup.scriptRows) && backup.scriptRows.length <= 20_000;
        const safeMetadata = typeof backup.name === 'string' && backup.name.trim().length > 0 && backup.name.length <= 120
          && typeof backup.updatedAt === 'string' && Number.isFinite(Date.parse(backup.updatedAt));
        const structurallyValid = backup.id === current.id && backup.schemaVersion === PROJECT_SCHEMA_VERSION && safeCollections && safeMetadata;
        const valid = structurallyValid && !validateScriptStructure(backup as unknown as Record<string, any>)
          && !validateTimelineStructure(backup as unknown as Record<string, any>)
          && !(await validateProjectAssetReferences(backup as unknown as Record<string, any>));
        return res.json({
          backupAvailable: true,
          backupUpdatedAt: stat.mtime.toISOString(),
          ...(safeCollections && safeMetadata ? { backupProject: { name: backup.name, updatedAt: backup.updatedAt, scenes: backup.scenes.length, scriptRows: backup.scriptRows.length } } : {}),
          restoreAllowed: valid,
          restoreBlockedReason: valid ? null : 'The backup schema, metadata or one or more references failed validation.',
        });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.json({ backupAvailable: false, restoreAllowed: false });
        return res.json({ backupAvailable: true, restoreAllowed: false, restoreBlockedReason: 'The backup could not be safely inspected.' });
      }
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck recovery status could not be read.' }); }
  });

  app.post('/api/unified-audio-deck/projects/:id/recovery/restore', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck recovery is available only on this PC.' });
    if (!isProjectId(req.params.id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'Confirm restoration before replacing the current project with its backup.' });
    try {
      const root = await ensureProjectsRoot(); const current = await readProject(root, req.params.id);
      if (!current) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const backupPath = projectPath(root, req.params.id) + '.bak';
      const backup = JSON.parse(await fs.promises.readFile(backupPath, 'utf8')) as UnifiedAudioDeckProject;
      if (backup.id !== current.id || backup.schemaVersion !== PROJECT_SCHEMA_VERSION) return res.status(409).json({ error: 'The backup project is invalid or uses an unsupported schema.' });
      const scriptError = validateScriptStructure(backup as unknown as Record<string, any>);
      const timelineError = validateTimelineStructure(backup as unknown as Record<string, any>);
      const referenceError = await validateProjectAssetReferences(backup as unknown as Record<string, any>);
      if (scriptError || timelineError || referenceError) return res.status(409).json({ error: scriptError || timelineError || referenceError || 'Backup validation failed.' });
      const pendingJobs = backup.generationJobs.filter(job => job.state === 'queued' || job.state === 'running' || job.state === 'preparing').map(job => job.id);
      await writeProject(root, backup);
      for (const jobId of pendingJobs) enqueueSpeechJob(backup.id, jobId);
      return res.json({ project: backup, message: 'Backup restored. The project that was current immediately before restoration was retained as the new backup; unfinished takes were re-queued.' });
    } catch (error) { return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck backup could not be restored.' }); }
  });

  app.put('/api/unified-audio-deck/projects/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'AudioDeck project editing is available only on this PC.' });
    const id = req.params.id;
    if (!isProjectId(id)) return res.status(400).json({ error: 'Invalid AudioDeck project ID.' });
    const incoming = req.body?.project;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) || incoming.id !== id) {
      return res.status(400).json({ error: 'Send the complete project document with its matching project ID.' });
    }
    if (incoming.schemaVersion !== PROJECT_SCHEMA_VERSION) {
      return res.status(409).json({ error: 'This AudioDeck project schema is not supported by the current application; no changes were saved.' });
    }
    if (!PRODUCTION_TYPES.has(incoming.productionType)
      || !incoming.settings || typeof incoming.settings !== 'object' || Array.isArray(incoming.settings)
      || !Array.isArray(incoming.assets) || !Array.isArray(incoming.scenes) || (incoming.scriptRows !== undefined && !Array.isArray(incoming.scriptRows)) || !Array.isArray(incoming.speakers)
      || (incoming.generationJobs !== undefined && !Array.isArray(incoming.generationJobs))
      || !incoming.timeline || typeof incoming.timeline !== 'object' || !Array.isArray(incoming.timeline.tracks)) {
      return res.status(400).json({ error: 'AudioDeck project data is incomplete or has an invalid structure; no changes were saved.' });
    }
    try {
      const root = await ensureProjectsRoot();
      const existing = await readProject(root, id);
      if (!existing) return res.status(404).json({ error: 'AudioDeck project was not found.' });
      const name = typeof incoming.name === 'string' ? incoming.name.trim().slice(0, 120) : '';
      if (!name) return res.status(400).json({ error: 'Project name cannot be empty.' });
      const project = {
        ...incoming,
        id,
        schemaVersion: PROJECT_SCHEMA_VERSION,
        name,
        createdAt: existing.createdAt,
        scriptRows: Array.isArray(incoming.scriptRows) ? incoming.scriptRows : (existing.scriptRows ?? []),
        generationJobs: existing.generationJobs,
        updatedAt: new Date().toISOString(),
      } as UnifiedAudioDeckProject;
      const timelineError = validateTimelineStructure(project as unknown as Record<string, any>);
      if (timelineError) return res.status(400).json({ error: timelineError });
      const scriptError = validateScriptStructure(project as unknown as Record<string, any>);
      if (scriptError) return res.status(400).json({ error: scriptError });
      const referenceError = await validateProjectAssetReferences(project as unknown as Record<string, any>);
      if (referenceError) return res.status(409).json({ error: referenceError });
      await writeProject(root, project, true);
      return res.json({ project });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'AudioDeck project could not be saved.' });
    }
  });
  // Recover queued/running work after an application restart. Chunk files are local checkpoints.
  void (async () => {
    try {
      const root = await ensureProjectsRoot();
      const entries = await fs.promises.readdir(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        const project = await readProject(root, entry.name.slice(0, -5));
        if (!project) continue;
        for (const job of project.generationJobs) {
          if (job.state === 'queued' || job.state === 'running' || job.state === 'preparing') {
            await mutateStoredProject(project.id, stored => {
              const current = stored.generationJobs.find(item => item.id === job.id);
              if (current) {
                current.state = 'queued';
                current.events.push({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), severity: 'warning', stage: 'recovery', message: 'Recovered an unfinished take after application restart; saved chunks will be reused.' });
              }
            });
            enqueueSpeechJob(project.id, job.id);
          }
        }
      }
    } catch { /* project storage remains available for manual recovery; startup must not be blocked */ }
  })();

}

````


## `server/services/audiodeck-engine-adapters.ts`

````text
import type { VoiceEngineDescriptor } from '../../src/types/unifiedAudioDeck.ts';

export interface AudioDeckSpeechRequest { text: string; voice: string; language: string; speed?: number; }
export interface AudioDeckSpeechAdapter {
  id: string;
  inspect(): Promise<VoiceEngineDescriptor>;
  synthesize(request: AudioDeckSpeechRequest, options?: { signal?: AbortSignal }): Promise<Buffer>;
}

const LICENSE_WARNING = 'Unverified: the exact Kokoro model weights and voice-pack files have not been audited. Do not assume commercial-use or redistribution permission.';
function localBaseUrl(): string {
  const configured = (process.env.AUDIODECK_KOKORO_SIDECAR_URL || 'http://127.0.0.1:8081').trim();
  let url: URL;
  try { url = new URL(configured); } catch { throw new Error('AudioDeck Kokoro sidecar URL is invalid.'); }
  if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw new Error('AudioDeck speech adapters are restricted to loopback HTTP.');
  return url.origin;
}

class KokoroCpuAdapter implements AudioDeckSpeechAdapter {
  id = 'kokoro-onnx-cpu';
  async inspect(): Promise<VoiceEngineDescriptor> {
    const checkedAt = new Date().toISOString();
    const base: VoiceEngineDescriptor = { id:this.id,name:'Kokoro ONNX (CPU)',version:null,device:'cpu',resourceClass:'cpu',supports:['tts','voice-selection','language-selection','pronunciation-overrides'],languages:[],voices:[],licenseStatus:'unverified',licenseWarning:LICENSE_WARNING,checkedAt,status:'offline' };
    try {
      const response = await fetch(localBaseUrl()+'/health',{cache:'no-store',signal:AbortSignal.timeout(2500)});
      if(!response.ok)return {...base,status:'error',error:'The local voice sidecar returned HTTP '+response.status+'.'};
      const health=await response.json() as {ttsReady?:boolean;kokoroInstalled?:boolean;modelExists?:boolean;voicesExists?:boolean;availableVoices?:unknown[];lang?:string;error?:string};
      const voices=Array.isArray(health.availableVoices)?health.availableVoices.filter((voice):voice is string=>typeof voice==='string'):[];
      const languageMap:Record<string,string>={bf:'en-gb',bm:'en-gb',af:'en-us',am:'en-us',ef:'es',em:'es',ff:'fr-fr',hf:'hi',hm:'hi',if:'it',im:'it',jf:'ja',jm:'ja',pf:'pt-br',pm:'pt-br',zf:'cmn',zm:'cmn'};
      const languages=[...new Set(voices.map(voice=>languageMap[voice.slice(0,2)]).filter((value):value is string=>Boolean(value)))];
      if(health.ttsReady)return {...base,status:'ready',voices,languages:languages.length?languages:(typeof health.lang==='string'?[health.lang]:[])};
      if(health.kokoroInstalled===false)return {...base,status:'missing-dependencies',error:health.error||'Kokoro ONNX or NumPy is not installed in the configured Python environment.'};
      if(health.modelExists===false||health.voicesExists===false)return {...base,status:'missing-model',error:health.error||'The Kokoro model or voice pack is missing.'};
      return {...base,status:'error',voices,languages,error:health.error||'Kokoro reports that speech generation is not ready.'};
    }catch(error){return {...base,status:'offline',error:error instanceof Error?error.message:'The local voice sidecar is unavailable.'};}
  }
  async synthesize(request:AudioDeckSpeechRequest, options?: { signal?: AbortSignal }):Promise<Buffer>{
    const signal=options?.signal ? AbortSignal.any([options.signal,AbortSignal.timeout(180000)]) : AbortSignal.timeout(180000);
    const response=await fetch(localBaseUrl()+'/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:request.text,voice:request.voice,lang:request.language,speed:request.speed??1.0}),signal});
    if(!response.ok)throw new Error('Kokoro returned HTTP '+response.status+': '+(await response.text()).slice(0,400));
    return Buffer.from(await response.arrayBuffer());
  }
}

const adapters:Record<string,AudioDeckSpeechAdapter>={'kokoro-onnx-cpu':new KokoroCpuAdapter()};
export function getAudioDeckSpeechAdapter(engineId:string):AudioDeckSpeechAdapter{
  const adapter=adapters[engineId];
  if(!adapter)throw new Error('AudioDeck speech engine adapter is not installed: '+engineId);
  return adapter;
}
export async function inspectAudioDeckSpeechAdapters():Promise<VoiceEngineDescriptor[]>{
  return Promise.all(Object.values(adapters).map(adapter=>adapter.inspect()));
}

````


## `server/services/jinky-audio-deck-generate-script-row-adapter.ts`

````text
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckGenerateScriptRowInputs { projectId: string; rowId: string; }
const INPUT_KEYS = new Set(['projectId', 'rowId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RESPONSE_CHARS = 32 * 1024;
const JOB_STATES = new Set(['queued', 'preparing', 'running']);
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
export function validateAudioDeckGenerateScriptRowInputs(value: unknown): AudioDeckGenerateScriptRowInputs {
  if (!isPlainRecord(value) || Object.keys(value).length !== INPUT_KEYS.size ||
      Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck generation inputs must contain only projectId and rowId.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId) ||
      typeof value.rowId !== 'string' || !UUID.test(value.rowId)) throw new Error('Valid AudioDeck project and script-row IDs are required.');
  return { projectId: value.projectId, rowId: value.rowId };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}
/** Queue one Ready row for local Kokoro synthesis after a fresh one-use user approval. */
export function createJinkyAudioDeckGenerateScriptRowExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckGenerateScriptRowInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck speech generation was cancelled before dispatch.');
    context.onProgress('Checking the local AudioDeck generation endpoint. AudioDeck will verify Ready state, installed voice and Kokoro engine readiness before queueing.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/script-rows/${encodeURIComponent(inputs.rowId)}/generate`, {
      method: 'POST', headers: { Accept: 'application/json' }, signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a generation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid speech-generation response.'); }
    if (!response.ok || !isPlainRecord(payload) || !isPlainRecord(payload.job)) {
      throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    }
    const job = payload.job;
    if (typeof job.id !== 'string' || !UUID.test(job.id) ||
        typeof job.state !== 'string' || !JOB_STATES.has(job.state) ||
        job.engineId !== 'kokoro-onnx-cpu' || job.engineLicenseStatus !== 'unverified' ||
        typeof job.engineLicenseWarning !== 'string' || !job.engineLicenseWarning.trim() || job.engineLicenseWarning.length > 500 ||
        typeof job.createdAt !== 'string' || !Number.isFinite(Date.parse(job.createdAt))) {
      throw new Error('AudioDeck returned generation metadata that did not match the approved request or expected local engine.');
    }
    context.onProgress('AudioDeck accepted the local Kokoro job. Only safe job metadata and the Unverified licensing warning are returned; script text, voice IDs, events and asset paths remain local.');
    return {
      job: {
        id: job.id, state: job.state, engineId: job.engineId,
        engineLicenseStatus: 'unverified', engineLicenseWarning: job.engineLicenseWarning,
        createdAt: job.createdAt,
      },
      message: 'Speech generation was queued in local AudioDeck after user approval. AudioDeck checked Ready state, voice availability and Kokoro readiness. Exact model/voice rights remain Unverified; do not assume commercial-use or redistribution permission. Poll the read-only job-status operation for progress. Script text, voice IDs, events and asset paths were not returned.',
    };
  };
}
export function registerJinkyAudioDeckGenerateScriptRowExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck', 'generate-script-row', createJinkyAudioDeckGenerateScriptRowExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

````


## `server/services/jinky-audio-deck-cancel-generation-adapter.ts`

````text
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

export interface AudioDeckCancelGenerationInputs { projectId: string; jobId: string; }
const INPUT_KEYS = new Set(['projectId', 'jobId']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATES = new Set(['queued', 'preparing', 'running', 'completed', 'failed', 'cancelled']);
const MAX_RESPONSE_CHARS = 16 * 1024;
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}
function validTimestamp(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)); }
export function validateAudioDeckCancelGenerationInputs(value: unknown): AudioDeckCancelGenerationInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) throw new Error('AudioDeck cancel-generation inputs contain unsupported fields.');
  if (typeof value.projectId !== 'string' || !UUID.test(value.projectId)) throw new Error('A valid AudioDeck project ID is required.');
  if (typeof value.jobId !== 'string' || !UUID.test(value.jobId)) throw new Error('A valid AudioDeck generation-job ID is required.');
  return { projectId: value.projectId, jobId: value.jobId };
}
function validateLoopbackBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) throw new Error('AudioDeck task adapter must use a local loopback HTTP origin.');
  return url.origin;
}
/** Cancel one queued/running local speech job; terminal jobs are returned unchanged. */
export function createJinkyAudioDeckCancelGenerationExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): JinkyTaskNodeExecutor {
  const origin = validateLoopbackBaseUrl(baseUrl);
  return async (node, context) => {
    const inputs = validateAudioDeckCancelGenerationInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('AudioDeck job cancellation was cancelled before dispatch.');
    context.onProgress('Requesting cancellation of the selected AudioDeck generation job; finalizing jobs cannot be interrupted.');
    const signal = context.signal ? AbortSignal.any([context.signal, AbortSignal.timeout(10_000)]) : AbortSignal.timeout(10_000);
    const response = await fetchImpl(`${origin}/api/unified-audio-deck/projects/${encodeURIComponent(inputs.projectId)}/jobs/${encodeURIComponent(inputs.jobId)}/cancel`, {
      method: 'POST', headers: { Accept: 'application/json' }, signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error('AudioDeck returned a cancellation response larger than the task response limit.');
    let payload: unknown;
    try { payload = JSON.parse(raw); } catch { throw new Error('AudioDeck returned an invalid job-cancellation response.'); }
    if (!response.ok || !isPlainRecord(payload)) throw new Error(isPlainRecord(payload) && typeof payload.error === 'string' ? payload.error.slice(0, 400) : `AudioDeck returned HTTP ${response.status}.`);
    if (Object.keys(payload).some(key => !['jobStatus', 'projectUpdatedAt', 'cancelled'].includes(key)) || !isPlainRecord(payload.jobStatus)) throw new Error('AudioDeck returned unsupported job-cancellation metadata.');
    const status = payload.jobStatus;
    if (Object.keys(status).some(key => !['id', 'state', 'createdAt', 'startedAt', 'finishedAt', 'totalChunks', 'completedChunks'].includes(key)) ||
        status.id !== inputs.jobId || typeof status.state !== 'string' || !STATES.has(status.state) ||
        !validTimestamp(status.createdAt) || (status.startedAt !== undefined && !validTimestamp(status.startedAt)) ||
        (status.finishedAt !== undefined && !validTimestamp(status.finishedAt)) ||
        !Number.isSafeInteger(status.totalChunks) || (status.totalChunks as number) < 0 || (status.totalChunks as number) > 20_000 ||
        !Number.isSafeInteger(status.completedChunks) || (status.completedChunks as number) < 0 ||
        (status.completedChunks as number) > (status.totalChunks as number) ||
        typeof payload.projectUpdatedAt !== 'string' || !validTimestamp(payload.projectUpdatedAt) ||
        typeof payload.cancelled !== 'boolean' || payload.cancelled !== (status.state === 'cancelled')) {
      throw new Error('AudioDeck returned cancellation metadata that did not match the approved request.');
    }
    context.onProgress(payload.cancelled ? 'The AudioDeck generation job was cancelled; completed local chunk checkpoints were retained.' : `The AudioDeck job is already terminal (${status.state}); no further change was made.`);
    return {
      jobStatus: {
        id: status.id, state: status.state, createdAt: status.createdAt,
        ...(status.startedAt ? { startedAt: status.startedAt } : {}),
        ...(status.finishedAt ? { finishedAt: status.finishedAt } : {}),
        totalChunks: status.totalChunks, completedChunks: status.completedChunks,
      },
      projectUpdatedAt: payload.projectUpdatedAt,
      cancelled: payload.cancelled,
      message: payload.cancelled ? 'AudioDeck generation was cancelled. Completed chunk checkpoints remain local; no further synthesis will be started.' : 'The AudioDeck job was already terminal and was not changed.',
    };
  };
}
export function registerJinkyAudioDeckCancelGenerationExecutor(portValue: unknown = process.env.PORT, fetchImpl: typeof fetch = fetch): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor('audio-deck-control', 'cancel-generation', createJinkyAudioDeckCancelGenerationExecutor(`http://127.0.0.1:${port}`, fetchImpl));
}

````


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
import { registerJinkyAudioDeckCancelGenerationExecutor } from './jinky-audio-deck-cancel-generation-adapter.ts';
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
let audioDeckCancelGenerationExecutorUnregister: (() => void) | null = null;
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
  if (!audioDeckCancelGenerationExecutorUnregister) audioDeckCancelGenerationExecutorUnregister = registerJinkyAudioDeckCancelGenerationExecutor();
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
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio', 'create-project', 'add-scene', 'add-script-row', 'add-speaker', 'mark-script-row-ready', 'generate-script-row'], ['wav', 'audio', 'project', 'scene', 'script-row', 'speaker', 'job-status'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked for generation; scene, draft script-row, metadata-only speaker creation and script-row readiness are separately approved operations.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('audio-deck-control', 'AudioDeck generation job control', ['cancel-generation'], ['job-status'], ['audio'], 'low', 'available', 'user-review', 'local-service', [], 'Cancels queued or running local AudioDeck speech jobs without requiring the synthesis engine; finalizing jobs return a safe conflict and terminal jobs are unchanged.', { estimatedRamMb: 128, canRunSequentially: true }),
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
    [/\b(audio ?deck|unified audio deck)\b.*\b(cancel|stop)\b.*\b(job|generation|speech)\b|\b(cancel|stop)\b.*\b(audio ?deck|unified audio deck)\b.*\b(job|generation|speech)\b/i, 'cancel-generation'],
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
    howToUseIt: "Create a project in AudioDeck, or ask Jinky to prepare a new empty project with a name and production type; review and explicitly approve the one-use task before creation. Then ask Jinky to add a scene or create a draft script row in a selected scene (each requires a one-use approval); organise remaining script rows and ask Jinky to inspect the project outline when it needs exact scene, script-row or speaker IDs (read-only; spoken text and voice IDs are excluded); after reviewing the script text in AudioDeck, ask Jinky to mark the selected row Ready (one-use approval required; this does not start synthesis); once a row is Ready, ask Jinky to generate a local Kokoro speech take (separate one-use approval; job progress is reported without returning script text or voice IDs; model/voice rights remain Unverified); ask Jinky to cancel a queued or running generation job (one-use approval required; finalizing jobs cannot be interrupted); ask Jinky to create a metadata-only speaker profile if needed (one-use approval required), then separately choose an installed voice or add rights-confirmed reference samples before any generation. Check Engines & Resources and the Unverified licence warning. Use Generate take on a Ready row; the local CPU queue checkpoints chunks and keeps each take separate. Insert audio from the shared registry or import a local file, arrange tracks and clips on Audio Timeline, preview the mix, then export WAV/MP3/FLAC when encoders are detected or create a portable ZIP bundle. Import a bundle or restore a validated backup when reopening or recovering work. Music Studio tracks can be sent directly to AudioDeck. Current Kokoro synthesis uses the selected installed voice ID, supported language and pronunciation substitutions; free-text accent and delivery notes do not alter the generated performance.",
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


## `tests/unified-audio-deck-api.test.ts`

````text
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer, type Server } from 'node:http';
import { registerUnifiedAudioDeckServices } from '../server/services/unified-audio-deck-services.ts';
import { registerCreativeAssetServices } from '../server/services/creative-asset-services.ts';
import { registerAudioDeckExportServices } from '../server/services/audiodeck-export-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let sidecarServer: Server | undefined;
let baseUrl = '';
let projectId = '';
const synthesizedTexts: string[] = [];

function makeTestWav(): Buffer {
  const channels = 1; const rate = 24000; const bits = 16; const data = Buffer.alloc(rate * channels * bits / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bits / 8, 28); header.writeUInt16LE(channels * bits / 8, 32);
  header.writeUInt16LE(bits, 34); header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-audiodeck-test-'));
  sidecarServer = createServer((request, response) => {
    if (request.url === '/health') { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ ttsReady: true, availableVoices: ['bf_emma'], lang: 'en-gb' })); return; }
    if (request.url === '/tts' && request.method === 'POST') { let body = ''; request.on('data', chunk => { body += String(chunk); }); request.on('end', () => { try { const payload = JSON.parse(body) as { text?: string }; synthesizedTexts.push(payload.text || ''); response.writeHead(200, { 'Content-Type': 'audio/wav' }); response.end(makeTestWav()); } catch { response.writeHead(400).end(); } }); return; }
    response.writeHead(404).end();
  });
  await new Promise<void>(resolve => sidecarServer!.listen(0, '127.0.0.1', resolve));
  const sidecarAddress = sidecarServer.address();
  if (!sidecarAddress || typeof sidecarAddress === 'string') throw new Error('Mock voice sidecar did not bind to a TCP port.');
  process.env.AUDIODECK_KOKORO_SIDECAR_URL = 'http://127.0.0.1:' + sidecarAddress.port;
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = path.join(root, 'projects');
  process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR = path.join(root, 'outputs');
  process.env.UNIFIED_AUDIO_DECK_WORK_DIR = path.join(root, 'work');
  process.env.UNIFIED_AUDIO_DECK_EXPORT_DIR = path.join(root, 'exports');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  const local = () => true;
  registerCreativeAssetServices(app, { isLocalRequest: local });
  registerUnifiedAudioDeckServices(app, { isLocalRequest: local });
  registerAudioDeckExportServices(app, { isLocalRequest: local });
  server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  if (sidecarServer) await new Promise<void>((resolve, reject) => sidecarServer!.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
  for (const key of ['UNIFIED_AUDIO_DECK_PROJECTS_DIR','UNIFIED_AUDIO_DECK_OUTPUT_DIR','UNIFIED_AUDIO_DECK_WORK_DIR','UNIFIED_AUDIO_DECK_EXPORT_DIR','PANELFORGE_CREATIVE_ASSETS_DIR','AUDIODECK_KOKORO_SIDECAR_URL']) delete process.env[key];
});

test('AudioDeck project validation and portable project bundle round-trip', async t => {
  const created = await json<{ project: { id: string; schemaVersion: number; [key: string]: any } }>(
    await fetch(baseUrl + '/api/unified-audio-deck/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'API test project', productionType: 'audiobook' }),
    }),
  );
  projectId = created.project.id;
  assert.equal(created.project.schemaVersion, 1);

  await t.test('adds one bounded scene through the locked local scene endpoint', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Opening scene', notes: 'Establish the setting.' }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { scene: { id: string; title: string; order: number; notes?: string }; projectUpdatedAt: string };
    assert.match(payload.scene.id, /^[0-9a-f-]{36}$/i);
    assert.equal(payload.scene.title, 'Opening scene');
    assert.equal(payload.scene.order, 0);
    assert.equal(payload.scene.notes, 'Establish the setting.');
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    const reopened = await json<{ project: { scenes: Array<{ id: string; title: string; order: number }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.scenes, [{ ...payload.scene }]);
  });

  await t.test('adds a bounded draft script row to an exact existing scene without returning script text', async () => {
    const scene = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Script row scene' }),
    });
    const scenePayload = await scene.json() as { scene: { id: string } };
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows';
    const text = 'First line.\nSecond line.';
    const response = await fetch(route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneId: scenePayload.scene.id, text }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { scriptRow: { id: string; sceneId: string; order: number; status: string }; projectUpdatedAt: string };
    assert.equal(payload.scriptRow.sceneId, scenePayload.scene.id);
    assert.equal(payload.scriptRow.order, 0);
    assert.equal(payload.scriptRow.status, 'draft');
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    assert.equal(JSON.stringify(payload).includes(text), false);
    const reopened = await json<{ project: { scriptRows: Array<{ id: string; sceneId: string; order: number; text: string; status: string }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.scriptRows.map(row => ({ id: row.id, sceneId: row.sceneId, order: row.order, text: row.text, status: row.status })),
      [{ id: payload.scriptRow.id, sceneId: scenePayload.scene.id, order: 0, text, status: 'draft' }]);
  });

  await t.test('rejects unknown scenes, speakers and extra script-row fields', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows';
    const missingScene = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '55555555-5555-4555-8555-555555555555', text: 'Line' }) });
    assert.equal(missingScene.status, 404);
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '22222222-2222-4222-8222-222222222222', text: 'Line', arbitrary: true }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '22222222-2222-4222-8222-222222222222', text: '  ' }) });
    assert.equal(blank.status, 400);
  });

  await t.test('creates a metadata-only speaker profile without voice samples or synthesis', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/speakers';
    const response = await fetch(route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '  Narrator  ', language: ' en-GB ', accent: ' Warm, measured delivery ' }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { speaker: { id: string; name: string; language?: string; accent?: string }; projectUpdatedAt: string };
    assert.match(payload.speaker.id, /^[0-9a-f-]{36}$/i);
    assert.equal(payload.speaker.name, 'Narrator');
    assert.equal(payload.speaker.language, 'en-GB');
    assert.equal(payload.speaker.accent, 'Warm, measured delivery');
    assert.equal('voiceProfileId' in payload.speaker, false);
    assert.equal('referenceAssets' in payload.speaker, false);
    assert.equal('referenceConsent' in payload.speaker, false);
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    const reopened = await json<{ project: { speakers: Array<{ id: string; name: string; language?: string; accent?: string; voiceProfileId?: string; referenceAssets?: unknown[] }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.speakers, [payload.speaker]);
  });

  await t.test('rejects unknown speaker fields and invalid metadata', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/speakers';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Narrator', voiceProfileId: 'voice-a' }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: ' ' }) });
    assert.equal(blank.status, 400);
    const longName = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'N'.repeat(121) }) });
    assert.equal(longName.status, 400);
    const blankAccent = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Narrator', accent: '  ' }) });
    assert.equal(blankAccent.status, 400);
  });

  await t.test('rejects unsupported scene fields, invalid titles and oversized notes', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next', project: {} }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '  ' }) });
    assert.equal(blank.status, 400);
    const longNotes = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next', notes: 'x'.repeat(1001) }) });
    assert.equal(longNotes.status, 400);
    const missing = await fetch(baseUrl + '/api/unified-audio-deck/projects/11111111-1111-4111-8111-111111111111/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next' }),
    });
    assert.equal(missing.status, 404);
  });

  const sceneId = crypto.randomUUID();
  const rowId = crypto.randomUUID();
  const speakerId = crypto.randomUUID();
  const validProject = {
    ...created.project,
    scenes: [{ id: sceneId, title: 'Chapter One', order: 0 }],
    scriptRows: [{ id: rowId, sceneId, order: 0, text: 'Hello PanelForge.', speakerId, status: 'draft', pronunciationOverrides: { PanelForge: 'Panel Forge' } }],
    speakers: [{ id: speakerId, name: 'Narrator', voiceProfileId: 'bf_emma', language: 'en-GB', accent: 'Warm', referenceAssets: [] }],
    timeline: { tracks: [] },
  };

  await t.test('rejects a script row whose scene reference is missing', async () => {
    const invalid = { ...validProject, scriptRows: [{ ...validProject.scriptRows[0], sceneId: crypto.randomUUID() }] };
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: invalid }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json() as { error?: string };
    assert.match(payload.error || '', /scene that no longer exists/i);
  });

  await t.test('rejects invalid timeline ranges and missing exact asset versions', async () => {
    const badRange = { ...validProject, timeline: { tracks: [{ id: crypto.randomUUID(), name: 'Narration', role: 'narration', clips: [{ id: crypto.randomUUID(), asset: { assetId: crypto.randomUUID(), version: 1 }, startMs: -1 }] }] } };
    const rangeResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: badRange }),
    });
    assert.equal(rangeResponse.status, 400);
    assert.match(((await rangeResponse.json()) as { error?: string }).error || '', /positions must be non-negative/i);

    const missingAsset = { ...validProject, timeline: { tracks: [{ id: crypto.randomUUID(), name: 'Narration', role: 'narration', clips: [{ id: crypto.randomUUID(), asset: { assetId: crypto.randomUUID(), version: 1 }, startMs: 0 }] }] } };
    const assetResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: missingAsset }),
    });
    assert.equal(assetResponse.status, 409);
    assert.match(((await assetResponse.json()) as { error?: string }).error || '', /was not found/i);
  });

  await t.test('saves and reopens a valid script and speaker structure', async () => {
    const saved = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    assert.equal(saved.project.scriptRows.length, 1);
    assert.equal(saved.project.speakers[0].name, 'Narrator');
    const reopened = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId));
    assert.equal(reopened.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(reopened.project.scriptRows[0].pronunciationOverrides.PanelForge, 'Panel Forge');
  });

  await t.test('marks one reviewed non-empty script row Ready without returning its text', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/ready';
    const response = await fetch(route, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { scriptRow: { id: string; sceneId: string; order: number; status: string }; projectUpdatedAt: string };
    assert.deepEqual(payload.scriptRow, { id: rowId, sceneId, order: 0, status: 'ready' });
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(Number.isFinite(Date.parse(payload.projectUpdatedAt)), true);
    const repeated = await fetch(route, { method: 'POST' });
    assert.equal(repeated.status, 200);
    const repeatedPayload = await repeated.json() as { projectUpdatedAt: string };
    assert.equal(repeatedPayload.projectUpdatedAt, payload.projectUpdatedAt);
    validProject.scriptRows[0].status = 'ready';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'not accepted' }) });
    assert.equal(extra.status, 400);
  });

  await t.test('serves a paginated project outline without spoken text, voice IDs or private assets', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/outline?rowOffset=0&rowLimit=100');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { outline: { id: string; counts: Record<string, number>; scriptRows: Array<Record<string, unknown>>; speakers: Array<Record<string, unknown>> } };
    assert.equal(payload.outline.id, projectId);
    assert.equal(payload.outline.counts.scenes, 1);
    assert.equal(payload.outline.counts.scriptRows, 1);
    assert.equal(payload.outline.counts.speakers, 1);
    assert.deepEqual(Object.keys(payload.outline.scriptRows[0]).sort(), ['id', 'order', 'sceneId', 'speakerId', 'status']);
    assert.deepEqual(Object.keys(payload.outline.speakers[0]).sort(), ['accent', 'id', 'language', 'name']);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('bf_emma'), false);
    assert.equal(raw.includes('referenceAssets'), false);
    assert.equal(raw.includes('storage/'), false);
    const badLimit = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/outline?rowLimit=501');
    assert.equal(badLimit.status, 400);
  });

  await t.test('serves a privacy-bounded summary without script, speaker or asset details', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/summary');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { summary: { id: string; name: string; counts: Record<string, number>; generationJobStates: Record<string, number> } };
    assert.equal(payload.summary.id, projectId);
    assert.equal(payload.summary.name, 'API test project');
    assert.equal(payload.summary.counts.scenes, 1);
    assert.equal(payload.summary.counts.scriptRows, 1);
    assert.equal(payload.summary.counts.speakers, 1);
    assert.equal(payload.summary.counts.generationJobs, 0);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('Narrator'), false);
    assert.equal(raw.includes('pronunciationOverrides'), false);
  });

  await t.test('reports only bounded backup recovery metadata and blocks oversized backups', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/recovery');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as {
      backupAvailable: boolean; backupUpdatedAt?: string;
      backupProject?: { name: string; updatedAt: string; scenes: number; scriptRows: number };
      restoreAllowed: boolean; restoreBlockedReason?: string | null;
    };
    assert.equal(payload.backupAvailable, true);
    assert.ok(payload.backupUpdatedAt);
    assert.ok(payload.backupProject);
    assert.equal(payload.backupProject?.name, 'API test project');
    assert.equal(payload.restoreAllowed, true);
    for (const privateField of ['Hello PanelForge.', 'Narrator', 'pronunciationOverrides', 'generationJobs', 'outputAsset', 'timeline']) {
      assert.equal(raw.includes(privateField), false, 'recovery status must not include ' + privateField);
    }

    const backupPath = path.join(root, 'projects', projectId + '.json.bak');
    await fs.writeFile(backupPath, Buffer.alloc(8 * 1024 * 1024 + 1));
    const oversized = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/recovery');
    assert.equal(oversized.status, 200);
    const blocked = await oversized.json() as { backupAvailable: boolean; restoreAllowed: boolean; restoreBlockedReason?: string };
    assert.equal(blocked.backupAvailable, true);
    assert.equal(blocked.restoreAllowed, false);
    assert.match(blocked.restoreBlockedReason || '', /8 MiB/);
  });

  await t.test('serves a privacy-bounded AudioDeck project index', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/index');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as {
      projects: Array<{ id: string; name: string; productionType: string; counts: Record<string, number> }>;
      unreadableProjectFiles: number; truncated: boolean;
    };
    const item = payload.projects.find(project => project.id === projectId);
    assert.ok(item);
    assert.equal(item.name, 'API test project');
    assert.equal(item.productionType, 'audiobook');
    assert.equal(item.counts.scenes, 1);
    assert.equal(item.counts.scriptRows, 1);
    assert.equal(item.counts.speakers, 1);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('Narrator'), false);
    assert.equal(raw.includes('pronunciationOverrides'), false);
    assert.equal(raw.includes('generationInput'), false);
    assert.equal(raw.includes('outputAsset'), false);
  });

  await t.test('cancels a queued generation job without returning text or changing terminal jobs', async () => {
    const jobId = crypto.randomUUID();
    const queuedProject = {
      ...validProject,
      generationJobs: [{
        id: jobId, takeId: crypto.randomUUID(), scriptRowId: rowId, sceneId, speakerId,
        engineId: 'kokoro-onnx-cpu', state: 'queued', createdAt: new Date().toISOString(),
        totalChunks: 0, completedChunks: 0, events: [],
      }],
    };
    const saved = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: queuedProject }),
    });
    assert.equal(saved.status, 200);
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + jobId + '/cancel';
    const response = await fetch(route, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { jobStatus: { id: string; state: string; totalChunks: number; completedChunks: number }; projectUpdatedAt: string; cancelled: boolean };
    assert.deepEqual(payload.jobStatus, { id: jobId, state: 'cancelled', createdAt: queuedProject.generationJobs[0].createdAt, finishedAt: payload.jobStatus.finishedAt, totalChunks: 0, completedChunks: 0 });
    assert.equal(payload.cancelled, true);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('generationInput'), false);
    assert.equal(raw.includes('bf_emma'), false);
    const repeated = await fetch(route, { method: 'POST' });
    assert.equal(repeated.status, 200);
    const repeatedPayload = await repeated.json() as { projectUpdatedAt: string; cancelled: boolean };
    assert.equal(repeatedPayload.projectUpdatedAt, payload.projectUpdatedAt);
    assert.equal(repeatedPayload.cancelled, true);
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'not accepted' }) });
    assert.equal(extra.status, 400);
  });

  await t.test('rejects invalid or missing job identifiers on the safe status route', async () => {
    const invalid = await fetch(baseUrl + '/api/unified-audio-deck/projects/not-a-uuid/jobs/' + crypto.randomUUID() + '/summary');
    assert.equal(invalid.status, 400);
    const missing = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + crypto.randomUUID() + '/summary');
    assert.equal(missing.status, 404);
  });

  await t.test('validates installed voices and generates a WAV take through the local adapter contract', async () => {
    const unavailableVoice = { ...validProject, speakers: [{ ...validProject.speakers[0], voiceProfileId: 'not-installed' }] };
    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: unavailableVoice }),
    }));
    const rejected = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' });
    assert.equal(rejected.status, 400);
    assert.match(((await rejected.json()) as { error?: string }).error || '', /not installed or available/i);

    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' }));
    let job: { id: string; state: string; outputAsset?: { assetId: string; version: number }; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running' || job.state === 'preparing'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Speech generation did not complete.');
    const safeStatusResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + job.id + '/summary');
    assert.equal(safeStatusResponse.status, 200);
    assert.equal(safeStatusResponse.headers.get('cache-control'), 'no-store');
    const safeStatusRaw = await safeStatusResponse.text();
    const safeStatus = JSON.parse(safeStatusRaw) as { jobStatus: { id: string; state: string; totalChunks: number; completedChunks: number } };
    assert.equal(safeStatus.jobStatus.id, job.id);
    assert.equal(safeStatus.jobStatus.state, 'completed');
    assert.equal(safeStatus.jobStatus.completedChunks, safeStatus.jobStatus.totalChunks);
    for (const privateField of ['Hello PanelForge.', 'Narrator', 'generationInput', 'speakerName', 'outputAsset', 'events', 'takeId', 'speakerId']) {
      assert.equal(safeStatusRaw.includes(privateField), false, 'safe job status must not include ' + privateField);
    }
    assert.ok(job.outputAsset);
    assert.equal(synthesizedTexts[0], 'Hello Panel Forge.');
    const audio = await fetch(baseUrl + '/api/creative-assets/' + job.outputAsset!.assetId + '/' + job.outputAsset!.version + '/content');
    assert.equal(audio.status, 200);
    assert.ok((await audio.arrayBuffer()).byteLength > 44);

    const timelineProject = {
      ...validProject,
      assets: [job.outputAsset!],
      timeline: { tracks: [{
        id: crypto.randomUUID(), name: 'Narration', role: 'narration',
        gainDb: 0, muted: false, solo: false, locked: false,
        clips: [{ id: crypto.randomUUID(), asset: job.outputAsset!, startMs: 0, sourceInMs: 0, sourceOutMs: 1000, gainDb: 0, fadeInMs: 100, fadeOutMs: 100 }],
      }] },
    };
    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: timelineProject }),
    }));
    const capabilities = await json<{ ffmpegAvailable: boolean; wav: boolean; mp3: boolean; flac: boolean; error?: string }>(await fetch(baseUrl + '/api/unified-audio-deck/export-capabilities'));
    assert.equal(capabilities.ffmpegAvailable, true, capabilities.error || 'FFmpeg should be installed in the CI runner.');
    assert.equal(capabilities.wav, true);

    const exportAndDownload = async (kind: 'master-wav' | 'master-mp3' | 'master-flac') => {
      const queuedExport = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }),
      }));
      let exportJob: { id: string; state: string; error?: string } = queuedExport.job;
      for (let attempt = 0; attempt < 100 && (exportJob.state === 'queued' || exportJob.state === 'running'); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 50));
        exportJob = (await json<{ job: typeof exportJob }>(await fetch(baseUrl + '/api/unified-audio-deck/exports/' + exportJob.id))).job;
      }
      assert.equal(exportJob.state, 'completed', exportJob.error || kind + ' export did not complete.');
      const response = await fetch(baseUrl + '/api/unified-audio-deck/exports/' + exportJob.id + '/download');
      assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.ok(bytes.length > 44);
      return bytes;
    };
    const wavMaster = await exportAndDownload('master-wav');
    assert.equal(wavMaster.toString('ascii', 0, 4), 'RIFF');
    if (capabilities.mp3) assert.ok((await exportAndDownload('master-mp3')).length > 100);
    if (capabilities.flac) assert.equal((await exportAndDownload('master-flac')).toString('ascii', 0, 4), 'fLaC');
  });

  await t.test('exports and imports an editable portable project bundle', async () => {
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'project-bundle' }),
    }));
    let job: { id: string; state: string; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Project bundle export did not complete.');
    const download = await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id + '/download');
    assert.equal(download.status, 200);
    const bundle = Buffer.from(await download.arrayBuffer());
    assert.ok(bundle.length > 100);
    const imported = await json<{ project: { id: string; name: string; scriptRows: Array<{ text: string }>; generationJobs: Array<{ outputAsset?: { assetId: string; version: number } }> }; importedAssetCount: number }>(
      await fetch(baseUrl + '/api/unified-audio-deck/import-bundle', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: bundle,
      }),
    );
    assert.notEqual(imported.project.id, projectId);
    assert.equal(imported.project.name, 'API test project (Imported)');
    assert.equal(imported.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(imported.importedAssetCount, 1);
    assert.ok(imported.project.generationJobs[0].outputAsset);
  });
});

````


## `tests/jinky-audio-deck-generate-script-row-adapter.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckGenerateScriptRowExecutor, validateAudioDeckGenerateScriptRowInputs } from '../server/services/jinky-audio-deck-generate-script-row-adapter.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const rowId = '22222222-2222-4222-8222-222222222222';
const jobId = '33333333-3333-4333-8333-333333333333';
const inputs = { projectId, rowId };
const job = { id: jobId, state: 'queued', engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified', engineLicenseWarning: 'Exact model and voice-pack rights have not been audited.', createdAt: '2026-12-19T00:00:00.000Z', generationInput: { text: 'private spoken text', voiceId: 'bf_emma' }, events: [{ message: 'private event' }], outputAsset: { assetId: 'private-path', version: 1 } };
const node = (value: unknown) => ({ id: 'generate-script-row', capabilityId: 'audio-deck', operation: 'generate-script-row', purpose: 'Generate one approved Ready AudioDeck row.', dependsOn: [], inputAssets: [], outputFormats: ['audio', 'job-status'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project and row UUIDs and rejects extra fields', () => {
  assert.deepEqual(validateAudioDeckGenerateScriptRowInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckGenerateScriptRowInputs({ ...inputs, text: 'private' }), /only projectId and rowId/);
  assert.throws(() => validateAudioDeckGenerateScriptRowInputs({ projectId: '../project', rowId }), /Valid AudioDeck/);
});
test('requires loopback HTTP and queues one body-free local generation request', async () => {
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ job }), { status: 202 });
  });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/script-rows/${rowId}/generate`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, undefined);
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.job, { id: jobId, state: 'queued', engineId: 'kokoro-onnx-cpu', engineLicenseStatus: 'unverified', engineLicenseWarning: job.engineLicenseWarning, createdAt: job.createdAt });
  assert.equal(JSON.stringify(result).includes('private spoken text'), false);
  assert.equal(JSON.stringify(result).includes('bf_emma'), false);
  assert.equal(JSON.stringify(result).includes('private event'), false);
  assert.equal(JSON.stringify(result).includes('private-path'), false);
  assert.match(result.message, /Unverified/);
  assert.equal(progress.length, 2);
});
test('rejects unready/error responses, unsafe engine metadata and pre-dispatch cancellation', async () => {
  const notReady = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ error: 'Mark this script row Ready before generating a take.' }), { status: 409 }));
  await assert.rejects(notReady(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /Ready before generating/);
  const wrongEngine = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, engineId: 'remote-engine' } }), { status: 202 }));
  await assert.rejects(wrongEngine(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const missingWarning = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, engineLicenseWarning: '' } }), { status: 202 }));
  await assert.rejects(missingWarning(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const cancelled = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});
test('rejects oversized responses and malformed job identifiers', async () => {
  const large = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(32 * 1024 + 1), { status: 202 }));
  await assert.rejects(large(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
  const invalid = createJinkyAudioDeckGenerateScriptRowExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ job: { ...job, id: '../job' } }), { status: 202 }));
  await assert.rejects(invalid(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
});

````


## `tests/jinky-audio-deck-cancel-generation-adapter.test.ts`

````text
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyAudioDeckCancelGenerationExecutor, validateAudioDeckCancelGenerationInputs } from '../server/services/jinky-audio-deck-cancel-generation-adapter.ts';
import { getAudioDeckSpeechAdapter } from '../server/services/audiodeck-engine-adapters.ts';
const projectId = '11111111-1111-4111-8111-111111111111';
const jobId = '22222222-2222-4222-8222-222222222222';
const inputs = { projectId, jobId };
const status = { id: jobId, state: 'cancelled', createdAt: '2026-12-19T00:00:00.000Z', finishedAt: '2026-12-19T00:01:00.000Z', totalChunks: 3, completedChunks: 1 };
const node = (value: unknown) => ({ id: 'cancel-generation', capabilityId: 'audio-deck-control', operation: 'cancel-generation', purpose: 'Cancel one approved AudioDeck generation job.', dependsOn: [], inputAssets: [], outputFormats: ['job-status'], inputs: value }) as JinkyTaskPlanNode;
test('validates exact project and job UUIDs with no extra inputs', () => {
  assert.deepEqual(validateAudioDeckCancelGenerationInputs(inputs), inputs);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ ...inputs, text: 'private' }), /unsupported fields/);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ projectId: '../project', jobId }), /project ID/);
  assert.throws(() => validateAudioDeckCancelGenerationInputs({ projectId, jobId: '../job' }), /generation-job ID/);
});
test('requires loopback HTTP and sends one body-free cancellation POST', async () => {
  assert.throws(() => createJinkyAudioDeckCancelGenerationExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckCancelGenerationExecutor('http://example.com'), /loopback/);
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ jobStatus: status, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 });
  });
  const progress: string[] = [];
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/jobs/${jobId}/cancel`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.equal(calls[0].init?.body, undefined);
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.jobStatus, status);
  assert.equal(result.cancelled, true);
  assert.equal(progress.length, 2);
});
test('rejects leaked generation inputs, mismatched jobs and oversized responses', async () => {
  const leaked = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ jobStatus: { ...status, generationInput: { text: 'private' } }, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 }));
  await assert.rejects(leaked(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }));
  const mismatch = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(JSON.stringify({ jobStatus: { ...status, id: projectId }, projectUpdatedAt: '2026-12-19T00:01:00.000Z', cancelled: true }), { status: 200 }));
  await assert.rejects(mismatch(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const large = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => new Response(' '.repeat(16 * 1024 + 1), { status: 200 }));
  await assert.rejects(large(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /larger than the task response limit/);
});
test('propagates an abort signal into the Kokoro sidecar fetch', async () => {
  const adapter = getAudioDeckSpeechAdapter('kokoro-onnx-cpu');
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let receivedSignal: AbortSignal | undefined;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    receivedSignal = init?.signal as AbortSignal | undefined;
    receivedSignal?.addEventListener('abort', () => reject(new Error('sidecar request aborted')), { once: true });
  })) as typeof fetch;
  try {
    const pending = adapter.synthesize({ text: 'A short test.', voice: 'bf_emma', language: 'en-gb' }, { signal: controller.signal });
    controller.abort();
    await assert.rejects(pending, /sidecar request aborted/);
    assert.equal(receivedSignal?.aborted, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
test('rejects pre-dispatch cancellation', async () => {
  const executor = createJinkyAudioDeckCancelGenerationExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(executor(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});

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
test('routes AudioDeck job cancellation to the low-resource control capability', () => {
  const routes = planCreativeRequest('Cancel the AudioDeck generation job');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-control']);
  assert.ok(findCreativeCapabilities('cancel-generation').some(item => item.id === 'audio-deck-control'));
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
    "test:jinky-audio-deck-cancel-generation": "tsx --test tests/jinky-audio-deck-cancel-generation-adapter.test.ts",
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
      - name: Test approval-gated AudioDeck generation cancellation adapter
        run: npm run test:jinky-audio-deck-cancel-generation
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
