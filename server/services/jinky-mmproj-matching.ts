export interface MmprojCandidate {
  path: string;
  fileName: string;
}

type VisionFamily = 'qwen25vl' | 'qwen35' | 'gemma4' | 'gemma3';

function compactModelName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getVisionFamily(value: string): VisionFamily | null {
  const name = compactModelName(value);
  if (name.includes('qwen25vl') || name.includes('qwen2vl')) return 'qwen25vl';
  if (name.includes('qwen35')) return 'qwen35';
  if (name.includes('gemma4')) return 'gemma4';
  if (name.includes('gemma3')) return 'gemma3';
  return null;
}

/**
 * Match a model to a projector by family. If the model is a supported vision
 * family and the only available projector has no family identifier in its
 * filename, use that sole generic candidate. Never attach a projector whose
 * filename explicitly identifies a different family.
 */
export function findMatchingMmprojForModel(
  modelFileName: string,
  availableMmproj: MmprojCandidate[],
): string | null {
  const modelFamily = getVisionFamily(modelFileName);
  if (!modelFamily) return null;

  const familyMatch = availableMmproj.find((candidate) => getVisionFamily(candidate.fileName) === modelFamily);
  if (familyMatch) return familyMatch.path;

  const explicitlyFamilyTagged = availableMmproj.filter((candidate) => getVisionFamily(candidate.fileName) !== null);
  if (explicitlyFamilyTagged.length > 0) return null;

  const genericCandidates = availableMmproj.filter((candidate) => /mmproj/i.test(candidate.fileName));
  return genericCandidates.length === 1 ? genericCandidates[0].path : null;
}
