export type JinkyDirectCreativeJob = 'image-generation';
export type JinkyDirectJobMode = 'auto-orchestrate' | 'general-chat' | 'image-generation' | 'image-editing' | 'audio-generation' | 'music-generation' | 'gif-animation' | '3d-assets' | 'website-builder' | 'game-builder' | 'project-builder' | 'research';
/** Resolve only a narrow, unambiguous single-image generation request. */
export function resolveDirectJinkyCreativeJob(jobMode: JinkyDirectJobMode, prompt: string): JinkyDirectCreativeJob | null {
  const clean = typeof prompt === 'string' ? prompt.trim() : '';
  if (!clean) return null;
  if (jobMode === 'image-generation') return 'image-generation';
  if (jobMode !== 'auto-orchestrate') return null;
  const asksForImage = /\b(image|illustration|picture|artwork)\b/i.test(clean);
  const asksToCreate = /\b(create|generate|draw|make|illustrate)\b/i.test(clean);
  const isEditOrAnalysis = /\b(edit|inpaint|retouch|enhance|upscale|describe|analyse|analyze|identify|compare|remove|replace|change)\b/i.test(clean);
  // A request that names a different studio (Render Studio/Forge, GIF Maker, Music Studio, ...) belongs to the
  // broader planner, which routes it to that studio; the direct fast path is Image Studio only.
  const namesAnotherStudio = /\b(render studio|sd webui forge|gif maker|gif story|gif-story|music studio|ace[- ]step|audio ?deck|stream ?inject|blender|video studio)\b|\b(?:with|using|in|via|through|on)\s+forge\b/i.test(clean);
  const isMultiStage = /\b(and then|after that|then use|turn (?:it|this) into|make .* into|combine|composite|storyboard|sequence)\b/i.test(clean);
  return asksForImage && asksToCreate && !isEditOrAnalysis && !isMultiStage && !namesAnotherStudio ? 'image-generation' : null;
}
