import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, '..');

const PERMISSIVE_SPDX = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
  'CC-BY-4.0',
  'CC-BY-3.0',
  'Zlib',
  'PSF-2.0',
  'MIT-0',
  'WTFPL',
  'Python-2.0',
  'Artistic-2.0',
]);

function normalizeRepository(repo) {
  if (!repo) return null;
  if (typeof repo === 'string') return repo.trim() || null;
  if (typeof repo === 'object' && typeof repo.url === 'string') return repo.url.trim() || null;
  return null;
}

function normalizeLicenseField(pkg) {
  if (typeof pkg.license === 'string' && pkg.license.trim()) {
    return pkg.license.trim();
  }
  if (Array.isArray(pkg.licenses) && pkg.licenses.length > 0) {
    return pkg.licenses
      .map((entry) => (typeof entry === 'string' ? entry : entry?.type || 'UNKNOWN'))
      .join(' OR ');
  }
  if (pkg.license && typeof pkg.license === 'object' && typeof pkg.license.type === 'string') {
    return pkg.license.type.trim();
  }
  return 'UNDECLARED';
}

function findLicenseFile(dirPath) {
  try {
    const entries = fs.readdirSync(dirPath);
    return entries.find((name) => /^licen[sc]e(\.|$)/i.test(name)) || null;
  } catch {
    return null;
  }
}

function readPackageRecord(dirPath, fallbackName) {
  const pkgPath = path.join(dirPath, 'package.json');
  if (!fs.existsSync(pkgPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const license = normalizeLicenseField(parsed);
  const licenseFile = findLicenseFile(dirPath);
  const version = typeof parsed.version === 'string' ? parsed.version : 'unknown';
  const name = typeof parsed.name === 'string' ? parsed.name : fallbackName;
  const repository = normalizeRepository(parsed.repository);
  const flags = [];
  if (license === 'UNDECLARED') flags.push('undeclared-license');
  else if (!PERMISSIVE_SPDX.has(license)) flags.push('review-required');
  if (!licenseFile) flags.push('missing-license-file');
  return { name, version, license, licenseFile, repository, flags };
}

function collectInstalledPackages(nodeModulesRoot, maxDepth = 4) {
  const found = [];
  function walk(dir, depth) {
    if (depth > maxDepth || !fs.existsSync(dir)) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === '.bin' || entry.name === '.cache') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.name.startsWith('@')) {
        walk(fullPath, depth + 1);
        continue;
      }
      const record = readPackageRecord(fullPath, entry.name);
      if (record) {
        found.push({
          ...record,
          location: path.relative(path.dirname(nodeModulesRoot), fullPath).replace(/\\/g, '/'),
        });
      }
      const nested = path.join(fullPath, 'node_modules');
      if (fs.existsSync(nested)) walk(nested, depth + 1);
    }
  }
  walk(nodeModulesRoot, 0);
  found.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return found;
}

export function buildLicenseAudit(rootDir = DEFAULT_ROOT) {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const nodeModulesDir = path.join(rootDir, 'node_modules');

  const direct = [];
  for (const [scope, map] of [
    ['production', rootPkg.dependencies || {}],
    ['development', rootPkg.devDependencies || {}],
  ]) {
    for (const [name, declaredRange] of Object.entries(map).sort(([a], [b]) => a.localeCompare(b))) {
      const pkgDir = path.join(nodeModulesDir, name);
      const record = readPackageRecord(pkgDir, name);
      direct.push({
        scope,
        name,
        declaredRange,
        installedVersion: record?.version ?? null,
        license: record?.license ?? 'NOT_INSTALLED',
        licenseFile: record?.licenseFile ?? null,
        repository: record?.repository ?? null,
        flags: record ? record.flags : ['not-installed'],
      });
    }
  }

  const installed = collectInstalledPackages(nodeModulesDir);
  const licenseCounts = {};
  const flaggedPackages = [];
  for (const item of installed) {
    licenseCounts[item.license] = (licenseCounts[item.license] || 0) + 1;
    if (item.flags.includes('undeclared-license') || item.flags.includes('review-required')) {
      flaggedPackages.push(item);
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    disclaimer:
      'Automated npm metadata inventory only — not legal advice. Verify full license texts, transitive native libraries, Python wheels, model weights, voice packs, fonts, and generated-output terms separately.',
    projectLicense: rootPkg.license || 'UNDECLARED',
    directDependencies: direct,
    installedPackageCount: installed.length,
    licenseCounts,
    flaggedPackages,
  };
}

function printHumanSummary(report) {
  console.log(`PanelForge npm License Audit (${report.generatedAt})`);
  console.log(`Project license: ${report.projectLicense}`);
  console.log(`Direct dependencies: ${report.directDependencies.length}`);
  console.log(`Installed packages scanned: ${report.installedPackageCount}`);
  console.log('\nDirect dependencies:');
  for (const dep of report.directDependencies) {
    const flagText = dep.flags.length ? ` [${dep.flags.join(', ')}]` : '';
    console.log(
      `  - [${dep.scope}] ${dep.name}@${dep.installedVersion ?? 'missing'} (${dep.license}, file: ${dep.licenseFile ?? 'none'})${flagText}`,
    );
  }
  console.log('\nLicense distribution (all installed packages):');
  for (const [lic, count] of Object.entries(report.licenseCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${lic}: ${count}`);
  }
  console.log(`\nFlagged for manual review (${report.flaggedPackages.length}):`);
  for (const pkg of report.flaggedPackages) {
    console.log(`  - ${pkg.name}@${pkg.version}: ${pkg.license} (file: ${pkg.licenseFile ?? 'none'}) [${pkg.flags.join(', ')}]`);
  }
  console.log(`\nDisclaimer: ${report.disclaimer}`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const args = new Set(process.argv.slice(2));
  const report = buildLicenseAudit(DEFAULT_ROOT);
  if (args.has('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanSummary(report);
  }
  if (args.has('--fail-on-undeclared')) {
    const hasUndeclared = report.flaggedPackages.some((pkg) => pkg.flags.includes('undeclared-license'));
    if (hasUndeclared) process.exit(1);
  }
}
