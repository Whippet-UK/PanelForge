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
  'inswapper_128': {
    status: 'non-commercial-only',
    label: 'Non-commercial only · InsightFace Research',
    summary: 'While the insightface Python package is MIT-licensed, InsightFace pretrained model weights (including inswapper_128.onnx) are restricted to non-commercial research use only. Commercial use requires a separate licence from contact@insightface.ai.',
    licence: 'Non-commercial research only',
    sourceUrl: 'https://github.com/deepinsight/insightface',
    assessedArtefact: 'inswapper_128.onnx (InsightFace pretrained weights; local audit 2026-12-21, sha256 prefix e4a3f08c753cb72d...)',
    source: 'baseline',
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
  },
  'realvisxl_v4.0_lightning': {
    status: 'restrictions-apply',
    label: 'Restrictions apply · openrail++',
    summary: 'RealVisXL V4.0 Lightning is distributed under openrail++ (CreativeML Open RAIL++-M derivative). Commercial image generation is permitted subject to acceptable-use and safety restrictions; redistributed derivative models must carry OpenRAIL++ terms.',
    licence: 'openrail++',
    sourceUrl: 'https://huggingface.co/SG161222/RealVisXL_V4.0_Lightning',
    assessedArtefact: 'RealVisXL_V4.0_Lightning.safetensors (local audit 2026-12-21, sha256 prefix d6a48d3e2025448f...)',
    source: 'baseline',
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
  },
  'kokoro-v1.0': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · Apache-2.0',
    summary: 'hexgrad/Kokoro-82M model weights are Apache-2.0 licensed and the thewh1teagle/kokoro-onnx runtime wrapper is MIT licensed. Preserve required copyright and licence notices. Full 64-hex SHA-256 of the local copy can be archived via --json.',
    licence: 'Apache-2.0',
    spdxId: 'Apache-2.0',
    sourceUrl: 'https://github.com/hexgrad/kokoro',
    assessedArtefact: 'models/voice/kokoro-v1.0.onnx (local audit 2026-12-21, sha256 prefix 7d5df8ecf7d4b187...)',
    source: 'baseline',
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
  },
  'voices-v1.0': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · Apache-2.0',
    summary: 'Kokoro v1.0 voice embeddings pack from hexgrad/Kokoro-82M is Apache-2.0 licensed; kokoro-onnx runtime is MIT licensed. Preserve required copyright and licence notices. Full 64-hex SHA-256 of the local copy can be archived via --json.',
    licence: 'Apache-2.0',
    spdxId: 'Apache-2.0',
    sourceUrl: 'https://huggingface.co/hexgrad/Kokoro-82M',
    assessedArtefact: 'models/voice/voices-v1.0.bin (local audit 2026-12-21, sha256 prefix bca610b8308e8d99...)',
    source: 'baseline',
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
  },
  'presentmon-2.6.1-x64.exe': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · MIT',
    summary: 'Intel PresentMon Console 2.6.1 x64 is MIT-licensed. Preserve copyright and MIT licence notices when redistributing.',
    licence: 'MIT',
    spdxId: 'MIT',
    versionOrRevision: 'v2.6.1',
    sha256: '809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a',
    sourceUrl: 'https://github.com/GameTechDev/PresentMon',
    assessedArtefact: 'tools/PresentMon/PresentMon-2.6.1-x64.exe (Authenticode valid; full SHA-256 recorded)',
    source: 'baseline',
    lastCheckedAt: '2026-12-20T00:00:00.000Z',
  },
};

const EXACT_BASELINE_KEY_ALIASES: Record<string, keyof typeof VERIFIED> = {
  'suno/bark': 'suno/bark',
  bark: 'suno/bark',
  'coqui/xtts-v2': 'coqui/xtts-v2',
  'xtts-v2': 'coqui/xtts-v2',
  inswapper_128: 'inswapper_128',
  'forge-webui/models/insightface/inswapper_128': 'inswapper_128',
  'realvisxl_v4.0_lightning': 'realvisxl_v4.0_lightning',
  'forge-webui/models/stable-diffusion/realvisxl_v4.0_lightning': 'realvisxl_v4.0_lightning',
  'kokoro-v1.0': 'kokoro-v1.0',
  'models/voice/kokoro-v1.0': 'kokoro-v1.0',
  'voices-v1.0': 'voices-v1.0',
  'models/voice/voices-v1.0': 'voices-v1.0',
  'presentmon-2.6.1-x64.exe': 'presentmon-2.6.1-x64.exe',
  'tools/presentmon/presentmon-2.6.1-x64.exe': 'presentmon-2.6.1-x64.exe',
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
  const baselineKey = Object.prototype.hasOwnProperty.call(EXACT_BASELINE_KEY_ALIASES, key)
    ? EXACT_BASELINE_KEY_ALIASES[key]
    : undefined;
  if (baselineKey) return VERIFIED[baselineKey];
  return UNVERIFIED;
}