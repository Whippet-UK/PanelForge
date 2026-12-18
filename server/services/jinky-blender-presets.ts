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
    const status = await blenderPresetStatus();
    if (!status.available) throw new Error(status.reason);
    if (signal?.aborted) throw new Error('Blender preset was cancelled before launch.');
    const project = await getJinkyProjectRecord(projectId);
    if (project.status !== 'active') throw new Error('Blender preset can write only to an active project.');
    const root = await getJinkyProjectAssetsRoot(projectId);
    const jobId = randomUUID();
    const directory = path.join(root, 'blender-' + jobId);
    await fs.mkdir(directory);
    try {
      await run(process.env.BLENDER_PATH!, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', script, '--', directory, mode], {
        timeout: 180000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, signal,
      });
    } catch (error) {
      await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw error;
    }
    if (signal?.aborted) {
      await fs.rm(directory, { recursive: true, force: true }).catch(() => undefined);
      throw new Error('Blender preset was cancelled after render.');
    }
    const outputs = mode === 'both' ? ['sphere.png', 'sphere.glb'] : mode === '2d_sprite' ? ['sphere.png'] : ['sphere.glb'];
    const records = [];
    for (const name of outputs) {
      const record = await registerCreativeAssetFile(path.join(directory, name), root, {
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
