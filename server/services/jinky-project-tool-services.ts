import { createHash, randomUUID } from 'node:crypto';
import type { Express, Request } from 'express';
import { runProjectTool, validateProjectToolInput } from './jinky-tool-runner.ts';
import { readWorkspaceText, readWorkspaceQuarantineRecord } from './jinky-workspace-tools.ts';

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create' | 'workspace.mkdir' | 'workspace.import' | 'workspace.update' | 'workspace.copy' | 'workspace.move' | 'workspace.rename' | 'workspace.quarantine' | 'workspace.restore'; input: Record<string, unknown>; expiresAt: number };
const pendingApprovals = new Map<string, PendingApproval>();

function expirePendingApprovals(now = Date.now()): void {
  for (const [id, approval] of pendingApprovals) if (approval.expiresAt <= now) pendingApprovals.delete(id);
}

/** Local UI execution gateway. Reads are direct; all project writes require a one-use approval ticket. */
export function registerJinkyProjectToolServices(app: Express, deps: JinkyProjectToolServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.list' && req.body?.tool !== 'workspace.read' && req.body?.tool !== 'workspace.export' && req.body?.tool !== 'workspace.quarantine.list') {
      return res.status(403).json({ error: 'Project writes require a separate user approval step.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try { return res.json(await runProjectTool(req.params.projectId, req.body.tool, req.body?.input, { signal: controller.signal })); }
    catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
      const message = error instanceof Error ? error.message : 'Project tool execution failed.';
      return res.status(/not found|invalid project/i.test(message) ? 404 : 400).json({ error: message });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/tools/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.create' && req.body?.tool !== 'workspace.mkdir' && req.body?.tool !== 'workspace.import' && req.body?.tool !== 'workspace.update' && req.body?.tool !== 'workspace.copy' && req.body?.tool !== 'workspace.move' && req.body?.tool !== 'workspace.rename' && req.body?.tool !== 'workspace.quarantine' && req.body?.tool !== 'workspace.restore') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
    try {
      const input = validateProjectToolInput(req.body.tool, req.body.input);
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      const approvalId = randomUUID();
      const tool = req.body.tool as PendingApproval['tool'];
      const storedInput = tool === 'workspace.create'
        ? { path: input.path, content: input.content }
        : tool === 'workspace.mkdir'
          ? { path: input.path }
        : tool === 'workspace.import'
          ? { path: input.path, content: input.content }
        : tool === 'workspace.quarantine'
          ? { path: input.path, expectedSha256: input.expectedSha256 }
          : tool === 'workspace.restore'
            ? { id: input.id }
        : tool === 'workspace.update'
          ? { path: input.path, content: input.content, expectedSha256: input.expectedSha256 }
          : { sourcePath: input.sourcePath, destinationPath: input.destinationPath, expectedSha256: input.expectedSha256 };
      let summary: Record<string, unknown>;
      if (tool === 'workspace.mkdir') {
        summary = { operation: 'create-folder', path: input.path, recursive: false, overwrite: false };
      } else if (tool === 'workspace.import') {
        const bytes = Buffer.from(input.content as string, 'utf8');
        summary = { operation: 'import', path: input.path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), overwrite: false };
      } else if (tool === 'workspace.restore') {
        summary = await readWorkspaceQuarantineRecord(req.params.projectId, input.id);
      } else if (tool === 'workspace.quarantine') {
        const source = await readWorkspaceText(req.params.projectId, input.path);
        if (source.truncated || source.sourceBytes > 128 * 1024) throw new Error('Quarantine is limited to text files under 128 KB.');
        if (source.sha256.toLowerCase() !== String(input.expectedSha256).toLowerCase()) throw new Error('The source file changed after preview. Reload it and review the latest contents before quarantining.');
        summary = { operation: 'quarantine', path: input.path, bytes: source.sourceBytes, expectedSha256: source.sha256 };
      } else if (tool === 'workspace.copy' || tool === 'workspace.move' || tool === 'workspace.rename') {
        const source = await readWorkspaceText(req.params.projectId, input.sourcePath);
        if (source.truncated || source.sourceBytes > 128 * 1024) throw new Error('Workspace file operation is limited to text files under 128 KB.');
        if (source.sha256.toLowerCase() !== String(input.expectedSha256).toLowerCase()) {
          throw new Error('The source file changed after preview. Reload it and review the latest contents before preparing another copy.');
        }
        summary = {
          operation: tool.slice('workspace.'.length),
          sourcePath: input.sourcePath, destinationPath: input.destinationPath,
          bytes: source.sourceBytes, expectedSha256: source.sha256,
        };
      } else {
        summary = {
          path: input.path,
          bytes: Buffer.byteLength(input.content as string, 'utf8'),
          ...(tool === 'workspace.update' ? { expectedSha256: input.expectedSha256 } : {}),
        };
      }
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      pendingApprovals.set(approvalId, { projectId: req.params.projectId, tool, input: storedInput, expiresAt: Date.now() + APPROVAL_TTL_MS });
      return res.status(201).json({ approvalId, tool, summary, expiresInMs: APPROVAL_TTL_MS });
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
