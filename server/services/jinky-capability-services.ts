import type { Express, Request } from 'express';
import './jinky-creative-capabilities.ts';
import { listRegisteredCreativeCapabilities, inspectCapabilityHealth, inspectCapabilityResources } from './jinky-capability-registry.ts';

export interface JinkyCapabilityServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

/**
 * Exposes the single capability registry to Jinky's planner and diagnostics.
 * Metadata discovery is read-only; live probes run only when explicitly requested.
 */
export function registerJinkyCapabilityServices(app: Express, deps: JinkyCapabilityServicesDeps): void {
  app.get('/api/jinky/capabilities', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Capability discovery is available only on this PC.' });
    const capabilities = listRegisteredCreativeCapabilities();
    const requestedProbe = req.query.probe === '1';
    const ids = typeof req.query.ids === 'string'
      ? new Set(req.query.ids.split(',').map(value => value.trim()).filter(Boolean).slice(0, 20))
      : null;
    const selected = capabilities.filter(item => !ids || ids.has(item.id));
    const results = await Promise.all(selected.map(async item => {
      const [health, resources] = requestedProbe && item.availability !== 'deferred'
        ? await Promise.all([inspectCapabilityHealth(item), inspectCapabilityResources(item)])
        : ['unknown' as const, null] as const;
      return {
        id: item.id,
        purpose: item.purpose,
        accepts: [...item.accepts],
        outputs: [...item.outputs],
        operations: [...item.operations],
        dependencies: [...item.dependencies],
        execution: item.execution,
        resource: item.resource,
        resourceDemand: { ...item.resourceDemand },
        availability: item.availability,
        permission: item.permission,
        notes: item.notes,
        operationGuidance: item.operationGuidance ?? {},
        health,
        resources,
        probed: requestedProbe && item.availability !== 'deferred',
      };
    }));
    return res.json({ capabilities: results, inspectedAt: new Date().toISOString(), liveProbesRequested: requestedProbe });
  });
}
