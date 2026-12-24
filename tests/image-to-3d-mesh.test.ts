import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {
  buildGlbBuffer,
  generateLocal3dMeshFromBuffer,
  getMesh3dEngineStatus,
  resolveMesh3dJobFilePath,
  runImageTo3dMeshJob,
  sendMesh3dJobToBlender,
  validateMesh3dOptions,
} from '../server/services/image-to-3d-mesh.ts';

async function makeSyntheticCharacterPng(): Promise<Buffer> {
  // 64x64 flat grey background with a bright blue rounded character silhouette in center
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">
      <rect width="64" height="64" fill="#777777" />
      <circle cx="32" cy="18" r="9" fill="#e5b887" />
      <rect x="21" y="27" width="22" height="22" rx="4" fill="#2a5599" />
      <rect x="22" y="48" width="8" height="12" fill="#222833" />
      <rect x="34" y="48" width="8" height="12" fill="#222833" />
    </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

function assertValidGlb(buf: Buffer) {
  assert.ok(buf.length > 28, 'GLB must exceed header + chunk headers');
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'GLB magic must be glTF');
  assert.equal(buf.readUInt32LE(4), 2, 'GLB version must be 2');
  assert.equal(buf.readUInt32LE(8), buf.length, 'GLB total length header must match buffer size');
  const jsonLen = buf.readUInt32LE(12);
  assert.equal(buf.readUInt32LE(16), 0x4e4f534a, 'First chunk must be JSON');
  const jsonText = buf.subarray(20, 20 + jsonLen).toString('utf8').trim();
  const parsed = JSON.parse(jsonText);
  assert.equal(parsed.asset.version, '2.0');
  assert.equal(parsed.meshes.length, 1);
  assert.equal(parsed.images.length, 1);
  assert.equal(parsed.images[0].mimeType, 'image/png');
  const binStart = 20 + jsonLen;
  const binLen = buf.readUInt32LE(binStart);
  assert.equal(buf.readUInt32LE(binStart + 4), 0x004e4942, 'Second chunk must be BIN\\0');
  assert.equal(binStart + 8 + binLen, buf.length, 'BIN chunk must align to end of file');
  return parsed;
}

test('validateMesh3dOptions enforces strict bounds', () => {
  const opts = validateMesh3dOptions({
    imageDataUrl: 'data:image/png;base64,AA==',
    mode: 'inflated_character',
    resolution: 64,
    heightMeters: 2.0,
  });
  assert.equal(opts.mode, 'inflated_character');
  assert.equal(opts.resolution, 64);
  assert.throws(
    () => validateMesh3dOptions({ imageDataUrl: 'data:image/png;base64,AA==', mode: 'bad' as any }),
    /Unsupported 3D mesh mode/i,
  );
  assert.throws(
    () => validateMesh3dOptions({ imageDataUrl: 'data:image/png;base64,AA==', resolution: 512 }),
    /resolution must be between/i,
  );
});

test('inflated_character builds watertight volumetric glTF 2.0 .glb with embedded PNG texture', async () => {
  const png = await makeSyntheticCharacterPng();
  const opts = validateMesh3dOptions({
    imageDataUrl: '',
    name: 'knight_hero',
    mode: 'inflated_character',
    resolution: 40,
    heightMeters: 1.8,
    thickness: 0.4,
    removeBackground: true,
    bgTolerance: 28,
  });
  const built = await generateLocal3dMeshFromBuffer(png, opts);
  assert.ok(built.bgRemovedPct > 35, `Expected background removal > 35%, got ${built.bgRemovedPct}%`);
  assert.ok(built.geom.depthMeters > 0.2, 'Inflated character must have real 3D depth');
  assert.ok(built.geom.indices.length > 300, 'Expected substantial triangle count');
  assert.ok(built.previewTriangles.length > 50, 'Expected preview triangles');
  const gltf = assertValidGlb(built.glbBuffer);
  assert.ok(gltf.accessors[0].min[1] >= -0.001, 'Bottom of mesh should sit cleanly near Y=0');
  assert.ok(built.objText.includes('v ') && built.objText.includes('f '), 'OBJ output must include vertices and faces');
});

test('extruded_cutout and height_relief modes both emit valid glTF 2.0 .glb files', async () => {
  const png = await makeSyntheticCharacterPng();
  for (const mode of ['extruded_cutout', 'height_relief'] as const) {
    const opts = validateMesh3dOptions({
      imageDataUrl: '',
      name: `test_${mode}`,
      mode,
      resolution: 32,
      heightMeters: 1.2,
      thickness: 0.2,
      removeBackground: mode === 'extruded_cutout',
      doubleSided: mode === 'height_relief' ? false : true,
    });
    const built = await generateLocal3dMeshFromBuffer(png, opts);
    assertValidGlb(built.glbBuffer);
    assert.ok(built.geom.indices.length > 0);
  }
});

test('runImageTo3dMeshJob writes .glb, .obj, and .png and resolveMesh3dJobFilePath blocks traversal', async () => {
  const png = await makeSyntheticCharacterPng();
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-mesh3d-'));
  try {
    const res = await runImageTo3dMeshJob(
      { imageDataUrl: dataUrl, name: 'Test Shield', mode: 'extruded_cutout', resolution: 32 },
      { jobsRoot: tmpDir },
    );
    assert.equal(res.ok, true);
    const glbBytes = await fs.readFile(path.join(tmpDir, res.jobId, res.glbFilename));
    assertValidGlb(glbBytes);
    const objStat = await fs.stat(path.join(tmpDir, res.jobId, res.objFilename));
    assert.ok(objStat.size > 100);
    assert.throws(() => resolveMesh3dJobFilePath('../x', 'a.glb'), /Invalid 3D mesh job ID/i);
    assert.throws(() => resolveMesh3dJobFilePath(res.jobId, '../../a.glb'), /Invalid 3D mesh filename/i);
    assert.throws(() => resolveMesh3dJobFilePath(res.jobId, 'evil.exe'), /Invalid 3D mesh filename/i);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
  assert.ok(typeof buildGlbBuffer === 'function');
});

test('sendMesh3dJobToBlender validates .glb filename and returns honest status when Blender is unavailable', async () => {
  const png = await makeSyntheticCharacterPng();
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-mesh3d-blender-'));
  try {
    const built = await runImageTo3dMeshJob(
      { imageDataUrl: dataUrl, name: 'Mage Mesh', mode: 'inflated_character', resolution: 32 },
      { jobsRoot: tmpDir },
    );
    await assert.rejects(
      () => sendMesh3dJobToBlender('../bad', built.glbFilename, { jobsRoot: tmpDir }),
      /Invalid 3D mesh job ID/i,
    );
    await assert.rejects(
      () => sendMesh3dJobToBlender(built.jobId, 'evil.obj', { jobsRoot: tmpDir }),
      /Invalid \.glb mesh filename/i,
    );
    const resp = await sendMesh3dJobToBlender(built.jobId, built.glbFilename, {
      jobsRoot: tmpDir,
      resolveBlender: async () => ({ ok: false, reason: 'BLENDER_PATH not set' }),
    });
    assert.equal(resp.ok, true);
    assert.equal(resp.blenderAvailable, false);
    assert.equal(resp.opened, false);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('triposr engine validates parameters and reports honest error when sidecar is offline', async () => {
  const png = await makeSyntheticCharacterPng();
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;

  await assert.rejects(
    () => runImageTo3dMeshJob({ imageDataUrl: dataUrl, engine: 'unknown_ai' as any }),
    /Unsupported 3D meshing engine/i,
  );
  await assert.rejects(
    () => runImageTo3dMeshJob({ imageDataUrl: dataUrl, engine: 'triposr', mcResolution: 64 }),
    /marching cubes resolution must be between/i,
  );
  await assert.rejects(
    () => runImageTo3dMeshJob({ imageDataUrl: dataUrl, engine: 'triposr', foregroundRatio: 0.2 }),
    /foreground ratio must be between/i,
  );

  const offlineFetch = (async () => {
    throw new TypeError('fetch failed');
  }) as unknown as typeof fetch;

  await assert.rejects(
    () =>
      runImageTo3dMeshJob(
        { imageDataUrl: dataUrl, engine: 'triposr', mcResolution: 192 },
        { fetchImpl: offlineFetch, sidecarUrl: 'http://127.0.0.1:8195' },
      ),
    /Install-TripoSR\.bat/i,
  );

  const status = await getMesh3dEngineStatus({
    fetchImpl: offlineFetch,
    sidecarUrl: 'http://127.0.0.1:8195',
  });
  assert.equal(status.builtinReady, true);
  assert.equal(status.triposr.online, false);
  assert.equal(status.triposr.ready, false);
  assert.equal(status.triposr.url, 'http://127.0.0.1:8195');
});

test('triposr engine persists valid returned .glb, .obj, .png and previewTriangles', async () => {
  const png = await makeSyntheticCharacterPng();
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const built = await generateLocal3dMeshFromBuffer(
    png,
    validateMesh3dOptions({ imageDataUrl: '', name: 'triposr_stub', resolution: 24 }),
  );
  const fakeFetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        engine: 'triposr',
        device: 'cuda:0',
        elapsedMs: 4200,
        vertexCount: 4000,
        triangleCount: 8000,
        widthMeters: 1.1,
        heightMeters: 1.8,
        depthMeters: 0.9,
        bgRemoved: true,
        glbBase64: built.glbBuffer.toString('base64'),
        objBase64: Buffer.from(built.objText, 'utf8').toString('base64'),
        pngBase64: png.toString('base64'),
        previewTriangles: [{ v: [0, 0, 0, 1, 0, 0, 0, 1, 0], c: [120, 180, 240] }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pf-triposr-'));
  try {
    const res = await runImageTo3dMeshJob(
      { imageDataUrl: dataUrl, name: 'Wizard 360', engine: 'triposr', mcResolution: 256, foregroundRatio: 0.85 },
      { jobsRoot: tmpDir, fetchImpl: fakeFetch, sidecarUrl: 'http://127.0.0.1:8195' },
    );
    assert.equal(res.ok, true);
    assert.equal(res.engine, 'triposr');
    assert.equal(res.triangleCount, 8000);
    assert.equal(res.previewTriangles.length, 1);
    assert.ok(res.note.includes('TripoSR 360°'));
    const savedGlb = await fs.readFile(path.join(tmpDir, res.jobId, res.glbFilename));
    assertValidGlb(savedGlb);
    const objStat = await fs.stat(path.join(tmpDir, res.jobId, res.objFilename));
    assert.ok(objStat.size > 100);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('triposr engine surfaces FastAPI HTTP 422 validation array details clearly', async () => {
  const png = await makeSyntheticCharacterPng();
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const validationFetch = (async () =>
    new Response(
      JSON.stringify({
        detail: [{ type: 'missing', loc: ['query', 'req'], msg: 'Field required' }],
      }),
      { status: 422, headers: { 'Content-Type': 'application/json' } },
    )) as unknown as typeof fetch;

  await assert.rejects(
    () =>
      runImageTo3dMeshJob(
        { imageDataUrl: dataUrl, engine: 'triposr', mcResolution: 256 },
        { fetchImpl: validationFetch, sidecarUrl: 'http://127.0.0.1:8195' },
      ),
    /query\.req: Field required/i,
  );
});


