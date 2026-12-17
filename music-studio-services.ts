import type { Express, Request } from 'express';

export interface MusicStudioServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const DEFAULT_ACE_STEP_URL = 'http://127.0.0.1:8001';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function resolveAceStepUrl(): string {
  const raw = (process.env.ACESTEP_API_URL || DEFAULT_ACE_STEP_URL).trim();
  const parsed = new URL(raw);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('ACESTEP_API_URL must use HTTP or HTTPS.');
  }
  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('Music Studio only connects to a loopback ACE-Step API address.');
  }
  if (parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password) {
    throw new Error('ACESTEP_API_URL must be a local API origin without a path, query, or credentials.');
  }
  return parsed.origin;
}

async function fetchJson(url: string, timeoutMs = 5000): Promise<{ response: Response; payload: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Read-only connection checks for the user's existing ACE-Step installation.
 * This service never starts ACE-Step, initialises models, or downloads weights.
 */
export function registerMusicStudioServices(app: Express, deps: MusicStudioServicesDeps): void {
  app.get('/api/music-studio/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Music Studio service access is available only on this PC.' });
    }

    res.setHeader('Cache-Control', 'no-store');

    let apiUrl = DEFAULT_ACE_STEP_URL;
    try {
      apiUrl = resolveAceStepUrl();
      const healthResult = await fetchJson(`${apiUrl}/health`);
      const healthData = healthResult.payload?.data ?? healthResult.payload;
      const healthy = healthResult.response.ok && (
        healthResult.payload?.code === 200 ||
        healthData?.status === 'ok'
      );

      if (!healthy) {
        const detail = healthResult.payload?.error ||
          healthResult.payload?.detail ||
          `ACE-Step health check returned HTTP ${healthResult.response.status}.`;
        return res.status(503).json({
          connected: false,
          apiUrl,
          checkedAt: new Date().toISOString(),
          error: detail,
        });
      }

      let inventory: any = null;
      let inventoryError: string | null = null;
      try {
        const inventoryResult = await fetchJson(`${apiUrl}/v1/model_inventory`);
        if (!inventoryResult.response.ok || inventoryResult.payload?.code !== 200) {
          inventoryError = inventoryResult.payload?.error ||
            inventoryResult.payload?.detail ||
            `Model inventory returned HTTP ${inventoryResult.response.status}.`;
        } else {
          const data = inventoryResult.payload?.data ?? inventoryResult.payload;
          inventory = {
            defaultModel: typeof data?.default_model === 'string' ? data.default_model : null,
            models: Array.isArray(data?.models) ? data.models.map((model: any) => ({
              name: String(model?.name || 'Unknown model'),
              isDefault: Boolean(model?.is_default),
              isLoaded: Boolean(model?.is_loaded),
              supportedTaskTypes: Array.isArray(model?.supported_task_types)
                ? model.supported_task_types.map((task: unknown) => String(task))
                : [],
            })) : [],
            lmModels: Array.isArray(data?.lm_models) ? data.lm_models.map((model: any) => ({
              name: String(model?.name || 'Unknown language model'),
              isLoaded: Boolean(model?.is_loaded),
            })) : [],
            loadedLmModel: typeof data?.loaded_lm_model === 'string' ? data.loaded_lm_model : null,
            llmInitialized: Boolean(data?.llm_initialized),
          };
        }
      } catch (error) {
        inventoryError = error instanceof Error ? error.message : 'Unable to read ACE-Step model inventory.';
      }

      return res.json({
        connected: true,
        apiUrl,
        checkedAt: new Date().toISOString(),
        health: {
          status: String(healthData?.status || 'ok'),
          version: typeof healthData?.version === 'string' ? healthData.version : null,
          modelsInitialized: Boolean(healthData?.models_initialized),
          llmInitialized: Boolean(healthData?.llm_initialized),
          loadedModel: typeof healthData?.loaded_model === 'string' ? healthData.loaded_model : null,
          loadedLmModel: typeof healthData?.loaded_lm_model === 'string' ? healthData.loaded_lm_model : null,
        },
        inventory,
        inventoryError,
      });
    } catch (error) {
      const detail = error instanceof Error
        ? (error.name === 'AbortError' ? 'ACE-Step did not respond before the 5-second timeout.' : error.message)
        : 'ACE-Step API is not reachable.';
      return res.status(503).json({
        connected: false,
        apiUrl,
        checkedAt: new Date().toISOString(),
        error: detail,
      });
    }
  });
}
