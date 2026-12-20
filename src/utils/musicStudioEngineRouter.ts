export type MusicStudioMode =
  | 'Text to Song'
  | 'Sound Effects'
  | 'Stem Separator'
  | 'AI Lyrics Generator'
  | 'Song Cover'
  | 'Extend'
  | 'Edit'
  | 'Track Library';

export type MusicStudioEnginePreference = 'Automatic' | 'ACE-Step' | 'AudioCraft';
export type AudioCraftModelId =
  | 'facebook/musicgen-small'
  | 'facebook/musicgen-medium'
  | 'facebook/audiogen-medium';

export interface MusicStudioRouteInput {
  mode: MusicStudioMode;
  selectedEngine: MusicStudioEnginePreference;
  preferredMusicGenModel: 'facebook/musicgen-small' | 'facebook/musicgen-medium';
  prompt: string;
  style?: string;
  mood?: string;
  lyrics?: string;
  instrumental: boolean;
  duration: number;
  editStart?: number;
  editEnd?: number;
  aceStepConnected: boolean;
  availableAudioCraftModels: readonly string[];
  demucsAvailable: boolean;
  hasSourceTrack: boolean;
}

export interface MusicStudioRouteDecision {
  action: 'ace-step' | 'generate' | 'separate' | 'lyrics' | 'none';
  engineLabel: string;
  modelId?: AudioCraftModelId;
  operation?: 'text2music' | 'cover' | 'complete' | 'repaint';
  explicitOverride: boolean;
  canRun: boolean;
  reason: string;
  warning?: string;
  suggestedMode?: 'Sound Effects' | 'Text to Song' | 'AI Lyrics Generator';
}

const SFX_CUE_RE =
  /\b(sfx|sound effects?|foley|ambience|ambient noise|thunder(?:storm)?|lightning|rain(?:fall)?|footsteps?|explosions?|gunshots?|sirens?|crowd noise|applause|engine roar|car crash|laser|whoosh|creak(?:ing)?|door slam|dog bark(?:ing)?|cat meow|birdsong|birds? chirping|wind howling|ocean waves?|waves crashing|campfire|crackling fire|typing|alarm|bell ringing|glass break(?:ing)?|glass shatter|heartbeat|snoring|laughter)\b/i;

const MUSIC_CUE_RE =
  /\b(song|music|melody|chords?|harmony|beats?|rhythm|drums?|bassline|guitar|piano|synth(?:wave)?|orchestra(?:l)?|violin|saxophone|trumpet|instrumental|track|album|bpm|chorus|verse|bridge|soundtrack|score|lofi|lo-fi|jazz|rock|pop|metal|hip-?hop|techno|house|edm|folk|country|blues|reggae|classical|funk|soul|indie|ambient pad)\b/i;

const VOCAL_CUE_RE =
  /\b(sing(?:ing|er|s)?|vocals?|vocalist|sung|lyrics?|lyric|rap(?:per|ping)?|spoken word|choir|choral|duet|ballad with voice|female (?:pop|soul|rock|soft|powerful) (?:lead|vocal)|male (?:pop|soul|rock|soft|powerful) (?:lead|vocal))\b/i;

function isModelAvailable(available: readonly string[], id: AudioCraftModelId): boolean {
  return available.includes(id);
}

function modelLabel(id: AudioCraftModelId): string {
  switch (id) {
    case 'facebook/musicgen-small':
      return 'MusicGen Small';
    case 'facebook/musicgen-medium':
      return 'MusicGen Medium';
    case 'facebook/audiogen-medium':
      return 'AudioGen Medium';
  }
}

export function selectMusicStudioEngine(input: MusicStudioRouteInput): MusicStudioRouteDecision {
  const prompt = (input.prompt || '').trim();
  const style = (input.style || '').trim();
  const mood = (input.mood || '').trim();
  const lyrics = (input.lyrics || '').trim();
  const combinedPrompt = [prompt, style, mood].filter(Boolean).join(' ');
  const available = input.availableAudioCraftModels;

  if (input.mode === 'Track Library') {
    return {
      action: 'none',
      engineLabel: 'Track Library',
      explicitOverride: false,
      canRun: false,
      reason: 'Manage, audition and import local audio tracks.',
    };
  }

  if (input.mode === 'AI Lyrics Generator') {
    return {
      action: 'lyrics',
      engineLabel: 'Jinky Local LLM',
      explicitOverride: false,
      canRun: true,
      reason: 'Uses the active local Jinky model to draft editable lyrics before sending them to ACE-Step.',
    };
  }

  if (input.mode === 'Stem Separator') {
    if (!input.hasSourceTrack) {
      return {
        action: 'separate',
        engineLabel: 'Demucs (htdemucs)',
        explicitOverride: false,
        canRun: false,
        reason: 'Splits a local library track into vocals and instrumental stems.',
        warning: 'Select an imported or saved track from the Track Library first.',
      };
    }
    if (!input.demucsAvailable) {
      return {
        action: 'separate',
        engineLabel: 'Demucs (htdemucs)',
        explicitOverride: false,
        canRun: false,
        reason: 'Splits a local library track into vocals and instrumental stems.',
        warning: 'Demucs checkpoint was not detected in the local cache. No download will be attempted.',
      };
    }
    return {
      action: 'separate',
      engineLabel: 'Demucs (htdemucs)',
      explicitOverride: false,
      canRun: true,
      reason: 'Local Demucs checkpoint detected and source track selected.',
    };
  }

  if (input.mode === 'Song Cover' || input.mode === 'Extend' || input.mode === 'Edit') {
    const operation: 'cover' | 'complete' | 'repaint' =
      input.mode === 'Song Cover' ? 'cover' : input.mode === 'Extend' ? 'complete' : 'repaint';
    if (!input.hasSourceTrack) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation,
        explicitOverride: false,
        canRun: false,
        reason: `Source-audio ${input.mode.toLowerCase()} requires ACE-Step 1.5 (${operation}).`,
        warning: 'Import and select a source track from the Track Library first.',
      };
    }
    if (input.mode === 'Edit' && (input.editEnd ?? 0) <= (input.editStart ?? 0)) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation,
        explicitOverride: false,
        canRun: false,
        reason: 'Region repaint replaces a selected time window in the source track.',
        warning: 'Edit end time must be greater than its start time.',
      };
    }
    if (!input.aceStepConnected) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation,
        explicitOverride: false,
        canRun: false,
        reason: `Source-audio ${input.mode.toLowerCase()} runs exclusively on ACE-Step 1.5 (${operation}).`,
        warning: 'ACE-Step API is offline. Start the local API and refresh engines.',
      };
    }
    return {
      action: 'ace-step',
      engineLabel: 'ACE-Step 1.5',
      operation,
      explicitOverride: false,
      canRun: true,
      reason: `Connected ACE-Step 1.5 selected for ${input.mode.toLowerCase()} (${operation}).`,
    };
  }

  if (input.mode === 'Sound Effects') {
    const audiogenAvailable = isModelAvailable(available, 'facebook/audiogen-medium');
    if (!prompt) {
      return {
        action: 'generate',
        engineLabel: 'AudioGen Medium',
        modelId: 'facebook/audiogen-medium',
        explicitOverride: false,
        canRun: false,
        reason: 'Sound effects and ambience route to AudioGen Medium (CPU profile on 8 GB VRAM).',
        warning: 'Enter a sound effect description before generating.',
      };
    }
    if (!audiogenAvailable) {
      return {
        action: 'generate',
        engineLabel: 'AudioGen Medium',
        modelId: 'facebook/audiogen-medium',
        explicitOverride: false,
        canRun: false,
        reason: 'Sound effects and ambience route to AudioGen Medium (CPU profile on 8 GB VRAM).',
        warning: 'Local weights for facebook/audiogen-medium were not found. Downloads are disabled.',
      };
    }
    return {
      action: 'generate',
      engineLabel: 'AudioGen Medium',
      modelId: 'facebook/audiogen-medium',
      explicitOverride: false,
      canRun: true,
      reason: 'Sound Effects mode routed to local AudioGen Medium (CPU profile).',
    };
  }

  // Text to Song mode: honor explicit overrides strictly first.
  if (input.selectedEngine === 'ACE-Step') {
    if (input.instrumental) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation: 'text2music',
        explicitOverride: true,
        canRun: false,
        reason: 'Manual engine selection locked to ACE-Step 1.5.',
        warning: 'Uncheck "Instrumental only" or switch Engine to AudioCraft/Automatic for an instrumental track.',
      };
    }
    if (!lyrics) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation: 'text2music',
        explicitOverride: true,
        canRun: false,
        reason: 'Manual engine selection locked to ACE-Step 1.5.',
        warning: 'ACE-Step singing requires lyrics. Enter lyrics or switch Engine to Automatic/AudioCraft for an instrumental.',
        suggestedMode: 'AI Lyrics Generator',
      };
    }
    if (!input.aceStepConnected) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation: 'text2music',
        explicitOverride: true,
        canRun: false,
        reason: 'Manual engine selection locked to ACE-Step 1.5 for singing synthesis.',
        warning: 'ACE-Step API is offline. Start the existing local ACE-Step API and refresh engine status.',
      };
    }
    return {
      action: 'ace-step',
      engineLabel: 'ACE-Step 1.5',
      operation: 'text2music',
      explicitOverride: true,
      canRun: true,
      reason: 'Manual override: ACE-Step 1.5 selected for vocal/lyric song generation.',
    };
  }

  if (input.selectedEngine === 'AudioCraft') {
    const modelId = input.preferredMusicGenModel;
    if (lyrics) {
      return {
        action: 'generate',
        engineLabel: modelLabel(modelId),
        modelId,
        explicitOverride: true,
        canRun: false,
        reason: `Manual engine selection locked to ${modelLabel(modelId)}.`,
        warning: 'MusicGen is instrumental-only and cannot sing supplied lyrics. Switch Engine to Automatic or ACE-Step, or clear lyrics.',
      };
    }
    if (!prompt) {
      return {
        action: 'generate',
        engineLabel: modelLabel(modelId),
        modelId,
        explicitOverride: true,
        canRun: false,
        reason: `Manual engine selection locked to ${modelLabel(modelId)}.`,
        warning: 'Enter a prompt before generating instrumental audio.',
      };
    }
    if (!isModelAvailable(available, modelId)) {
      return {
        action: 'generate',
        engineLabel: modelLabel(modelId),
        modelId,
        explicitOverride: true,
        canRun: false,
        reason: `Manual engine selection locked to ${modelLabel(modelId)}.`,
        warning: `Local weights for ${modelId} were not found. Downloads are disabled.`,
      };
    }
    return {
      action: 'generate',
      engineLabel: modelLabel(modelId),
      modelId,
      explicitOverride: true,
      canRun: true,
      reason: `Manual override: ${modelLabel(modelId)} selected for instrumental generation.`,
    };
  }

  // Combined Automatic selection (ACE-Step + AudioCraft)
  if (!input.instrumental && lyrics) {
    if (!input.aceStepConnected) {
      return {
        action: 'ace-step',
        engineLabel: 'ACE-Step 1.5',
        operation: 'text2music',
        explicitOverride: false,
        canRun: false,
        reason: 'Lyrics detected — Automatic routing chose ACE-Step 1.5 (never silently downgrades vocals to instrumental).',
        warning: 'ACE-Step API is offline. Start the local ACE-Step API or clear lyrics and check Instrumental only for MusicGen.',
      };
    }
    return {
      action: 'ace-step',
      engineLabel: 'ACE-Step 1.5',
      operation: 'text2music',
      explicitOverride: false,
      canRun: true,
      reason: 'Lyrics detected — automatically routed to ACE-Step 1.5 for vocal synthesis.',
    };
  }

  // Sound effect / foley cue inside Text to Song (when not explicitly marked instrumental song)
  if (
    !input.instrumental &&
    prompt &&
    SFX_CUE_RE.test(prompt) &&
    !MUSIC_CUE_RE.test(combinedPrompt) &&
    !VOCAL_CUE_RE.test(combinedPrompt)
  ) {
    const audiogenAvailable = isModelAvailable(available, 'facebook/audiogen-medium');
    return {
      action: 'generate',
      engineLabel: 'AudioGen Medium',
      modelId: 'facebook/audiogen-medium',
      explicitOverride: false,
      canRun: audiogenAvailable,
      reason: 'Sound effect / ambience cue detected — automatically routed to AudioGen Medium (CPU profile).',
      suggestedMode: 'Sound Effects',
      ...(!audiogenAvailable
        ? { warning: 'Local weights for facebook/audiogen-medium were not found. Downloads are disabled.' }
        : {}),
    };
  }

  // Vocal/singing cue without lyrics yet — do NOT misroute silently to instrumental MusicGen.
  if (!input.instrumental && !lyrics && VOCAL_CUE_RE.test(combinedPrompt)) {
    return {
      action: 'ace-step',
      engineLabel: 'ACE-Step 1.5',
      operation: 'text2music',
      explicitOverride: false,
      canRun: false,
      reason: 'Vocal/singing request detected — ACE-Step 1.5 is the matching singing engine.',
      warning: 'Add lyrics (or draft them in AI Lyrics Generator) so ACE-Step 1.5 can sing, or check "Instrumental only" for MusicGen.',
      suggestedMode: 'AI Lyrics Generator',
    };
  }

  // Instrumental music prompt: prefer selected MusicGen model if cached, otherwise fall back transparently to other cached MusicGen model.
  const preferred: 'facebook/musicgen-small' | 'facebook/musicgen-medium' = input.preferredMusicGenModel;
  const fallback: 'facebook/musicgen-small' | 'facebook/musicgen-medium' =
    preferred === 'facebook/musicgen-small' ? 'facebook/musicgen-medium' : 'facebook/musicgen-small';
  const chosenModel = isModelAvailable(available, preferred)
    ? preferred
    : isModelAvailable(available, fallback)
    ? fallback
    : preferred;
  const usedFallback = chosenModel !== preferred && isModelAvailable(available, chosenModel);
  const chosenAvailable = isModelAvailable(available, chosenModel);

  if (!prompt) {
    return {
      action: 'generate',
      engineLabel: modelLabel(chosenModel),
      modelId: chosenModel,
      explicitOverride: false,
      canRun: false,
      reason: input.instrumental
        ? `Instrumental mode routes to ${modelLabel(chosenModel)}.`
        : `No lyrics supplied — defaults to ${modelLabel(chosenModel)} instrumental generation.`,
      warning: 'Enter a prompt describing the music or arrangement.',
    };
  }

  if (!chosenAvailable) {
    return {
      action: 'generate',
      engineLabel: modelLabel(chosenModel),
      modelId: chosenModel,
      explicitOverride: false,
      canRun: false,
      reason: `Instrumental prompt routes to local AudioCraft MusicGen.`,
      warning: 'No local MusicGen weights (small or medium) were detected. Downloads are disabled.',
    };
  }

  return {
    action: 'generate',
    engineLabel: modelLabel(chosenModel),
    modelId: chosenModel,
    explicitOverride: false,
    canRun: true,
    reason: usedFallback
      ? `Preferred ${modelLabel(preferred)} weights not found — automatically fell back to cached ${modelLabel(chosenModel)}.`
      : input.instrumental
      ? `Instrumental only — routed to cached ${modelLabel(chosenModel)}.`
      : `Instrumental prompt (no lyrics or vocal cues) — automatically routed to cached ${modelLabel(chosenModel)}.`,
  };
}
