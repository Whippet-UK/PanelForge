import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildLicenseAudit } from '../scripts/audit-licenses.mjs';

test('buildLicenseAudit covers every direct package.json dependency and reports disclaimer', () => {
  const rootPkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  const expectedDirect =
    Object.keys(rootPkg.dependencies || {}).length + Object.keys(rootPkg.devDependencies || {}).length;

  const report = buildLicenseAudit(path.resolve('.'));
  assert.equal(report.projectLicense, 'MIT');
  assert.match(report.disclaimer, /not legal advice/i);
  assert.equal(report.directDependencies.length, expectedDirect);
  assert.ok(report.installedPackageCount >= expectedDirect);

  const directNames = new Set(report.directDependencies.map((d) => d.name));
  for (const name of [...Object.keys(rootPkg.dependencies || {}), ...Object.keys(rootPkg.devDependencies || {})]) {
    assert.ok(directNames.has(name), `missing direct dependency in audit: ${name}`);
  }
});

test('buildLicenseAudit flags copyleft / undeclared transitive packages accurately', () => {
  const report = buildLicenseAudit(path.resolve('.'));
  const flaggedByName = new Map(report.flaggedPackages.map((p) => [p.name, p]));

  assert.ok(flaggedByName.has('lightningcss'), 'expected MPL-2.0 lightningcss to be flagged');
  assert.equal(flaggedByName.get('lightningcss')?.license, 'MPL-2.0');

  assert.ok(flaggedByName.has('exif-parser'), 'expected undeclared package.json license on exif-parser to be flagged');
  assert.ok(flaggedByName.get('exif-parser')?.flags.includes('undeclared-license'));
  assert.equal(flaggedByName.get('exif-parser')?.licenseFile, 'LICENSE.md');

  const sharpLibvips = report.flaggedPackages.find((p) => p.name.startsWith('@img/sharp-libvips-'));
  if (sharpLibvips) {
    assert.match(sharpLibvips.license, /LGPL/i);
  }
});
