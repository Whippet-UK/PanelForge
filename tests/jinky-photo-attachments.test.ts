import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImageStudioEditPayload,
  computeMatchedDimensions,
  inferDefaultEditStrength,
  inferPhotoRoleForUpload,
  shouldOpenPhotoEditCard,
  stripPhotoDataUrlsFromMessage,
  type JinkyAttachedPhoto,
} from '../src/utils/jinkyPhotoAttachments.ts';

const SAMPLE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2Z0AAAAASUVORK5CYII=';

function makePhoto(id: string, role: JinkyAttachedPhoto['role'], width = 1024, height = 1024): JinkyAttachedPhoto {
  return {
    id,
    name: `${id}.png`,
    mimeType: 'image/png',
    sizeBytes: 128,
    width,
    height,
    dataUrl: SAMPLE_PNG,
    role,
  };
}

test('infers base first, then face-ref when prompt requests face matching', () => {
  assert.equal(inferPhotoRoleForUpload([], 'make her face look like this one'), 'base');
  assert.equal(inferPhotoRoleForUpload([{ role: 'base' }], 'make her face look like this one'), 'face-ref');
  assert.equal(inferPhotoRoleForUpload([{ role: 'base' }], 'give her cyberpunk lighting'), 'style-ref');
});

test('computes aspect-ratio-preserving ComfyUI-safe dimensions', () => {
  const portrait = computeMatchedDimensions(1500, 2000, 1024);
  assert.equal(portrait.height, 1024);
  assert.equal(portrait.width % 8, 0);
  assert.ok(portrait.width >= 512 && portrait.width <= 1024);
  assert.ok(Math.abs(portrait.width / portrait.height - 0.75) < 0.02);
});

test('builds Image Studio img2img + FaceSwap + reference payload cleanly', () => {
  const photos: JinkyAttachedPhoto[] = [
    makePhoto('hero', 'base', 1024, 1024),
    makePhoto('target-face', 'face-ref', 512, 512),
    makePhoto('mood', 'style-ref', 1024, 1024),
    makePhoto('pose', 'structure', 1024, 1024),
  ];
  const payload = buildImageStudioEditPayload(photos, {
    prompt: 'make her face look like the second photo and keep the pose',
    strength: 0.35,
    referenceWeight: 0.8,
    width: 1024,
    height: 1024,
    steps: 24,
    cfg: 6.5,
  });
  assert.equal(payload.inpaintImageDataUrl, SAMPLE_PNG);
  assert.equal(payload.varyUpscaleMode, 'vary_subtle');
  assert.equal(payload.denoise, 0.35);
  assert.equal(payload.prePurgeVram, false);
  assert.equal(payload.imageNumber, 1);
  assert.deepEqual(payload.references.map((r) => r.mode), ['FaceSwap', 'ImagePrompt', 'PyraCanny']);
  assert.equal(payload.references[0].weight, 1.0);
  assert.equal(payload.references[1].weight, 0.8);
});

test('uses vary_strong above 0.42 strength and omits base when only face-ref is given', () => {
  const strongPayload = buildImageStudioEditPayload([makePhoto('a', 'base')], {
    prompt: 'dramatically restyle into watercolor',
    strength: 0.6,
    referenceWeight: 0.7,
    width: 1024,
    height: 1024,
    steps: 25,
    cfg: 6.5,
  });
  assert.equal(strongPayload.varyUpscaleMode, 'vary_strong');

  const faceOnly = buildImageStudioEditPayload([makePhoto('f', 'face-ref')], {
    prompt: 'portrait of a wizard in armor',
    strength: 0.35,
    referenceWeight: 0.7,
    width: 1024,
    height: 1024,
    steps: 25,
    cfg: 6.5,
  });
  assert.equal(faceOnly.inpaintImageDataUrl, undefined);
  assert.equal(faceOnly.denoise, 1.0);
  assert.equal(faceOnly.references[0].mode, 'FaceSwap');
});

test('routes edit prompts to Photo Edit card while leaving pure analysis questions in vision chat', () => {
  assert.equal(shouldOpenPhotoEditCard(2, 'make her face look like this one', 'auto-orchestrate'), true);
  assert.equal(shouldOpenPhotoEditCard(1, 'edit it slightly with warmer light', 'auto-orchestrate'), true);
  assert.equal(shouldOpenPhotoEditCard(1, 'what is in this picture?', 'auto-orchestrate'), false);
  assert.equal(shouldOpenPhotoEditCard(1, 'describe this image', 'image-editing'), true);
  assert.equal(shouldOpenPhotoEditCard(0, 'edit it slightly', 'auto-orchestrate'), false);
  assert.equal(inferDefaultEditStrength('edit it slightly'), 0.30);
  assert.equal(inferDefaultEditStrength('completely transform this photo'), 0.58);
});

test('strips base64 dataUrl bytes before saving messages to localStorage', () => {
  const photo = makePhoto('p1', 'base');
  const cleaned = stripPhotoDataUrlsFromMessage({
    id: 'm1',
    role: 'user' as const,
    content: 'tweak lighting',
    attachedPhotos: [photo],
    photoEdit: { photos: [photo], prompt: 'tweak lighting', strength: 0.3 },
  });
  assert.equal(cleaned.attachedPhotos?.[0].dataUrl, undefined);
  assert.equal(cleaned.photoEdit?.photos[0].dataUrl, undefined);
  assert.equal(cleaned.attachedPhotos?.[0].name, 'p1.png');
  assert.equal(photo.dataUrl, SAMPLE_PNG);
});
