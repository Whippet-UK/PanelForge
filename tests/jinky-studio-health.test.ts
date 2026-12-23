import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectAllStudiosHealth } from '../server/services/jinky-studio-health.ts';

test('aggregates live read-only studio health without leaking local paths or URLs', async () => {
  const result = await inspectAllStudiosHealth({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.endsWith('/api/local-sd/status')) {
        return new Response(JSON.stringify({
          connected: true,
          activeModel: 'RealVisXL.safetensors',
          models: ['RealVisXL.safetensors', 'Juggernaut.safetensors'],
          loras: ['detail'],
          baseUrl: 'http://127.0.0.1:7860',
        }), { status: 200 });
      }
      if (url.endsWith('/api/music-studio/status')) {
        return new Response(JSON.stringify({
          connected: true,
          health: { loadedModel: 'acestep-v1' },
          inventory: { models: [{ name: 'acestep-v1' }] },
          workerPath: 'C:/private/worker.py',
        }), { status: 200 });
      }
      if (url.endsWith('/api/voice-generator/diagnostics')) {
        return new Response(JSON.stringify({
          ok: true,
          engines: { bark: { ready: true }, xtts_v2: { ready: false } },
          databaseReady: true,
          coquiTermsAccepted: false,
        }), { status: 200 });
      }
      if (url.endsWith('/api/gif-story/services/status')) {
        return new Response(JSON.stringify({
          ok: true,
          comfyui_online: true,
          bridge_ok: true,
          comfyui_ws: false,
          executablePath: 'C:/private/ffmpeg.exe',
        }), { status: 200 });
      }
      if (url.endsWith('/api/stream-inject/capabilities')) {
        return new Response(JSON.stringify({
          ffmpegAvailable: true,
          ffprobeAvailable: true,
          ffmpegVersion: 'ffmpeg version 4.4.2-ubuntu',
          encoders: { libx264: true, mpeg4: true, aac: true },
          notes: ['C:/private/ffmpeg.exe'],
        }), { status: 200 });
      }
      if (url.endsWith('/api/unified-audio-deck/projects/index')) {
        return new Response(JSON.stringify({
          projects: [{ id: 'p1', name: 'Episode 1', productionType: 'podcast', counts: { scenes: 2, scriptRows: 4, speakers: 2, generationJobs: 1 } }],
          unreadableProjectFiles: 1,
          truncated: true,
        }), { status: 200 });
      }
      if (url.endsWith('/api/creative-assets')) {
        return new Response(JSON.stringify({
          schemaVersion: 1,
          assets: [{ assetId: 'a1', storagePath: 'C:/private/a1.png' }],
        }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    },
    inspectComfyImpl: async () => ({
      available: true,
      baseUrl: 'http://127.0.0.1:8188',
      checkedAt: '2026-12-19T00:00:00.000Z',
      checkpoints: ['sd_xl.safetensors'],
      gpu: { name: 'RTX 3070 Ti', vramTotalMb: 8192, vramFreeMb: 6000 },
    }),
    blenderStatusImpl: async () => ({ available: false, reason: 'BLENDER_PATH is not configured.' }),
  });

  assert.equal(result.renderStudio.online, true);
  assert.equal(result.renderStudio.modelCount, 2);
  assert.equal(result.renderStudio.loraCount, 1);
  assert.equal(result.imageStudio.online, true);
  assert.equal(result.imageStudio.checkpointCount, 1);
  assert.equal(result.musicStudio.online, true);
  assert.equal(result.musicStudio.modelCount, 1);
  assert.equal(result.voiceGenerator.online, true);
  assert.equal(result.voiceGenerator.barkReady, true);
  assert.equal(result.voiceGenerator.xttsReady, false);
  assert.equal(result.voiceGenerator.databaseReady, true);
  assert.equal(result.voiceGenerator.coquiTermsAccepted, false);
  assert.equal(result.gifStory.online, true);
  assert.equal(result.gifStory.websocketConnected, false);
  assert.equal(result.blender.online, false);
  assert.equal(result.streamInject.online, true);
  assert.equal(result.streamInject.canRenderMp4, true);
  assert.equal(result.streamInject.ffmpegVersion, 'ffmpeg version 4.4.2-ubuntu');
  assert.equal(result.audioDeck.online, true);
  assert.equal(result.audioDeck.projectCount, 1);
  assert.equal(result.audioDeck.truncated, true);
  assert.equal(result.audioDeck.unreadableProjectFiles, 1);
  assert.equal(result.assetRegistry.online, true);
  assert.equal(result.assetRegistry.assetCount, 1);

  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('C:/private'), false);
  assert.equal(serialized.includes('7860'), false);
  assert.equal(serialized.includes('8188'), false);
  assert.equal(serialized.includes('storagePath'), false);
});

test('reports offline/unreachable studios truthfully as unavailable', async () => {
  const result = await inspectAllStudiosHealth({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
    inspectComfyImpl: async () => {
      throw new Error('ComfyUI offline');
    },
    blenderStatusImpl: async () => {
      throw new Error('Unavailable');
    },
  });

  assert.equal(result.renderStudio.online, false);
  assert.equal(result.imageStudio.online, false);
  assert.equal(result.musicStudio.online, false);
  assert.equal(result.voiceGenerator.online, false);
  assert.equal(result.voiceGenerator.databaseReady, false);
  assert.equal(result.gifStory.online, false);
  assert.equal(result.blender.online, false);
  assert.equal(result.streamInject.online, false);
  assert.equal(result.streamInject.canRenderMp4, false);
  assert.equal(result.audioDeck.online, false);
  assert.equal(result.audioDeck.projectCount, null);
  assert.equal(result.assetRegistry.online, false);
  assert.equal(result.assetRegistry.assetCount, null);
});
