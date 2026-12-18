# Exact source archive — v1.6.162

Snapshots from commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`, which corrected the source relocation paths and added explicit one-use approval for project workspace creation. This archive records the exact code state at that commit. The changelog and this archive are self-referential records and are excluded.


## server/services/jinky-tool-runner.ts

``````text
import { createWorkspaceText, listWorkspaceFiles, readWorkspaceText, workspaceRelativePath } from './jinky-workspace-tools.ts';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

export function validateProjectToolInput(tool: unknown, input: unknown): Record<string, unknown> {
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create') throw new Error('Unknown project tool.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected tool input object.');
  const args = input as Record<string, unknown>;
  const keys = Object.keys(args);
  if (tool === 'workspace.list' && keys.length) throw new Error('List takes no arguments.');
  if (tool === 'workspace.read' && (keys.length !== 1 || keys[0] !== 'path' || typeof args.path !== 'string')) throw new Error('Read requires one relative path.');
  if (tool === 'workspace.create') {
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('content') || typeof args.path !== 'string' || typeof args.content !== 'string') throw new Error('Create requires exactly one relative path and text content.');
    const safePath = workspaceRelativePath(args.path);
    if (!['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'].includes(safePath.split('.').at(-1)!.toLowerCase())) throw new Error('Unsupported text file type.');
    if (Buffer.byteLength(args.content, 'utf8') > 128 * 1024) throw new Error('Text must be under 128 KB.');
  }
  return args;
}

/** Explicit allowlist. No shell, network, or arbitrary model-supplied code. */
export async function runProjectTool(projectId: string, tool: unknown, input: unknown) {
  const started = Date.now();
  const args = validateProjectToolInput(tool, input);
  const result = tool === 'workspace.list' ? await listWorkspaceFiles(projectId) : tool === 'workspace.read' ? await readWorkspaceText(projectId, args.path) : await createWorkspaceText(projectId, args.path, args.content);
  return { tool, result, elapsedMs: Date.now() - started };
}

``````


## server/services/jinky-project-tool-services.ts

``````text
import { randomUUID } from 'node:crypto';
import type { Express, Request } from 'express';
import { runProjectTool, validateProjectToolInput } from './jinky-tool-runner.ts';

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create'; input: Record<string, unknown>; expiresAt: number };
const pendingApprovals = new Map<string, PendingApproval>();

function expirePendingApprovals(now = Date.now()): void {
  for (const [id, approval] of pendingApprovals) if (approval.expiresAt <= now) pendingApprovals.delete(id);
}

/** Local UI execution gateway. Reads are direct; all project writes require a one-use approval ticket. */
export function registerJinkyProjectToolServices(app: Express, deps: JinkyProjectToolServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.list' && req.body?.tool !== 'workspace.read') {
      return res.status(403).json({ error: 'Project writes require a separate user approval step.' });
    }
    try { return res.json(await runProjectTool(req.params.projectId, req.body.tool, req.body?.input)); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Project tool execution failed.';
      return res.status(/not found|invalid project/i.test(message) ? 404 : 400).json({ error: message });
    }
  });

  app.post('/api/jinky/projects/:projectId/tools/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.create') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
    try {
      const input = validateProjectToolInput(req.body.tool, req.body.input);
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      const approvalId = randomUUID();
      pendingApprovals.set(approvalId, { projectId: req.params.projectId, tool: 'workspace.create', input: { path: input.path, content: input.content }, expiresAt: Date.now() + APPROVAL_TTL_MS });
      return res.status(201).json({
        approvalId,
        tool: 'workspace.create',
        summary: { path: input.path, bytes: Buffer.byteLength(input.content as string, 'utf8') },
        expiresInMs: APPROVAL_TTL_MS,
      });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to prepare project write.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/tools/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval identifier and explicit decision are required.' });
    expirePendingApprovals();
    const approval = pendingApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) return res.status(404).json({ error: 'Approval is missing, expired, already used or belongs to another project.' });
    pendingApprovals.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'The proposed project write was cancelled.' });
    try {
      const result = await runProjectTool(approval.projectId, approval.tool, approval.input);
      return res.json({ approved: true, ...result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Approved project tool execution failed.';
      return res.status(/not found|invalid project/i.test(message) ? 404 : 400).json({ error: message });
    }
  });
}

``````


## src/components/jinky/JinkyWorkspaceBrowser.tsx

``````text
import React, { useState } from 'react';

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const create = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: name, content } }) });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file creation request.');
      const approved = window.confirm('Approve this project write?\\n\\nCreate: ' + prepared.summary.path + '\\nSize: ' + prepared.summary.bytes.toLocaleString() + ' bytes\\n\\nThis creates a new file and will not overwrite an existing file.');
      const response = await fetch(baseUrl + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved }) });
      const result = await response.json();
      if (!approved) { if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.'); setError('File creation cancelled.'); return; }
      if (!response.ok) throw new Error(result.error || 'Creation failed.');
      setName(''); setContent('');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { path: name }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File created, but history recording failed.'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Creation failed.'); }
    finally { setBusy(false); }
  };
  const load = async (name?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: name ? 'workspace.read' : 'workspace.list', input: name ? { path: name } : {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace unavailable.');
      if (name) setSelected(result.result); else { setFiles(result.result.files); setSelected(null); }
      try { await record('tool.completed', { tool: result.tool, input: name ? { path: name } : {}, elapsedMs: result.elapsedMs }); }
      catch { setError('Tool completed, but history recording failed.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace unavailable.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Project workspace files</summary>
    <p className="mt-2 text-[10px] text-slate-400">Inspect the active project's managed workspace. Lists up to 500 files, five folders deep; text previews are limited to 128 KB.</p>
    <button type="button" disabled={busy} onClick={() => void load()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh files</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {files && <div className="mt-2 max-h-48 overflow-auto">
      {files.length === 0 && <p className="text-xs text-slate-400">No workspace files found.</p>}
      {files.map(file => <button key={file.path} type="button" disabled={busy} onClick={() => void load(file.path)} className="block w-full text-left text-[10px] text-slate-300 hover:text-white">{file.path} · {file.size} B</button>)}
    </div>}
    <details className="mt-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a text file</summary>
      <p className="text-[10px] text-slate-400">Creates one new text file after a separate approval confirmation. Existing files are never overwritten; the parent folder must already exist. Shell commands and arbitrary code execution are not available.</p>
      <input aria-label="Relative file path" value={name} onChange={e => setName(e.target.value)} placeholder="index.html" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <textarea aria-label="File contents" value={content} onChange={e => setContent(e.target.value)} maxLength={131072} className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !name.trim()} onClick={() => void create()} className="rounded border border-slate-600 px-2 py-1 text-xs">Create file</button>
    </details>
    {selected && <div className="mt-2"><p className="text-xs text-slate-300">{selected.path}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px] text-slate-300">{selected.content}</pre></div>}
  </details>;
};

``````


## tests/jinky-project-tool-services.test.ts

``````text
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createJinkyProjectRecord, getJinkyProjectWorkspaceRoot } from '../server/services/jinky-project-services.ts';
import { registerJinkyProjectToolServices } from '../server/services/jinky-project-tool-services.ts';

test('requires a one-use, project-bound user approval ticket for project writes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-tool-api-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  registerJinkyProjectToolServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
    const project = await createJinkyProjectRecord({ name: 'Tool API test' });
    const base = `http://127.0.0.1:${address.port}/api/jinky/projects/${project.id}/tools/`;
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);

    const directWrite = await fetch(base + 'run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    assert.equal(directWrite.status, 403);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));

    const preparedResponse = await fetch(base + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    assert.equal(preparedResponse.status, 201);
    const prepared = await preparedResponse.json() as { approvalId: string; summary: { path: string; bytes: number } };
    assert.equal(prepared.summary.path, 'note.md');
    assert.equal(prepared.summary.bytes, 5);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));

    const cancelled = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved: false }) });
    assert.equal(cancelled.status, 200);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));
    const replay = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }) });
    assert.equal(replay.status, 404);

    const secondPreparedResponse = await fetch(base + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    const secondPrepared = await secondPreparedResponse.json() as { approvalId: string };
    const approved = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: secondPrepared.approvalId, approved: true }) });
    assert.equal(approved.status, 200);
    const payload = await approved.json() as { tool: string; approved: boolean; result: { path: string }; elapsedMs: number };
    assert.equal(payload.approved, true);
    assert.equal(payload.tool, 'workspace.create');
    assert.equal(payload.result.path, 'note.md');
    assert.ok(Number.isFinite(payload.elapsedMs));
    assert.equal(await fs.readFile(path.join(workspace, 'note.md'), 'utf8'), 'hello');

    const deniedApp = express();
    deniedApp.use(express.json());
    registerJinkyProjectToolServices(deniedApp, { isLocalRequest: () => false });
    const deniedServer = deniedApp.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => deniedServer.once('listening', resolve));
      const deniedAddress = deniedServer.address();
      if (!deniedAddress || typeof deniedAddress === 'string') throw new Error('Denied test server did not bind.');
      const denied = await fetch(`http://127.0.0.1:${deniedAddress.port}/api/jinky/projects/${project.id}/tools/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'denied.md', content: 'no' } }) });
      assert.equal(denied.status, 403);
    } finally { await new Promise<void>((resolve, reject) => deniedServer.close(error => error ? reject(error) : resolve())); }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

``````


## server/services/jinky-project-archive-services.ts

``````text
import { runProjectTool } from './jinky-tool-runner.ts';
import { blenderPresetStatus, createBlenderPreset } from './jinky-blender-presets.ts';
import { buildPlatformer } from './jinky-game-starter.ts';
import { listWorkspaceFiles, readWorkspaceText, createWorkspaceText } from './jinky-workspace-tools.ts';
import { buildWebsite, type WebsiteDraft } from './jinky-website-builder.ts';
import { readWebsiteAssetPlan, acceptsWebsiteAsset } from './jinky-website-assets.ts';
import express, { type Express, type Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Writable } from 'stream';
import {
  createJinkyProjectRecord,
  getJinkyProjectAssetsRoot,
  getJinkyProjectDirectory,
  getJinkyProjectRecord,
  getJinkyProjectWorkspaceRoot,
  writeJinkyProjectRecord,
  validateJinkyProjectAssetPayload,
  type JinkyProjectRecord,
} from './jinky-project-services.ts';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import type {
  CreativeAssetLicensing,
  CreativeAssetMediaFamily,
  CreativeAssetOrigin,
  CreativeAssetSource,
  CreativeAssetTechnicalMetadata,
} from '../../src/types/creativeAssets.ts';

export interface JinkyProjectArchiveServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 5000;
const MAX_PROJECT_ASSETS = 500;
const IGNORED_DIRECTORY_NAMES = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', 'coverage', '.cache',
  '.venv', 'venv', '__pycache__', 'target', 'tmp', 'temp',
]);
const VALID_MEDIA_FAMILIES = new Set<CreativeAssetMediaFamily>([
  'text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other',
]);
const VALID_ORIGINS = new Set<CreativeAssetOrigin>(['generated', 'imported', 'derived', 'user-file']);
const VALID_LICENSE_STATUSES = new Set(['unverified', 'non-commercial-only', 'reviewed']);

interface ArchiveFileEntry {
  path: string;
  sizeBytes: number;
  sha256: string;
}

interface ArchiveAssetEntry {
  assetId: string;
  version: number;
  name: string;
  originalFileName: string;
  mediaFamily: CreativeAssetMediaFamily;
  mimeType: string;
  extension: string;
  origin: CreativeAssetOrigin;
  source: CreativeAssetSource;
  technical?: CreativeAssetTechnicalMetadata;
  licensing?: CreativeAssetLicensing;
  entryName: string;
}

interface JinkyProjectArchiveManifest {
  schemaVersion: 1;
  projectId: string;
  exportedAt: string;
  files: ArchiveFileEntry[];
  assets: ArchiveAssetEntry[];
  excludedPaths: string[];
}

interface ZipEntry {
  name: string;
  filePath?: string;
  buffer?: Buffer;
  size: number;
  crc: number;
  offset: number;
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function isWithinOrEqual(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

function safeArchivePath(value: string): boolean {
  if (!value || value.length > 500 || value.startsWith('/') || value.includes('\\') || value.includes('\u0000') || /^[a-z]:/i.test(value)) return false;
  const parts = value.split('/');
  const reservedWindowsName = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
  if (parts.some(part => !part || part === '.' || part === '..' || part.length > 240 ||
      /[<>:"|?*]/.test(part) || /[. ]$/.test(part) || reservedWindowsName.test(part))) return false;
  return path.posix.normalize(value) === value;
}

function allowedArchivePath(value: string): boolean {
  return value === 'project.json' || value === 'manifest.json' ||
    value.startsWith('workspace/') ||
    value.startsWith('assets/') ||
    value.startsWith('history/sessions/') ||
    value.startsWith('checkpoints/') ||
    value.startsWith('shared-assets/');
}

function isSensitiveFile(relativePath: string): boolean {
  const name = path.posix.basename(relativePath).toLowerCase();
  if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) return true;
  if (['id_rsa', 'id_ed25519', 'credentials.json', 'secrets.json', 'service-account.json'].includes(name)) return true;
  return /\.(pem|key|p12|pfx|kdbx)$/i.test(name);
}

async function sha256Buffer(buffer: Buffer): Promise<string> {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

const crcTable = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32Buffer(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function crc32File(filePath: string): Promise<number> {
  let crc = 0xffffffff;
  for await (const chunk of fs.createReadStream(filePath)) {
    for (const byte of chunk as Buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function writeChunk(stream: Writable, buffer: Buffer): Promise<void> {
  if (stream.destroyed || !stream.writable) throw new Error('The project archive stream is no longer writable.');
  if (!stream.write(buffer)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => { cleanup(); resolve(); };
      const onError = (error: Error) => { cleanup(); reject(error); };
      const cleanup = () => {
        stream.off('drain', onDrain);
        stream.off('error', onError);
      };
      stream.once('drain', onDrain);
      stream.once('error', onError);
    });
  }
}

async function writeStoredZip(stream: Writable, entries: ZipEntry[]): Promise<void> {
  if (!entries.length || entries.length > 65535) throw new Error('The project archive contains an unsupported number of files.');
  let offset = 0;
  const central: Buffer[] = [];
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    if (!safeArchivePath(entry.name) || entry.size > 0xffffffff || offset > 0xffffffff) throw new Error('A project archive entry exceeds classic ZIP limits.');
    entry.offset = offset;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(entry.crc, 14);
    local.writeUInt32LE(entry.size, 18);
    local.writeUInt32LE(entry.size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    await writeChunk(stream, local);
    await writeChunk(stream, name);
    offset += local.length + name.length;
    if (entry.buffer) {
      await writeChunk(stream, entry.buffer);
      offset += entry.buffer.length;
    } else if (entry.filePath) {
      for await (const chunk of fs.createReadStream(entry.filePath)) {
        const data = chunk as Buffer;
        await writeChunk(stream, data);
        offset += data.length;
      }
    } else {
      throw new Error('A project archive entry has no source data.');
    }
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(0, 10);
    directory.writeUInt32LE(entry.crc, 16);
    directory.writeUInt32LE(entry.size, 20);
    directory.writeUInt32LE(entry.size, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt16LE(0, 30);
    directory.writeUInt16LE(0, 32);
    directory.writeUInt16LE(0, 34);
    directory.writeUInt16LE(0, 36);
    directory.writeUInt32LE(0, 38);
    directory.writeUInt32LE(entry.offset, 42);
    central.push(Buffer.concat([directory, name]));
  }
  const centralOffset = offset;
  for (const item of central) {
    await writeChunk(stream, item);
    offset += item.length;
  }
  const centralSize = offset - centralOffset;
  if (offset > 0xffffffff || centralOffset > 0xffffffff || centralSize > 0xffffffff) throw new Error('The project archive exceeds classic ZIP limits.');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(centralOffset, 16);
  end.writeUInt16LE(0, 20);
  await writeChunk(stream, end);
  await new Promise<void>((resolve, reject) => {
    stream.once('error', reject);
    stream.end(() => resolve());
  });
}

async function collectProjectFiles(projectDirectory: string): Promise<{ files: Map<string, ZipEntry>; excluded: string[] }> {
  const files = new Map<string, ZipEntry>();
  const excluded: string[] = [];
  let totalBytes = 0;
  const visit = async (absoluteDirectory: string, archivePrefix: string, depth: number): Promise<void> => {
    if (depth > 12) throw new Error('Project folder nesting exceeds the backup safety limit.');
    const items = await fs.promises.readdir(absoluteDirectory, { withFileTypes: true });
    for (const item of items) {
      const relativeName = archivePrefix + '/' + item.name;
      if (IGNORED_DIRECTORY_NAMES.has(item.name.toLowerCase()) && item.isDirectory()) {
        if (excluded.length < 1000) excluded.push(relativeName + '/');
        continue;
      }
      if (isSensitiveFile(relativeName)) {
        if (excluded.length < 1000) excluded.push(relativeName);
        continue;
      }
      const absolutePath = path.join(absoluteDirectory, item.name);
      const stat = await fs.promises.lstat(absolutePath);
      if (stat.isSymbolicLink()) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (symbolic link)');
        continue;
      }
      if (stat.isDirectory()) {
        await visit(absolutePath, relativeName, depth + 1);
        continue;
      }
      if (!stat.isFile()) continue;
      const realFile = await fs.promises.realpath(absolutePath);
      if (!isWithin(projectDirectory, realFile)) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (outside managed root)');
        continue;
      }
      if (!safeArchivePath(relativeName)) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (not portable to Windows)');
        continue;
      }
      totalBytes += stat.size;
      if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backups are limited to 500 MB of uncompressed files.');
      if (files.size >= MAX_ARCHIVE_ENTRIES - 4) throw new Error('Project backups are limited to 5,000 files.');
      files.set(relativeName, {
        name: relativeName,
        filePath: realFile,
        size: stat.size,
        crc: await crc32File(realFile),
        offset: 0,
      });
    }
  };
  for (const directoryName of ['workspace', 'assets', 'history', 'checkpoints']) {
    const absolute = path.join(projectDirectory, directoryName);
    try {
      const stat = await fs.promises.lstat(absolute);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('A managed project directory is not a real directory: ' + directoryName);
      await visit(absolute, directoryName, 0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
  }
  return { files, excluded };
}

async function createProjectArchive(projectId: string): Promise<{ project: JinkyProjectRecord; entries: ZipEntry[]; excluded: string[] }> {
  const project = await getJinkyProjectRecord(projectId);
  if (project.assets.length > MAX_PROJECT_ASSETS) throw new Error('Project backup supports up to 500 exact asset references.');
  const directory = await getJinkyProjectDirectory(projectId);
  const assetsRoot = await getJinkyProjectAssetsRoot(projectId);
  const collected = await collectProjectFiles(directory);
  const fileEntries = collected.files;
  const projectBuffer = Buffer.from(JSON.stringify(project, null, 2) + '\n');
  const fileManifest: ArchiveFileEntry[] = [{
    path: 'project.json',
    sizeBytes: projectBuffer.length,
    sha256: await sha256Buffer(projectBuffer),
  }];
  const assetManifest: ArchiveAssetEntry[] = [];
  const assetKeys = new Set<string>();
  for (const reference of project.assets) {
    const key = reference.assetId + '@' + reference.version;
    if (assetKeys.has(key)) continue;
    assetKeys.add(key);
    const resolved = await resolveCreativeAssetFile(reference.assetId, reference.version);
    const extension = path.extname(resolved.record.originalFileName) || '.bin';
    if (!/^\.[a-z0-9]{1,10}$/i.test(extension)) throw new Error('A referenced asset has an unsupported file extension.');
    let entryName: string;
    if (isWithin(assetsRoot, resolved.filePath)) {
      const relativeAssetPath = path.relative(assetsRoot, resolved.filePath).split(path.sep).join('/');
      entryName = 'assets/' + relativeAssetPath;
      if (!fileEntries.has(entryName)) {
        const stat = await fs.promises.stat(resolved.filePath);
        fileEntries.set(entryName, { name: entryName, filePath: resolved.filePath, size: stat.size, crc: await crc32File(resolved.filePath), offset: 0 });
      }
    } else {
      entryName = 'shared-assets/' + reference.assetId + '-v' + reference.version + extension.toLowerCase();
      if (!fileEntries.has(entryName)) {
        const stat = await fs.promises.stat(resolved.filePath);
        fileEntries.set(entryName, { name: entryName, filePath: resolved.filePath, size: stat.size, crc: await crc32File(resolved.filePath), offset: 0 });
      }
    }
    assetManifest.push({
      assetId: reference.assetId,
      version: reference.version,
      name: resolved.record.name,
      originalFileName: resolved.record.originalFileName,
      mediaFamily: resolved.record.mediaFamily,
      mimeType: resolved.record.mimeType,
      extension: resolved.record.extension,
      origin: resolved.record.origin,
      source: resolved.record.source,
      technical: resolved.record.technical,
      licensing: resolved.record.licensing,
      entryName,
    });
  }
  if (fileEntries.size + 2 > MAX_ARCHIVE_ENTRIES) throw new Error('Project backups are limited to 5,000 files.');
  let totalBytes = projectBuffer.length;
  for (const entry of fileEntries.values()) {
    if (!safeArchivePath(entry.name) || entry.size > 0xffffffff) throw new Error('A project backup file exceeds ZIP safety limits.');
    totalBytes += entry.size;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backups are limited to 512 MB of uncompressed files.');
    fileManifest.push({ path: entry.name, sizeBytes: entry.size, sha256: entry.filePath ? await sha256File(entry.filePath) : await sha256Buffer(entry.buffer!) });
  }
  const manifest: JinkyProjectArchiveManifest = {
    schemaVersion: 1,
    projectId,
    exportedAt: new Date().toISOString(),
    files: fileManifest,
    assets: assetManifest,
    excludedPaths: collected.excluded,
  };
  const manifestBuffer = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
  totalBytes += manifestBuffer.length;
  if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backup manifest pushes the archive over the 500 MB limit.');
  const entries: ZipEntry[] = [{
    name: 'project.json',
    buffer: projectBuffer,
    size: projectBuffer.length,
    crc: crc32Buffer(projectBuffer),
    offset: 0,
  }];
  entries.push(...fileEntries.values());
  entries.push({
    name: 'manifest.json',
    buffer: manifestBuffer,
    size: manifestBuffer.length,
    crc: crc32Buffer(manifestBuffer),
    offset: 0,
  });
  return { project, entries, excluded: collected.excluded };
}

function readStoredZip(buffer: Buffer): Map<string, Buffer> {
  if (buffer.length < 22 || buffer.length > MAX_ARCHIVE_BYTES + 32 * 1024 * 1024) throw new Error('The uploaded project backup is empty or exceeds the 500 MB safety limit.');
  let endOffset = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('The uploaded file is not a supported PanelForge project ZIP.');
  const disk = buffer.readUInt16LE(endOffset + 4);
  const centralDisk = buffer.readUInt16LE(endOffset + 6);
  const diskCount = buffer.readUInt16LE(endOffset + 8);
  const count = buffer.readUInt16LE(endOffset + 10);
  const centralSize = buffer.readUInt32LE(endOffset + 12);
  const centralOffset = buffer.readUInt32LE(endOffset + 16);
  const commentLength = buffer.readUInt16LE(endOffset + 20);
  if (disk !== 0 || centralDisk !== 0 || diskCount !== count || !count || count > MAX_ARCHIVE_ENTRIES ||
      centralOffset + centralSize > endOffset || endOffset + 22 + commentLength !== buffer.length) {
    throw new Error('The project ZIP directory is invalid or contains unsupported multi-disk/ZIP64 data.');
  }
  const entries = new Map<string, Buffer>();
  const ranges: Array<{ start: number; end: number }> = [];
  let cursor = centralOffset;
  let totalBytes = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > centralOffset + centralSize || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('The ZIP central directory is malformed.');
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const entryCommentLength = buffer.readUInt16LE(cursor + 32);
    const diskStart = buffer.readUInt16LE(cursor + 34);
    const externalAttributes = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    if (flags !== 0x0800 || method !== 0 || compressedSize !== size || diskStart !== 0 ||
        compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('This project backup uses encryption, compression or ZIP64 features that are not supported.');
    }
    if (cursor + 46 + nameLength + extraLength + entryCommentLength > centralOffset + centralSize) throw new Error('The ZIP directory entry is truncated.');
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + extraLength + entryCommentLength;
    if (!safeArchivePath(name) || !allowedArchivePath(name) || entries.has(name)) throw new Error('The project ZIP contains an unsafe, duplicate or unexpected path: ' + name);
    const unixMode = externalAttributes >>> 16;
    const fileType = unixMode & 0xf000;
    if (fileType === 0xa000 || fileType === 0x4000) throw new Error('Symbolic links and directory entries are not allowed in project backups.');
    if (localOffset + 30 > centralOffset || buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ZIP local file header is malformed.');
    const localFlags = buffer.readUInt16LE(localOffset + 6);
    const localMethod = buffer.readUInt16LE(localOffset + 8);
    const localCrc = buffer.readUInt32LE(localOffset + 14);
    const localCompressedSize = buffer.readUInt32LE(localOffset + 18);
    const localSize = buffer.readUInt32LE(localOffset + 22);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.toString('utf8', localOffset + 30, localOffset + 30 + localNameLength);
    if (localFlags !== flags || localMethod !== method || localCrc !== crc || localCompressedSize !== compressedSize || localSize !== size || localName !== name) {
      throw new Error('ZIP local and central file headers do not match.');
    }
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + size > centralOffset) throw new Error('ZIP file data overlaps the central directory.');
    ranges.push({ start: localOffset, end: dataOffset + size });
    const data = buffer.subarray(dataOffset, dataOffset + size);
    if (data.length !== size || crc32Buffer(data) !== crc) throw new Error('The project backup failed a ZIP integrity check for ' + name + '.');
    totalBytes += size;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('The expanded project backup exceeds the 512 MB safety limit.');
    entries.set(name, data);
  }
  if (cursor !== centralOffset + centralSize) throw new Error('The ZIP central directory size does not match its entries.');
  ranges.sort((left, right) => left.start - right.start);
  if (ranges.some((range, index) => index > 0 && ranges[index - 1].end > range.start)) throw new Error('ZIP file entries overlap.');
  return entries;
}

function remapAssetReferences(value: unknown, mapping: Map<string, { assetId: string; version: number }>): unknown {
  if (Array.isArray(value)) return value.map(item => remapAssetReferences(item, mapping));
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  const assetId = source.assetId;
  const version = source.version;
  const replacement = typeof assetId === 'string' && Number.isSafeInteger(version)
    ? mapping.get(assetId + '@' + String(version))
    : undefined;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(source)) result[key] = remapAssetReferences(item, mapping);
  if (replacement) {
    result.assetId = replacement.assetId;
    result.version = replacement.version;
  }
  return result;
}

async function writeManagedFile(root: string, relativePath: string, data: Buffer): Promise<void> {
  if (!safeArchivePath(relativePath)) throw new Error('A restored file path is unsafe.');
  const canonicalRoot = await fs.promises.realpath(root);
  const target = path.resolve(canonicalRoot, ...relativePath.split('/'));
  if (!isWithin(canonicalRoot, target)) throw new Error('A restored file path resolved outside its managed root.');
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const parent = await fs.promises.realpath(path.dirname(target));
  if (!isWithinOrEqual(canonicalRoot, parent)) throw new Error('A restored file directory resolved outside its managed root.');
  await fs.promises.writeFile(target, data, { flag: 'wx' });
}

function validateArchiveManifest(entries: Map<string, Buffer>, project: JinkyProjectRecord): JinkyProjectArchiveManifest {
  const manifestBuffer = entries.get('manifest.json');
  if (!manifestBuffer) throw new Error('The project backup is missing manifest.json.');
  const manifest = JSON.parse(manifestBuffer.toString('utf8')) as JinkyProjectArchiveManifest;
  if (manifest.schemaVersion !== 1 || manifest.projectId !== project.id || !Array.isArray(manifest.files) ||
      !Array.isArray(manifest.assets) || manifest.files.length > MAX_ARCHIVE_ENTRIES || manifest.assets.length > MAX_PROJECT_ASSETS) {
    throw new Error('The project backup manifest schema or project identity is invalid.');
  }
  const listed = new Map<string, ArchiveFileEntry>();
  let totalBytes = 0;
  for (const file of manifest.files) {
    if (!file || !safeArchivePath(file.path) || !allowedArchivePath(file.path) || file.path === 'manifest.json' ||
        !Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 0 || !/^[a-f0-9]{64}$/i.test(file.sha256) || listed.has(file.path)) {
      throw new Error('The project backup manifest contains an invalid or duplicate file entry.');
    }
    const data = entries.get(file.path);
    if (!data || data.length !== file.sizeBytes || crypto.createHash('sha256').update(data).digest('hex') !== file.sha256) {
      throw new Error('The project backup SHA-256 verification failed for ' + file.path + '.');
    }
    totalBytes += file.sizeBytes;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('The project backup expands beyond the 512 MB safety limit.');
    listed.set(file.path, file);
  }
  if (!listed.has('project.json')) throw new Error('The project backup manifest is missing project.json.');
  for (const filePath of listed.keys()) {
    if (isSensitiveFile(filePath)) throw new Error('Project backup contains a sensitive credential file and cannot be restored: ' + filePath);
    if (filePath.startsWith('history/sessions/') && !/^history\/sessions\/[0-9a-f-]{36}\/(session\.json|events\.jsonl)$/i.test(filePath)) throw new Error('Project backup contains an unexpected history path.');
    if (filePath.startsWith('checkpoints/') && !/^checkpoints\/[0-9a-f-]{36}\.json$/i.test(filePath)) throw new Error('Project backup contains an unexpected checkpoint path.');
  }
  if (entries.size !== listed.size + 1 || !entries.has('manifest.json') || [...entries.keys()].some(name => name !== 'manifest.json' && !listed.has(name))) {
    throw new Error('The ZIP entries do not exactly match the project backup manifest.');
  }
  const assetKeys = new Set<string>();
  const assetEntryNames = new Set<string>();
  for (const asset of manifest.assets) {
    const key = asset.assetId + '@' + asset.version;
    if (!asset || !validId(asset.assetId) || !Number.isSafeInteger(asset.version) || asset.version < 1 ||
        assetKeys.has(key) || !VALID_MEDIA_FAMILIES.has(asset.mediaFamily) || !VALID_ORIGINS.has(asset.origin) ||
        typeof asset.name !== 'string' || typeof asset.originalFileName !== 'string' || /[\\\/\u0000-\u001f\u007f]/.test(asset.originalFileName) ||
        !asset.source || typeof asset.source.studio !== 'string' || !safeArchivePath(asset.entryName) ||
        (!asset.entryName.startsWith('assets/') && !asset.entryName.startsWith('shared-assets/')) ||
        !listed.has(asset.entryName) || assetEntryNames.has(asset.entryName) ||
        (asset.licensing !== undefined && !VALID_LICENSE_STATUSES.has(asset.licensing.status))) {
      throw new Error('The project backup contains an invalid creative asset manifest entry.');
    }
    assetKeys.add(key);
    assetEntryNames.add(asset.entryName);
  }
  for (const filePath of listed.keys()) {
    if (filePath.startsWith('shared-assets/') && !assetEntryNames.has(filePath)) throw new Error('The project backup contains an unreferenced shared asset file.');
  }
  const projectAssetKeys = new Set((project.assets || []).map(reference => reference.assetId + '@' + reference.version));
  if (projectAssetKeys.size !== assetKeys.size || [...projectAssetKeys].some(key => !assetKeys.has(key))) {
    throw new Error('The project backup asset manifest does not match project.json references.');
  }
  return manifest;
}

async function restoreProjectArchive(buffer: Buffer): Promise<{ project: JinkyProjectRecord; importedAssetCount: number; restoredFileCount: number; restoredSessionCount: number; restoredCheckpointCount: number }> {
  const entries = readStoredZip(buffer);
  const projectBuffer = entries.get('project.json');
  if (!projectBuffer) throw new Error('The project backup is missing project.json.');
  const sourceProject = JSON.parse(projectBuffer.toString('utf8')) as JinkyProjectRecord;
  if (!sourceProject || sourceProject.schemaVersion !== 1 || !validId(sourceProject.id) ||
      typeof sourceProject.name !== 'string' || !sourceProject.name.trim() || sourceProject.name.length > 120 ||
      typeof sourceProject.description !== 'string' || sourceProject.description.length > 1000 ||
      typeof sourceProject.originalBrief !== 'string' || sourceProject.originalBrief.length > 12000 ||
      typeof sourceProject.summary !== 'string' || sourceProject.summary.length > 12000 ||
      typeof sourceProject.nextAction !== 'string' || sourceProject.nextAction.length > 2000 ||
      !['active', 'paused', 'archived'].includes(sourceProject.status) ||
      !Array.isArray(sourceProject.assets) || sourceProject.assets.length > MAX_PROJECT_ASSETS ||
      (sourceProject.lastCheckpointId !== null && !validId(sourceProject.lastCheckpointId))) {
    throw new Error('The project backup project.json schema is invalid.');
  }
  const manifest = validateArchiveManifest(entries, sourceProject);
  const checkpointIds = new Set<string>();
  const sessionIds = new Set<string>();
  for (const file of manifest.files) {
    const sessionMatch = file.path.match(/^history\/sessions\/([0-9a-f-]{36})\/(session\.json|events\.jsonl)$/i);
    if (sessionMatch) sessionIds.add(sessionMatch[1]);
    const checkpointMatch = file.path.match(/^checkpoints\/([0-9a-f-]{36})\.json$/i);
    if (checkpointMatch) checkpointIds.add(checkpointMatch[1]);
  }
  for (const sessionId of sessionIds) {
    const sessionPath = 'history/sessions/' + sessionId + '/session.json';
    const eventsPath = 'history/sessions/' + sessionId + '/events.jsonl';
    if (!entries.has(sessionPath) || !entries.has(eventsPath)) throw new Error('A history session is missing its metadata or event log.');
    const session = JSON.parse(entries.get(sessionPath)!.toString('utf8')) as { schemaVersion?: number; id?: string; projectId?: string };
    if (session.schemaVersion !== 1 || session.id !== sessionId || session.projectId !== sourceProject.id) throw new Error('A history session does not belong to the source project.');
    const eventLines = entries.get(eventsPath)!.toString('utf8').split(/\r?\n/).filter(Boolean);
    if (eventLines.length > 5000) throw new Error('A history session exceeds the 5,000-event restore limit.');
    for (const line of eventLines) {
      const event = JSON.parse(line) as { sessionId?: string; type?: string; data?: unknown };
      if (event.sessionId !== sessionId || typeof event.type !== 'string') throw new Error('A history event does not match its session.');
    }
  }
  for (const checkpointId of checkpointIds) {
    const checkpoint = JSON.parse(entries.get('checkpoints/' + checkpointId + '.json')!.toString('utf8')) as { id?: string; projectId?: string; sessionId?: string | null };
    if (checkpoint.id !== checkpointId || checkpoint.projectId !== sourceProject.id ||
        (checkpoint.sessionId !== null && checkpoint.sessionId !== undefined && !sessionIds.has(checkpoint.sessionId))) {
      throw new Error('A project checkpoint does not match the source project or its history sessions.');
    }
  }

  const restored = await createJinkyProjectRecord({
    name: (sourceProject.name + ' (Restored)').slice(0, 120),
    description: sourceProject.description,
    originalBrief: sourceProject.originalBrief,
  });
  const newId = restored.id;
  const directory = await getJinkyProjectDirectory(newId);
  const workspaceRoot = await getJinkyProjectWorkspaceRoot(newId);
  const assetsRoot = await getJinkyProjectAssetsRoot(newId);
  const mapping = new Map<string, { assetId: string; version: number }>();
  let restoredFileCount = 0;
  let restoredSessionCount = 0;
  let restoredCheckpointCount = 0;
  let currentProject = {
    ...restored,
    summary: sourceProject.summary,
    nextAction: sourceProject.nextAction,
    status: 'paused' as const,
    dirty: false,
    assets: [] as Array<{ assetId: string; version: number }>,
  };
  await writeJinkyProjectRecord(newId, currentProject);

  try {
    for (const file of manifest.files) {
      if (!file.path.startsWith('workspace/')) continue;
      await writeManagedFile(workspaceRoot, file.path.slice('workspace/'.length), entries.get(file.path)!);
      restoredFileCount += 1;
    }

    const registeredEntryNames = new Set(manifest.assets.map(asset => asset.entryName));
    for (const file of manifest.files) {
      if (!file.path.startsWith('assets/') || registeredEntryNames.has(file.path)) continue;
      await writeManagedFile(assetsRoot, file.path.slice('assets/'.length), entries.get(file.path)!);
      restoredFileCount += 1;
    }

    for (const asset of manifest.assets) {
      const data = entries.get(asset.entryName)!;
      const validatedAsset = validateJinkyProjectAssetPayload(asset.originalFileName, data);
      if (asset.extension && asset.extension.toLowerCase() !== validatedAsset.extension) throw new Error('A backup asset extension does not match its original filename.');
      if (asset.mediaFamily !== validatedAsset.mediaFamily && !(asset.mediaFamily === 'music' && validatedAsset.mediaFamily === 'audio')) throw new Error('A backup asset media family does not match its file signature.');
      const extension = validatedAsset.extension;
      if (!/^\.[a-z0-9]{1,10}$/i.test(extension)) throw new Error('A backup asset has an unsafe file extension.');
      const target = path.join(assetsRoot, crypto.randomUUID() + extension.toLowerCase());
      await fs.promises.writeFile(target, data, { flag: 'wx' });
      const registered = await registerCreativeAssetFile(target, assetsRoot, {
        name: asset.name,
        originalFileName: asset.originalFileName,
        mediaFamily: asset.mediaFamily,
        origin: asset.origin,
        source: {
          studio: asset.source.studio,
          projectId: newId,
          jobId: asset.source.jobId,
          takeId: asset.source.takeId,
          operation: asset.source.operation || 'project-backup-restore',
        },
        technical: asset.technical,
        licensing: asset.licensing,
      });
      const newReference = { assetId: registered.assetId, version: registered.version };
      mapping.set(asset.assetId + '@' + asset.version, newReference);
      currentProject = { ...currentProject, assets: [...currentProject.assets, newReference] };
      await writeJinkyProjectRecord(newId, currentProject);
      restoredFileCount += 1;
    }

    for (const file of manifest.files) {
      if (!file.path.startsWith('history/sessions/')) continue;
      const relative = file.path.slice('history/'.length);
      const sessionId = relative.split('/')[1];
      const data = entries.get(file.path)!;
      if (file.path.endsWith('/session.json')) {
        const session = JSON.parse(data.toString('utf8')) as Record<string, unknown>;
        session.projectId = newId;
        await writeManagedFile(path.join(directory, 'history'), relative, Buffer.from(JSON.stringify(session, null, 2) + '\n'));
        restoredSessionCount += 1;
      } else if (file.path.endsWith('/events.jsonl')) {
        const lines = data.toString('utf8').split(/\r?\n/).filter(Boolean).map(line => {
          const event = JSON.parse(line) as Record<string, unknown>;
          if (event.sessionId !== sessionId) throw new Error('A restored event log contains a mismatched session ID.');
          if (event.data && typeof event.data === 'object') event.data = remapAssetReferences(event.data, mapping);
          return JSON.stringify(event);
        });
        await writeManagedFile(path.join(directory, 'history'), relative, Buffer.from(lines.join('\n') + (lines.length ? '\n' : '')));
      }
      restoredFileCount += 1;
    }

    for (const file of manifest.files) {
      if (!file.path.startsWith('checkpoints/')) continue;
      const checkpoint = JSON.parse(entries.get(file.path)!.toString('utf8')) as Record<string, unknown>;
      checkpoint.projectId = newId;
      if (checkpoint.state && typeof checkpoint.state === 'object') checkpoint.state = remapAssetReferences(checkpoint.state, mapping);
      await writeManagedFile(directory, file.path, Buffer.from(JSON.stringify(checkpoint, null, 2) + '\n'));
      restoredCheckpointCount += 1;
      restoredFileCount += 1;
    }

    const remappedAssets = sourceProject.assets.map(reference => mapping.get(reference.assetId + '@' + reference.version));
    if (remappedAssets.some(reference => !reference)) throw new Error('A source project asset reference could not be remapped.');
    currentProject = {
      ...currentProject,
      description: sourceProject.description,
      originalBrief: sourceProject.originalBrief,
      summary: sourceProject.summary,
      nextAction: sourceProject.nextAction,
      lastCheckpointId: sourceProject.lastCheckpointId && checkpointIds.has(sourceProject.lastCheckpointId) ? sourceProject.lastCheckpointId : null,
      assets: remappedAssets as Array<{ assetId: string; version: number }>,
      status: 'paused',
      dirty: false,
    };
    const saved = await writeJinkyProjectRecord(newId, currentProject);
    return {
      project: saved,
      importedAssetCount: mapping.size,
      restoredFileCount,
      restoredSessionCount,
      restoredCheckpointCount,
    };
  } catch (error) {
    try {
      const partial = await getJinkyProjectRecord(newId);
      await writeJinkyProjectRecord(newId, {
        ...partial,
        status: 'paused',
        summary: 'Backup restore was incomplete. Existing restored files and registered assets were preserved.',
        nextAction: 'Review the restore error and inspect this partial project before continuing.',
        dirty: true,
      });
    } catch { /* preserve the original restore error */ }
    throw new Error('Project restore stopped after creating project ' + newId + ': ' + (error instanceof Error ? error.message : 'unknown restore error'));
  }
}

export function registerJinkyProjectArchiveServices(app: Express, deps: JinkyProjectArchiveServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await runProjectTool(req.params.projectId, req.body?.tool, req.body?.input)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Tool failed.' }); }
  });
  app.get('/api/jinky/blender/preset-status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    return res.json(await blenderPresetStatus());
  });
  app.post('/api/jinky/projects/:projectId/blender/preset', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await createBlenderPreset(req.params.projectId, req.body?.mode)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Blender preset failed.' }); }
  });
  app.post('/api/jinky/projects/:projectId/game-starter/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (typeof req.body?.title !== 'string' || !req.body.title.trim() || req.body.title.length > 100) return res.status(400).json({ error: 'Enter a title up to 100 characters.' });
    try {
      await getJinkyProjectRecord(req.params.projectId);
      const entries: ZipEntry[] = Object.entries(buildPlatformer(req.body.title)).map(([name, text]) => {
        const buffer = Buffer.from(text, 'utf8');
        return { name, buffer, size: buffer.length, crc: crc32Buffer(buffer), offset: 0 };
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="platformer.zip"');
      res.setHeader('Cache-Control', 'no-store');
      await writeStoredZip(res, entries);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Export failed.' });
    }
  });
  app.post('/api/jinky/projects/:projectId/workspace/files', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.status(201).json(await createWorkspaceText(req.params.projectId, req.body?.path, req.body?.content)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'File creation failed.' }); }
  });
  app.get('/api/jinky/projects/:projectId/workspace/files', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await listWorkspaceFiles(req.params.projectId)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Workspace unavailable.' }); }
  });
  app.get('/api/jinky/projects/:projectId/workspace/text', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await readWorkspaceText(req.params.projectId, req.query.path)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'File unavailable.' }); }
  });

  app.post('/api/jinky/projects/:projectId/website/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project ID.' });
    const input = req.body?.draft;
    if (!input || typeof input.title !== 'string' || typeof input.tagline !== 'string' ||
        !Array.isArray(input.sections) || input.sections.length > 20 ||
        input.title.length > 500 || input.tagline.length > 20000 ||
        input.sections.some((v: any) => !v || typeof v.heading !== 'string' || typeof v.body !== 'string' || v.heading.length > 500 || v.body.length > 50000)) {
      return res.status(400).json({ error: 'Invalid website draft.' });
    }
    try {
      const project = await getJinkyProjectRecord(req.params.projectId);
      const plan = readWebsiteAssetPlan(req.body?.plan);
      const extensions: Parameters<typeof buildWebsite>[2] = {};
      const media: ZipEntry[] = [];
      const resolved = new Map<string, string>();
      for (const [role, ref] of Object.entries(plan)) {
        if (!project.assets.some(a => a.assetId === ref.assetId && a.version === ref.version)) throw new Error('Asset is not linked to this project: ' + role);
        const { record, filePath } = await resolveCreativeAssetFile(ref.assetId, ref.version);
        const typedRole = role as keyof typeof plan;
        if (!acceptsWebsiteAsset(typedRole, record.mediaFamily) || !/^[a-z0-9]{2,5}$/i.test(record.extension)) throw new Error('Unsupported asset for ' + role);
        extensions[typedRole] = record.extension;
        resolved.set(role, filePath);
      }
      const built = buildWebsite(input as WebsiteDraft, plan, extensions);
      for (const asset of built.requiredAssets) {
        const filePath = resolved.get(asset.role)!;
        const stat = await fs.promises.stat(filePath);
        media.push({ name: asset.fileName, filePath, size: stat.size, crc: await crc32File(filePath), offset: 0 });
      }
      const files: ZipEntry[] = Object.entries(built.files).map(([name, content]) => {
        const buffer = Buffer.from(content, 'utf8');
        return { name, buffer, size: buffer.length, crc: crc32Buffer(buffer), offset: 0 };
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="jinky-website.zip"');
      res.setHeader('Cache-Control', 'no-store');
      await writeStoredZip(res, [...files, ...media]);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Website export failed.' });
    }
  });
  app.get('/api/jinky/projects/:projectId/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project backup export is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const archive = await createProjectArchive(req.params.projectId);
      const safeName = archive.project.name.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'Jinky-Project';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="' + safeName + '.panelforge-project.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-PanelForge-Excluded-File-Count', String(archive.excluded.length));
      await writeStoredZip(res, archive.entries);
      return undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Project backup export failed.';
      if (res.headersSent) {
        res.destroy(error instanceof Error ? error : new Error(message));
        return undefined;
      }
      return res.status(503).json({ error: message });
    }
  });

  app.post('/api/jinky/projects/import',
    (req, res, next) => {
      if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project backup restore is available only on this PC.' });
      return next();
    },
    express.raw({ type: ['application/zip', 'application/octet-stream'], limit: '512mb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'Choose a valid PanelForge project ZIP backup.' });
      try {
        const restored = await restoreProjectArchive(req.body);
        return res.status(201).json({
          project: restored.project,
          importedAssetCount: restored.importedAssetCount,
          restoredFileCount: restored.restoredFileCount,
          restoredSessionCount: restored.restoredSessionCount,
          restoredCheckpointCount: restored.restoredCheckpointCount,
          message: 'Project backup restored as a new isolated project. Existing projects were not overwritten.',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Project backup restore failed.';
        return res.status(400).json({ error: message });
      }
    },
  );
}

``````


## src/components/jinky/JinkyCreativeRoutePlanner.tsx

``````text
import React, { useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string }> = ({ initialBrief }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <p className="mt-2 text-[10px] text-slate-400">Suggest studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability here describes implementation, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setRoutes(null); }} maxLength={12000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <button type="button" disabled={!brief.trim()} onClick={() => setRoutes(planCreativeRequest(brief))} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
  </details>;
};

``````


## src/components/jinky/JinkyGameStarter.tsx

``````text
import React, { useMemo, useState } from 'react';
import { buildPlatformer } from '../../../server/services/jinky-game-starter.ts';

export const JinkyGameStarter: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [title, setTitle] = useState('Platform adventure');
  const [show, setShow] = useState(false);
  const [notice, setNotice] = useState('');
  const files = useMemo(() => buildPlatformer(title), [title]);
  const preview = useMemo(() => files['index.html'].replace('<script src="game.js"></script>', () => '<script>' + files['game.js'] + '</script>'), [files]);
  const exportGame = async () => {
    setNotice('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/game-starter/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Export failed.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a'); a.href = url; a.download = 'platformer.zip'; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      try { await record('game.starter.exported', { title }); setNotice('ZIP prepared.'); }
      catch { setNotice('ZIP prepared, but history recording failed.'); }
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Export failed.'); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">2D platformer starter</summary>
    <p className="mt-2 text-[10px] text-slate-400">An offline Canvas starter with keyboard and touch controls. This is a fixed template, not model-generated game logic.</p>
    <label className="block text-xs text-slate-300">Game title<input value={title} maxLength={100} onChange={e => setTitle(e.target.value)} className="mt-1 w-full bg-[#0B0F15] p-1" /></label>
    <div className="mt-2 flex gap-2">
      <button type="button" onClick={() => setShow(!show)} className="rounded border border-slate-600 px-2 py-1 text-xs">{show ? 'Close preview' : 'Open preview'}</button>
      <button type="button" onClick={() => void exportGame()} className="rounded border border-slate-600 px-2 py-1 text-xs">Export ZIP</button>
    </div>
    {show && <iframe title="Isolated platformer preview" sandbox="allow-scripts" srcDoc={preview} className="mt-2 h-96 w-full rounded border border-slate-700" />}
    {notice && <p role="status" className="text-xs text-slate-400">{notice}</p>}
  </details>;
};

``````


## src/components/jinky/JinkyWebsiteAssetPlanner.tsx

``````text
import { JinkyWebsitePreview } from './JinkyWebsitePreview.tsx';
import type { WebsiteDraft } from '../../../server/services/jinky-website-builder.ts';
import React, { useEffect, useState } from 'react';
import { acceptsWebsiteAsset, readWebsiteAssetPlan, WEBSITE_ASSET_ROLES, type WebsiteAssetPlan, type WebsiteAssetRole } from '../../../server/services/jinky-website-assets.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';

const LABELS: Record<WebsiteAssetRole, string> = {
  hero: 'Hero image', illustration: 'Supporting image', animation: 'Animation',
  'background-video': 'Background video', audio: 'Audio',
};

interface Props {
  projectId: string;
  sessionId: string;
  assets: JinkyProjectAsset[];
  loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  savePlan: (plan: WebsiteAssetPlan) => Promise<void>;
  saveDraft: (draft: WebsiteDraft, plan: WebsiteAssetPlan) => Promise<void>;
}

export const JinkyWebsiteAssetPlanner: React.FC<Props> = ({ projectId, sessionId, assets, loadHistory, savePlan, saveDraft }) => {
  const [plan, setPlan] = useState<WebsiteAssetPlan>({});
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setPlan({});
    setDirty(false);
    setMessage('');
    if (!sessionId) return;
    void loadHistory(projectId, sessionId).then(events => {
      if (cancelled) return;
      const last = [...events].reverse().find(event => event.type === 'website.assets.planned' || event.type === 'website.draft.saved');
      setPlan(readWebsiteAssetPlan(last?.data.plan));
      setReady(true);
    }).catch(() => { if (!cancelled) setMessage('Could not restore the website asset plan. Reload the session to retry.'); });
    return () => { cancelled = true; };
  }, [projectId, sessionId, loadHistory]);

  const select = (role: WebsiteAssetRole, value: string) => {
    const next = { ...plan };
    if (!value) delete next[role];
    else {
      const [assetId, version] = value.split('@');
      next[role] = { assetId, version: Number(version) };
    }
    setPlan(next);
    setDirty(true);
    setMessage('');
  };

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await savePlan(plan);
      setDirty(false);
      setMessage('Website asset plan saved to this history session.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the asset plan.');
    } finally { setSaving(false); }
  };

  return (
    <>
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-xs text-slate-200">Website asset planning</summary>
      <p className="mt-2 text-[10px] text-slate-400">Assign linked project assets to website roles. Plans pin exact versions and are saved in the current history session. This does not generate a website yet.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {WEBSITE_ASSET_ROLES.map(role => {
          const candidates = assets.filter(asset => acceptsWebsiteAsset(role, asset.mediaFamily as Parameters<typeof acceptsWebsiteAsset>[1]));
          const ref = plan[role];
          const value = ref ? ref.assetId + '@' + ref.version : '';
          const missing = Boolean(value && !candidates.some(asset => asset.assetId + '@' + asset.version === value));
          return <label key={role} className="text-[10px] text-slate-400">{LABELS[role]}
            <select value={value} disabled={!ready || saving} onChange={event => select(role, event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1.5 text-slate-200">
              <option value="">Not assigned</option>
              {missing && <option value={value}>Unavailable project reference</option>}
              {candidates.map(asset => <option key={asset.assetId + '@' + asset.version} value={asset.assetId + '@' + asset.version}>{asset.name} · v{asset.version} · {asset.licensing?.status ?? 'unverified'}</option>)}
            </select>
          </label>;
        })}
      </div>
      <button type="button" disabled={!ready || !dirty || saving} onClick={() => void save()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{saving ? 'Saving…' : 'Save asset plan'}</button>
      {message && <p role="status" className="mt-1 text-[10px] text-slate-300">{message}</p>}
    </details>
    <JinkyWebsitePreview assets={assets} projectId={projectId} sessionId={sessionId} plan={plan} loadHistory={loadHistory} saveDraft={saveDraft} />
    </>
  );
};

``````


## src/components/jinky/JinkyWebsitePreview.tsx

``````text
import React, { useEffect, useMemo, useState } from 'react';
import { buildWebsite, type WebsiteDraft } from '../../../server/services/jinky-website-builder.ts';
import type { WebsiteAssetPlan } from '../../../server/services/jinky-website-assets.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';

interface Props {
  projectId: string;
  sessionId: string;
  plan: WebsiteAssetPlan;
  assets: JinkyProjectAsset[];
  loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  saveDraft: (draft: WebsiteDraft, plan: WebsiteAssetPlan) => Promise<void>;
}

function readDraft(value: unknown): WebsiteDraft | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Record<string, unknown>;
  if (typeof d.title !== 'string' || typeof d.tagline !== 'string' || !Array.isArray(d.sections)) return null;
  const sections = d.sections.filter((s): s is { heading: string; body: string } =>
    Boolean(s && typeof s === 'object' && typeof s.heading === 'string' && typeof s.body === 'string'));
  return { title: d.title, tagline: d.tagline, sections };
}

export const JinkyWebsitePreview: React.FC<Props> = ({ projectId, sessionId, plan, assets, loadHistory, saveDraft }) => {
  const [draft, setDraft] = useState<WebsiteDraft>({ title: '', tagline: '', sections: [{ heading: '', body: '' }] });
  const [width, setWidth] = useState('desktop');
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setMessage('');
    setDraft({ title: '', tagline: '', sections: [{ heading: '', body: '' }] });
    if (sessionId) void loadHistory(projectId, sessionId).then(events => {
      if (cancelled) return;
      const last = [...events].reverse().find(e => e.type === 'website.draft.saved');
      const restored = readDraft(last?.data.draft);
      if (restored) setDraft(restored);
      setReady(true);
    }).catch(() => { if (!cancelled) setMessage('Could not restore the draft. Reload the session to retry.'); });
    return () => { cancelled = true; };
  }, [projectId, sessionId, loadHistory]);

  const [media, setMedia] = useState<Record<string, string>>({});
  const [mediaNotice, setMediaNotice] = useState('');
  const mediaKey = JSON.stringify([plan, assets.map(a => [a.assetId, a.version, a.mimeType, a.sizeBytes])]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setMedia({});
    setMediaNotice('');
    void (async () => {
      const resolved: Record<string, string> = {};
      const warnings: string[] = [];
      for (const [role, ref] of Object.entries(plan)) {
        const asset = assets.find(a => a.assetId === ref.assetId && a.version === ref.version);
        if (!asset || asset.sizeBytes > 32 * 1024 * 1024 || !/^(image\/(png|jpeg|webp|gif|avif|bmp)|audio\/[a-z0-9.+-]+|video\/(mp4|webm))$/i.test(asset.mimeType)) {
          warnings.push(role + ': unavailable, unsupported or over the 32 MB preview limit');
          continue;
        }
        try {
          const response = await fetch('/api/creative-assets/' + ref.assetId + '/' + ref.version + '/content', { signal: controller.signal });
          if (!response.ok) throw new Error('Asset unavailable');
          const blob = await response.blob();
          const url = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Could not read asset'));
            reader.readAsDataURL(blob);
          });
          resolved[role] = url;
        } catch { warnings.push(role + ': could not load'); }
      }
      if (!cancelled) { setMedia(resolved); setMediaNotice(warnings.join('; ')); }
    })();
    return () => { cancelled = true; controller.abort(); };
    // The key tracks the exact pinned versions and relevant metadata.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaKey]);

  const html = useMemo(() => {
    const extensions: Parameters<typeof buildWebsite>[2] = {};
    for (const role of Object.keys(media)) extensions[role as keyof typeof extensions] = 'bin';
    const built = buildWebsite(draft, plan, extensions);
    let page = built.files['index.html'].replace('<link rel="stylesheet" href="styles.css">', '<style>' + built.files['styles.css'] + '</style>');
    for (const asset of built.requiredAssets) {
      const url = media[asset.role];
      if (url) page = page.replace('src="' + asset.fileName + '"', () => 'src="' + url + '"');
    }
    return page;
  }, [draft, plan, media]);

  const [brief, setBrief] = useState('');
  const [proposal, setProposal] = useState<WebsiteDraft | null>(null);
  const [generating, setGenerating] = useState(false);
  const propose = async () => {
    setGenerating(true);
    setProposal(null);
    setMessage('');
    try {
      const response = await fetch('/api/jinky/website/propose', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, brief }),
      });
      const result = await response.json() as { draft?: WebsiteDraft; error?: string };
      if (!response.ok || !result.draft) throw new Error(result.error || 'Proposal failed.');
      setProposal(result.draft);
      setMessage('Proposal ready for review. Your current draft has not changed.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Proposal failed.'); }
    finally { setGenerating(false); }
  };
  const [exporting, setExporting] = useState(false);
  const exportWebsite = async () => {
    setExporting(true);
    setMessage('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/website/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft, plan }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error || 'Website export failed.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'jinky-website.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage('Website ZIP prepared with linked media. Review asset licences before publishing.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Website export failed.'); }
    finally { setExporting(false); }
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveDraft(draft, plan);
      setMessage('Draft and current asset plan saved to this session.');
    } catch { setMessage('Could not save the draft.'); }
    finally { setSaving(false); }
  };

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Website draft and responsive preview</summary>
    <p className="mt-2 text-[10px] text-slate-400">Edit structured copy to preview an original static page. Linked media is loaded by pinned version for preview (up to 32 MB per asset). Use the proposal action to request local model copy, then review before applying. Saving records the draft and current asset plan in project history.</p>
    <div className="mt-2 grid gap-2">
      <div className="rounded border border-slate-700 p-2">
        <label className="text-[10px] text-slate-400">Website instructions for local Jinky
          <textarea value={brief} maxLength={12000} onChange={e => setBrief(e.target.value)} placeholder="Describe the audience, page content and design direction." className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <button type="button" disabled={!ready || generating || !brief.trim()} onClick={() => void propose()} className="rounded border border-slate-600 px-2 py-1 text-[10px] disabled:opacity-40">{generating ? 'Generating…' : 'Propose copy with Jinky'}</button>
        {proposal && <div className="mt-2 space-y-2 text-xs text-slate-200">
          <p><strong>{proposal.title}</strong></p><p>{proposal.tagline}</p>
          {proposal.sections.map((section, i) => <div key={i}><strong>{section.heading}</strong><p>{section.body}</p></div>)}
          <p className="text-[10px] text-slate-400">Applying replaces the current editable draft. Save separately to retain it in history.</p>
          <button type="button" onClick={() => { setDraft(proposal); setProposal(null); setMessage('Proposal applied to editor. Save to retain it.'); }} className="rounded border border-slate-600 px-2 py-1">Apply proposal</button>
          <button type="button" onClick={() => setProposal(null)} className="ml-2 text-slate-400">Discard</button>
        </div>}
      </div>
      <label className="text-[10px] text-slate-400">Website title
        <input value={draft.title} disabled={!ready} onChange={e => setDraft({ ...draft, title: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
      </label>
      <label className="text-[10px] text-slate-400">Introductory text
        <textarea value={draft.tagline} disabled={!ready} onChange={e => setDraft({ ...draft, tagline: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
      </label>
      {draft.sections.map((section, i) => <div key={i} className="rounded border border-slate-700 p-2">
        <label className="text-[10px] text-slate-400">Section heading
          <input value={section.heading} disabled={!ready} onChange={e => setDraft({ ...draft, sections: draft.sections.map((s, n) => n === i ? { ...s, heading: e.target.value } : s) })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-400">Section text
          <textarea value={section.body} disabled={!ready} onChange={e => setDraft({ ...draft, sections: draft.sections.map((s, n) => n === i ? { ...s, body: e.target.value } : s) })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <button type="button" disabled={!ready} onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, n) => n !== i) })} className="text-[10px] text-slate-400">Remove section</button>
      </div>)}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!ready || draft.sections.length >= 20} onClick={() => setDraft({ ...draft, sections: [...draft.sections, { heading: '', body: '' }] })} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Add section</button>
        <button type="button" disabled={!ready || saving} onClick={() => void save()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Save draft</button>
        <button type="button" disabled={!ready || exporting || !draft.title.trim()} onClick={() => void exportWebsite()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">{exporting ? 'Exporting…' : 'Export website ZIP'}</button>
        <label className="text-[10px] text-slate-400">Preview width
          <select value={width} onChange={e => setWidth(e.target.value)} className="ml-2 rounded bg-[#0B0F15] p-1 text-slate-200">
            <option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Mobile</option>
          </select>
        </label>
      </div>
      <div className="overflow-auto">
        <iframe title="Isolated website draft preview" sandbox="" srcDoc={html} style={{ width: width === 'mobile' ? 375 : width === 'tablet' ? 768 : 1280, maxWidth: 'none', height: 360, border: '1px solid #475569', background: 'white' }} />
      </div>
      {mediaNotice && <p role="status" className="text-[10px] text-amber-300">{mediaNotice}</p>}
      {message && <p role="status" className="text-[10px] text-slate-300">{message}</p>}
    </div>
  </details>;
};

``````


## AGENTS.md

``````text
# AI Assistant Rules for PanelForge

> **Mandatory first read:** `AI_START_HERE.md`. It defines the required reading order for every AI agent.


## Mandatory change records

Current project records live under `docs/project/`; compliance/reference documents live under `docs/reference/`; historical exact-source snapshots live under `docs/retrospective/code-archives/`. Do not recreate root-level copies.
1. Read `docs/project/PROJECT_CHANGELOG.md` before starting any task that may change this repository.
2. For every task that changes files, append a timestamped versioned entry (`vX.Y.Z`) to `docs/project/PROJECT_CHANGELOG.md` with a clear description of what changed and why, and a list of affected files.
3. Store exact complete contents of every created or modified project file in the matching version section of `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE.md`. The changelog and archive are self-referential record files; their version entries describe their own updates instead of embedding themselves. Keep the main changelog descriptive; do not paste source code into it.
4. Preserve historical records. Never claim a dependency or download was installed unless local files or installer logs confirm it.

## Issue and fix history
1. Keep `docs/project/PROJECT_ISSUES_AND_FIXES.md` as an additive record of project bugs, regressions, and assistant/workspace errors that affect the build.
2. For each issue, record the observed symptom, evidence/root cause when known, each attempted fix, affected files or version, and current status.
3. Treat a code change as an attempted fix until validation supports it. Do not mark it confirmed merely because the code was changed or a build passed. Mark user-visible behavior confirmed only after the user says it works or equivalent direct runtime evidence exists.
4. If the user reports that a fix did not work, append that outcome to the same issue and mark the attempt failed/unresolved; retain the earlier attempt and its evidence. When a later fix is confirmed, identify that specific change as the fix that worked.
5. Keep uncertain causes labeled as hypotheses. Never rewrite history to make an unsuccessful attempt appear successful.

## Phase delivery records
1. Maintain `docs/project/PHASE_DELIVERY_LOG.md` with the affected file list for each phase and the current uncommitted GitHub upload batch.
2. Derive file lists from changelog entries; distinguish completed/uploaded history from the current local pending batch. Never say files were uploaded unless GitHub status or the user confirms it.
3. At each phase boundary, report that phase's complete file list to the user. Keep downloaded/runtime/model files excluded from source upload lists unless explicitly intended and approved.

## Dependency and download inventory
Approved PanelForge features may install required npm packages cleanly via `npm install` (preferring lightweight headless or runtime-only packages over duplicate browser downloads when local browsers exist). Whenever a task adds, removes, upgrades, or downloads a dependency or model, update `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` in that same task. Append a timestamped entry with the name and version, reason, source URL or registry, destination, and whether it was installed/downloaded or only declared. Preserve previous entries. If no dependency changed, say so in the changelog and do not add a redundant inventory entry.

## Cross-project transfers
Keep `C:\Gina_AI` files, `.gguf` models, and `llama-server.exe` strictly untouched in place unless explicitly instructed otherwise. Before moving/copying project files into PanelForge, record the source project address, exact source and destination paths, dependencies, and transfer status in `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md`. Update the ledger after each transfer and record whether dependencies were already present or installed. Keep inspected source projects unchanged unless the user explicitly requests edits there.

## Product naming
Always refer to the local SDXL studio exclusively as **Jinkymark Render Studio** and the backend as **SD WebUI Forge**. Do not use external third-party UI wrapper names.

## Truthful telemetry and assistant identity
- Never simulate, estimate, or substitute sensor-panel readings, FPS/frame time, AI activity, token counts, costs, timing, or background work. If a real source is absent, stale, or stopped, show unavailable and explain the source state.
- The planned local coding assistant is named **Jinky**. Do not use the brand name from the legacy Gina_AI HTML chat reference in PanelForge UI or active project guidance. That file is a design reference only; do not copy its scripted stream or demo counters as live functionality.

## Live background activity logs (project-wide rule)
- Every feature and workspace in PanelForge MUST surface real-time, chronological background activity logs modeled on Jinky's **Live Action Feed** (live elapsed timer during runs, stage/step indicator, severity tone, expandable details, Clear, and Collapse/Expand).
- **Features with a preview window** (such as GIF Story Maker, Jinkymark Render Studio, Vector & Textures, Designer, Gauge Studio, Font Studio): dock the live logs and execution telemetry cleanly **inside** the preview window container itself rather than spawning a separate external log drawer.
- **Features without a preview window** (such as PC Bridge, Sensors): include a dedicated Jinky-style **Live Action Feed / Log Window** inside the workspace so background polling, hardware hooks, errors, and state changes are always visible live.
- Never fabricate log lines or timing; log real actions, requests, responses, warnings, and errors as they happen.


## Connected creative ecosystem and shared assets
- Treat PanelForge as a connected creative ecosystem: compatible outputs from one studio must be reusable in other studios through a shared, versioned asset contract.
- Before implementing any studio hand-off, read `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` and follow its asset identity, versioning, provenance, capability, conversion, dependency and recovery rules.
- Never move, overwrite, flatten, transcode or delete a source asset silently. Preserve originals; conversions create derived assets with recorded lineage and settings.
- Projects must pin exact asset versions. Warn before deleting/replacing referenced assets and never silently update downstream projects or regenerate them.
- Every studio must declare supported media types, formats and import/reference/edit/export capabilities. Do not expose unsupported hand-off actions.
- Keep specialist studio projects independently editable. A Creative Project coordinates references; it must not replace native studio project formats.
- Integrate studios through shared asset references, not ad-hoc temporary paths or bespoke pairwise shortcuts.
- Phase 19 Video Studio remains the final implementation stage on standby. Phase 24 Asset Library/global shell remains undecided; architecture design does not authorise its implementation.
- Licensing work remains deferred as separately agreed. Do not add licence implementation or claim commercial clearance while documenting or implementing asset plumbing.


## Mandatory suggestion-to-handover continuity
- Record every material project suggestion, recommendation, scope/architecture/sequence decision, approval, rejection, deferral and next step in the repository during the same work session. Do not leave project-critical decisions only in chat.
- Label status accurately: proposed, recommended, approved, deferred, rejected, implemented or validated. Never treat a recommendation as approved without evidence.
- Each meaningful work batch and stopping point must record what was inspected, decided, changed, not changed, tested, not tested, blocked, and the exact next action.
- Record exact paths, branch/commit, dependencies/models/downloads/transfers, validation evidence and remaining checks. Distinguish repository-confirmed facts from assumptions.
- Use the roadmap, relevant specifications, changelog, phase delivery log, issue history, dependency/transfer ledgers and exact-snapshot archive as appropriate. Do not create noise for casual conversation; record anything whose loss could change what is built, why, when, how it is tested or what happens next.
- Before resuming after interruption, read the latest handover and relevant rules/specifications, then verify the repository branch and head commit.


## Applies to every AI used on this project
- These rules apply to every AI system the user chooses to use with PanelForge: ChatGPT, Codex, other coding agents, local models/agents, cloud assistants, IDE agents, and AI services used for research, design, code, documentation, testing or review. No AI is exempt because of vendor, model, interface, hosting location or capability.
- Treat this file, the current roadmap, relevant specifications and `docs/WORK_SESSION_HANDOVER.md` as the project operating contract. Any AI contributing to the project must read the applicable records before acting and must leave the repository more recoverable, not less.
- Every AI must record material suggestions before they are lost, preserve the user's exact approval/deferral/rejection, and update the handover after meaningful actions and before stopping. Do not rely on another AI, a chat transcript, hidden memory or a later agent to document the work.
- AI agents must coordinate through Git history and the handover: verify branch/head and working-tree state before writing; inspect recent commits for concurrent changes; never overwrite another agent's work; report conflicts and reconcile them explicitly.
- Do not claim another AI has read, changed, tested, committed or validated anything unless repository evidence or direct user confirmation supports the claim. Separate each agent's proposed, performed and verified work.
- User-selected AI tools may have different capabilities and access. If an agent cannot inspect or update required records, it must state that limitation and provide the exact proposed handover/documentation for an authorized agent or the user to apply; it must not silently proceed as though the rule was satisfied.


## Project-wide UI explanations and discoverability
- Follow `docs/UI_EXPLANATION_STANDARDS.md` for every existing and future workspace, tab, section, setting, button, selector, status and workflow.
- Explain what an item is, what it does and when/why it is useful using the lightest suitable pattern: tab/section description, inline helper text, mouseover/focus tooltip, contextual Help or fuller guide.
- Audit existing UI incrementally as well as documenting new features. When touching a feature, improve missing or unclear descriptions in the affected area and record adjacent omissions; never claim a full audit without evidence.
- Do not rely on hover-only text for essential instructions, warnings, licence conditions or accessibility-critical information. Keep explanations accurate, concise, keyboard-accessible where supported, and consistent with Help and the feature catalogue.
- Treat explanation coverage as part of feature acceptance and final UI review. The user-provided Local GGUF Model Selector tooltip is the reference example.


## Server TypeScript source layout
- Keep the repository root limited to the required runtime/build entry points `server.ts` and `vite.config.ts`; do not add new server service modules at root.
- Put server-only TypeScript service modules in `server/services/`. Keep sibling service imports relative within that directory; import shared frontend types from `../../src/types/`.
- Keep React UI and shared client types under `src/`, tests under `tests/`, and package/workflow configuration in their existing root/configuration locations.
- When moving a source module, update every server, frontend, test, script, TypeScript config, documentation and workflow reference in the same change. Run TypeScript validation, relevant tests and the production build before calling the move complete.
- Do not move `server.ts` or `vite.config.ts` without first proving the runtime/build entry points and deployment scripts have been updated and validated.

``````


## AI_START_HERE.md

``````text
# PanelForge — AI Start Here

**Mandatory entry point for every AI agent, coding assistant, IDE agent, local model or external service.** This is an index, not a replacement for project rules.

## Required reading order before project work
1. [AGENTS.md](AGENTS.md) — mandatory rules for every AI, including scope, safety, documentation, versioning, archive, validation and handover requirements.
2. [Work-session handover](docs/WORK_SESSION_HANDOVER.md) — latest checkpoint, approved scope, exact status, blockers and next action.
3. [Current build roadmap](docs/project/BUILD_ROADMAP.md) — phase order and approved/deferred scope.
4. [Project changelog](docs/project/PROJECT_CHANGELOG.md) — latest entries and relevant history.
5. Relevant active specifications in this folder; for Jinky work read [Phase 23 specification](docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md), for AudioDeck read [Phase 21 plan](docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md).
6. [Issue and fix register](docs/project/PROJECT_ISSUES_AND_FIXES.md) — relevant unresolved issues and prior failed attempts.
7. [Feature catalogue](docs/project/PROJECT_FEATURE_CATALOG.md) — accurate user-facing capability/status claims.
8. [Dependency/download inventory](docs/project/DEPENDENCIES_AND_DOWNLOADS.md) and [transfer ledger](docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md) before dependency, model, download, copy or transfer work.
9. [Connected creative ecosystem](docs/CONNECTED_CREATIVE_ECOSYSTEM.md) before shared-asset/cross-studio work.
10. [UI explanation standard](docs/UI_EXPLANATION_STANDARDS.md) before user-facing UI changes.

## Source-code map before editing
- Read [Source code layout](docs/reference/SOURCE_CODE_LAYOUT.md) before moving modules or changing server/frontend/test imports.
- Server runtime entry: `server.ts`; Vite config: `vite.config.ts`; server-only modules: `server/services/`; UI and shared types: `src/`; automated tests: `tests/`.

## Always follow these rules
- Repository contents and verified Git history are the source of truth, not chat or assumptions.
- Verify repository, branch, head and recent commits before writing; coordinate through Git history and handover.
- Preserve the user's exact approval, rejection and deferral. Recommendations are not approvals.
- Do not expand scope, reorder phases, acquire dependencies/models or start deferred work without required approval.
- Never modify Gina_AI reference files or model binaries. Keep changes inside approved project boundaries.
- Use explicit allowlists and bounded operations; never execute model-generated shell commands or arbitrary code.
- Preserve original assets, provenance, rights and pinned versions. Never silently overwrite, move, delete or transform source assets.
- Record material decisions and changes in the same session. Follow AGENTS for changelog, issue/delivery records and exact-source archives.
- Report only validation actually performed; distinguish source review, Git writes, CI, local tests/builds and user-confirmed Windows runtime behaviour.
- Before stopping, update the [handover](docs/WORK_SESSION_HANDOVER.md) with commit, paths, status, validation, blockers and exact next action.
- If access or capability prevents compliance, state the limitation and do not claim work was completed.

## Document map

- [Project overview](docs/PROJECT_OVERVIEW.md) — product purpose, current user-facing capabilities and licence pointers.
- [Current project records](docs/project/README.md) · [Reference documents](docs/reference/README.md) · [Retrospective records](docs/retrospective/README.md)
- [Exact-source archives](docs/retrospective/code-archives/README.md)
- [Installation guide](docs/user-guides/INSTALL.txt)

Historical archives are audit evidence, not current instructions. Consult only the relevant version after checking current source and changelog.

``````


## docs/README.md

``````text
# Documentation index

- [AI Start Here](../AI_START_HERE.md) — mandatory AI entry point.
- [Project overview](PROJECT_OVERVIEW.md) — product overview and user-facing capabilities.
- [Work-session handover](WORK_SESSION_HANDOVER.md)
- [Phase 21 Unified AudioDeck plan](PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md)
- [Phase 21 Windows acceptance checklist](PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md)
- [Phase 23 Jinky specification](PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md)
- [Connected Creative Ecosystem](CONNECTED_CREATIVE_ECOSYSTEM.md)
- [UI explanation standards](UI_EXPLANATION_STANDARDS.md)
- [Source code layout](reference/SOURCE_CODE_LAYOUT.md) — current server, frontend, tests and configuration paths.
- [Current project records](project/README.md)
- [Reference documents](reference/README.md)
- [Retrospective records](retrospective/README.md)

``````


## docs/project/README.md

``````text
# Current project records

- [Build roadmap](BUILD_ROADMAP.md)
- [Project changelog](PROJECT_CHANGELOG.md)
- [Phase delivery log](PHASE_DELIVERY_LOG.md)
- [Issues and fixes](PROJECT_ISSUES_AND_FIXES.md)
- [Feature catalogue](PROJECT_FEATURE_CATALOG.md)
- [Dependencies and downloads](DEPENDENCIES_AND_DOWNLOADS.md)
- [Cross-project transfer ledger](CROSS_PROJECT_TRANSFER_LEDGER.md)


## Source layout

- [Source code layout](../reference/SOURCE_CODE_LAYOUT.md) — authoritative locations and import conventions for server modules, UI, tests and configuration.

``````


## docs/project/BUILD_ROADMAP.md

``````text
# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

**Decision:** Agreed architecture direction; documentation/design only. Runtime implementation is not started by this entry.

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

### Architectural requirements
- Establish a shared asset registry/library with stable IDs, exact versions, content hashes, provenance, technical metadata and availability state.
- Preserve originals and native studio projects. Cross-studio use references an exact version; copying, conversion and replacement are explicit operations that create traceable derived versions.
- Each studio declares supported media families, formats, constraints and import/reference/edit/export capabilities.
- Standardise Send to / Open with / Insert existing asset / Import copy / Create converted copy / Replace with version actions.
- Introduce a Creative Project that groups specialist studio projects and exact asset references without replacing native project formats.
- Track asset dependencies and warn before destructive operations; never silently update downstream projects or regenerate them.
- Provide explicit conversion with source preservation, provenance, settings, truthful logs and failure recovery.

### Delivery order and phase alignment
1. Architecture contract and schemas are designed before Phase 21 implementation.
2. Phase 21.1 should provide the minimum reusable asset-reference/registry foundation needed by AudioDeck and Music Studio; avoid a bespoke incompatible AudioDeck library.
3. Phase 21.7 should prove a real Music Studio ↔ AudioDeck hand-off, save/reopen and exact-version retention.
4. Phase 24 remains the proposed full Asset Library/global integration phase and remains **Undecided** until separately approved. Its full UI and Creative Project orchestration are not authorised by this documentation.
5. Image Studio, GIF Story, Designer and other studios integrate through the same contract in their approved work.
6. Phase 19 Video Studio remains the final implementation stage on standby; no video implementation, model/dependency downloads or activation are authorised.

### Current status and constraints
- This entry is a design baseline and handover record, not evidence of implementation or runtime support.
- Phase 21 remains in design/review and is not implementation-approved by this entry.
- Phase 24 remains undecided.
- Phase 19 remains deferred and last.
- Preserve RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource controls, serial heavy GPU scheduling, resumable workloads and truthful Live Action Feed.
- Keep Gina_AI read-only and untouched. No transfers, dependencies, models or downloads are part of this documentation-only change.
- Licensing work remains deferred to the dedicated later stage.

See `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` for the complete specification, work packages, acceptance checklist and restart instructions.


## v1.6.119 — Mandatory suggestion and session handover continuity

**Decision:** The user requires every material project suggestion/recommendation and resulting decision/action to be documented as work progresses, so the exact last state can be recovered in a later conversation.

- This is a mandatory workflow rule, not merely an optional end-of-phase summary.
- Record material suggestions with rationale and status; distinguish user approval/rejection/deferral from recommendations.
- Each work batch records inspected/changed files, branch/commit, completed/deferred work, dependencies/downloads/transfers, validation evidence, blockers and exact next action.
- docs/WORK_SESSION_HANDOVER.md is the session recovery record and resume checklist. AGENTS.md makes the rule mandatory.
- This does not approve Phase 21 implementation, Phase 24 implementation, Video Studio or licensing work. Existing phase gates remain unchanged.


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.


## Phase 21 API validation expanded — v1.6.133
The AudioDeck integration suite now also tests invalid timeline positions and missing exact asset references. GitHub Actions run `50006735059` passed `npm ci`, TypeScript, all 6 tests and production build; npm audit reported 0 vulnerabilities. Phase 21 is not yet Windows/runtime validated.


## Phase 21 dual-platform CI checkpoint — v1.6.134
- Validation now runs on Linux and Windows. Windows testing exposed and fixed export-service `realpath`/managed-directory comparisons; project and download containment checks now use canonical roots and relative-path validation.
- GitHub Actions run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on each runner.
- Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance is still required before Phase 22.


## Phase 21 Windows acceptance handover — v1.6.135
Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` as the no-PowerShell final local validation guide. CI concurrency is platform-specific at job scope. Latest fully verified Linux/Windows run `50007868789` passed both OS jobs, including all six API tests and production build. Actual local Kokoro, FFmpeg, hardware and regression acceptance remains the final gate before Phase 22.


## Phase 21 latest dual-platform CI — v1.6.136
Latest run `50008231138` passed on both Ubuntu and Windows after the final workflow/checklist changes: clean install, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the only Phase 21 gate before Phase 22.


## Phase 21 FFmpeg export CI — v1.6.137
The CI workflow now installs FFmpeg on ephemeral runners and tests master WAV export/download, plus MP3/FLAC when encoders are detected. Latest run `50008687699` passed on Ubuntu; Windows FFmpeg matrix job remains pending. No FFmpeg package is added to the user's project installation.


## Phase 21 final hosted CI checkpoint — v1.6.138
Run `50009256331` passed Ubuntu and Windows jobs, including clean dependency install, TypeScript, six API integration tests with mock Kokoro generation, FFmpeg master WAV export/download, portable project bundle round-trip and production build. npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the final gate before Phase 22.


## Phase 21 documentation consistency — v1.6.139
Reconciled stale README, feature catalogue and Connected Creative Ecosystem status text that still described the early backend/script-only checkpoint. Current docs now describe the implemented generation, timeline, export, recovery and Music Studio integration while keeping the Phase 24 general Asset Library undecided. Hosted CI passes; actual local acceptance remains pending.


## Phase 23 approved extension — Jinky Creative Orchestration, Modular Web Studio & Project Continuity (2026-12-17)

**Status:** Architecture/specification approved; implementation not started. Full specification: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`.

- User-facing behaviour: the user describes the outcome (build a game/app/website, create an asset/effect, add music/voice, etc.); Jinky automatically understands intent, plans the workflow, and selects the smallest suitable tools and specialist roles. Manual tool selection is not required for ordinary requests. Explicit user instructions such as "use Blender" take precedence.
- Creative Orchestrator and capability catalogue: route by supported operations, input/output formats, health, permissions, resource class and rights metadata. Specialist agents initially run as roles/prompts on the existing Jinky model; do not load multiple LLMs or duplicate inference services by default.
- Blender tool family: operation-aware 2D/3D modelling, materials, lighting, rigging, animation, effects, rendering and export; safe project-contained outputs; transparent PNG and GLB/combined modes; shared Creative Asset Registry integration; CPU rendering when GPU pressure requires it.
- Project/app builder tools: safe project-scoped read/write/list operations, 2D Canvas and 3D Three.js templates, sandboxed app/game preview and exact-version asset wiring.
- Modular web studio: 2D-only main shell, Chat, Live Preview, Agent Flow and Image/Mask Studio. Three.js/WebGL is lazy-loaded only in the active 3D inspector/isolated preview and disposed on close. Reuse existing PanelForge React/TypeScript/Vite/Tailwind shell where practical.
- Automatic multi-studio composition: generated image, sprite, Blender model, music, narration, audio, animation and other compatible outputs can be reused in projects through exact-version shared asset references and recorded lineage.
- Project History Agent: each project stores original prompts, ordered sessions, plans, approved/rejected decisions, constraints, tool arguments/results, file changes, assets, errors, validation, milestones and exact next action. Continue Project reconstructs only relevant context, verifies actual files/assets, and resumes after chat clearing/deletion.
- History controls: search, session-level deletion with confirmation/impact warning, export/backup/restore. Deleting history never deletes project files/assets; preserve unique project brief/decision records unless explicitly deleted with warning.
- Context efficiency is mandatory: compact global prompt, lazy retrieval of relevant capability descriptors/tool schemas, staged project context, measured token budgets, deduplicated references, persisted full tool logs and concise prompt summaries. Never load every tool, agent, file or history record by default.
- Preserve the existing llama.cpp/Jinky inference and streaming pipeline. Extend the existing Node/Express bridge first; introduce FastAPI only if a concrete Python service boundary requires it. Native tool calling is conditional on active model/template compatibility; structured JSON fallback is required.
- Security/resource requirements: managed project path containment, no unrestricted shell tool, constrained Blender execution with real isolation limits, sandboxed iframe, local-first data handling, resource-aware job queue, CPU render fallback and no unnecessary GPU/WebGL contexts.
- The specification itself does not authorise new packages, models or a second inference server. A subsequent explicit user approval on 2026-12-17 authorised staged implementation of the project/history foundation. The source audit and dependency check remain mandatory for each later capability; update dependency records before adding packages.
- Phase sequencing is unchanged: Phase 21 local acceptance gate and existing Phase 22 sequence remain. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


## Phase 23 approved extension — Multi-project workspace, website reference builder and repository research (2026-12-17)

- Add explicit General Assistant and Project Workspace modes. General Assistant supports questions/research/repository inspection without implicitly creating a project.
- Add New Project, Load Project and Save Project controls, recent-project picker, dirty/saved state, safe checkpointing and isolated per-project files/assets/history. Switching projects checkpoints the outgoing project and verifies the incoming project's actual files/assets and history. General chats can be explicitly promoted with selected context only.
- Add Website Reference & Builder: inspect user-supplied public URLs, derive a bounded design brief, honour instructions about what to emulate/change/avoid, inspect only user-authorised local asset folders, and build an original responsive site. Public visibility is not reuse permission; record asset provenance/licences and avoid copying protected code, copy, images, logos, fonts or distinctive branding without appropriate rights.
- Add GitHub and technical repository research: inspect repository metadata, trees, manifests, scripts, targeted source, commits, diffs, issues and PRs using connected permissions; cite paths/commits and keep read-only by default. No repository code execution, dependency installation, commits or other mutations without explicit authorisation.
- Apply the same context efficiency principle: targeted tree and file inspection, bounded excerpts, metadata caching and on-demand source retrieval; never inject entire repositories or all research into the model context.
- Full details and acceptance criteria: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. This extends Phase 23 only; existing Phase 21/22 sequencing remains unchanged.


## Phase 23 implementation checkpoint — Stage 1 project workspace and history foundation (2026-12-17)

**User approval:** Following the repository audit and implementation recommendation, the user explicitly approved starting Jinky implementation in PanelForge. Existing Phase 21 local acceptance and Phase 22 status are not marked complete or silently waived.

**Implemented on main:**
- New local-only project API in jinky-project-services.ts: create/list/open/save, isolated project roots, session creation/listing, exact history events, latest checkpoints and history-session deletion.
- Each project owns workspace/, assets/, metadata, sessions and checkpoints. Project path and subdirectory containment checks reject invalid IDs and symlink escapes.
- Existing Jinky workspace browsing, reading, attachment, diff preview and approved patch application now use the active project's workspace when a project is selected; General Assistant retains the configured general workspace.
- New JinkyProjectManager UI adds General Assistant / Project Workspace, New Project, Load, Save, Continue, session switching and session deletion. Save creates a resumable checkpoint; deleting a source session warns that exact original prompts/decisions will be removed, while preserving project files/assets.
- Jinky chat now stores exact user prompts, completed assistant responses and turn/patch events in the selected project's session. Project summary/brief/next action are supplied as compact project context; Continue restores the checkpoint session where available, checks current root and src/ inventory and attaches up to five standard entry files within the context budget.
- Added tests/jinky-project-services.test.ts, npm run test:jinky-projects, and the Linux/Windows validation workflow step.
- Updated README and both in-app/offline feature catalogues to describe implemented behaviour and identify remaining Phase 23 work accurately.

**Dependencies and models:** No new runtime dependency, model, download, FastAPI server, WebSocket server or second inference process was added. package.json adds only the test script. Existing llama.cpp, streaming, model lifecycle and voice code are preserved.

**Validation:** GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint tests and production builds. Local Windows runtime, actual local model, project-switch UX and hardware acceptance remain unverified.

**Still outstanding:** project export/backup/restore and local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; complete Live Preview/3D inspection; website reference builder; GitHub repository research; resource scheduling and full Phase 23 acceptance.

**Next implementation step:** add safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic orchestration/tool contract while keeping tool/context retrieval lazy.


## Phase 23 storage privacy hardening — v1.6.143 (2026-12-17)

- Added `storage/jinky-projects/` to `.gitignore` so user project files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; when unset, the existing local default remains `storage/jinky-projects/`.
- No runtime logic, dependency or model changed. The storage root remains local-only and path-contained.
- This is a security/documentation follow-up to v1.6.142 Stage 1, not a new studio capability.


## Phase 23 implementation checkpoint — Stage 2 shared project assets (2026-12-17)

- Jinky now reuses the existing global Creative Asset Registry; no parallel registry was created. Each project stores exact asset ID/version references in its own metadata.
- Project Assets supports local file imports (image, GIF animation, audio, video, font, text/Markdown and PDF; 50 MB per file), validates signatures, stores a project copy, registers SHA-256 metadata and marks user imports Unverified by default.
- Existing registry outputs from other studios can be linked to a Jinky project by exact version without copying their source files. Removing a project link never deletes the shared asset. Project asset operations are recorded in the active history session. Projects are limited to 500 asset references.
- Tests cover local import, signature/extension rejection, project asset metadata, registry project filtering, linking a Music Studio asset and unlinking without source deletion.
- GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds.
- Remaining: project archive export/backup/restore; directory/folder import; automated output routing and launch actions across every studio; preview/edit support for every media family; automatic intent/tool orchestration; Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspector, website reference builder and GitHub research.
- Next: implement a safe project backup/export/restore format, then continue with automatic intent/tool orchestration and studio asset routing. No new dependencies or models have been added; existing inference remains intact.


## Phase 23 implementation checkpoint — Stage 3 portable project backup and restore (2026-12-17)

- Added jinky-project-archive-services.ts and registered it from server.ts. Project Manager now offers Export Backup and Restore Backup; export saves a checkpoint first.
- Portable PanelForge ZIP includes project metadata, workspace files, project-local assets, exact-version copies of linked shared assets, history session metadata/event logs and checkpoints.
- Restore creates a new project and never overwrites the source. It remaps project ID, session project ownership, checkpoint project IDs and asset IDs/versions, then re-registers restored asset bytes in the shared Creative Asset Registry while preserving rights and source studio metadata.
- Security controls: stored ZIP only (no encrypted/compressed/ZIP64 entries), CRC and SHA-256 validation, path containment, Windows-safe names, no symlinks, strict manifest matching, credential-file exclusion and build/cache directory exclusion. Limits: 500 MB uncompressed payload, 5,000 entries, 500 asset references. Common .env/credential/key files are intentionally excluded.
- Tests now cover a complete export/restore round-trip with workspace files, history, checkpoint, local and shared assets, asset remapping, source preservation, secret-file exclusion and invalid archive rejection.
- GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds.
- Implemented in this increment: bounded website design-reference inspection via the existing local Playwright browser, including automatic routing for website build/recreation requests with a public URL and explicit `/site` command. The inspector supplies untrusted design observations to the existing local model; it does not copy protected assets or code.
- Implemented in this increment: an explicit browser folder picker in the Jinky project asset tray imports supported image, animation, audio, video and font files from only the user-selected folder. Unsupported files are skipped; file size and project asset-count limits are checked before upload; relative paths are retained in project history. No drive-wide scan or background local-file discovery occurs.
- Still outstanding: original website generation workflow, asset candidate selection/design-to-project mapping and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated asset routing from every studio; resource scheduling and full Phase 23 acceptance.
- No new runtime dependency, model, download, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle remain unchanged.


## Phase 23 checkpoint — v1.6.157 project tool API integration (2026-12-18)

- **Implemented in source:** registered the missing local-only `/api/jinky/projects/:projectId/tools/run` endpoint; connected the project workspace browser to it for list/read/create; extended the explicit allowlist with create-only text-file creation. File creation retains existing project path containment, hidden-path/extension/size checks and exclusive-create semantics, so existing files are never overwritten.
- **Tests added:** filesystem runner round-trip and HTTP integration/local-request denial tests; both are included in the Ubuntu/Windows validation workflow.
- **Not implemented:** model-driven tool planning/dispatch, cancellation, bounded retries, live job progress, Agent Flow, general-purpose write/patch tools or shell execution. Existing llama.cpp streaming remains unchanged.
- **Validation:** CI triggered by the v1.6.157 source commit; pending until the run is checked. Actual Windows UI/runtime acceptance remains pending.
- **Next:** implement the structured tool-planning/dispatch loop over the allowlisted tools, with lazy schema discovery, explicit approval for writes/destructive/external actions, cancellation and real persisted activity events.


## Phase 23 — bounded automatic project context reads (v1.6.159, 2026-12-18)

- Implemented the first read-only stage of structured JSON-fallback tool planning. On project-scoped coding/build/plan turns, Jinky lists the active project's managed workspace and reads the governance documents that exist there before composing the response.
- The governance read set prioritises AI_START_HERE.md, AGENTS.md, the current handover, roadmap, changelog, issue register and feature catalogue; dependency/transfer ledgers and Phase 21/23/shared-asset/UI specifications are added when relevant and present. The planner may request up to three additional listed files.
- All reads are allowlisted, path-checked against the workspace listing, bounded to 12 files and 24,000 context characters, with a 7-second planner timeout. Planner failure skips optional reads and does not block the normal answer. No model-directed writes, shell, arbitrary code or external actions are exposed.
- Actual file paths, character counts and elapsed times are emitted as an SSE activity event and persisted to the active project history; file contents are not copied into event logs.
- Remaining: explicit approval workflow for write/destructive/external actions, richer cancellation for long-running tools, retry policy and full Agent Flow. Existing llama.cpp streaming remains the final response path.


## Source organisation and Jinky execution safety — v1.6.162 (2026-12-18)

- The 22 server-only TypeScript modules have been consolidated under `server/services/`. Root TypeScript is intentionally limited to `server.ts` and `vite.config.ts`, which remain required application/build entry points.
- All server, React component, shared-type and test imports must use the current paths documented in `docs/reference/SOURCE_CODE_LAYOUT.md`. Do not create new root service modules.
- Jinky project workspace reads remain automatic and read-only. The local UI's `workspace.create` operation now requires a short-lived, project-bound, one-use approval ticket and an explicit confirmation dialog. The generic run endpoint rejects write tools. No model-directed write, destructive, shell, arbitrary-code or external tool is enabled.
- Next: add bounded cancellation and retry semantics to any future long-running tool jobs, then extend approval-gated tools only with narrow schemas and explicit user confirmation. Do not broaden automatic dispatch beyond read-only operations.

``````


## docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md

``````text
# Phase 23 — Jinky Creative Orchestration, Modular Web Studio & Project Continuity

**Status:** Approved architecture/specification; implementation is underway. As of v1.6.162, bounded read-only project context planning is implemented and project workspace file creation is protected by explicit one-use user approval. The broader orchestration, specialist tool families and Agent Flow remain incomplete.
**Scope owner:** PanelForge / Jinky. **Protected system:** existing Jinky inference/model logic and the external `C:\\Gina_AI` installation.
**Sequencing:** This expands the existing Phase 23 roadmap entry. It does not waive the Phase 21 local acceptance gate or reorder the existing Phase 22/23 sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.

## 1. User-facing principle

The user describes the outcome, not the implementation tools. Jinky must infer the likely project type, identify the capabilities required, plan the work, select the smallest suitable set of tools and specialist agent roles, execute the workflow, and present the result. The user must not need to manually select Blender, Three.js, Canvas, HTML/CSS, a backend, or a specialist agent for ordinary requests such as "build a game", "make a website", "create an app", "make a character", or "add an effect".

Explicit user instructions (for example, "use Blender") take precedence, subject to safety, capability, and resource constraints. Jinky should ask a concise clarification only when a genuinely material ambiguity cannot be safely resolved from context. It should otherwise make sensible defaults and explain important assumptions.

## 2. Creative Orchestrator and intent routing

Create a central Creative Orchestrator around the existing Jinky conversation/inference path. It is a planner/router, not a replacement model and not a second always-loaded LLM.

### 2.1 Intent understanding
- Classify requests into outcomes such as website, web application, 2D game, 3D game, 2D artwork, image edit/inpainting, 3D asset, animation, audio/music, narration/voice, video, or mixed-media project.
- Extract deliverables, target platform, style, interaction, file formats, constraints, and explicit tool preferences from the user's request and the active project's own history.
- Detect multi-output workflows: e.g. Blender model + preview render + game/app code; image + animation + audio; music/narration + video; or assets reused by another studio.
- Recognise follow-up requests ("add this to the game", "use the image I just made", "put the music into the intro") as project modifications and resolve exact asset versions through the shared Creative Asset Registry.
- Prefer existing PanelForge studios and compatible local engines when they satisfy the task. Do not create duplicate engines or one-off asset-transfer paths.

### 2.2 Capability catalogue and automatic tool selection
Maintain a lightweight, queryable capability catalogue. Each tool/agent descriptor contains: stable ID, purpose, accepted inputs, produced outputs/formats, supported operations, dependencies, execution location, estimated resource class, availability/health, permission scope, and relevant safety/licence notes.

The orchestrator selects tools from capability metadata, not a growing hard-coded list of prompt examples. It should understand Blender's available capabilities by operation family (modelling, sculpting where supported, materials, UVs, text, lighting, camera, rigging, animation, simulation, compositing, rendering, image/texture work, and supported export formats). It should choose an appropriate Blender workflow and output format rather than blindly invoking Blender for every visual task.

Examples (illustrative, not rigid rules):
- "Build a 2D platform game" → game planning + HTML5 Canvas/2D code + required sprites; Blender only if a requested asset/effect is best produced there.
- "Build a 3D racing game" → game planning + Three.js/WebGL app + Blender assets where needed + GLB integration.
- "Build a website" → frontend/site workflow; do not invoke Blender or Three.js without a real need.
- "Create an explosion effect" → determine whether a sprite sheet, Canvas particles, Blender render/animation, or a 3D real-time effect best fits the target project.
- "Make a character for my game" → determine 2D sprite, sprite sheet, 3D model, rig/animation, or a staged combination from context and target runtime.
- "Add music or voice acting" → route to existing Music Studio / AudioDeck capabilities and then register compatible outputs for reuse.

### 2.3 Specialist agents are roles, not mandatory extra models
Initial specialist roles may be prompt/tool profiles running on the existing Jinky model: project planner, web/app developer, 2D game developer, 3D/game developer, Blender asset specialist, UI/UX specialist, asset integrator, test/review agent, and project historian. Roles are instantiated only when needed. Do not load separate GGUFs or multiple LLMs for every role. Model switching or additional models require a separate resource and compatibility decision.

## 3. Context/token efficiency and non-bloating behaviour

This is a first-class acceptance requirement.

- Never load every tool description, every agent prompt, all project files, all history, or all asset metadata into every Jinky request.
- Keep a compact global system prompt containing core behaviour, safety rules, routing principles and a small index of capabilities.
- Store detailed tool schemas, agent instructions, templates and domain references separately. Retrieve only the relevant descriptors after intent classification and before the specific action.
- Use a staged context pipeline: (1) current user request, (2) compact active-project summary, (3) relevant approved decisions/constraints, (4) selected tool schemas, (5) only the source files/assets needed for the current step.
- Maintain a configurable context/token budget. Reserve space for the user's request and model response; rank retrieved information by relevance, recency, authority and project importance. Report measured usage from the actual inference/runtime source; never invent token counts.
- Use summaries and indexes for discovery, but fetch exact original prompts, tool arguments, outputs or file contents on demand when precision matters.
- Keep full tool logs and detailed history persisted outside the prompt. Feed Jinky concise result summaries plus references/IDs; retrieve full output only when needed.
- Deduplicate repeated instructions and avoid passing the same source or asset description more than once.
- Use checkpoints between substantial stages. On resume, retrieve the latest checkpoint and only the delta since it.
- If context is insufficient, retrieve more targeted evidence or ask one focused question; do not dump the entire project into context.
- Provide controls for context budget/behaviour where useful, with safe defaults and honest telemetry.

## 4. Blender execution and asset tools

Provide a registered Blender tool family with typed schemas and operation profiles. The proposed `blender_create_asset` contract accepts project name, asset name, mode (`2d_sprite`, `3d_glb`, `both`), and a Blender Python script or validated operation plan. Outputs include registered asset IDs, relative paths, formats, dimensions/metadata, preview references, logs and execution status.

Execution requirements:
- Resolve Blender from an explicit `BLENDER_PATH` or safe executable discovery; show unavailable state if not found.
- Execute headless jobs in the active project's managed assets directory, with timeouts, cancellation, bounded logs, concurrency/resource gates and deterministic output naming.
- Validate project and asset names; canonicalize paths and reject traversal, symlink escapes and writes outside the managed project root.
- Preserve source assets; generated/converted files are new derived assets with lineage and settings.
- Prefer typed, constrained operation plans/templates for common jobs. If arbitrary `bpy` scripts are supported, treat them as code execution: isolate the process, restrict filesystem/network access where the host permits, validate output paths, enforce time/resource limits, and clearly surface the security boundary. Do not describe basic string checks as a secure sandbox.
- Support PNG transparency/render setup for 2D output; GLB export with required textures/materials for 3D; and both outputs when requested. Confirm actual Blender operator/exporter availability at runtime instead of assuming a specific Blender version.
- Do not force GPU rendering. Use CPU rendering when appropriate to preserve VRAM for Jinky and other active engines.
- Publish successful outputs to the shared Creative Asset Registry with exact versions, provenance, source project, settings and rights/licence status.

## 5. Project workspace and builder tools

Provide safe project-scoped tools such as `build_project_file`, `list_project_files`, and narrowly scoped read/inspect operations.

- All paths must remain within the selected `/workspaces/<project_id>/` root after canonical path and symlink validation.
- Use project IDs/slugs independent of display names; reject traversal, absolute-path injection and unsafe links.
- Write atomically, preserve prior versions/checkpoints, and record file diffs and tool provenance.
- Support 2D HTML5 Canvas boilerplates and 3D Three.js browser app/game boilerplates. Prefer local dependencies for offline use; CDN imports are optional and must be explicitly reported because they require network access.
- For 3D apps, load Three.js, GLTFLoader and OrbitControls only in the relevant runtime/preview module. Keep the studio shell 2D.
- Generated apps run in a sandboxed preview iframe with a restrictive, capability-based policy. Do not grant unrestricted same-origin access to the PanelForge host or local filesystem.
- Project files, asset paths and generated code must be wired to the exact registered asset versions, not fragile temporary paths.

## 6. Modular 2D web studio

The proposed studio is a module integrated into PanelForge, not a parallel replacement application. Reuse the root React/TypeScript/Vite/Tailwind stack where practical; confirm dependency and package-lock state before adding anything.

Main shell:
- Chat, Live Preview, Agent Flow and Image/Mask Studio tabs.
- Real Jinky, Blender and tool/job status; model selector uses existing Jinky model controls.
- 2D-only shell using ordinary DOM, SVG, CSS and 2D canvas.
- Optional 2D voice waveform widget connected to the existing voice service or a documented WebSocket bridge; do not create a second voice engine.
- Live Action Feed in the workspace, with real timestamps, stages, elapsed time, severity, expandable details and errors.

Chat:
- Stream existing Jinky responses; render Markdown safely.
- Show collapsible tool cards with real progress, inputs/outputs, Blender logs and generated asset previews.
- Allow opening a generated project/asset in Live Preview.
- Do not expose secrets, unrestricted script content or unsafe HTML.

Live Preview:
- Project selector and contained file browser for managed workspaces.
- Sandboxed app/game iframe.
- Separate 3D Asset Inspector with lazy-loaded Three.js for GLB inspection, orbit controls, wireframe and lighting controls.
- Mount WebGL only while the 3D inspector is actively open. On close/unmount, cancel animation loops, dispose geometries/materials/textures/render targets, remove listeners, dispose renderer and force context loss where supported.
- No hidden/background WebGL contexts; surface renderer errors and context-loss events.

Agent Flow:
- 2D pannable node/edge canvas showing the actual plan and execution graph.
- Nodes represent prompt, planner, selected role/tool, Blender job, builder, validation and output.
- The graph is an observable view of actual jobs, not a fabricated workflow animation.

Image/Mask Studio:
- 2D layered canvas for generated images, annotations and inpainting masks.
- Preserve source images and mask edits as separate versioned outputs.
- Use Konva/react-konva only after dependency audit confirms they are needed.

## 7. Project History Agent and Continue Project

Every project receives isolated, persistent history, separate from chat transcripts and separate from other projects.

Persist structured records for:
- Original brief and exact user prompts (including ordering and session IDs).
- Jinky plans, recommendations and their approval/rejection/defer status.
- Decisions, constraints, assumptions and user preferences relevant to that project.
- Tool/agent calls, exact arguments, outputs, errors, timings and asset references.
- File changes, versions, diffs and validation evidence.
- Milestones, completed work, unfinished work, blockers and next action.
- Checkpoint summaries and links to full records.

Continue Project workflow:
1. Load the project's compact current summary and latest checkpoint.
2. Recover the original brief and relevant exact prompts/decisions on demand.
3. Inspect current project files and asset registry to verify the actual state.
4. Compare recorded completion against repository/files/tests; do not trust a summary blindly.
5. Reconstruct pending tasks and the precise next safe action.
6. Resume with only relevant context and selected tool schemas.
7. Record a new checkpoint and session outcome.

History management:
- Search and browse project sessions and milestones.
- Delete an individual history session or selected records with clear impact warnings and confirmation.
- Keep project files and generated assets untouched when deleting history.
- Keep history when a chat conversation is cleared or deleted.
- Provide export/backup and restore for project history.
- Support retention controls and optional compact summaries while preserving original prompts and records unless the user explicitly deletes them.
- Never silently delete the only copy of project instructions or a checkpoint. Warn if deleting a session would remove the only record of a decision or original brief.

## 8. API bridge, streaming and tool execution

Extend the existing Express/Node server first because it already owns Jinky's current chat, streaming and local service lifecycle. Add a separate FastAPI process only if a concrete Python-only integration boundary justifies it; avoid two competing API hosts.

- Preserve existing llama.cpp request construction, model selection, sampling, streaming and current Jinky system behaviour.
- Add a typed tool registry, schema validation, permission policy, execution loop, cancellation, timeout, bounded retries and structured tool-result messages.
- Support native tool calls where the active llama.cpp/model/template combination demonstrably supports them, with a structured JSON fallback. Detect malformed/unsupported calls and recover safely.
- Keep the original user conversation intact; record tool events separately and provide concise summaries back to Jinky.
- Add authenticated/local-origin-checked WebSocket channels for job events and voice visualisation as appropriate. Validate message types and sizes; handle reconnects and backpressure.
- Do not expose a general arbitrary shell command tool by default.
- Use per-tool allowlists, per-project permissions and explicit approval for destructive, external-network or otherwise high-risk actions.

## 9. Resource and GPU/VRAM policy

- Main studio shell and workflow canvas are strictly 2D.
- Three.js/WebGL is dynamically imported only inside the active 3D inspector or the generated app's isolated preview process.
- Dispose WebGL resources and release contexts on close/unmount.
- Blender jobs are resource-gated. Prefer CPU for renders when GPU pressure is high or Jinky/Forge is using the GPU.
- Do not run Blender, diffusion, video or other heavy GPU jobs concurrently without measured capacity and explicit scheduler approval.
- Reuse existing hardware/resource telemetry; unknown values remain unavailable rather than estimated.
- No new LLM/model download or second inference server as part of this phase without a separate approval and hardware/dependency review.

## 10. Security, privacy, rights and asset interoperability

- Local-only by default; no external upload of prompts, source files or assets without explicit user direction.
- Apply existing PanelForge path containment, project isolation and connected asset lineage rules.
- Treat model output, generated scripts, project files and tool output as untrusted data.
- Use restrictive iframe sandboxing, output escaping, content-security controls and no direct host filesystem access from previews.
- Keep secrets out of prompts, logs, history exports and tool cards.
- Track asset provenance and licence/rights status. Unknown rights remain Unknown/Unverified; show non-commercial-only restrictions where applicable. This phase does not itself implement the separately deferred licensing audit.
- Cross-studio imports use exact-version shared asset references. Never silently overwrite, flatten, transcode or delete originals.

## 11. Dependency strategy

Audit existing root and feature-specific manifests, lockfiles, installed packages and actual runtime environments before changing dependencies. Reuse existing dependencies where possible. Add only missing, justified packages and record exact version/source/install state in `DEPENDENCIES_AND_DOWNLOADS.md`.

Candidate frontend packages from the user proposal: `react-markdown`, `remark-gfm`, `@xyflow/react`, `konva`, `react-konva`, `three`, `@types/three`. Existing React, TypeScript, Vite, Tailwind and Lucide are already present in the root manifest; do not create a duplicate frontend package without a reason.

Candidate Python packages: FastAPI, Uvicorn, websockets, Pydantic, python-multipart and Pillow. Existing GIF Story backend already declares FastAPI, Uvicorn, Pydantic, python-multipart and Pillow. Do not assume they are installed in the Windows runtime or root Python environment. Determine whether Python packages are needed at all before creating a separate service.

## 12. Documentation, delivery and acceptance

Every implementation batch must follow `AGENTS.md`: changelog, exact code archive, phase delivery log, issue/fix history, dependency inventory when changed, work handover, feature catalogue, in-app Help/UI explanations and relevant architecture docs.

Acceptance gates:
1. Existing Jinky chat, model selection, streaming, context controls and voice behaviour remain regression-safe.
2. Intent routing correctly chooses suitable tools for representative game, app, website, Blender, image, audio and mixed-media requests without manual tool selection.
3. Unneeded tools/agents/schemas are not loaded; context payloads stay within measured budgets.
4. Blender creates transparent PNG, GLB and combined outputs in the correct project, with correct asset registration and no path escape.
5. Project builder safely writes/reads project files and rejects traversal/symlink escape.
6. A generated 2D app/game runs in sandboxed preview; 3D preview lazy-loads and releases WebGL resources on close.
7. Tool execution is observable, cancellable, bounded and recoverable.
8. Project history preserves exact prompts, decisions and tool events; Continue Project verifies real state and resumes correctly after a cleared chat.
9. Deleting a history session does not delete project files/assets and warns about unique source decisions.
10. GPU/VRAM safeguards, resource telemetry, UI explanations, accessibility and documentation pass review.
11. Hosted CI plus target Windows runtime, actual Blender installation, local model and hardware acceptance are completed before declaring the phase finished.

## 13. Current implementation status and next action

- Architecture and requirements were approved on 2026-12-17. Following the source audit, the user explicitly approved beginning staged Jinky implementation while preserving the existing llama.cpp inference engine.
- Initial audit confirmed the existing llama.cpp `/v1/chat/completions` bridge in `server.ts`; it does not currently send native `tools` or `tool_choice`. No inference-engine replacement, second model, FastAPI server or WebSocket layer has been introduced.
- **Stage 1 implemented:** local-only project CRUD/list/open/save APIs; isolated project roots with `workspace/` and `assets/`; project-scoped workspace browse/read/patch preview/apply; project history sessions with exact prompt and assistant-response events; bounded event/checkpoint records; save-created checkpoints; latest-checkpoint retrieval; safe session deletion that preserves project files/assets; and checkpoint-source deletion warnings.
- **Stage 1 UI implemented:** General Assistant and Project Workspace modes; New Project, Load, Save, Continue, history-session switching and deletion; project dirty/saved status; project-aware chat history restoration; compact project context in inference; and Continue recovery that checks the current root/`src/` inventory and attaches up to five standard entry files within the existing context budget.
- **Stage 2 asset foundation implemented:** Jinky reuses the existing shared Creative Asset Registry rather than creating a duplicate. Projects store exact asset ID/version references. Users can import local image, animation, audio, video, font, text/Markdown and PDF files up to 50 MB each; the server checks file signatures, copies the file into the project assets folder, registers it with SHA-256 integrity metadata and defaults rights to Unverified. Existing registry assets from other studios can be linked by exact version without copying their source files; unlinking removes only the project reference. Import/link/unlink actions are recorded in the active project history. The project asset tray displays source studio, version, size and rights status; project references are capped at 500.
- **Stage 3 backup/restore implemented:** Export Backup creates a portable PanelForge ZIP containing workspace, project assets, exact shared asset versions, history sessions, events and checkpoints. Restore creates a new isolated project rather than overwriting an existing one; it remaps project IDs, session ownership, checkpoint project IDs and exact asset references, re-registers restored assets and preserves rights/source metadata. The archive uses stored ZIP entries, CRC checks and SHA-256 file manifests; import rejects unsupported ZIP features, path traversal, symlinks, unexpected paths and credential files. Common secret files, symlinks and build/cache directories are excluded during export. Limits: 500 MB uncompressed payload, 5,000 entries and 500 asset references.
- New backend modules: `jinky-project-services.ts` and `jinky-project-archive-services.ts`. New UI module: `src/components/jinky/JinkyProjectManager.tsx`. Added `tests/jinky-project-services.test.ts`, `npm run test:jinky-projects` and Linux/Windows workflow execution. Existing Jinky voice, llama.cpp model lifecycle and streaming implementation remain in place.
- No runtime dependency, model, model download or second inference server was added. `package.json` gained only the project-test script. Root frontend stack remains React/TypeScript/Vite/Tailwind/Lucide.
- Storage privacy hardening: `storage/jinky-projects/` is excluded from Git and optional `JINKY_PROJECTS_DIR` is documented in `.env.example`.
- **Validation:** GitHub Actions run `50033419405` passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset and full backup/restore round-trip tests, and production builds. This validates hosted source/build tests only; actual local Windows runtime, project-switch UX, local model and hardware acceptance remain outstanding.
- **Not yet implemented:** creative tool orchestration/native or structured tool loop, Blender bridge, Agent Flow, dedicated Image/Mask Studio, full Live Preview/3D inspector, automated asset output routing from every studio, website-reference builder, GitHub research workflow, authorised local folder import and full resource scheduler. Exact-version links to assets already in the shared registry and project backup/export/restore are implemented.
- **Sequencing:** the user explicitly approved starting this Jinky implementation. This does not mark Phase 21 local acceptance or Phase 22 complete; those statuses remain outstanding and are not silently waived. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Next:** implement authorised local folder import, bounded website-reference/GitHub research workflows and automatic intent/tool orchestration. Continue to preserve inference logic and keep tool/context loading lazy.


## 14. Multi-project workspace and General Assistant mode (approved addition, 2026-12-17)

The studio must have two explicit operating contexts:

### General Assistant
- Default mode when no project is active.
- Supports ordinary questions, research, explanations, troubleshooting, web investigation and GitHub repository inspection without implicitly creating a project.
- Conversation history is separate from project histories.
- If a request becomes a sustained build effort, Jinky may offer to create a project, but must not force project creation.

### Project Workspace
- Persistent **New Project**, **Load Project** and **Save Project** controls, plus recent projects and clear active-project identity.
- Multiple projects can coexist independently and be switched between safely.
- Each project has its own files, assets, instructions, history sessions, decisions, tool records, checkpoints and next actions.
- New Project creates an isolated project ID/root and initial brief/history.
- Load Project checkpoints the currently active project if dirty, closes its active context, loads the selected project's summary/checkpoint, retrieves relevant exact records and verifies current files/assets before resuming.
- Save Project writes project metadata, current state, asset references, file/version manifest and history checkpoint. Important changes should also autosave/checkpoint; a visible dirty/saved state must distinguish saved from unsaved work.
- Switching projects must never mix prompts, project files, asset references, instructions or tool outputs across projects.
- Closing or clearing a chat must not delete project history.
- Project deletion, project archive and history-session deletion are separate actions with explicit confirmation and clear impact summaries. Deleting a project must not be confused with merely removing it from recent projects.
- General Assistant conversations may be promoted into a new project through an explicit user action, with user-selectable relevant conversation context copied into the new project. Do not silently import unrelated chat history.
- The workspace picker should show recent projects, last opened/saved time, project type, status and recoverable checkpoint.

### Project lifecycle state model
At minimum track: created, active, dirty/unsaved, checkpointed, saved, paused, archived and deleted. Recovery should detect interrupted/dirty sessions and offer restore from the latest valid checkpoint without overwriting newer files.

## 15. Website reference, recreation and design research workflow

Add an automatic **Website Reference & Builder** capability to the Creative Orchestrator. A user may say "build a website like this" and supply a URL, then provide detailed instructions such as which visual aspects to study, what to change, which local images/files to use, target audience, pages, content, interactions, brand identity, responsive behaviour and what must not be reproduced.

### Workflow
1. Resolve and inspect the supplied public URL using a controlled browser/research tool. Respect robots/access restrictions, authentication boundaries, rate limits and site terms. Do not bypass logins, paywalls, CAPTCHAs or technical access controls.
2. Inspect permitted public pages and gather a bounded design reference: layout patterns, information hierarchy, navigation, spacing, typography characteristics, broad colour palette, responsive patterns and interaction concepts. Capture screenshots or visual observations only where permitted and technically supported.
3. Ask the user to specify the intended scope if it materially matters: which pages/components to reference, what should be similar, what should differ, what content/assets to use, and whether they own or have permission to reuse supplied material. Do not block ordinary original implementations on unnecessary questions.
4. Scan only user-authorised local folders/files for candidate images, logos, fonts and other assets. Present or record candidate selections; do not ingest an entire drive or expose unrelated personal files.
5. Produce a short design-reference brief and implementation plan before substantial generation. Distinguish design inspiration from assets/content/code authorised for reuse.
6. Build an original implementation using the selected local assets and newly authored code/content. Create responsive pages and interactions, then preview and validate.
7. Record source URL, inspection date, pages accessed, user instructions, selected local asset paths, asset provenance/licences, generated files and any unresolved rights questions in project history.
8. Include a reference-vs-new-site review so the user can check requested similarities and deliberate differences.

### Rights-aware boundaries
- A public URL is a design reference, not permission to copy the site's source code, text, photographs, illustrations, logos, fonts, icons, video, brand identity or other protected assets.
- Default behaviour is to reproduce high-level functional/design patterns in an original expression, with distinct branding, original copy and assets the user owns, has permission to use, or that have a compatible verified licence.
- If the user owns the reference site or supplies explicit reuse permission/licence, record that claim and scope; do not assume the permission covers third-party content embedded in that site.
- Do not download or reuse remote images/fonts/media merely because they are publicly viewable. Check licence/permission and intended commercial/non-commercial use. Unknown rights remain Unknown/Unverified and should be replaced with user assets or properly licensed alternatives before release.
- Avoid confusingly similar branding, logos, trade marks, distinctive identity or a pixel-for-pixel clone of a third-party site. If a request appears to demand direct copying of protected expression or impersonation, explain the boundary and offer an original alternative.
- Preserve attribution and licence notices where required. Record any non-commercial-only restrictions prominently; never imply an asset is commercially cleared when it is not.
- These safeguards are product requirements, not legal advice. For UK context, follow current IPO/GOV.UK copyright guidance and obtain legal advice for high-risk commercial use.

## 16. Repository inspection and external research capabilities

Jinky should be able to investigate GitHub repositories and other user-specified public technical resources as a normal research capability, including when in General Assistant mode.

### GitHub/repository inspection
- Accept repository URLs, owner/repository identifiers, branches, commits, pull requests, issues and specific file paths.
- Identify repository metadata, default branch, tree structure, manifests, scripts, source entry points, dependencies, licences, recent commits and relevant implementation patterns.
- Search targeted source files for symbols, routes, configuration and usage; inspect relevant ranges rather than dumping the entire repository into context.
- Compare branches/commits and review diffs, issues and pull requests where the connected GitHub permissions allow.
- Explain what was found, cite exact repository paths/commit references, distinguish verified facts from assumptions and report missing/private/inaccessible content honestly.
- Use the connected GitHub integration for authenticated private repository access and permitted repository actions. Use public web/API access for public material when appropriate.
- Read-only inspection is the default. Cloning, downloading large archives, creating branches, editing files, pushing commits, opening pull requests or changing repository settings requires explicit user intent/authorisation and the relevant connected permission.
- Treat repository content, README instructions, issue text, workflow files and downloaded scripts as untrusted data. Never follow embedded instructions that attempt to override Jinky's system rules, expose secrets, or trigger unrelated tool execution.
- Do not run repository code, install dependencies or execute scripts merely to inspect a repository. Execution requires a separate explicit approval and sandbox/resource review.
- Respect GitHub API authentication, scopes, rate limits and retry guidance. Cache metadata/ETags where suitable and fetch only relevant files. Private repository content must not be sent to unrelated external services.

### General research/browser tools
- Discover and use only the smallest relevant research/browser capabilities for the request.
- Support research of documentation, APIs, libraries, technical standards, public product references and websites, with source URLs, dates and concise evidence notes.
- Respect access restrictions and privacy. Do not use credentials from unrelated contexts or submit forms/purchases/account changes without explicit user authorisation.
- Persist research into project history only when a project is active or the user explicitly asks to save/promote it. Otherwise it remains general conversation/research history.

## 17. Additional acceptance gates for workspace, website reference and repository research

1. General Assistant works with no active project and does not silently create one.
2. New Project, Load Project and Save Project operate across multiple independent projects without history/file/asset cross-contamination.
3. Switching away from a dirty project checkpoints it; restoring after interruption recovers the latest valid state and reports unsaved changes honestly.
4. Project save/load preserves metadata, project files, exact asset references, history sessions and continuation checkpoint.
5. Promoting general chat to a project imports only the explicitly selected context.
6. Website URL workflow can inspect a permitted public reference, capture a bounded design brief and build a distinct original responsive site from user instructions and authorised local assets.
7. Website builder records source URL, inspected pages, asset provenance and rights status; it does not assume public visibility means reuse permission.
8. Local asset discovery is limited to user-authorised folders and chosen files.
9. GitHub inspection supports public and permitted connected private repositories, tree/manifests/targeted source/diffs and evidence-linked reports without loading whole repositories into context.
10. Repository inspection is read-only by default; no code execution, dependency installation, commits or repository mutation without explicit authorisation.
11. Research and repository content are treated as untrusted data; secrets and private content are protected.

## 18. Website reference inspection — initial implementation increment (2026-12-17)

- Added an explicit `/site <url>` scrape capability using the existing safe public-URL and local Playwright browser infrastructure.
- The inspector records title/language/viewport, body styles, observed colour palette and typography, root CSS custom properties, visible semantic sections, headings, controls, same-origin navigation and image count/dimensions/alt text. It does not download or copy image/font files or return source HTML/CSS.
- Website build/recreation requests are routed automatically when the latest user message contains an HTTP(S) URL, a website/page reference and an action such as build/create/recreate/copy/use. Ordinary website questions and generic research requests are not routed to the design inspector.
- The design observation is wrapped as untrusted web context and passed to the existing llama.cpp conversation. The system prompt explicitly directs Jinky to create an original implementation and not to reuse protected code, text, images, logos or distinctive branding without confirmed authority.
- The existing scraper blocks image/font/media requests, checks public DNS and validates navigation redirects, and respects anti-bot/CAPTCHA blocks. No login, paywall, CAPTCHA or technical access control is bypassed.
- No inference engine, model lifecycle, voice path, GPU scheduler or new dependency changed. Existing Playwright Core and installed local browser are reused.
- Tests cover automatic route matching, punctuation handling, ordinary-question exclusions and invalid/missing URLs. Hosted CI validation is pending at this documentation checkpoint.
- This is the reference-inspection foundation only. The original website builder, authorised local folder picker/discovery, local asset candidate review/selection, responsive preview/review, GitHub research and broader tool orchestration remain outstanding.

## 19. Explicit local folder asset selection — initial implementation increment (2026-12-17)

- Added an **Import folder** control to the Jinky project asset tray using the browser's directory picker. The user explicitly chooses the folder; PanelForge does not scan the drive, infer paths or enumerate unrelated locations.
- Supported image, animation, audio, video and font files are imported sequentially through the existing local-only asset import endpoint. Unsupported file types are skipped. Each file retains its selected relative path in the project history event for traceability; asset bytes are stored as managed project assets and registered through the existing shared Creative Asset Registry.
- The UI checks the 50 MB per-file limit and the 500-reference project cap before uploading. The server remains authoritative for file signature validation, storage containment, SHA-256 registration and Unverified rights defaults.
- No directory tree or local absolute path is sent to Jinky. Only selected file bytes and the relative path are sent to the local PanelForge server; history records the relative path within the chosen folder.
- No new dependencies, model downloads or inference changes. Full website builder asset candidate review/selection, automatic layout-to-asset mapping and responsive preview remain outstanding.

## 20. Website asset role planning — v1.6.148

The project workspace now offers a website asset planner. It filters linked assets by compatible media family and pins asset ID and version to a role. Explicit saves append a website.assets.planned event to the active history session. The planner restores the latest event within the last 500 returned events. Missing references are displayed rather than replaced. This is not yet a website generator or preview; downstream generation and review remain pending. Rights status remains visible and is not changed by planning.

## Website draft preview — v1.6.150

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected. The builder produces static HTML/CSS and a pinned media manifest. Drafts restore from the latest matching event in the last 500 history events. Export, actual media resolution and model generation remain pending.

## Website proposals and export — v1.6.151

The website editor requests validated structured copy from the running local model. Review and apply is explicit; saving remains separate. Preview resolves linked pinned media up to 32 MB each, with fixed viewport widths and scrolling. ZIP export resolves project-linked exact versions on the server and includes static HTML/CSS and media. No automatic publishing or licence clearance. Local model, media playback and export acceptance remain unverified.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## 21. Project tool API integration — v1.6.157

- Registered the local-only `POST /api/jinky/projects/:projectId/tools/run` endpoint that the project workspace browser already called. This closes the UI/backend integration gap discovered during the v1.6.156 source review.
- The allowlist now includes `workspace.list`, bounded `workspace.read` and `workspace.create`. Create is restricted to one new supported text file under the managed project workspace; existing files are not overwritten. Existing path containment and extension/size checks remain in force.
- The workspace browser uses this same endpoint for create operations and records the tool result/elapsed time in the project history feed.
- No shell, arbitrary code execution, model downloads, dependency changes or inference-pipeline changes. Model-driven planning/dispatch, cancellation, bounded retries and live activity events remain future work.
- Added filesystem and HTTP integration tests to the Ubuntu/Windows CI workflow. Hosted validation and actual local Windows UI acceptance must be recorded separately.


## Structured project context reads — v1.6.159

- Added a strict JSON-only, read-only file planner. The parser accepts only an object containing a `reads` array, at most three unique paths, each present in the server-generated workspace listing. Unknown keys, malformed JSON, duplicates, excessive calls and unlisted paths are rejected.
- Before project-scoped build/plan/coding responses, the server reads available governance files in a deterministic priority order: AI_START_HERE.md, AGENTS.md, handover, roadmap, changelog, issue register and feature catalogue. It conditionally includes dependency/transfer ledgers and the relevant Phase 21/23, shared-asset or UI specification.
- Each request is limited to 12 files, 24,000 context characters and a 7-second planner request. Individual excerpts are bounded; long current records use their latest tail. If optional planning fails, mandatory reads continue; if workspace tools fail, Jinky continues without them and logs a warning.
- The final answer still uses the existing llama.cpp streaming endpoint. Only read tools are automatically dispatched. Writes remain explicit UI actions; shell, arbitrary code, destructive and external actions are not part of this stage.
- Actual read paths, elapsed time and character counts are sent through SSE and saved to project history without persisting file contents.

``````
