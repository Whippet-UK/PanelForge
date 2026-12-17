import type { CreativeAssetReference } from './creativeAssets';
export type UnifiedAudioProductionType = 'narration' | 'audiobook' | 'multi-character-dialogue' | 'voiceover' | 'hybrid';
export interface UnifiedAudioDeckScene { id: string; title: string; order: number; notes?: string; }
export type UnifiedAudioScriptRowStatus = 'draft' | 'ready';
export interface UnifiedAudioDeckScriptRow { id: string; sceneId: string; order: number; text: string; speakerId?: string; language?: string; pronunciationOverrides?: Record<string, string>; deliveryNotes?: string; pauseAfterMs?: number; status: UnifiedAudioScriptRowStatus; }
export interface UnifiedAudioDeckSpeaker { id: string; name: string; voiceProfileId?: string; language?: string; accent?: string; notes?: string; referenceAssets?: CreativeAssetReference[]; referenceConsent?: { confirmedAt: string; statement: 'rights-and-consent-v1' }; }
export type UnifiedAudioDeckTrackRole = 'narration' | 'dialogue' | 'music' | 'ambience' | 'effects' | 'other';
export interface UnifiedAudioDeckTimelineClip { id: string; asset: CreativeAssetReference; startMs: number; sourceInMs?: number; sourceOutMs?: number; gainDb?: number; fadeInMs?: number; fadeOutMs?: number; }
export interface UnifiedAudioDeckTimelineTrack { id: string; name: string; role: UnifiedAudioDeckTrackRole; clips: UnifiedAudioDeckTimelineClip[]; gainDb?: number; muted?: boolean; solo?: boolean; locked?: boolean; }
export type UnifiedAudioDeckJobState = 'queued' | 'preparing' | 'running' | 'completed' | 'failed' | 'cancelled';
export interface UnifiedAudioDeckJobEvent { id: string; timestamp: string; severity: 'info' | 'warning' | 'error' | 'success'; stage: string; message: string; details?: string; }
export interface UnifiedAudioDeckGenerationJob { id: string; takeId: string; sceneId?: string; scriptRowId?: string; speakerId?: string; engineId?: string; engineVersion?: string; engineLicenseStatus?: VoiceEngineLicenseStatus; engineLicenseWarning?: string; state: UnifiedAudioDeckJobState; createdAt: string; startedAt?: string; finishedAt?: string; outputAsset?: CreativeAssetReference; error?: string; totalChunks?: number; completedChunks?: number; generationInput?: { text: string; voiceId: string; language: string; pauseAfterMs: number; pronunciationOverrides?: Record<string, string>; speakerName?: string }; events: UnifiedAudioDeckJobEvent[]; }
export type AudioDeckResourceMode = 'conservative' | 'balanced' | 'performance';
export interface AudioDeckEngineResourceProfile { engineId: string; resourceClass: 'cpu' | 'gpu-light' | 'gpu-heavy'; estimatedVramMb?: number; estimatedRamMb?: number; supportsCpuFallback: boolean; exclusiveGpu: boolean; }
/** Contract only: telemetry values must be null until supplied by a real probe. */
export interface AudioDeckResourceGateSnapshot { mode: AudioDeckResourceMode; activeGpuEngineId: string | null; queuedJobIds: string[]; gpuUsedMb: number | null; gpuCapacityMb: number | null; blockedReason: string | null; updatedAt: string; }
export interface UnifiedAudioDeckProject { id: string; schemaVersion: 1; name: string; productionType: UnifiedAudioProductionType; createdAt: string; updatedAt: string; settings: Record<string, unknown>; assets: CreativeAssetReference[]; scenes: UnifiedAudioDeckScene[]; scriptRows: UnifiedAudioDeckScriptRow[]; speakers: UnifiedAudioDeckSpeaker[]; generationJobs: UnifiedAudioDeckGenerationJob[]; timeline: { tracks: UnifiedAudioDeckTimelineTrack[] }; [key: string]: unknown; }

export type VoiceEngineLicenseStatus = 'unverified' | 'non-commercial-only' | 'reviewed';
export interface VoiceEngineDescriptor {
  id: string;
  name: string;
  version: string | null;
  status: 'ready' | 'offline' | 'missing-dependencies' | 'missing-model' | 'error';
  device: 'cpu' | 'gpu' | 'unknown';
  resourceClass: 'cpu' | 'gpu-light' | 'gpu-heavy';
  supports: Array<'tts' | 'voice-selection' | 'language-selection' | 'pronunciation-overrides' | 'streaming' | 'cancellation'>;
  languages: string[];
  voices: string[];
  licenseStatus: VoiceEngineLicenseStatus;
  licenseWarning: string;
  error?: string;
  checkedAt: string;
}
