import type { CreativeAssetReference } from './creativeAssets';

export type UnifiedAudioProductionType =
  | 'narration'
  | 'audiobook'
  | 'multi-character-dialogue'
  | 'voiceover'
  | 'hybrid';

export interface UnifiedAudioDeckScene {
  id: string;
  title: string;
  order: number;
  notes?: string;
}

export interface UnifiedAudioDeckSpeaker {
  id: string;
  name: string;
  voiceProfileId?: string;
  notes?: string;
  referenceAssets?: CreativeAssetReference[];
}

export interface UnifiedAudioDeckTimelineTrack {
  id: string;
  name: string;
  role: 'narration' | 'dialogue' | 'music' | 'ambience' | 'effects' | 'other';
  clips: Array<{
    id: string;
    asset: CreativeAssetReference;
    startMs: number;
    sourceInMs?: number;
    sourceOutMs?: number;
  }>;
}

export interface UnifiedAudioDeckProject {
  id: string;
  schemaVersion: 1;
  name: string;
  productionType: UnifiedAudioProductionType;
  createdAt: string;
  updatedAt: string;
  settings: Record<string, unknown>;
  assets: CreativeAssetReference[];
  scenes: UnifiedAudioDeckScene[];
  speakers: UnifiedAudioDeckSpeaker[];
  timeline: { tracks: UnifiedAudioDeckTimelineTrack[] };
  /** Preserve forward-compatible project data when newer clients add fields. */
  [key: string]: unknown;
}
