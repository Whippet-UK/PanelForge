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

export async function createBlenderPreset(projectId: string, mode: unknown, signal?: AbortSignal, primitive: unknown = 'sphere') {
  if (mode !== '2d_sprite' && mode !== '3d_glb' && mode !== 'both') throw new Error('Invalid preset mode.');
  if (!['sphere', 'cube', 'cylinder', 'cone', 'torus'].includes(String(primitive))) throw new Error('Invalid Blender primitive.');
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
    await run(process.env.BLENDER_PATH!, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', script, '--', directory, mode, String(primitive)], {
      timeout: 180000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...(signal ? { signal } : {}),
    });
    if (signal?.aborted) throw new Error('Blender preset was cancelled before asset registration.');
    const outputs = mode === 'both' ? [`${primitive}.png`, `${primitive}.glb`] : mode === '2d_sprite' ? [`${primitive}.png`] : [`${primitive}.glb`];
    const records = [];
    for (const name of outputs) {
      const outputPath = path.join(directory, name);
      const outputStat = await fs.lstat(outputPath);
      if (!outputStat.isFile() || outputStat.isSymbolicLink() || outputStat.size < 1 || outputStat.size > 50 * 1024 * 1024) throw new Error('Blender produced an invalid or oversized preset asset.');
      const record = await registerCreativeAssetFile(outputPath, root, {
        name, mediaFamily: name.endsWith('.png') ? 'image' : 'other', origin: 'generated',
        source: { studio: 'blender', projectId, jobId, operation: String(primitive) + '-' + mode },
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
