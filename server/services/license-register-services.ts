import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express, Request } from 'express';
import type {
  LicenseRegisterCategory,
  LicenseRegisterEntry,
  LicenseRegisterResponse,
  LicenseRegisterStatus,
  LicenseRegisterSummary,
} from '../../src/types/licenseRegister.ts';
import { recordSystemHubEvent } from './phase24-system-hub-services.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface LicenseRegisterServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

interface LicenseRegisterDocument {
  schemaVersion: 1;
  updatedAt: string;
  entries: LicenseRegisterEntry[];
}

const VALID_STATUSES: ReadonlySet<LicenseRegisterStatus> = new Set([
  'commercial-permitted',
  'non-commercial-only',
  'restrictions-apply',
  'unverified',
]);

const VALID_CATEGORIES: ReadonlySet<LicenseRegisterCategory> = new Set([
  'engine',
  'model-weights',
  'voice-pack',
  'lora-adapter',
  'font',
  'media-asset',
  'other',
]);

export const LICENSE_REGISTER_DISCLAIMER =
  'Informational compliance register, not legal advice. Code packages, model weights, voice packs, datasets, LoRAs, fonts, and generated outputs can carry separate terms. User attestation does not override an upstream licence.';

const BASELINE_CHECKED_AT = '2026-12-19T00:00:00.000Z';

function buildBaselineEntries(): LicenseRegisterEntry[] {
  return [
    {
      id: 'baseline-suno-bark',
      name: 'Suno Bark (software & model)',
      category: 'model-weights',
      studio: 'unified-audio-deck',
      status: 'commercial-permitted',
      licenceName: 'MIT',
      spdxId: 'MIT',
      sourceUrl: 'https://github.com/suno-ai/bark',
      weightsTermsNote: 'Reviewed candidate; not integrated. Recheck exact release terms before acquisition.',
      outputTermsNote: 'Not a blanket guarantee regarding output rights or third-party claims.',
      attributionNote: 'Preserve MIT copyright and licence notice.',
      summary: 'Commercial permitted under MIT, subject to MIT notice and any separate terms for associated assets.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-coqui-xtts-v2',
      name: 'Coqui XTTS v2 (model weights)',
      category: 'model-weights',
      studio: 'unified-audio-deck',
      status: 'non-commercial-only',
      licenceName: 'CPML',
      sourceUrl: 'https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt',
      weightsTermsNote: 'Not integrated. Coqui Public Model License restricts commercial use.',
      outputTermsNote: 'Generated outputs are restricted under CPML terms; commercial use requires separate written permission.',
      summary: 'Non-commercial only under CPML. Do not use for commercial work without separate written permission.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-kokoro-onnx',
      name: 'Kokoro ONNX runtime, model & voice pack',
      category: 'voice-pack',
      studio: 'jinky',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Exact model files, release revision, and voice pack have not been audited.',
      outputTermsNote: 'Do not assume commercial-use or redistribution permission until verified.',
      summary: 'Existing local feature; exact artifact, version, hashes, and licence notices still need auditing.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-faster-whisper',
      name: 'Faster-Whisper package & Whisper model files',
      category: 'engine',
      studio: 'jinky',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Package, CTranslate2 conversion, and model weights must be assessed separately.',
      outputTermsNote: 'Review upstream model terms before commercial deployment.',
      summary: 'Existing local STT stack; exact package versions and model sources require separate verification.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-ace-step',
      name: 'ACE-Step code, checkpoints & assets',
      category: 'model-weights',
      studio: 'music-studio',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Code, weights, vocoder, and downloaded assets must be mapped individually.',
      outputTermsNote: 'Review output and redistribution terms per exact checkpoint.',
      summary: 'Existing Music Studio integration; exact release, revision IDs, hashes, and licence files pending audit.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-audiocraft-musicgen',
      name: 'AudioCraft / MusicGen / AudioGen weights',
      category: 'model-weights',
      studio: 'music-studio',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Do not infer model-weight permissions from the AudioCraft code licence.',
      outputTermsNote: 'Check the exact Meta model card and model-specific licence for each checkpoint.',
      summary: 'Existing Music Studio integration; per-checkpoint Meta model card audit pending.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-demucs',
      name: 'Demucs package & pretrained separation weights',
      category: 'engine',
      studio: 'music-studio',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Check package licence and selected pretrained weights separately.',
      summary: 'Existing stem-separation integration; exact package and weight terms pending audit.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-image-forge-comfy',
      name: 'ComfyUI, SD WebUI Forge & checkpoints / VAEs / LoRAs',
      category: 'lora-adapter',
      studio: 'image-studio',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Each SD/SDXL/FLUX/Wan/LTX checkpoint, VAE, LoRA, ControlNet, and extension carries distinct terms.',
      outputTermsNote: 'Never infer rights from the UI or engine licence alone.',
      summary: 'Existing integrations; maintain a per-file inventory with source URL, revision, SHA-256, and licence.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-jinky-gguf',
      name: 'Jinky local LLM (Qwen/GGUF models & llama.cpp)',
      category: 'model-weights',
      studio: 'jinky',
      status: 'unverified',
      licenceName: 'Not verified',
      weightsTermsNote: 'Verify each model card, quantisation source, and mmproj projector separately.',
      outputTermsNote: 'Prompts and outputs may have separate considerations per model licence.',
      summary: 'Existing local inference integrations; per-model revision and redistribution audit pending.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
    {
      id: 'baseline-hardware-telemetry',
      name: 'Hardware telemetry (LibreHardwareMonitor, PresentMon, RTSS)',
      category: 'engine',
      studio: 'sensors',
      status: 'unverified',
      licenceName: 'Not verified',
      attributionNote: 'Record upstream repository, version, licence, and attribution notices in third-party audit.',
      summary: 'Unverified in this register; exact installed versions and notices still need recording.',
      lastCheckedAt: BASELINE_CHECKED_AT,
      seedDefault: true,
    },
  ];
}

function registerDir(): string {
  return path.resolve(
    process.env.PANELFORGE_LICENSE_REGISTER_DIR || path.join(__dirname, 'storage', 'license-register'),
  );
}

function registerFilePath(): string {
  return path.join(registerDir(), 'license-register.v1.json');
}

function computeSummary(entries: LicenseRegisterEntry[]): LicenseRegisterSummary {
  const summary: LicenseRegisterSummary = {
    total: entries.length,
    commercialPermitted: 0,
    nonCommercialOnly: 0,
    restrictionsApply: 0,
    unverified: 0,
  };
  for (const entry of entries) {
    if (entry.status === 'commercial-permitted') summary.commercialPermitted += 1;
    else if (entry.status === 'non-commercial-only') summary.nonCommercialOnly += 1;
    else if (entry.status === 'restrictions-apply') summary.restrictionsApply += 1;
    else summary.unverified += 1;
  }
  return summary;
}

function cleanOptionalText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed ? trimmed : undefined;
}

function validateSourceUrl(raw: unknown): { ok: true; value?: string } | { ok: false; error: string } {
  const cleaned = cleanOptionalText(raw, 500);
  if (!cleaned) return { ok: true, value: undefined };
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Source URL must use http:// or https://.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'Source URL must be a valid http:// or https:// URL.' };
  }
}

function validateSha256(raw: unknown): { ok: true; value?: string } | { ok: false; error: string } {
  const cleaned = cleanOptionalText(raw, 128);
  if (!cleaned) return { ok: true, value: undefined };
  const normalized = cleaned.toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    return { ok: false, error: 'SHA-256 digest must be exactly 64 hexadecimal characters.' };
  }
  return { ok: true, value: normalized };
}

function validateEntryPayload(
  body: Record<string, unknown>,
  existing?: LicenseRegisterEntry,
): { ok: true; entry: Omit<LicenseRegisterEntry, 'id' | 'lastCheckedAt' | 'seedDefault'> } | { ok: false; error: string } {
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 180) : existing?.name ?? '';
  if (!name) return { ok: false, error: 'Artefact name is required.' };

  const statusRaw = typeof body.status === 'string' ? body.status.trim() : existing?.status ?? 'unverified';
  if (!VALID_STATUSES.has(statusRaw as LicenseRegisterStatus)) {
    return { ok: false, error: 'Invalid licence status.' };
  }
  const status = statusRaw as LicenseRegisterStatus;

  const categoryRaw = typeof body.category === 'string' ? body.category.trim() : existing?.category ?? 'model-weights';
  if (!VALID_CATEGORIES.has(categoryRaw as LicenseRegisterCategory)) {
    return { ok: false, error: 'Invalid artefact category.' };
  }
  const category = categoryRaw as LicenseRegisterCategory;

  const studio = (typeof body.studio === 'string' ? body.studio.trim() : existing?.studio ?? 'general')
    .slice(0, 64) || 'general';
  const licenceName = (typeof body.licenceName === 'string' ? body.licenceName.trim() : existing?.licenceName ?? '')
    .slice(0, 120) || 'Not verified';
  const summary = (typeof body.summary === 'string' ? body.summary.trim() : existing?.summary ?? '').slice(0, 1000);
  if (!summary) return { ok: false, error: 'A plain-language licence summary is required.' };

  const sourceRes = body.sourceUrl !== undefined ? validateSourceUrl(body.sourceUrl) : { ok: true as const, value: existing?.sourceUrl };
  if (!sourceRes.ok) return sourceRes;

  const shaRes = body.sha256 !== undefined ? validateSha256(body.sha256) : { ok: true as const, value: existing?.sha256 };
  if (!shaRes.ok) return shaRes;

  if (status === 'commercial-permitted') {
    if (!licenceName || licenceName.toLowerCase() === 'not verified') {
      return { ok: false, error: 'Commercial-permitted status requires an explicit licence name (e.g. MIT, Apache-2.0).' };
    }
    if (!sourceRes.value) {
      return { ok: false, error: 'Commercial-permitted status requires an authoritative http(s) licence source URL.' };
    }
  }

  return {
    ok: true,
    entry: {
      name,
      category,
      studio,
      status,
      licenceName,
      spdxId: body.spdxId !== undefined ? cleanOptionalText(body.spdxId, 64) : existing?.spdxId,
      versionOrRevision:
        body.versionOrRevision !== undefined ? cleanOptionalText(body.versionOrRevision, 120) : existing?.versionOrRevision,
      sha256: shaRes.value,
      sourceUrl: sourceRes.value,
      weightsTermsNote:
        body.weightsTermsNote !== undefined ? cleanOptionalText(body.weightsTermsNote, 600) : existing?.weightsTermsNote,
      outputTermsNote:
        body.outputTermsNote !== undefined ? cleanOptionalText(body.outputTermsNote, 600) : existing?.outputTermsNote,
      attributionNote:
        body.attributionNote !== undefined ? cleanOptionalText(body.attributionNote, 600) : existing?.attributionNote,
      summary,
    },
  };
}

async function readRegisterDocument(): Promise<LicenseRegisterDocument> {
  const filePath = registerFilePath();
  try {
    const raw = await fs.promises.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LicenseRegisterDocument>;
    if (parsed.schemaVersion === 1 && Array.isArray(parsed.entries)) {
      return {
        schemaVersion: 1,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : BASELINE_CHECKED_AT,
        entries: parsed.entries,
      };
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      throw err;
    }
  }
  const seeded: LicenseRegisterDocument = {
    schemaVersion: 1,
    updatedAt: BASELINE_CHECKED_AT,
    entries: buildBaselineEntries(),
  };
  await writeRegisterDocument(seeded);
  return seeded;
}

async function writeRegisterDocument(doc: LicenseRegisterDocument): Promise<void> {
  const dir = registerDir();
  await fs.promises.mkdir(dir, { recursive: true });
  const target = registerFilePath();
  const temp = `${target}.${crypto.randomUUID()}.tmp`;
  await fs.promises.writeFile(temp, JSON.stringify(doc, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
  try {
    await fs.promises.rename(temp, target);
  } catch (err) {
    await fs.promises.rm(temp, { force: true }).catch(() => undefined);
    throw err;
  }
}

let writeQueue: Promise<void> = Promise.resolve();

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const op = writeQueue.then(fn);
  writeQueue = op.then(() => undefined, () => undefined);
  return op;
}

export async function getLicenseRegisterSnapshot(filters?: {
  status?: string;
  category?: string;
  search?: string;
}): Promise<LicenseRegisterResponse> {
  const doc = await readRegisterDocument();
  const summary = computeSummary(doc.entries);
  const statusFilter = filters?.status && VALID_STATUSES.has(filters.status as LicenseRegisterStatus) ? filters.status : '';
  const categoryFilter =
    filters?.category && VALID_CATEGORIES.has(filters.category as LicenseRegisterCategory) ? filters.category : '';
  const query = (filters?.search ?? '').trim().toLowerCase();

  const entries = doc.entries.filter((entry) => {
    if (statusFilter && entry.status !== statusFilter) return false;
    if (categoryFilter && entry.category !== categoryFilter) return false;
    if (query) {
      const hay = [
        entry.name,
        entry.studio,
        entry.licenceName,
        entry.spdxId ?? '',
        entry.versionOrRevision ?? '',
        entry.summary,
        entry.sha256 ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return {
    schemaVersion: 1,
    updatedAt: doc.updatedAt,
    disclaimer: LICENSE_REGISTER_DISCLAIMER,
    summary,
    entries,
  };
}

export function registerLicenseRegisterServices(app: Express, deps: LicenseRegisterServicesDeps): void {
  app.get('/api/license-register', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Licensing register access is available only on this PC.' });
    }
    try {
      res.setHeader('Cache-Control', 'no-store');
      const snapshot = await getLicenseRegisterSnapshot({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      return res.json(snapshot);
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Licensing register unavailable.' });
    }
  });

  app.get('/api/license-register/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Licensing register export is available only on this PC.' });
    }
    try {
      const snapshot = await getLicenseRegisterSnapshot();
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', 'attachment; filename="panelforge-license-register.json"');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.send(JSON.stringify({ exportedAt: new Date().toISOString(), ...snapshot }, null, 2) + '\n');
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Export failed.' });
    }
  });

  app.post('/api/license-register/entries', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Licensing register changes are available only on this PC.' });
    }
    const validated = validateEntryPayload((req.body ?? {}) as Record<string, unknown>);
    if (!validated.ok) return res.status(400).json({ error: validated.error });

    try {
      const created = await withWriteLock(async () => {
        const doc = await readRegisterDocument();
        const now = new Date().toISOString();
        const entry: LicenseRegisterEntry = {
          id: `lic-${crypto.randomUUID()}`,
          ...validated.entry,
          lastCheckedAt: now,
          seedDefault: false,
        };
        doc.entries.unshift(entry);
        doc.updatedAt = now;
        await writeRegisterDocument(doc);
        return entry;
      });
      recordSystemHubEvent({
        severity: created.status === 'non-commercial-only' ? 'warn' : 'info',
        stage: 'Licensing',
        message: `Added licence entry: ${created.name} (${created.status})`,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.status(201).json({ entry: created });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to save licence entry.' });
    }
  });

  app.put('/api/license-register/entries/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Licensing register changes are available only on this PC.' });
    }
    const entryId = req.params.id.trim();
    if (!entryId || entryId.length > 100) return res.status(400).json({ error: 'Invalid entry ID.' });

    try {
      const result = await withWriteLock(async () => {
        const doc = await readRegisterDocument();
        const idx = doc.entries.findIndex((item) => item.id === entryId);
        if (idx === -1) return { kind: 'not-found' as const };
        const existing = doc.entries[idx];
        const validated = validateEntryPayload((req.body ?? {}) as Record<string, unknown>, existing);
        if (!validated.ok) return { kind: 'invalid' as const, error: validated.error };
        const now = new Date().toISOString();
        const updated: LicenseRegisterEntry = {
          ...existing,
          ...validated.entry,
          id: existing.id,
          seedDefault: existing.seedDefault,
          lastCheckedAt: now,
        };
        doc.entries[idx] = updated;
        doc.updatedAt = now;
        await writeRegisterDocument(doc);
        return { kind: 'ok' as const, entry: updated };
      });
      if (result.kind === 'not-found') return res.status(404).json({ error: 'Licence entry not found.' });
      if (result.kind === 'invalid') return res.status(400).json({ error: result.error });
      recordSystemHubEvent({
        severity: result.entry.status === 'non-commercial-only' ? 'warn' : 'info',
        stage: 'Licensing',
        message: `Updated licence entry: ${result.entry.name} (${result.entry.status})`,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ entry: result.entry });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to update licence entry.' });
    }
  });

  app.delete('/api/license-register/entries/:id', async (req, res) => {
    if (!deps.isLocalRequest(req)) {
      return res.status(403).json({ error: 'Licensing register changes are available only on this PC.' });
    }
    const entryId = req.params.id.trim();
    if (!entryId || entryId.length > 100) return res.status(400).json({ error: 'Invalid entry ID.' });

    try {
      const outcome = await withWriteLock(async () => {
        const doc = await readRegisterDocument();
        const idx = doc.entries.findIndex((item) => item.id === entryId);
        if (idx === -1) return { kind: 'not-found' as const };
        if (doc.entries[idx].seedDefault) return { kind: 'protected' as const };
        const [removed] = doc.entries.splice(idx, 1);
        doc.updatedAt = new Date().toISOString();
        await writeRegisterDocument(doc);
        return { kind: 'ok' as const, removed };
      });
      if (outcome.kind === 'not-found') return res.status(404).json({ error: 'Licence entry not found.' });
      if (outcome.kind === 'protected') {
        return res.status(409).json({
          error: 'Baseline compliance entries cannot be deleted. Update the entry instead after verifying exact upstream terms.',
        });
      }
      recordSystemHubEvent({
        severity: 'info',
        stage: 'Licensing',
        message: `Removed user licence entry: ${outcome.removed.name}`,
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ deleted: true, id: entryId });
    } catch (error) {
      return res.status(503).json({ error: error instanceof Error ? error.message : 'Failed to delete licence entry.' });
    }
  });
}
