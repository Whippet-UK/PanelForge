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
