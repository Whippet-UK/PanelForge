import type { UnifiedAudioDeckTimelineClip, UnifiedAudioDeckTimelineTrack } from '../types/unifiedAudioDeck';

export interface PronunciationPreviewResult {
  text: string;
  replacementCount: number;
  appliedWords: string[];
}

export interface AudioDeckAssetSummary {
  assetId: string;
  version: number;
  name: string;
  originalFileName?: string;
  mediaFamily: string;
  mimeType: string;
  source?: {
    studio?: string;
    operation?: string;
  };
  technical?: {
    durationMs?: number;
  };
}

export type AudioAssetFilter = 'all' | 'music' | 'audio';

const WORD_CHAR_RE = /[\p{L}\p{N}_]/u;

/**
 * Applies AudioDeck pronunciation overrides using the same case-insensitive
 * whole-word matching algorithm executed by `unified-audio-deck-services.ts`.
 */
export function applyPronunciationOverrides(
  sourceText: string,
  overrides?: Record<string, string>,
): PronunciationPreviewResult {
  if (!sourceText || !overrides) {
    return { text: sourceText, replacementCount: 0, appliedWords: [] };
  }
  let speech = sourceText;
  let replacementCount = 0;
  const appliedWords: string[] = [];

  for (const [word, spoken] of Object.entries(overrides)) {
    if (!word.trim() || !spoken.trim()) continue;
    const lower = speech.toLocaleLowerCase();
    const needle = word.toLocaleLowerCase();
    let cursor = 0;
    let rebuilt = '';
    let index = lower.indexOf(needle, cursor);
    let matchedWord = false;

    while (index >= 0) {
      const before = index > 0 ? speech[index - 1] : '';
      const after = speech[index + word.length] ?? '';
      const isWholeWord = !WORD_CHAR_RE.test(before) && !WORD_CHAR_RE.test(after);
      rebuilt += speech.slice(cursor, index);
      if (isWholeWord) {
        rebuilt += spoken;
        replacementCount += 1;
        matchedWord = true;
      } else {
        rebuilt += speech.slice(index, index + word.length);
      }
      cursor = index + word.length;
      index = lower.indexOf(needle, cursor);
    }

    rebuilt += speech.slice(cursor);
    speech = rebuilt;
    if (matchedWord) appliedWords.push(word);
  }

  return { text: speech, replacementCount, appliedWords };
}

/**
 * Computes clip duration in milliseconds from explicit source trim bounds,
 * falling back to `fallbackDurationMs` when `sourceOutMs` is not yet known.
 */
export function getClipDurationMs(
  clip: Pick<UnifiedAudioDeckTimelineClip, 'sourceInMs' | 'sourceOutMs'>,
  fallbackDurationMs = 4000,
): number {
  const sourceIn = Math.max(0, clip.sourceInMs ?? 0);
  if (typeof clip.sourceOutMs === 'number' && Number.isFinite(clip.sourceOutMs)) {
    return Math.max(0, clip.sourceOutMs - sourceIn);
  }
  return Math.max(250, fallbackDurationMs);
}

/**
 * Returns the maximum end position (ms) across all clips on all tracks.
 */
export function computeTimelineDurationMs(
  tracks: UnifiedAudioDeckTimelineTrack[],
  fallbackClipMs = 4000,
): number {
  let maxEnd = 0;
  for (const track of tracks) {
    for (const clip of track.clips) {
      const end = Math.max(0, clip.startMs) + getClipDurationMs(clip, fallbackClipMs);
      if (end > maxEnd) maxEnd = end;
    }
  }
  return maxEnd;
}

/**
 * Splits a timeline clip into two contiguous clips at an absolute timeline offset (ms).
 * Returns null if the offset does not fall strictly inside the clip bounds.
 */
export function splitClipAtTimelineMs(
  clip: UnifiedAudioDeckTimelineClip,
  timelineSplitMs: number,
  createId: () => string = () => crypto.randomUUID(),
): [UnifiedAudioDeckTimelineClip, UnifiedAudioDeckTimelineClip] | null {
  if (typeof clip.sourceOutMs !== 'number' || !Number.isFinite(clip.sourceOutMs)) {
    return null;
  }
  const sourceIn = Math.max(0, clip.sourceInMs ?? 0);
  const clipDuration = clip.sourceOutMs - sourceIn;
  if (clipDuration < 2) return null;

  const offsetInClip = Math.round(timelineSplitMs - clip.startMs);
  if (offsetInClip <= 0 || offsetInClip >= clipDuration) {
    return null;
  }

  const splitSourceMs = sourceIn + offsetInClip;
  const first: UnifiedAudioDeckTimelineClip = {
    ...clip,
    sourceInMs: sourceIn,
    sourceOutMs: splitSourceMs,
    fadeOutMs: 0,
  };
  const second: UnifiedAudioDeckTimelineClip = {
    ...clip,
    id: createId(),
    startMs: clip.startMs + offsetInClip,
    sourceInMs: splitSourceMs,
    sourceOutMs: clip.sourceOutMs,
    fadeInMs: 0,
  };
  return [first, second];
}

/**
 * Snaps a millisecond value to the nearest grid interval when `gridMs > 0`.
 */
export function snapMsToGrid(ms: number, gridMs: number): number {
  const clamped = Math.max(0, ms);
  if (!Number.isFinite(gridMs) || gridMs <= 0) return Math.round(clamped);
  return Math.max(0, Math.round(clamped / gridMs) * gridMs);
}

/**
 * Formats a millisecond timestamp as `MM:SS.d` (or `H:MM:SS.d` for 1h+ projects).
 */
export function formatTimecodeMs(ms: number): string {
  const safeMs = Math.max(0, Math.floor(Number.isFinite(ms) ? ms : 0));
  const tenths = Math.floor((safeMs % 1000) / 100);
  const totalSeconds = Math.floor(safeMs / 1000);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}.${tenths}` : `${mm}:${ss}.${tenths}`;
}

/**
 * Filters registered shared audio assets for the timeline asset picker.
 */
export function filterAudioAssetsBySource<T extends AudioDeckAssetSummary>(
  assets: T[],
  filter: AudioAssetFilter,
): T[] {
  if (filter === 'all') return assets;
  if (filter === 'music') {
    return assets.filter(
      asset => asset.mediaFamily === 'music' || asset.source?.studio === 'music-studio',
    );
  }
  return assets.filter(
    asset => asset.mediaFamily === 'audio' && asset.source?.studio !== 'music-studio',
  );
}
