import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWorkspaceBundle,
  parseWorkspaceBundle,
  resolveProjectSelectionAfterDelete,
} from '../src/utils/storage.ts';
import type { PanelTemplate } from '../src/types/panel.ts';
import type { BridgeConfig } from '../src/types/telemetry.ts';

const sampleTemplate = (id: string, name: string): PanelTemplate => ({
  id,
  name,
  description: '',
  width: 1920,
  height: 480,
  backgroundColor: '#000000',
  backgroundFit: 'cover',
  widgets: [],
  updatedAt: 1000,
});

const sampleBridgeConfig: BridgeConfig = {
  enabled: true,
  protocol: 'http',
  url: '/api/telemetry/librehardwaremonitor',
  pollIntervalMs: 1000,
  sensorMap: {},
};

test('resolveProjectSelectionAfterDelete leaves live window untouched when deleting a draft', () => {
  const remaining = [
    { id: 'tpl-live' },
    { id: 'tpl-other-draft' },
  ];
  const next = resolveProjectSelectionAfterDelete(
    remaining,
    'tpl-draft',
    'tpl-draft',
    'tpl-live',
  );
  assert.deepEqual(next, {
    nextActiveTemplateId: 'tpl-live',
    nextLiveTemplateId: 'tpl-live',
  });
});

test('resolveProjectSelectionAfterDelete keeps an unrelated draft active when deleting the live project', () => {
  const remaining = [
    { id: 'tpl-fallback' },
    { id: 'tpl-draft' },
  ];
  const next = resolveProjectSelectionAfterDelete(
    remaining,
    'tpl-live',
    'tpl-draft',
    'tpl-live',
  );
  assert.deepEqual(next, {
    nextActiveTemplateId: 'tpl-draft',
    nextLiveTemplateId: 'tpl-fallback',
  });
});

test('resolveProjectSelectionAfterDelete picks the first remaining template when deleted project was both active and live', () => {
  const remaining = [{ id: 'tpl-a' }, { id: 'tpl-b' }];
  const next = resolveProjectSelectionAfterDelete(
    remaining,
    'tpl-live',
    'tpl-live',
    'tpl-live',
  );
  assert.deepEqual(next, {
    nextActiveTemplateId: 'tpl-a',
    nextLiveTemplateId: 'tpl-a',
  });
});

test('resolveProjectSelectionAfterDelete returns empty strings when no templates remain', () => {
  const next = resolveProjectSelectionAfterDelete([], 'tpl-last', 'tpl-last', 'tpl-last');
  assert.deepEqual(next, {
    nextActiveTemplateId: '',
    nextLiveTemplateId: '',
  });
});

test('buildWorkspaceBundle and parseWorkspaceBundle preserve optional liveTemplateId', () => {
  const bundle = buildWorkspaceBundle({
    activeTemplateId: 'tpl-draft',
    liveTemplateId: 'tpl-live',
    activeGoogleFontIds: ['inter'],
    bridgeConfig: sampleBridgeConfig,
    alertRules: [],
    templates: [sampleTemplate('tpl-draft', 'Draft'), sampleTemplate('tpl-live', 'Live')],
    gaugePacks: [],
    fonts: [],
  });

  assert.equal(bundle.activeTemplateId, 'tpl-draft');
  assert.equal(bundle.liveTemplateId, 'tpl-live');

  const parsed = parseWorkspaceBundle(JSON.stringify(bundle));
  assert.equal(parsed.activeTemplateId, 'tpl-draft');
  assert.equal(parsed.liveTemplateId, 'tpl-live');
  assert.equal(parsed.templates.length, 2);
});

test('parseWorkspaceBundle remains backwards-compatible when older backups omit liveTemplateId', () => {
  const legacyBundle = {
    format: 'panelforge-workspace-v1',
    exportedAt: '2026-12-21T00:00:00.000Z',
    activeTemplateId: 'tpl-legacy',
    activeGoogleFontIds: [],
    bridgeConfig: sampleBridgeConfig,
    alertRules: [],
    templates: [sampleTemplate('tpl-legacy', 'Legacy')],
    gaugePacks: [],
    uploadedFonts: [],
  };

  const parsed = parseWorkspaceBundle(JSON.stringify(legacyBundle));
  assert.equal(parsed.activeTemplateId, 'tpl-legacy');
  assert.equal('liveTemplateId' in parsed, false);
  assert.equal(parsed.templates.length, 1);
});
