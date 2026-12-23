import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { vectorizeImageToSvg } from '../server/services/svg-vectorizer.ts';
import {
  createJinkyImageStudioVectorizeExecutor,
  validateImageStudioVectorizeInputs,
} from '../server/services/jinky-image-studio-vectorize-adapter.ts';
import { createJinkyImageStudioVectorizeTaskPlan } from '../server/services/jinky-studio-task-plans.ts';
import { planCreativeRequest, findCreativeCapabilities } from '../server/services/jinky-creative-capabilities.ts';
import { proposeJinkyAllInOneDag, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from '../server/services/creative-asset-services.ts';

async function buildTwoColorHollowBadgePng(): Promise<Buffer> {
  // 48x48 transparent PNG with:
  // - red outer square (8..39, 8..39)
  // - transparent hole in the center (18..29, 18..29)
  // - solid blue square inside the corner (2..10, 2..10)
  const width = 48;
  const height = 48;
  const buf = Buffer.alloc(width * height * 4, 0);
  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    const off = (y * width + x) * 4;
    buf[off] = r;
    buf[off + 1] = g;
    buf[off + 2] = b;
    buf[off + 3] = a;
  };
  for (let y = 8; y < 40; y++) {
    for (let x = 8; x < 40; x++) {
      const inHole = x >= 18 && x < 30 && y >= 18 && y < 30;
      if (!inHole) setPx(x, y, 220, 38, 38, 255);
    }
  }
  for (let y = 2; y < 12; y++) {
    for (let x = 2; x < 12; x++) {
      setPx(x, y, 37, 99, 235, 255);
    }
  }
  return sharp(buf, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

test('vectorizeImageToSvg traces exact palette colors, handles holes via evenodd, and emits safe static SVG', async () => {
  const png = await buildTwoColorHollowBadgePng();
  const smooth = await vectorizeImageToSvg(png, { colors: 4, mode: 'smooth', maxSize: 128 });

  assert.equal(smooth.width, 48);
  assert.equal(smooth.height, 48);
  assert.equal(smooth.colorCount, 2);
  assert.ok(smooth.palette.includes('#dc2626'));
  assert.ok(smooth.palette.includes('#2563eb'));
  assert.equal(smooth.pathCount, 2);
  assert.match(smooth.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 48 48" width="48" height="48">/);
  assert.match(smooth.svg, /fill-rule="evenodd"/);
  // Two subpaths (outer + hole) on the red ring path
  const redPathMatch = smooth.svg.match(/<path fill="#dc2626"[^>]*d="([^"]+)"/);
  assert.ok(redPathMatch, 'Expected red path');
  assert.ok((redPathMatch[1].match(/M/g) ?? []).length >= 2, 'Expected outer + inner hole subpaths');
  // Safety invariants
  assert.doesNotMatch(smooth.svg, /<script|<foreignObject|onload=|onerror=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);

  // Deterministic output
  const smoothAgain = await vectorizeImageToSvg(png, { colors: 4, mode: 'smooth', maxSize: 128 });
  assert.equal(smoothAgain.svg, smooth.svg);

  // Crisp mode emits straight segments with crispEdges
  const crisp = await vectorizeImageToSvg(png, { colors: 4, mode: 'crisp', maxSize: 128 });
  assert.equal(crisp.mode, 'crisp');
  assert.match(crisp.svg, /shape-rendering="crispEdges"/);
  assert.match(crisp.svg, /L/);
});

test('vectorizeImageToSvg rejects empty, fully transparent, and already-SVG inputs', async () => {
  await assert.rejects(() => vectorizeImageToSvg(Buffer.alloc(0)), /non-empty/);

  const transparent = await sharp({
    create: { width: 16, height: 16, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).png().toBuffer();
  await assert.rejects(() => vectorizeImageToSvg(transparent), /no visible opaque pixels/);

  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>');
  await assert.rejects(() => vectorizeImageToSvg(svgBuf), /already SVG/);
});

test('validateImageStudioVectorizeInputs enforces bounds and rejects unknown keys', () => {
  assert.deepEqual(validateImageStudioVectorizeInputs(undefined), {
    colors: 8,
    maxSize: 256,
    minArea: 2,
    simplifyTolerance: 0.75,
    alphaThreshold: 128,
    mode: 'smooth',
  });
  assert.throws(() => validateImageStudioVectorizeInputs({ colors: 1 }), /between 2 and 16/);
  assert.throws(() => validateImageStudioVectorizeInputs({ colors: 17 }), /between 2 and 16/);
  assert.throws(() => validateImageStudioVectorizeInputs({ maxSize: 1024 }), /between 32 and 512/);
  assert.throws(() => validateImageStudioVectorizeInputs({ mode: 'splatter' }), /smooth or crisp/);
  assert.throws(() => validateImageStudioVectorizeInputs({ shell: 'rm -rf' }), /accepts only/);
});

test('planCreativeRequest, task plan builder, and DAG orchestrator route SVG vectorization to image-studio:vectorize', () => {
  const routes = planCreativeRequest('Vectorize this image to SVG');
  assert.deepEqual(routes.map((r) => r.id), ['image-studio']);
  assert.ok(findCreativeCapabilities('vectorize').some((c) => c.id === 'image-studio'));

  const plan = createJinkyImageStudioVectorizeTaskPlan({
    inputAsset: { assetId: 'asset-raster-01', version: 2 },
    colors: 6,
    mode: 'crisp',
  });
  assert.equal(plan.nodes[0].capabilityId, 'image-studio');
  assert.equal(plan.nodes[0].operation, 'vectorize');
  assert.deepEqual(plan.nodes[0].outputFormats, ['svg']);

  const validated = validateJinkyTaskPlan(plan);
  assert.equal(validated.ok, true);

  const dag = proposeJinkyAllInOneDag(
    'Vectorize this logo to crisp 4 color SVG',
    [{ capabilityId: 'image-studio', operation: 'vectorize' }],
  );
  assert.equal(dag.ok, true);
  assert.deepEqual(dag.preview?.executionOrder, ['image-vectorize']);
  assert.equal(dag.nodeReadiness[0]?.operation, 'vectorize');
});

test('createJinkyImageStudioVectorizeExecutor registers derived SVG asset with lineage, inherited licence, and zero leaked paths', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-vec-'));
  const prevRoot = process.env.PANELFORGE_CREATIVE_ASSET_ROOT;
  process.env.PANELFORGE_CREATIVE_ASSET_ROOT = path.join(tempRoot, 'registry');

  try {
    const srcDir = path.join(tempRoot, 'src');
    const outDir = path.join(tempRoot, 'out');
    await fs.mkdir(srcDir, { recursive: true });
    const srcPath = path.join(srcDir, 'badge.png');
    await fs.writeFile(srcPath, await buildTwoColorHollowBadgePng());

    const sourceAsset = await registerCreativeAssetFile(srcPath, srcDir, {
      name: 'Hollow Badge',
      mediaFamily: 'image',
      origin: 'imported',
      source: { studio: 'image-studio', operation: 'import' },
      licensing: { status: 'non-commercial-only', warning: 'Test NC restriction.' },
      originalFileName: 'badge.png',
    });

    const executor = createJinkyImageStudioVectorizeExecutor({ outputDir: outDir });
    // Rejects missing pinned asset
    await assert.rejects(
      () =>
        executor(
          { id: 'v0', capabilityId: 'image-studio', operation: 'vectorize', purpose: 'Test', dependsOn: [], inputAssets: [], outputFormats: ['svg'], inputs: {} },
          { dependencyResults: new Map(), onProgress: () => undefined },
        ),
      /exactly one pinned raster image/,
    );

    const progress: string[] = [];
    const output = (await executor(
      {
        id: 'v1',
        capabilityId: 'image-studio',
        operation: 'vectorize',
        purpose: 'Vectorize test badge',
        dependsOn: [],
        inputAssets: [{ assetId: sourceAsset.assetId, version: sourceAsset.version }],
        outputFormats: ['svg'],
        inputs: { colors: 4, maxSize: 128, mode: 'smooth' },
      },
      { dependencyResults: new Map(), onProgress: (msg) => progress.push(msg) },
    )) as Record<string, unknown>;

    assert.equal(output.mediaFamily, 'image');
    assert.equal(output.mimeType, 'image/svg+xml');
    assert.equal(output.colorCount, 2);
    assert.equal(output.mode, 'smooth');
    assert.equal('filePath' in output, false);
    assert.equal('outputPath' in output, false);
    assert.equal(JSON.stringify(output).includes(outDir), false);
    assert.equal(JSON.stringify(output).includes(srcDir), false);
    assert.ok(progress.length >= 2);

    const derived = await resolveCreativeAssetFile(String(output.assetId), Number(output.version));
    assert.equal(derived.record.origin, 'derived');
    assert.equal(derived.record.mimeType, 'image/svg+xml');
    assert.deepEqual(derived.record.parent, { assetId: sourceAsset.assetId, version: sourceAsset.version });
    assert.equal(derived.record.licensing?.status, 'non-commercial-only');
    assert.match(derived.record.licensing?.warning ?? '', /non-commercial-only/);

    const savedSvg = await fs.readFile(derived.filePath, 'utf8');
    assert.match(savedSvg, /<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(savedSvg, /fill-rule="evenodd"/);
  } finally {
    if (prevRoot === undefined) delete process.env.PANELFORGE_CREATIVE_ASSET_ROOT;
    else process.env.PANELFORGE_CREATIVE_ASSET_ROOT = prevRoot;
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});
