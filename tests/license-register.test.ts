import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { registerLicenseRegisterServices } from '../server/services/license-register-services.ts';
import type { LicenseRegisterEntry, LicenseRegisterResponse } from '../src/types/licenseRegister.ts';
import {
  PROJECT_LICENSE_REGISTER_URL,
  assessModelLicence,
  canonicalModelKey,
} from '../src/utils/modelLicensing.ts';

async function withServer(
  isLocal: boolean,
  fn: (baseUrl: string, tmpDir: string) => Promise<void>,
) {
  const prevDir = process.env.PANELFORGE_LICENSE_REGISTER_DIR;
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-license-reg-'));
  process.env.PANELFORGE_LICENSE_REGISTER_DIR = tmpDir;
  const app = express();
  app.use(express.json());
  registerLicenseRegisterServices(app, { isLocalRequest: () => isLocal });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  try {
    await fn(baseUrl, tmpDir);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevDir === undefined) delete process.env.PANELFORGE_LICENSE_REGISTER_DIR;
    else process.env.PANELFORGE_LICENSE_REGISTER_DIR = prevDir;
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
}

test('Licensing Register seeds conservative baseline records and supports filtered reads and JSON export', async () => {
  await withServer(true, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/license-register`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as LicenseRegisterResponse;
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.summary.total, 10);
    assert.equal(data.summary.commercialPermitted, 1);
    assert.equal(data.summary.nonCommercialOnly, 1);
    assert.equal(data.summary.unverified, 8);
    assert.match(data.disclaimer, /not legal advice/i);

    const xttsRes = await fetch(`${baseUrl}/api/license-register?status=non-commercial-only`);
    assert.equal(xttsRes.status, 200);
    const xtts = (await xttsRes.json()) as LicenseRegisterResponse;
    assert.equal(xtts.entries.length, 1);
    assert.match(xtts.entries[0].name, /XTTS v2/i);

    const exportRes = await fetch(`${baseUrl}/api/license-register/export`);
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get('content-disposition') ?? '', /panelforge-license-register\.json/);
    const exported = (await exportRes.json()) as { exportedAt: string; entries: LicenseRegisterEntry[] };
    assert.ok(exported.exportedAt);
    assert.equal(exported.entries.length, 10);
  });
});

test('Licensing Register validates URLs, SHA-256, commercial-permitted requirements, and protects baseline entries', async () => {
  await withServer(true, async (baseUrl) => {
    // Reject javascript: URL
    const badUrl = await fetch(`${baseUrl}/api/license-register/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad URL model',
        status: 'unverified',
        summary: 'Test',
        sourceUrl: 'javascript:alert(1)',
      }),
    });
    assert.equal(badUrl.status, 400);

    // Reject invalid SHA-256
    const badSha = await fetch(`${baseUrl}/api/license-register/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad SHA model',
        status: 'unverified',
        summary: 'Test',
        sha256: 'not-a-sha256',
      }),
    });
    assert.equal(badSha.status, 400);

    // Reject commercial-permitted without explicit licence name and URL
    const badComm = await fetch(`${baseUrl}/api/license-register/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Unbacked commercial claim',
        status: 'commercial-permitted',
        licenceName: 'Not verified',
        summary: 'Claiming commercial use without proof',
      }),
    });
    assert.equal(badComm.status, 400);

    // Create, update, and delete a user-added entry
    const validSha = 'a'.repeat(64);
    const createRes = await fetch(`${baseUrl}/api/license-register/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Custom Apache Model',
        category: 'model-weights',
        studio: 'jinky',
        status: 'commercial-permitted',
        licenceName: 'Apache-2.0',
        spdxId: 'Apache-2.0',
        versionOrRevision: 'v1.0.0',
        sha256: validSha,
        sourceUrl: 'https://example.org/license',
        summary: 'Verified Apache-2.0 release.',
      }),
    });
    assert.equal(createRes.status, 201);
    const { entry } = (await createRes.json()) as { entry: LicenseRegisterEntry };
    assert.equal(entry.seedDefault, false);
    assert.equal(entry.sha256, validSha);

    const updateRes = await fetch(`${baseUrl}/api/license-register/entries/${encodeURIComponent(entry.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'restrictions-apply', summary: 'Updated after reading NOTICE file.' }),
    });
    assert.equal(updateRes.status, 200);
    const updated = (await updateRes.json()) as { entry: LicenseRegisterEntry };
    assert.equal(updated.entry.status, 'restrictions-apply');

    // Protect built-in baseline record from deletion
    const delBaseline = await fetch(`${baseUrl}/api/license-register/entries/baseline-coqui-xtts-v2`, {
      method: 'DELETE',
    });
    assert.equal(delBaseline.status, 409);

    // Delete user-added record
    const delUser = await fetch(`${baseUrl}/api/license-register/entries/${encodeURIComponent(entry.id)}`, {
      method: 'DELETE',
    });
    assert.equal(delUser.status, 200);
  });
});

test('Licensing Register enforces localhost-only access', async () => {
  await withServer(false, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/license-register`);
    assert.equal(res.status, 403);
  });
});

test('assessModelLicence uses fixed reference URL, matches register entries strictly, and rejects family inheritance', () => {
  assert.equal(
    PROJECT_LICENSE_REGISTER_URL,
    'https://github.com/Whippet-UK/PanelForge/blob/main/docs/reference/MODEL_AND_ENGINE_LICENSES.md',
  );

  // Unknown model falls back to fixed docs URL
  const unknown = assessModelLicence('totally-unknown-model.gguf');
  assert.equal(unknown.status, 'unverified');
  assert.equal(unknown.sourceUrl, PROJECT_LICENSE_REGISTER_URL);

  // Canonical normalization strips path slashes, extensions, and casing
  assert.equal(
    canonicalModelKey('models\\Qwen2.5-7B-Instruct-Q4_K_M.GGUF'),
    'models/qwen2.5-7b-instruct-q4_k_m',
  );

  const entries: LicenseRegisterEntry[] = [
    {
      id: 'baseline-sample',
      name: 'MyModel-v1.gguf',
      category: 'model-weights',
      studio: 'jinky',
      status: 'unverified',
      licenceName: 'Not verified',
      summary: 'Seeded unverified entry.',
      lastCheckedAt: '2026-12-01T00:00:00.000Z',
      seedDefault: true,
    },
    {
      id: 'user-override',
      name: 'mymodel-v1',
      category: 'model-weights',
      studio: 'jinky',
      status: 'commercial-permitted',
      licenceName: 'Apache-2.0',
      spdxId: 'Apache-2.0',
      versionOrRevision: 'rev-123',
      sha256: 'b'.repeat(64),
      sourceUrl: 'https://example.org/apache-2',
      summary: 'Verified exact release.',
      lastCheckedAt: '2026-12-19T00:00:00.000Z',
      seedDefault: false,
    },
    {
      id: 'unbacked-commercial',
      name: 'UnbackedModel.safetensors',
      category: 'model-weights',
      studio: 'image-studio',
      status: 'commercial-permitted',
      licenceName: 'Not verified',
      summary: 'Should downgrade defensively.',
      lastCheckedAt: '2026-12-19T00:00:00.000Z',
      seedDefault: false,
    },
    {
      id: 'restricted-model',
      name: 'RestrictedVoice.onnx',
      category: 'voice-pack',
      studio: 'jinky',
      status: 'non-commercial-only',
      licenceName: 'CC-BY-NC-4.0',
      sourceUrl: 'https://example.org/nc',
      summary: 'Non-commercial only.',
      lastCheckedAt: '2026-12-19T00:00:00.000Z',
      seedDefault: false,
    },
  ];

  // User entry overrides baseline entry for the same canonical key
  const matched = assessModelLicence('MyModel-v1.gguf', entries);
  assert.equal(matched.status, 'commercial-permitted');
  assert.equal(matched.licence, 'Apache-2.0');
  assert.equal(matched.source, 'register');
  assert.equal(matched.versionOrRevision, 'rev-123');
  assert.equal(matched.sha256, 'b'.repeat(64));

  // No family-level inheritance for slightly different filename
  const sibling = assessModelLicence('MyModel-v2.gguf', entries);
  assert.equal(sibling.status, 'unverified');
  assert.equal(sibling.source, 'fallback');

  // Unbacked commercial-permitted entry downgrades defensively to unverified
  const unbacked = assessModelLicence('UnbackedModel.safetensors', entries);
  assert.equal(unbacked.status, 'unverified');
  assert.equal(unbacked.source, 'register');

  // Non-commercial status propagates cleanly
  const nc = assessModelLicence('restrictedvoice.onnx', entries);
  assert.equal(nc.status, 'non-commercial-only');
  assert.equal(nc.licence, 'CC-BY-NC-4.0');

  // Windows-audited verified artefacts (exact filenames and repo-relative paths only)
  const inswapper = assessModelLicence('forge-webui\\models\\insightface\\inswapper_128.onnx');
  assert.equal(inswapper.status, 'non-commercial-only');
  assert.equal(inswapper.source, 'baseline');

  const realvis = assessModelLicence('RealVisXL_V4.0_Lightning.safetensors');
  assert.equal(realvis.status, 'restrictions-apply');
  assert.equal(realvis.licence, 'openrail++');

  const kokoro = assessModelLicence('models/voice/kokoro-v1.0.onnx');
  assert.equal(kokoro.status, 'commercial-permitted');
  assert.equal(kokoro.spdxId, 'Apache-2.0');

  const voices = assessModelLicence('voices-v1.0.bin');
  assert.equal(voices.status, 'commercial-permitted');
  assert.equal(voices.spdxId, 'Apache-2.0');

  const presentMon = assessModelLicence('tools/PresentMon/PresentMon-2.6.1-x64.exe');
  assert.equal(presentMon.status, 'commercial-permitted');
  assert.equal(presentMon.spdxId, 'MIT');
  assert.equal(presentMon.sha256, '809c339627136cb618b1c702a330045614d90bed42a9a4c74f0d817d8142845a');

  // Sibling/unverified models never inherit verified status
  assert.equal(assessModelLicence('RealVisXL_V5.0.safetensors').status, 'unverified');
  assert.equal(assessModelLicence('kokoro-v2.0.onnx').status, 'unverified');
  assert.equal(assessModelLicence('inswapper_128_fp16.onnx').status, 'unverified');
  assert.equal(assessModelLicence('forge-webui/models/VAE-approx/model.pt').status, 'unverified');
  assert.equal(assessModelLicence('forge-webui/models/VAE-approx/vaeapprox-sdxl.pt').status, 'unverified');
});
