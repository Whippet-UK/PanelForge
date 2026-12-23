import test from 'node:test';
import assert from 'node:assert/strict';
import { mandatoryProjectGuidancePaths, parseWorkspaceReadPlan } from '../server/services/jinky-tool-planner.ts';

const available = ['src/App.tsx', 'src/server.ts', 'AGENTS.md', 'AI_START_HERE.md', 'docs/WORK_SESSION_HANDOVER.md'];

test('parses fenced JSON read plans and preserves the model-selected order', () => {
  assert.deepEqual(parseWorkspaceReadPlan('```json\n{"reads":["src/App.tsx","src/server.ts"]}\n```', available), ['src/App.tsx', 'src/server.ts']);
});
test('rejects malformed, extra-key, duplicate, excessive and out-of-list plans', () => {
  for (const value of ['', 'not json', '{"reads":[],"write":"x"}', '{"reads":["src/App.tsx","src/App.tsx"]}', '{"reads":["missing.ts"]}', '{"reads":["a","b","c","d"]}']) {
    assert.throws(() => parseWorkspaceReadPlan(value, available));
  }
});
test('always prioritises project governance documents that exist in the workspace', () => {
  assert.deepEqual(mandatoryProjectGuidancePaths(available, 'build this'), ['AI_START_HERE.md', 'AGENTS.md', 'docs/WORK_SESSION_HANDOVER.md']);
});
test('adds the relevant specification and dependency ledger only when applicable and present', () => {
  const files = [...available, 'docs/project/DEPENDENCIES_AND_DOWNLOADS.md', 'docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md'];
  assert.deepEqual(mandatoryProjectGuidancePaths(files, 'upgrade the AudioDeck model'), [
    'AI_START_HERE.md', 'AGENTS.md', 'docs/WORK_SESSION_HANDOVER.md',
    'docs/project/DEPENDENCIES_AND_DOWNLOADS.md', 'docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md',
  ]);
});
