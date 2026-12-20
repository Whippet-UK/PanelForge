import type { LicenseRegisterEntry } from '../types/licenseRegister.ts';

export type ModelLicenseStatus = 'commercial-permitted' | 'non-commercial-only' | 'restrictions-apply' | 'unverified';

export interface ModelLicenseAssessment {
  status: ModelLicenseStatus;
  label: string;
  summary: string;
  licence: string;
  sourceUrl: string;
  assessedArtefact: string;
  source?: 'register' | 'baseline' | 'fallback';
  spdxId?: string;
  versionOrRevision?: string;
  sha256?: string;
  lastCheckedAt?: string;
}

export const LICENSE_REGISTER_UPDATED_EVENT = 'panelforge:license-register-updated';

export const PROJECT_LICENSE_REGISTER_URL =
  'https://github.com/Whippet-UK/PanelForge/blob/main/docs/reference/MODEL_AND_ENGINE_LICENSES.md';

const UNVERIFIED: ModelLicenseAssessment = {
  status: 'unverified',
  label: 'Unverified — do not assume permission',
  summary: 'The exact model file, revision and associated assets have not been verified. Commercial permission is not established. Check the model card and licence for this exact artefact before commercial use or redistribution.',
  licence: 'Not verified',
  sourceUrl: PROJECT_LICENSE_REGISTER_URL,
  assessedArtefact: 'Exact file and revision not yet identified',
  source: 'fallback',
};

const VERIFIED: Record<string, ModelLicenseAssessment> = {
  'suno/bark': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · MIT',
    summary: 'The identified Bark project is MIT-licensed. Preserve the required copyright and licence notices, and verify separate terms for any specific release or associated asset.',
    licence: 'MIT',
    sourceUrl: 'https://github.com/suno-ai/bark',
    assessedArtefact: 'Suno Bark project; exact downloaded release must still be checked',
    source: 'baseline',
  },
  'coqui/xtts-v2': {
    status: 'non-commercial-only',
    label: 'Non-commercial only · CPML',
    summary: 'The identified XTTS v2 model is governed by CPML terms that restrict commercial use, including outputs as stated in those terms.',
    licence: 'CPML',
    sourceUrl: 'https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt',
    assessedArtefact: 'Coqui XTTS v2 model weights',
    source: 'baseline',
  },
};

const STATUS_LABELS: Record<ModelLicenseStatus, string> = {
  'commercial-permitted': 'Commercial permitted',
  'non-commercial-only': 'Non-commercial only',
  'restrictions-apply': 'Restrictions apply',
  unverified: 'Unverified — do not assume permission',
};

export function canonicalModelKey(value: string): string {
  return value.trim().replace(/\\/g, '/').replace(/\.(safetensors|ckpt|gguf|pt|pth|bin|onnx)$/i, '').toLowerCase();
}

function hasValidHttpUrl(value: string | undefined): boolean {
  if (!value?.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function assessmentFromRegisterEntry(entry: LicenseRegisterEntry): ModelLicenseAssessment {
  const licenceName = entry.licenceName.trim() || 'Not verified';
  const backedCommercial =
    entry.status !== 'commercial-permitted' ||
    (hasValidHttpUrl(entry.sourceUrl) && licenceName.toLowerCase() !== 'not verified');
  const status: ModelLicenseStatus = backedCommercial ? entry.status : 'unverified';
  const summary = backedCommercial
    ? entry.summary
    : 'Register entry is marked commercial-permitted without an explicit licence name and http(s) source URL; treating as unverified until backed.';

  return {
    status,
    label: `${STATUS_LABELS[status]} · ${licenceName}`,
    summary,
    licence: licenceName,
    sourceUrl: hasValidHttpUrl(entry.sourceUrl) ? entry.sourceUrl!.trim() : PROJECT_LICENSE_REGISTER_URL,
    assessedArtefact: entry.versionOrRevision ? `${entry.name} (${entry.versionOrRevision})` : entry.name,
    source: 'register',
    spdxId: entry.spdxId,
    versionOrRevision: entry.versionOrRevision,
    sha256: entry.sha256,
    lastCheckedAt: entry.lastCheckedAt,
  };
}

function pickPreferredEntry(matches: LicenseRegisterEntry[]): LicenseRegisterEntry {
  return [...matches].sort((a, b) => {
    if (a.seedDefault !== b.seedDefault) return a.seedDefault ? 1 : -1;
    return b.lastCheckedAt.localeCompare(a.lastCheckedAt);
  })[0];
}

/** Exact, deliberately conservative lookup. Unknown filenames never inherit a family-level licence. */
export function assessModelLicence(
  modelName: string,
  registerEntries?: readonly LicenseRegisterEntry[],
): ModelLicenseAssessment {
  if (!modelName.trim()) return UNVERIFIED;
  const key = canonicalModelKey(modelName);
  if (registerEntries && registerEntries.length > 0) {
    const exactMatches = registerEntries.filter((entry) => canonicalModelKey(entry.name) === key);
    if (exactMatches.length > 0) {
      return assessmentFromRegisterEntry(pickPreferredEntry(exactMatches));
    }
  }
  if (key === 'suno/bark' || key === 'bark') return VERIFIED['suno/bark'];
  if (key === 'coqui/xtts-v2' || key === 'xtts-v2') return VERIFIED['coqui/xtts-v2'];
  return UNVERIFIED;
}