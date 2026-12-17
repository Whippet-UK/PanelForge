export type ModelLicenseStatus = 'commercial-permitted' | 'non-commercial-only' | 'restrictions-apply' | 'unverified';

export interface ModelLicenseAssessment {
  status: ModelLicenseStatus;
  label: string;
  summary: string;
  licence: string;
  sourceUrl: string;
  assessedArtefact: string;
}

const UNVERIFIED: ModelLicenseAssessment = {
  status: 'unverified',
  label: 'Unverified — do not assume permission',
  summary: 'The exact model file, revision and associated assets have not been verified. Commercial permission is not established. Check the model card and licence for this exact artefact before commercial use or redistribution.',
  licence: 'Not verified',
  sourceUrl: 'https://github.com/Whippet-UK/PanelForge/blob/main/MODEL_AND_ENGINE_LICENSES.md',
  assessedArtefact: 'Exact file and revision not yet identified',
};

const VERIFIED: Record<string, ModelLicenseAssessment> = {
  'suno/bark': {
    status: 'commercial-permitted',
    label: 'Commercial permitted · MIT',
    summary: 'The identified Bark project is MIT-licensed. Preserve the required copyright and licence notices, and verify separate terms for any specific release or associated asset.',
    licence: 'MIT',
    sourceUrl: 'https://github.com/suno-ai/bark',
    assessedArtefact: 'Suno Bark project; exact downloaded release must still be checked',
  },
  'coqui/xtts-v2': {
    status: 'non-commercial-only',
    label: 'Non-commercial only · CPML',
    summary: 'The identified XTTS v2 model is governed by CPML terms that restrict commercial use, including outputs as stated in those terms.',
    licence: 'CPML',
    sourceUrl: 'https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt',
    assessedArtefact: 'Coqui XTTS v2 model weights',
  },
};

function canonicalModelKey(value: string): string {
  return value.trim().replace(/\\/g, '/').replace(/\.(safetensors|ckpt|gguf|pt|pth|bin|onnx)$/i, '').toLowerCase();
}

/** Exact, deliberately conservative lookup. Unknown filenames never inherit a family-level licence. */
export function assessModelLicence(modelName: string): ModelLicenseAssessment {
  if (!modelName.trim()) return UNVERIFIED;
  const key = canonicalModelKey(modelName);
  if (key === 'suno/bark' || key === 'bark') return VERIFIED['suno/bark'];
  if (key === 'coqui/xtts-v2' || key === 'xtts-v2') return VERIFIED['coqui/xtts-v2'];
  return UNVERIFIED;
}