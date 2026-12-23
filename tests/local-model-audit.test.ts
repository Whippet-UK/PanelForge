import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildLocalModelAudit,
  canonicalModelKey,
  classifyArtefactCategory,
} from '../scripts/audit-local-models.mjs';

test('buildLocalModelAudit hashes allowed model/binary files read-only and skips unrelated directories', async () => {
  const tmpRoot = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-model-audit-'));
  try {
    const modelsDir = path.join(tmpRoot, 'models', 'voice');
    const ignoredDir = path.join(tmpRoot, 'models', 'node_modules');
    await fs.promises.mkdir(modelsDir, { recursive: true });
    await fs.promises.mkdir(ignoredDir, { recursive: true });

    const payload = Buffer.from('synthetic-kokoro-bytes-for-hash-test');
    const expectedSha = crypto.createHash('sha256').update(payload).digest('hex');

    await fs.promises.writeFile(path.join(modelsDir, 'kokoro-v1.0.onnx'), payload);
    await fs.promises.writeFile(path.join(modelsDir, 'notes.txt'), 'ignore me');
    await fs.promises.writeFile(path.join(ignoredDir, 'ignored.gguf'), 'should not scan');

    const report = buildLocalModelAudit({ rootDir: tmpRoot });
    assert.equal(report.readOnly, true);
    assert.match(report.disclaimer, /not legal advice/i);
    assert.equal(report.totalFiles, 1);
    assert.equal(report.files[0].name, 'kokoro-v1.0.onnx');
    assert.equal(report.files[0].category, 'voice-pack');
    assert.equal(report.files[0].canonicalKey, canonicalModelKey('kokoro-v1.0.onnx'));
    assert.equal(report.files[0].sha256, expectedSha);
    assert.equal(report.files[0].status, 'unverified');
    assert.equal(report.skippedDirs.length, 2); // tools & forge-webui/models absent

    assert.equal(classifyArtefactCategory('PresentMon.exe'), 'engine');
    assert.equal(classifyArtefactCategory('my-style-lora.safetensors'), 'lora-adapter');
    assert.equal(classifyArtefactCategory('Qwen2.5-7B-Q4_K_M.gguf'), 'model-weights');

    const noHashReport = buildLocalModelAudit({ dirs: [modelsDir], skipHash: true });
    assert.equal(noHashReport.totalFiles, 1);
    assert.equal(noHashReport.files[0].sha256, null);
  } finally {
    await fs.promises.rm(tmpRoot, { recursive: true, force: true });
  }
});
