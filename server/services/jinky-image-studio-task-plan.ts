export const MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS = 4;

export interface JinkyImageStudioTaskPlan {
  schemaVersion: 1;
  summary: string;
  nodes: Array<{
    id: string;
    capabilityId: 'image-studio';
    operation: 'generate';
    purpose: string;
    dependsOn: string[];
    inputAssets: [];
    outputFormats: ['png'];
    inputs: { prompt: string; width: number; height: number; steps: number; cfg: number };
  }>;
}

/**
 * Build a bounded, user-authored sequential Image Studio graph.
 * This only creates inert plan data; the normal server validation and one-use
 * approval gateway remain authoritative before any engine call.
 */
export function createJinkyImageStudioTaskPlan(prompts: readonly string[]): JinkyImageStudioTaskPlan {
  if (!Array.isArray(prompts) || prompts.length < 1 || prompts.length > MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS) {
    throw new Error(`Choose between 1 and ${MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS} image steps.`);
  }
  const cleanPrompts = prompts.map((prompt, index) => {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) {
      throw new Error(`Image step ${index + 1} needs a prompt of 1–6000 characters.`);
    }
    return prompt.trim();
  });
  const nodes = cleanPrompts.map((prompt, index) => ({
    id: index === 0 ? 'image-generation' : `image-generation-${index + 1}`,
    capabilityId: 'image-studio' as const,
    operation: 'generate' as const,
    purpose: `Generate image step ${index + 1} from its reviewed prompt.`,
    dependsOn: index === 0 ? [] : [index === 1 ? 'image-generation' : `image-generation-${index}`],
    inputAssets: [] as [],
    outputFormats: ['png'] as ['png'],
    inputs: { prompt, width: 1024, height: 1024, steps: 25, cfg: 6.5 },
  }));
  return {
    schemaVersion: 1,
    summary: `Generate ${nodes.length} image ${nodes.length === 1 ? 'step' : 'steps'} sequentially using the existing Image Studio pipeline.`,
    nodes,
  };
}
