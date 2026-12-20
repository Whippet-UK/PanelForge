export type JinkyDirectCreativeJob = 'image-generation' | 'render-studio-image' | 'gif-story-panel' | 'music-generation';
export type JinkyDirectJobMode = 'auto-orchestrate' | 'general-chat' | 'image-generation' | 'image-editing' | 'audio-generation' | 'music-generation' | 'gif-animation' | '3d-assets' | 'website-builder' | 'game-builder' | 'project-builder' | 'research';

/**
 * Resolve only narrow, unambiguous single-step generation requests whose operations have
 * registered executors, strict input validation, and one-use approval tickets.
 */
export function resolveDirectJinkyCreativeJob(jobMode: JinkyDirectJobMode, prompt: string): JinkyDirectCreativeJob | null {
  const clean = typeof prompt === 'string' ? prompt.trim() : '';
  if (!clean) return null;
  if (jobMode === 'image-generation') return 'image-generation';

  const isStatusOrQuery = /\b(status|health|models?|checkpoints?|samplers?|loras?|inventory|projects?|list|index|progress|available|ready)\b/i.test(clean);
  const isEditOrAnalysis = /\b(edit|inpaint|img2img|retouch|enhance|upscale|describe|analyse|analyze|identify|compare|remove|replace|change|switch)\b/i.test(clean);
  const isMultiStage = /\b(and then|after that|then use|turn (?:it|this) into|make .* into|combine|composite|storyboard|sequence|batch)\b/i.test(clean);

  // Explicit Music Generation (MusicGen Small) fast path — strictly limited to the
  // cached 1–30s instrumental contract; never routes ACE-Step, AudioCraft/Medium,
  // AudioGen/SFX, Demucs, vocals/lyrics, cover/extend/repaint, hybrid, or non-music tasks.
  if (jobMode === 'music-generation') {
    if (clean.length > 3000 || isStatusOrQuery || isEditOrAnalysis || isMultiStage) return null;
    const isExcludedMusicRequest = /\b(ace[- ]?step|audiocraft|audiogen|musicgen[- ]?(?:medium|large)|demucs|stems?|separat(?:e|or|ion)|vocals?|sing(?:ing|er)|lyrics?|cover\s+song|song\s+cover|repaint|extend|continuation|complete\s+(?:this|the)\s+song|hybrid|sound\s+effects?|sfx|speech|narration|voiceover|podcast|tts|bark|xtts|kokoro)\b/i.test(clean);
    const isImageRequest = /\b(image|illustration|picture|artwork|album\s+cover|cover\s+art|poster|logo|photo|portrait)\b/i.test(clean);
    const namesUnrelatedStudio = /\b(render studio|sd webui forge|image studio|comfyui|gif maker|gif story|gif-story|audio ?deck|voice generator|stream ?inject|blender|video studio)\b/i.test(clean);
    const mentionsMinutes = /\b(?:minutes?|mins?)\b/i.test(clean);
    if (isExcludedMusicRequest || isImageRequest || namesUnrelatedStudio || mentionsMinutes) return null;
    for (const match of clean.matchAll(/\b(\d{1,4})\s*(?:-\s*)?(?:seconds?|secs?|s)\b/gi)) {
      const seconds = Number(match[1]);
      if (!Number.isFinite(seconds) || seconds < 1 || seconds > 30) return null;
    }
    return 'music-generation';
  }

  if (jobMode !== 'auto-orchestrate') return null;

  const asksToCreate = /\b(create|generate|draw|make|illustrate|render)\b/i.test(clean);
  if (!asksToCreate || isStatusOrQuery || isEditOrAnalysis || isMultiStage) return null;

  const namesRenderStudio = /\b(render studio|sd webui forge)\b|\b(?:with|using|in|via|through|on)\s+forge\b/i.test(clean);
  const namesGifStudio = /\b(gif maker|gif story|gif-story)\b/i.test(clean);
  const namesOtherStudio = /\b(music studio|ace[- ]step|audio ?deck|stream ?inject|blender|video studio)\b/i.test(clean);

  // Explicit single-image generation in Jinkymark Render Studio (SD WebUI Forge).
  if (namesRenderStudio && !namesGifStudio && !namesOtherStudio) {
    const asksForImage = /\b(image|illustration|picture|artwork)\b/i.test(clean);
    return asksForImage ? 'render-studio-image' : null;
  }

  // Explicit bounded still-panel generation in GIF Maker / GIF Story (never animation/export).
  if (namesGifStudio && !namesRenderStudio && !namesOtherStudio) {
    const asksForAnimation = /\b(animat(?:e|ed|ion)|video|mp4|apng|export|interpolat(?:e|ion)|rife|wan|ltx|loop|ping[- ]?pong)\b/i.test(clean);
    const asksForStillPanel = /\b(panel|still|frame|image|illustration|picture|artwork)\b/i.test(clean);
    return asksForStillPanel && !asksForAnimation ? 'gif-story-panel' : null;
  }

  // Plain single-image generation defaults to ComfyUI Image Studio when no other studio is named.
  const asksForImage = /\b(image|illustration|picture|artwork)\b/i.test(clean);
  return asksForImage && !namesOtherStudio ? 'image-generation' : null;
}

