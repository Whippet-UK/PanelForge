import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extractVisionTextContent,
  parseVisionDescription,
} from '../server/services/image-studio-services.ts';

test('extracts vision text from string and OpenAI-compatible content blocks', () => {
  assert.equal(extractVisionTextContent('  A red sports car  '), 'A red sports car');
  assert.equal(
    extractVisionTextContent([{ type: 'text', text: 'A red car' }, { type: 'image', image_url: 'ignored' }, { type: 'text', text: 'on a wet road' }]),
    'A red car\non a wet road',
  );
});

test('parses the structured image prompt and optional generation hints', () => {
  assert.deepEqual(
    parseVisionDescription('{"prompt":"A red sports car on a wet road","negative":"blurry, low detail","suggestedPreset":"speed"}'),
    {
      description: 'A red sports car on a wet road',
      negativeHint: 'blurry, low detail',
      suggestedPreset: 'speed',
    },
  );
});

test('rejects empty or prompt-less structured responses instead of reporting success', () => {
  assert.throws(() => parseVisionDescription('  <think>internal</think>  '), /empty description/i);
  assert.throws(() => parseVisionDescription('{"prompt":"","negative":"blur"}'), /without a usable prompt/i);
});

test('keeps usable plain-text vision descriptions', () => {
  assert.equal(parseVisionDescription('A detailed portrait in soft window light.').description, 'A detailed portrait in soft window light.');
});

test('strips markdown code fences around structured vision JSON', () => {
  assert.deepEqual(
    parseVisionDescription('```json\n{"prompt":"Warm evening street scene","negative":"watermark","suggestedPreset":"quality"}\n```'),
    {
      description: 'Warm evening street scene',
      negativeHint: 'watermark',
      suggestedPreset: 'quality',
    },
  );
});
