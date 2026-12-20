import assert from 'node:assert/strict';
import test from 'node:test';
import { selectMusicStudioEngine, type MusicStudioRouteInput } from '../src/utils/musicStudioEngineRouter.ts';

function baseInput(overrides: Partial<MusicStudioRouteInput> = {}): MusicStudioRouteInput {
  return {
    mode: 'Text to Song',
    selectedEngine: 'Automatic',
    preferredMusicGenModel: 'facebook/musicgen-small',
    prompt: 'warm analog synthwave track at 100 bpm',
    style: '',
    mood: '',
    lyrics: '',
    instrumental: false,
    duration: 20,
    aceStepConnected: true,
    availableAudioCraftModels: ['facebook/musicgen-small', 'facebook/musicgen-medium', 'facebook/audiogen-medium'],
    demucsAvailable: true,
    hasSourceTrack: true,
    ...overrides,
  };
}

test('Automatic routes lyrics to ACE-Step and never silently downgrades when offline', () => {
  const online = selectMusicStudioEngine(baseInput({ lyrics: '[Verse 1]\nNeon skies above' }));
  assert.equal(online.action, 'ace-step');
  assert.equal(online.engineLabel, 'ACE-Step 1.5');
  assert.equal(online.canRun, true);
  assert.equal(online.explicitOverride, false);

  const offline = selectMusicStudioEngine(
    baseInput({ lyrics: '[Verse 1]\nNeon skies above', aceStepConnected: false }),
  );
  assert.equal(offline.action, 'ace-step');
  assert.equal(offline.canRun, false);
  assert.match(offline.warning ?? '', /offline/i);
});

test('Automatic detects vocal/singing requests without lyrics and avoids misrouting to instrumental MusicGen', () => {
  const decision = selectMusicStudioEngine(
    baseInput({ prompt: 'emotional ballad with powerful female vocals', style: 'Pop' }),
  );
  assert.equal(decision.action, 'ace-step');
  assert.equal(decision.canRun, false);
  assert.equal(decision.suggestedMode, 'AI Lyrics Generator');
  assert.match(decision.warning ?? '', /lyrics/i);
});

test('Automatic detects pure sound-effect cues inside Text to Song and routes to AudioGen Medium', () => {
  const sfx = selectMusicStudioEngine(
    baseInput({ prompt: 'distant thunderstorm with heavy rain and footsteps' }),
  );
  assert.equal(sfx.action, 'generate');
  assert.equal(sfx.modelId, 'facebook/audiogen-medium');
  assert.equal(sfx.suggestedMode, 'Sound Effects');
  assert.equal(sfx.canRun, true);

  // Musical cue overrides SFX keyword (e.g., synthwave song about thunder)
  const song = selectMusicStudioEngine(
    baseInput({ prompt: 'driving rock song with guitar solo and thunder sound' }),
  );
  assert.equal(song.modelId, 'facebook/musicgen-small');
});

test('Automatic selects cached MusicGen fallback transparently when preferred model weights are missing', () => {
  const fallback = selectMusicStudioEngine(
    baseInput({
      preferredMusicGenModel: 'facebook/musicgen-medium',
      availableAudioCraftModels: ['facebook/musicgen-small'],
    }),
  );
  assert.equal(fallback.action, 'generate');
  assert.equal(fallback.modelId, 'facebook/musicgen-small');
  assert.equal(fallback.canRun, true);
  assert.match(fallback.reason, /fell back/i);
});

test('Explicit ACE-Step and AudioCraft overrides are strictly respected and never misrouted', () => {
  const aceNoLyrics = selectMusicStudioEngine(
    baseInput({ selectedEngine: 'ACE-Step', lyrics: '' }),
  );
  assert.equal(aceNoLyrics.action, 'ace-step');
  assert.equal(aceNoLyrics.explicitOverride, true);
  assert.equal(aceNoLyrics.canRun, false);

  const acWithLyrics = selectMusicStudioEngine(
    baseInput({ selectedEngine: 'AudioCraft', lyrics: '[Chorus]\nHello world' }),
  );
  assert.equal(acWithLyrics.action, 'generate');
  assert.equal(acWithLyrics.explicitOverride, true);
  assert.equal(acWithLyrics.canRun, false);
  assert.match(acWithLyrics.warning ?? '', /instrumental-only/i);

  const acMissingPreferred = selectMusicStudioEngine(
    baseInput({
      selectedEngine: 'AudioCraft',
      preferredMusicGenModel: 'facebook/musicgen-medium',
      availableAudioCraftModels: ['facebook/musicgen-small'],
    }),
  );
  assert.equal(acMissingPreferred.modelId, 'facebook/musicgen-medium');
  assert.equal(acMissingPreferred.canRun, false);
  assert.match(acMissingPreferred.warning ?? '', /not found/i);
});

test('Source-audio modes, Sound Effects, and Stem Separator enforce truthful prerequisites', () => {
  const cover = selectMusicStudioEngine(baseInput({ mode: 'Song Cover', hasSourceTrack: false }));
  assert.equal(cover.action, 'ace-step');
  assert.equal(cover.operation, 'cover');
  assert.equal(cover.canRun, false);

  const editBadRange = selectMusicStudioEngine(baseInput({ mode: 'Edit', editStart: 15, editEnd: 10 }));
  assert.equal(editBadRange.canRun, false);
  assert.match(editBadRange.warning ?? '', /end time/i);

  const stemsNoDemucs = selectMusicStudioEngine(baseInput({ mode: 'Stem Separator', demucsAvailable: false }));
  assert.equal(stemsNoDemucs.action, 'separate');
  assert.equal(stemsNoDemucs.canRun, false);
});
