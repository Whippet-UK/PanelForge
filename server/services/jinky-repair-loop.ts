/**
 * Bounded, Approval-Aware Autonomous Repair Loop (Phase 23).
 *
 * Security & trust guarantees:
 * - Executes ONLY fixed allowlisted validation checks (`typecheck`, `build`).
 * - NEVER executes model-generated shell commands or arbitrary code.
 * - Stages candidate file edits with SHA-256 precondition checks and a one-use
 *   approval token (5-minute TTL).
 * - Preserves an exact in-memory rollback snapshot before any approved write.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import type { Express, Request } from 'express';

export const REPAIR_ALLOWED_CHECKS = ['typecheck', 'build'] as const;
export type RepairCheckId = (typeof REPAIR_ALLOWED_CHECKS)[number];

export const REPAIR_MIN_RETRIES = 1;
export const REPAIR_MAX_RETRIES = 3;
export const REPAIR_APPROVAL_TTL_MS = 5 * 60 * 1000;
export const REPAIR_MAX_FILE_BYTES = 256 * 1024;
export const REPAIR_MAX_OUTPUT_CHARS = 12000;

export type RepairLoopPhase =
  | 'idle'
  | 'checking'
  | 'diagnostics-found'
  | 'awaiting-approval'
  | 'applied'
  | 'verified'
  | 'failed'
  | 'rolled-back';

export interface RepairDiagnostic {
  file: string;
  line: number;
  column: number;
  code: string;
  message: string;
}

export interface RepairStagedPatch {
  approvalId: string;
  relativePath: string;
  expectedSha256: string;
  originalContent: string;
  proposedContent: string;
  summary: string;
  expiresAt: number;
}

export interface RepairRollbackEntry {
  relativePath: string;
  originalContent: string;
  appliedSha256: string;
  appliedAt: string;
}

export interface RepairLoopState {
  phase: RepairLoopPhase;
  checkId: RepairCheckId;
  attempt: number;
  maxRetries: number;
  lastExitCode: number | null;
  lastOutput: string;
  diagnostics: RepairDiagnostic[];
  staged: Omit<RepairStagedPatch, 'originalContent' | 'proposedContent'> & {
    originalLines: number;
    proposedLines: number;
  } | null;
  canRollback: boolean;
  lastUpdatedAt: string | null;
}

const TS_DIAG_RE = /^(.+?)\((\d+),(\d+)\):\s+error\s+(TS\d+):\s+(.+)$/;
const BLOCKED_PATH_SEGMENTS = new Set(['.git', 'node_modules', 'dist', 'build', 'server/storage']);

export function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

export function isSafeRepairPath(raw: unknown, rootDir: string): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().replace(/\\/g, '/');
  if (!normalized || normalized.length > 220) return null;
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|css|html)$/i.test(normalized)) return null;
  if (/^\.env(\.|$)/i.test(path.basename(normalized))) return null;
  const parts = normalized.split('/');
  if (parts.some((p) => !p || p === '.' || p === '..' || BLOCKED_PATH_SEGMENTS.has(p))) return null;
  if (normalized.startsWith('server/storage/')) return null;

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, normalized);
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return rel.replace(/\\/g, '/');
}

export function parseTypeScriptDiagnostics(output: string, maxItems = 40): RepairDiagnostic[] {
  const results: RepairDiagnostic[] = [];
  for (const rawLine of output.split(/\r?\n/)) {
    if (results.length >= maxItems) break;
    const match = TS_DIAG_RE.exec(rawLine.trim());
    if (!match) continue;
    results.push({
      file: match[1].replace(/\\/g, '/'),
      line: Number(match[2]),
      column: Number(match[3]),
      code: match[4],
      message: match[5].slice(0, 300),
    });
  }
  return results;
}

export function clampRepairRetries(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 2;
  return Math.max(REPAIR_MIN_RETRIES, Math.min(REPAIR_MAX_RETRIES, n));
}

function runFixedCheck(
  checkId: RepairCheckId,
  cwd: string,
): Promise<{ exitCode: number; output: string }> {
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const command = checkId === 'build' ? npmBin : npxBin;
  const args = checkId === 'build' ? ['run', 'build'] : ['tsc', '--noEmit'];
  return new Promise((resolve) => {
    execFile(command, args, { cwd, timeout: 60_000, maxBuffer: 2 * 1024 * 1024 }, (error, stdout, stderr) => {
      const combined = `${stdout || ''}\n${stderr || ''}`.trim().slice(0, REPAIR_MAX_OUTPUT_CHARS);
      if (!error) {
        resolve({ exitCode: 0, output: combined });
        return;
      }
      const code = typeof (error as { code?: unknown }).code === 'number' ? ((error as { code: number }).code) : 1;
      resolve({ exitCode: code, output: combined || error.message });
    });
  });
}

export interface JinkyRepairLoopDeps {
  isLocalRequest: (req: Request) => boolean;
  rootDir?: string;
}

export function registerJinkyRepairLoopServices(app: Express, deps: JinkyRepairLoopDeps): void {
  const rootDir = deps.rootDir ?? process.cwd();
  let phase: RepairLoopPhase = 'idle';
  let checkId: RepairCheckId = 'typecheck';
  let attempt = 0;
  let maxRetries = 2;
  let lastExitCode: number | null = null;
  let lastOutput = '';
  let diagnostics: RepairDiagnostic[] = [];
  let staged: RepairStagedPatch | null = null;
  let rollbackEntry: RepairRollbackEntry | null = null;
  let lastUpdatedAt: string | null = null;

  const getState = (): RepairLoopState => {
    if (staged && staged.expiresAt <= Date.now()) {
      staged = null;
      if (phase === 'awaiting-approval') phase = diagnostics.length > 0 ? 'diagnostics-found' : 'idle';
    }
    return {
      phase,
      checkId,
      attempt,
      maxRetries,
      lastExitCode,
      lastOutput,
      diagnostics,
      staged: staged
        ? {
            approvalId: staged.approvalId,
            relativePath: staged.relativePath,
            expectedSha256: staged.expectedSha256,
            summary: staged.summary,
            expiresAt: staged.expiresAt,
            originalLines: staged.originalContent.split('\n').length,
            proposedLines: staged.proposedContent.split('\n').length,
          }
        : null,
      canRollback: Boolean(rollbackEntry),
      lastUpdatedAt,
    };
  };

  app.get('/api/jinky/repair-loop/status', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    return res.json(getState());
  });

  app.post('/api/jinky/repair-loop/reset', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    phase = 'idle';
    attempt = 0;
    lastExitCode = null;
    lastOutput = '';
    diagnostics = [];
    staged = null;
    lastUpdatedAt = new Date().toISOString();
    return res.json(getState());
  });

  app.post('/api/jinky/repair-loop/check', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const requestedCheck: RepairCheckId =
      req.body?.checkId === 'build' ? 'build' : 'typecheck';
    checkId = requestedCheck;
    if (req.body?.maxRetries !== undefined) maxRetries = clampRepairRetries(req.body.maxRetries);
    if (attempt >= maxRetries && phase !== 'applied' && req.body?.resetAttempts !== true) {
      phase = 'failed';
      lastUpdatedAt = new Date().toISOString();
      return res.status(409).json({
        error: `Retry limit reached (${attempt}/${maxRetries}). Roll back or reset before running another pass.`,
        state: getState(),
      });
    }
    if (req.body?.resetAttempts === true) attempt = 0;
    phase = 'checking';
    attempt += 1;
    lastUpdatedAt = new Date().toISOString();
    const result = await runFixedCheck(requestedCheck, rootDir);
    lastExitCode = result.exitCode;
    lastOutput = result.output;
    diagnostics = parseTypeScriptDiagnostics(result.output);
    phase = result.exitCode === 0 ? 'verified' : attempt >= maxRetries ? 'failed' : 'diagnostics-found';
    lastUpdatedAt = new Date().toISOString();
    return res.json(getState());
  });

  app.post('/api/jinky/repair-loop/prepare-patch', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const relPath = isSafeRepairPath(req.body?.path, rootDir);
    if (!relPath) return res.status(400).json({ error: 'Path must be a valid project source file inside the repository.' });
    const proposed = req.body?.proposedContent;
    if (typeof proposed !== 'string' || Buffer.byteLength(proposed, 'utf8') > REPAIR_MAX_FILE_BYTES) {
      return res.status(400).json({ error: 'Proposed content must be UTF-8 text up to 256 KB.' });
    }
    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'Target file does not exist.' });
    const original = fs.readFileSync(fullPath, 'utf8');
    if (Buffer.byteLength(original, 'utf8') > REPAIR_MAX_FILE_BYTES) {
      return res.status(400).json({ error: 'Target file exceeds 256 KB repair limit.' });
    }
    const expectedSha256 = sha256Text(original);
    const approvalId = crypto.randomUUID();
    staged = {
      approvalId,
      relativePath: relPath,
      expectedSha256,
      originalContent: original,
      proposedContent: proposed,
      summary: typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 240) : `Repair update for ${relPath}`,
      expiresAt: Date.now() + REPAIR_APPROVAL_TTL_MS,
    };
    phase = 'awaiting-approval';
    lastUpdatedAt = new Date().toISOString();
    return res.status(201).json(getState());
  });

  app.post('/api/jinky/repair-loop/apply', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const approvalId = typeof req.body?.approvalId === 'string' ? req.body.approvalId : '';
    const approved = req.body?.approved === true;
    if (!staged || staged.expiresAt <= Date.now() || staged.approvalId !== approvalId) {
      staged = null;
      return res.status(404).json({ error: 'No matching unexpired repair approval token.' });
    }
    const pending = staged;
    staged = null;
    if (!approved) {
      phase = diagnostics.length > 0 ? 'diagnostics-found' : 'idle';
      lastUpdatedAt = new Date().toISOString();
      return res.json({ applied: false, state: getState() });
    }
    const fullPath = path.join(rootDir, pending.relativePath);
    const current = fs.readFileSync(fullPath, 'utf8');
    if (sha256Text(current) !== pending.expectedSha256) {
      phase = 'failed';
      lastUpdatedAt = new Date().toISOString();
      return res.status(409).json({ error: 'File changed since repair patch was prepared; aborted safely.', state: getState() });
    }
    rollbackEntry = {
      relativePath: pending.relativePath,
      originalContent: pending.originalContent,
      appliedSha256: sha256Text(pending.proposedContent),
      appliedAt: new Date().toISOString(),
    };
    fs.writeFileSync(fullPath, pending.proposedContent, 'utf8');
    phase = 'applied';
    lastUpdatedAt = new Date().toISOString();
    return res.json({ applied: true, state: getState() });
  });

  app.post('/api/jinky/repair-loop/rollback', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (!rollbackEntry) return res.status(404).json({ error: 'No applied repair snapshot available to roll back.' });
    const fullPath = path.join(rootDir, rollbackEntry.relativePath);
    fs.writeFileSync(fullPath, rollbackEntry.originalContent, 'utf8');
    const restoredPath = rollbackEntry.relativePath;
    rollbackEntry = null;
    phase = 'rolled-back';
    lastUpdatedAt = new Date().toISOString();
    return res.json({ rolledBack: true, restoredPath, state: getState() });
  });
}
