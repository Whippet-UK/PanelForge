import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { registerLicenseRegisterServices } from '../server/services/license-register-services.ts';
import type { LicenseRegisterEntry, LicenseRegisterResponse } from '../src/types/licenseRegister.ts';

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
