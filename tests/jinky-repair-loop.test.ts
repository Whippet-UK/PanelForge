import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  clampRepairRetries,
  isSafeRepairPath,
  parseTypeScriptDiagnostics,
  sha256Text,
} from '../server/services/jinky-repair-loop.ts';

test('isSafeRepairPath allows repo source files and rejects traversal, secrets, and storage paths', () => {
  const root = path.resolve('/tmp/fake-repo');
  assert.equal(isSafeRepairPath('src/App.tsx', root), 'src/App.tsx');
  assert.equal(isSafeRepairPath('server/services/helper.ts', root), 'server/services/helper.ts');
  assert.equal(isSafeRepairPath('../outside.ts', root), null);
  assert.equal(isSafeRepairPath('/etc/passwd', root), null);
  assert.equal(isSafeRepairPath('.env', root), null);
  assert.equal(isSafeRepairPath('.env.local', root), null);
  assert.equal(isSafeRepairPath('server/storage/state.json', root), null);
  assert.equal(isSafeRepairPath('node_modules/pkg/index.js', root), null);
  assert.equal(isSafeRepairPath('scripts/evil.sh', root), null);
});

test('parseTypeScriptDiagnostics extracts structured errors bounded safely', () => {
  const sample = [
    "src/App.tsx(12,5): error TS2322: Type 'string' is not assignable to type 'number'.",
    'noise line ignored',
    "server/services/foo.ts(44,10): error TS2304: Cannot find name 'bar'.",
  ].join('\n');
  const parsed = parseTypeScriptDiagnostics(sample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].file, 'src/App.tsx');
  assert.equal(parsed[0].line, 12);
  assert.equal(parsed[0].column, 5);
  assert.equal(parsed[0].code, 'TS2322');
  assert.equal(parsed[1].code, 'TS2304');
});

test('clampRepairRetries and sha256Text enforce bounds deterministically', () => {
  assert.equal(clampRepairRetries(0), 1);
  assert.equal(clampRepairRetries(2), 2);
  assert.equal(clampRepairRetries(99), 3);
  assert.equal(clampRepairRetries(undefined), 2);
  assert.equal(sha256Text('hello').length, 64);
});
