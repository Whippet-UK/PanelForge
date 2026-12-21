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
    const isControlRequest = /\b(cancel|stop|abort|kill)\b/i.test(clean);
    if (clean.length > 3000 || isStatusOrQuery || isEditOrAnalysis || isMultiStage || isControlRequest) return null;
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

export type JinkyAutonomousRouteKind = 'direct-executor' | 'task-plan' | 'multi-stage-dag' | 'chat';

export interface JinkyAutonomousRoute {
  kind: JinkyAutonomousRouteKind;
  jobMode: JinkyDirectJobMode;
  directJob: JinkyDirectCreativeJob | null;
  capabilityId: string | null;
  operation: string | null;
  requiresApproval: boolean;
  readOnly: boolean;
  reason: string;
}

/**
 * Autonomous pre-response intent resolver for every Jinky job mode.
 * Classifies requests into:
 *  - `direct-executor`: fast-path single-step generation with an existing approval ticket;
 *  - `task-plan`: targeted single-capability operation (read-only status or specialist action);
 *  - `multi-stage-dag`: multi-step creative workflow requiring ordered DAG planning;
 *  - `chat`: informational/conversational request — never triggers execution.
 */
export function resolveJinkyAutonomousRoute(jobMode: JinkyDirectJobMode, prompt: string): JinkyAutonomousRoute {
  const clean = typeof prompt === 'string' ? prompt.trim() : '';
  const chat = (reason: string): JinkyAutonomousRoute => ({
    kind: 'chat',
    jobMode,
    directJob: null,
    capabilityId: null,
    operation: null,
    requiresApproval: false,
    readOnly: true,
    reason,
  });

  if (!clean) return chat('Empty prompt.');
  if (jobMode === 'general-chat') return chat('General Chat never triggers tool or studio execution.');

  const directJob = resolveDirectJinkyCreativeJob(jobMode, clean);
  if (directJob) {
    const mapping: Record<JinkyDirectCreativeJob, { capabilityId: string; operation: string }> = {
      'image-generation': { capabilityId: 'image-studio', operation: 'generate' },
      'render-studio-image': { capabilityId: 'render-studio', operation: 'render-image' },
      'gif-story-panel': { capabilityId: 'gif-story', operation: 'generate-panel' },
      'music-generation': { capabilityId: 'music-studio', operation: 'generate-local' },
    };
    return {
      kind: 'direct-executor',
      jobMode,
      directJob,
      capabilityId: mapping[directJob].capabilityId,
      operation: mapping[directJob].operation,
      requiresApproval: true,
      readOnly: false,
      reason: `Matched exact single-step direct route (${mapping[directJob].capabilityId}:${mapping[directJob].operation}).`,
    };
  }

  const isStatusOrQuery = /\b(status|health|models?|checkpoints?|samplers?|loras?|inventory|projects?|list|index|progress|available|ready|outline|summary|recovery)\b/i.test(clean);
  const isMultiStage = /\b(and then|after that|then use|turn (?:it|this) into|make .* into|combine|composite|storyboard|sequence|batch|pipeline|full workflow|end[- ]to[- ]end)\b/i.test(clean);

  if (jobMode === 'auto-orchestrate' && isMultiStage) {
    return {
      kind: 'multi-stage-dag',
      jobMode,
      directJob: null,
      capabilityId: null,
      operation: null,
      requiresApproval: true,
      readOnly: false,
      reason: 'Detected a multi-stage workflow; prepare an ordered dependency DAG for review and approval.',
    };
  }

  if (jobMode === 'research') {
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'github-research',
      operation: 'repository-research',
      requiresApproval: false,
      readOnly: true,
      reason: 'Read-only repository and documentation research.',
    };
  }

  if (jobMode === 'image-editing') {
    const wantsInpaint = /\b(inpaint|mask|erase|remove object|replace background)\b/i.test(clean);
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'image-studio',
      operation: wantsInpaint ? 'inpaint' : 'image-edit',
      requiresApproval: true,
      readOnly: false,
      reason: wantsInpaint ? 'Targeted masked inpaint edit in Image Studio.' : 'Image editing operation in Image Studio.',
    };
  }

  if (jobMode === 'audio-generation') {
    if (isStatusOrQuery) {
      const op = /\b(recovery|backup)\b/i.test(clean) ? 'recovery-status'
        : /\b(outline|structure)\b/i.test(clean) ? 'project-outline'
          : /\b(job|take)\b/i.test(clean) ? 'job-status'
            : /\b(projects?|list|index)\b/i.test(clean) ? 'project-index'
              : 'project-summary';
      return {
        kind: 'task-plan',
        jobMode,
        directJob: null,
        capabilityId: 'audio-deck-read',
        operation: op,
        requiresApproval: false,
        readOnly: true,
        reason: `Read-only AudioDeck inspection (${op}).`,
      };
    }
    const op = /\b(cancel|stop)\b/i.test(clean) ? 'cancel-generation'
      : /\b(speaker|voice profile)\b/i.test(clean) ? 'add-speaker'
        : /\b(mark|set)\b.*\bready\b/i.test(clean) ? 'mark-script-row-ready'
          : /\b(script row|script line|line)\b/i.test(clean) && /\b(add|create)\b/i.test(clean) ? 'add-script-row'
            : /\b(scene)\b/i.test(clean) && /\b(add|create)\b/i.test(clean) ? 'add-scene'
              : 'generate-script-row';
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: op === 'cancel-generation' ? 'audio-deck-control' : 'audio-deck',
      operation: op,
      requiresApproval: true,
      readOnly: false,
      reason: `AudioDeck operation (${op}) requires explicit one-use approval.`,
    };
  }

  if (jobMode === 'music-generation') {
    if (/\b(cancel|stop)\b/i.test(clean)) {
      return {
        kind: 'task-plan',
        jobMode,
        directJob: null,
        capabilityId: 'music-studio-control',
        operation: 'cancel-musicgen-generation',
        requiresApproval: true,
        readOnly: false,
        reason: 'Cancelling a local MusicGen Small job requires approval.',
      };
    }
    if (isStatusOrQuery) {
      const op = /\b(tracks?|library)\b/i.test(clean) ? 'inspect-tracks'
        : /\b(engines?|demucs|cached)\b/i.test(clean) ? 'inspect-engines'
          : 'music-studio-status';
      return {
        kind: 'task-plan',
        jobMode,
        directJob: null,
        capabilityId: 'music-studio-read',
        operation: op,
        requiresApproval: false,
        readOnly: true,
        reason: `Read-only Music Studio inspection (${op}).`,
      };
    }
    return chat('This music request exceeds the cached MusicGen Small 1–30s instrumental fast path; use Music Studio directly or refine the prompt.');
  }

  if (jobMode === 'gif-animation') {
    if (isStatusOrQuery) {
      const op = /\b(projects?|list|index)\b/i.test(clean) ? 'gif-story-project-index'
        : /\b(run|job|progress)\b/i.test(clean) ? 'gif-story-run-status'
          : 'gif-story-status';
      return {
        kind: 'task-plan',
        jobMode,
        directJob: null,
        capabilityId: 'gif-story-read',
        operation: op,
        requiresApproval: false,
        readOnly: true,
        reason: `Read-only GIF Story inspection (${op}).`,
      };
    }
    const stillOnly = /\b(still|panel|frame)\b/i.test(clean) && !/\b(animat|mp4|apng|export|interpolat|storyboard)\b/i.test(clean);
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'gif-story',
      operation: stillOnly ? 'generate-panel' : 'animation',
      requiresApproval: true,
      readOnly: false,
      reason: stillOnly
        ? 'Single bounded still-panel generation in GIF Story.'
        : 'GIF Story animation/export route planned (requires registered executor before dispatch).',
    };
  }

  if (jobMode === '3d-assets') {
    if (isStatusOrQuery) {
      return {
        kind: 'task-plan',
        jobMode,
        directJob: null,
        capabilityId: 'blender-read',
        operation: 'blender-status',
        requiresApproval: false,
        readOnly: true,
        reason: 'Read-only Blender executable status check.',
      };
    }
    const styled = /\b(bevel|subdivide|wireframe|material|styled|icosphere|plane|camera|brushed steel|crimson carbon|amber gold|emerald glass|matte slate|cobalt satin)\b/i.test(clean);
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'blender',
      operation: styled ? 'create-styled-asset' : 'create-primitive-preset',
      requiresApproval: true,
      readOnly: false,
      reason: styled ? 'Bounded styled Blender asset preset.' : 'Fixed Blender primitive preset.',
    };
  }

  if (jobMode === 'website-builder') {
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'website-builder',
      operation: 'web-app',
      requiresApproval: true,
      readOnly: false,
      reason: 'Project-scoped website builder workflow.',
    };
  }

  if (jobMode === 'game-builder') {
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'game-builder',
      operation: 'game',
      requiresApproval: true,
      readOnly: false,
      reason: 'Offline 2D game starter workflow.',
    };
  }

  if (jobMode === 'project-builder') {
    return {
      kind: 'task-plan',
      jobMode,
      directJob: null,
      capabilityId: 'project-workspace',
      operation: 'project-files',
      requiresApproval: true,
      readOnly: false,
      reason: 'Approval-gated managed project workspace operation.',
    };
  }

  // Remaining auto-orchestrate prompts: check if clearly informational.
  if (isStatusOrQuery) {
    return chat('Informational/status request kept read-only; no generation job started.');
  }

  return chat('Request did not match a single unambiguous direct executor; use the Task Route Planner to review and approve a DAG.');
}


