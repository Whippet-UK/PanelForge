import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('routes Music Studio health and model inventory requests to a read-only capability', () => {
  const routes = planCreativeRequest('Check Music Studio status and available ACE-Step models');
  assert.ok(routes.some(route => route.id === 'music-studio-read'));
  const musicRead = findCreativeCapabilities('inspect-status').find(item => item.id === 'music-studio-read');
  assert.ok(musicRead);
  assert.equal(musicRead.permission, 'read');
});
test('routes Render Studio and Forge status checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check Render Studio status and available Forge checkpoints');
  assert.deepEqual(routes.map(route => route.id), ['render-studio-read']);
  const renderRead = findCreativeCapabilities('render-studio-status').find(item => item.id === 'render-studio-read');
  assert.ok(renderRead);
  assert.equal(renderRead.permission, 'read');
  assert.equal(renderRead.resourceDemand?.estimatedRamMb, 128);
});
test('routes Image Studio and ComfyUI status checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check Image Studio status and available ComfyUI checkpoints and VRAM');
  assert.deepEqual(routes.map(route => route.id), ['image-studio-read']);
  const imageRead = findCreativeCapabilities('image-studio-status').find(item => item.id === 'image-studio-read');
  assert.ok(imageRead);
  assert.equal(imageRead.permission, 'read');
  assert.equal(imageRead.resourceDemand?.estimatedRamMb, 128);
});
test('routes shared creative asset listing requests to a read-only capability without asset-write permission', () => {
  const routes = planCreativeRequest('List shared creative assets in the asset registry');
  assert.deepEqual(routes.map(route => route.id), ['creative-asset-read']);
  const assetRead = findCreativeCapabilities('inspect-assets').find(item => item.id === 'creative-asset-read');
  assert.ok(assetRead);
  assert.equal(assetRead.permission, 'read');
  assert.equal(assetRead.resourceDemand?.estimatedRamMb, 64);
});
test('routes shared creative asset integrity verification requests to the read-only capability', () => {
  const routes = planCreativeRequest('Verify SHA-256 integrity for shared creative asset');
  assert.deepEqual(routes.map(route => route.id), ['creative-asset-read']);
  const verifyOp = findCreativeCapabilities('verify-asset').find(item => item.id === 'creative-asset-read');
  assert.ok(verifyOp);
  assert.equal(verifyOp.permission, 'read');
});
test('routes MusicGen generation and cancellation to separate approval-gated capabilities', () => {
  const generation = planCreativeRequest('Generate a MusicGen instrumental in Music Studio');
  assert.deepEqual(generation.map(route => route.id), ['music-studio']);
  const music = findCreativeCapabilities('generate-local').find(item => item.id === 'music-studio');
  assert.ok(music);
  assert.equal(music.permission, 'user-review');
  assert.equal(music.availability, 'partial');
  assert.equal(music.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(music.resourceDemand?.estimatedVramMb, 4096);
  assert.equal(music.resourceDemand?.exclusiveGpu, true);
  const cancel = planCreativeRequest('Stop the MusicGen generation job');
  assert.deepEqual(cancel.map(route => route.id), ['music-studio-control']);
  const studioCancel = planCreativeRequest('Cancel the Music Studio generation job');
  assert.deepEqual(studioCancel.map(route => route.id), ['music-studio-control']);
  assert.equal(findCreativeCapabilities('cancel-musicgen-generation').find(item => item.id === 'music-studio-control')?.resourceDemand?.estimatedRamMb, 128);
});
test('routes GIF Story health checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check GIF Story services status and ComfyUI connection');
  assert.deepEqual(routes.map(route => route.id), ['gif-story-read']);
  const capability = findCreativeCapabilities('gif-story-status').find(item => item.id === 'gif-story-read');
  assert.ok(capability);
  assert.equal(capability.permission, 'read');
});
test('routes GIF Story project index requests to the read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('List GIF Story projects');
  assert.deepEqual(routes.map(route => route.id), ['gif-story-read']);
  const capability = findCreativeCapabilities('gif-story-project-index').find(item => item.id === 'gif-story-read');
  assert.ok(capability);
  assert.equal(capability.permission, 'read');
});
test('routes Music Studio engine and track inventory requests to the read-only capability', () => {
  const tracks = planCreativeRequest('List tracks in the Music Studio library');
  assert.deepEqual(tracks.map(route => route.id), ['music-studio-read']);
  const engines = planCreativeRequest('Check Music Studio cached Demucs engines');
  assert.deepEqual(engines.map(route => route.id), ['music-studio-read']);
  assert.equal(findCreativeCapabilities('inspect-tracks').find(item => item.id === 'music-studio-read')?.permission, 'read');
  assert.equal(findCreativeCapabilities('inspect-engines').find(item => item.id === 'music-studio-read')?.permission, 'read');
});
test('routes Blender status requests to a read-only Blender capability', () => {
  const routes = planCreativeRequest('Check Blender status and whether the executable is available');
  assert.deepEqual(routes.map(route => route.id), ['blender-read']);
  assert.ok(findCreativeCapabilities('blender-status').some(item => item.id === 'blender-read'));
});
test('routes fixed Blender primitive preset requests to an approved, sequential local capability', () => {
  const routes = planCreativeRequest('Create a Blender cube preset for this project');
  assert.deepEqual(routes.map(route => route.id), ['blender']);
  const blender = findCreativeCapabilities('create-primitive-preset').find(item => item.id === 'blender');
  assert.ok(blender);
  assert.equal(blender.permission, 'user-review');
  assert.ok(findCreativeCapabilities('create-primitive-preset').some(item => item.id === 'blender'));
  assert.equal(blender.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(blender.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck job cancellation to the low-resource control capability', () => {
  const routes = planCreativeRequest('Cancel the AudioDeck generation job');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-control']);
  assert.ok(findCreativeCapabilities('cancel-generation').some(item => item.id === 'audio-deck-control'));
});
test('routes AudioDeck speech-generation requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Generate a speech take for this Ready AudioDeck script row');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  const audioDeck = findCreativeCapabilities('generate-script-row').find(item => item.id === 'audio-deck');
  assert.ok(audioDeck);
  assert.equal(audioDeck.permission, 'user-review');
  assert.equal(audioDeck.resourceDemand?.estimatedRamMb, 2048);
  assert.equal(audioDeck.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck mark-ready requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Mark this AudioDeck script row Ready');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('mark-script-row-ready').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck outline requests to the read-only AudioDeck capability', () => {
  const routes = planCreativeRequest('Show me the AudioDeck project outline and scene structure');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-read']);
  assert.ok(findCreativeCapabilities('project-outline').some(item => item.id === 'audio-deck-read'));
});
test('routes AudioDeck speaker creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Create a speaker profile in my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-speaker').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck script-row creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a script row to my AudioDeck scene');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-script-row').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck scene creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a scene to my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-scene').some(item => item.id === 'audio-deck'));
});

test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('routes ordinary image-generation requests to the single ComfyUI Image Studio capability', () => {
  const routes = planCreativeRequest('Create an image of a lighthouse at sunset');
  assert.deepEqual(routes.map(route => route.id), ['image-studio']);
  assert.equal(routes[0].resourceDemand?.exclusiveGpu, true);
});

test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});


test('routes explicit masked-image edits to the approval-gated Image Studio inpaint operation', () => {
  const routes = planCreativeRequest('Inpaint this image using the mask and remove the marked object');
  assert.deepEqual(routes.map(route => route.id), ['image-studio']);
  const imageStudio = findCreativeCapabilities('inpaint').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(imageStudio.permission, 'user-review');
  assert.equal(imageStudio.resourceDemand?.exclusiveGpu, true);
});


test('validates Image Studio inpaint plans with two exact-version assets and explicit approval', () => {
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Inpaint the reviewed source image using its approved mask.',
    nodes: [{
      id: 'inpaint',
      capabilityId: 'image-studio',
      operation: 'inpaint',
      purpose: 'Apply the reviewed mask and prompt.',
      dependsOn: [],
      inputAssets: [
        { assetId: 'source-image', version: 2 },
        { assetId: 'mask-image', version: 1 },
      ],
      outputFormats: ['png'],
      inputs: { prompt: 'Replace the marked area' },
    }],
  });
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.deepEqual(preview.approvalsRequired, [{
    nodeId: 'inpaint', capabilityId: 'image-studio', permission: 'user-review',
  }]);
});


test('routes GIF Story generation progress to the read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Show GIF Story generation progress and current stage');
  assert.deepEqual(routes.map(route => route.id), ['gif-story-read']);
  const capability = findCreativeCapabilities('gif-story-run-status').find(item => item.id === 'gif-story-read');
  assert.ok(capability);
  assert.equal(capability.permission, 'read');
});

test('routes StreamInject capability and project index requests to the read-only capability without selecting deferred video-studio', () => {
  const statusRoutes = planCreativeRequest('Check StreamInject FFmpeg status and available encoders');
  assert.deepEqual(statusRoutes.map(route => route.id), ['stream-inject-read']);
  const statusCap = findCreativeCapabilities('stream-inject-status').find(item => item.id === 'stream-inject-read');
  assert.ok(statusCap);
  assert.equal(statusCap.permission, 'read');

  const projRoutes = planCreativeRequest('List StreamInject projects');
  assert.deepEqual(projRoutes.map(route => route.id), ['stream-inject-read']);
  const projCap = findCreativeCapabilities('stream-inject-projects').find(item => item.id === 'stream-inject-read');
  assert.ok(projCap);
  assert.equal(projCap.permission, 'read');
});



test('routes explicit SD WebUI Forge image generation to the Render Studio capability', () => {
  const routes = planCreativeRequest('Create an image in Render Studio of a lighthouse at sunset');
  assert.deepEqual(routes.map(route => route.id), ['render-studio']);
  const render = findCreativeCapabilities('render-image').find(item => item.id === 'render-studio');
  assert.ok(render); assert.equal(render.availability, 'partial'); assert.equal(render.permission, 'user-review');
});


test('routes explicit GIF Maker still-panel generation to the bounded GIF Story executor', () => {
  const routes = planCreativeRequest('Create a still panel in GIF Maker for a lighthouse scene');
  assert.deepEqual(routes.map(route => route.id), ['gif-story']);
  const capability = findCreativeCapabilities('generate-panel').find(item => item.id === 'gif-story');
  assert.ok(capability); assert.equal(capability.availability, 'partial'); assert.equal(capability.permission, 'user-review');
});

test('GIF Maker still-panel requests phrased with "image" do not also select Image Studio', () => {
  const routes = planCreativeRequest('Create an image for GIF Story of a whippet winking');
  assert.deepEqual(routes.map(route => route.id), ['gif-story']);
});
test('Music Studio status checks select only the read-only capability, not the GPU generator', () => {
  const routes = planCreativeRequest('Check Music Studio status');
  assert.deepEqual(routes.map(route => route.id), ['music-studio-read']);
});
test('routes explicit Image Studio upscaling and the in-process design studios', () => {
  assert.deepEqual(planCreativeRequest('Upscale this image in Image Studio').map(route => route.id), ['image-studio']);
  assert.deepEqual(planCreativeRequest('Make a gauge pack').map(route => route.id), ['gauge-studio']);
  assert.deepEqual(planCreativeRequest('Make a bezel texture').map(route => route.id), ['vector-textures']);
  assert.deepEqual(planCreativeRequest('Import a font').map(route => route.id), ['font-studio']);
});
test('a mixed request still selects each named deliverable once', () => {
  const routes = planCreativeRequest('Create a website with an image of a whippet generated in Render Studio');
  assert.deepEqual(routes.map(route => route.id).sort(), ['render-studio', 'website-draft']);
});
test('no single-studio request selects two competing exclusive-GPU capabilities', () => {
  const requests = [
    'Generate an image of a whippet using Render Studio',
    'Make a picture in Forge of a red car',
    'Generate an image of a whippet using Image Studio',
    'Create an image of a castle in ComfyUI',
    'Generate a still panel in GIF Maker of a whippet',
    'Create an image for GIF Story of a whippet winking',
    'Make a picture for GIF Maker of a dog',
    'Generate a track with Music Studio',
    'Check Music Studio status',
    'Upscale this image in Image Studio',
  ];
  for (const request of requests) {
    const gpuRoutes = planCreativeRequest(request).filter(route => route.resourceDemand?.exclusiveGpu);
    assert.ok(gpuRoutes.length <= 1, `${request} selected ${gpuRoutes.map(route => route.id).join(' + ')}`);
  }
});

test('aligns Render Studio and GIF Story phrasing with direct pre-inference routing', () => {
  assert.deepEqual(planCreativeRequest('Create an artwork via Forge of a mossy bridge').map(route => route.id), ['render-studio']);
  assert.deepEqual(planCreativeRequest('Render an artwork on Forge of a mountain cabin').map(route => route.id), ['render-studio']);
  assert.deepEqual(planCreativeRequest('Generate an artwork for GIF Story of a lantern').map(route => route.id), ['gif-story']);
  assert.deepEqual(planCreativeRequest('Create an image of a blacksmith at a forge').map(route => route.id), ['image-studio']);
});

