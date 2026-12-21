import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPronunciationOverrides,
  computeTimelineDurationMs,
  filterAudioAssetsBySource,
  formatTimecodeMs,
  getClipDurationMs,
  snapMsToGrid,
  splitClipAtTimelineMs,
} from '../src/utils/audioDeckHelpers.ts';
import type { UnifiedAudioDeckTimelineClip, UnifiedAudioDeckTimelineTrack } from '../src/types/unifiedAudioDeck.ts';

function makeClip(overrides: Partial<UnifiedAudioDeckTimelineClip> = {}): UnifiedAudioDeckTimelineClip {
  return {
    id: 'clip-1',
    asset: { assetId: 'asset-a', version: 1 },
    startMs: 1000,
    sourceInMs: 500,
    sourceOutMs: 4500,
    gainDb: 0,
    fadeInMs: 200,
    fadeOutMs: 300,
    ...overrides,
  };
}

test('applyPronunciationOverrides applies whole-word case-insensitive replacements matching server rules', () => {
  const result = applyPronunciationOverrides(
    'PanelForge uses a GPU, not gpus, and panelforge rules.',
    {
      PanelForge: 'Panel Forge',
      GPU: 'G P U',
    },
  );
  assert.equal(result.text, 'Panel Forge uses a G P U, not gpus, and Panel Forge rules.');
  assert.equal(result.replacementCount, 3);
  assert.deepEqual(result.appliedWords, ['PanelForge', 'GPU']);
});

test('applyPronunciationOverrides skips blank entries safely', () => {
  const result = applyPronunciationOverrides('Hello world', { ' ': 'Nope', Hello: '' });
  assert.equal(result.text, 'Hello world');
  assert.equal(result.replacementCount, 0);
  assert.deepEqual(result.appliedWords, []);
});

test('getClipDurationMs and computeTimelineDurationMs compute exact spans with fallback', () => {
  const tracks: UnifiedAudioDeckTimelineTrack[] = [
    {
      id: 't1',
      name: 'Narration',
      role: 'narration',
      clips: [
        makeClip({ startMs: 1000, sourceInMs: 500, sourceOutMs: 4500 }), // ends at 5000
        makeClip({ id: 'c2', startMs: 6000, sourceInMs: 0, sourceOutMs: undefined }), // fallback 4000 -> 10000
      ],
    },
  ];
  assert.equal(getClipDurationMs(tracks[0].clips[0]), 4000);
  assert.equal(computeTimelineDurationMs(tracks), 10000);
});

test('splitClipAtTimelineMs splits cleanly at arbitrary playhead offset and rejects out-of-range offsets', () => {
  const clip = makeClip({ startMs: 1000, sourceInMs: 500, sourceOutMs: 4500, fadeInMs: 200, fadeOutMs: 300 });
  assert.equal(splitClipAtTimelineMs(clip, 1000), null);
  assert.equal(splitClipAtTimelineMs(clip, 5000), null);
  assert.equal(splitClipAtTimelineMs({ ...clip, sourceOutMs: undefined }, 2500), null);

  const pair = splitClipAtTimelineMs(clip, 2500, () => 'clip-2');
  assert.ok(pair);
  const [first, second] = pair;
  assert.equal(first.id, 'clip-1');
  assert.equal(first.startMs, 1000);
  assert.equal(first.sourceInMs, 500);
  assert.equal(first.sourceOutMs, 2000);
  assert.equal(first.fadeInMs, 200);
  assert.equal(first.fadeOutMs, 0);

  assert.equal(second.id, 'clip-2');
  assert.equal(second.startMs, 2500);
  assert.equal(second.sourceInMs, 2000);
  assert.equal(second.sourceOutMs, 4500);
  assert.equal(second.fadeInMs, 0);
  assert.equal(second.fadeOutMs, 300);
});

test('snapMsToGrid and formatTimecodeMs handle edge values cleanly', () => {
  assert.equal(snapMsToGrid(1240, 250), 1250);
  assert.equal(snapMsToGrid(-50, 500), 0);
  assert.equal(snapMsToGrid(1243, 0), 1243);
  assert.equal(formatTimecodeMs(0), '00:00.0');
  assert.equal(formatTimecodeMs(65432), '01:05.4');
  assert.equal(formatTimecodeMs(3661900), '1:01:01.9');
});

test('filterAudioAssetsBySource isolates Music Studio handoffs from speech assets', () => {
  const assets = [
    { assetId: '1', version: 1, name: 'Theme', mediaFamily: 'music', mimeType: 'audio/wav', source: { studio: 'music-studio' } },
    { assetId: '2', version: 1, name: 'Voice Take', mediaFamily: 'audio', mimeType: 'audio/wav', source: { studio: 'unified-audio-deck' } },
    { assetId: '3', version: 1, name: 'Stem', mediaFamily: 'audio', mimeType: 'audio/wav', source: { studio: 'music-studio' } },
  ];
  assert.deepEqual(filterAudioAssetsBySource(assets, 'all').map(a => a.assetId), ['1', '2', '3']);
  assert.deepEqual(filterAudioAssetsBySource(assets, 'music').map(a => a.assetId), ['1', '3']);
  assert.deepEqual(filterAudioAssetsBySource(assets, 'audio').map(a => a.assetId), ['2']);
});
