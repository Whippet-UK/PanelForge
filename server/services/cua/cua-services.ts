import type { Express, Request } from 'express';
import { getCuaProviderStatus } from './cua-provider-registry.ts';
import { listCuaAudit, loadCuaAuditFromDisk } from './cua-audit.ts';

export function registerCuaServices(app: Express, deps: { isLocalRequest: (req: Request) => boolean }): void {
  app.get('/api/jinky/cua/audit', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Computer-use audit is available only on this PC.' });
    await loadCuaAuditFromDisk();
    const limit = Number(req.query.limit);
    return res.json({ entries: listCuaAudit(Number.isFinite(limit) && limit > 0 ? limit : 100) });
  });
  app.get('/api/jinky/cua/status', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Computer-use status is available only on this PC.' });
    return res.json({
      status: getCuaProviderStatus(),
      safeguards: [
        'Strict allowlisted action schema',
        'On-device redaction must be confirmed before vision input',
        'High-impact actions require explicit user confirmation',
        'Emergency-stop and user-input interruption hooks',
        'Three-repeat stuck-loop termination',
        'Three-frame rolling context and 4 MB per-frame cap',
        'Bounded timestamped action audit without chain-of-thought',
      ],
    });
  });
}
