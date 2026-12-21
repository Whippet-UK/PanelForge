import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_SCAN_SUBDIRS = [
  'models',
  'tools',
  path.join('forge-webui', 'models'),
];

export const MODEL_AND_BINARY_EXTENSIONS = new Set([
  '.gguf',
  '.safetensors',
  '.ckpt',
  '.onnx',
  '.bin',
  '.pt',
  '.pth',
  '.exe',
  '.dll',
]);

export function canonicalModelKey(value) {
  return String(value)
    .trim()
    .replace(/\\/g, '/')
    .replace(/\.(safetensors|ckpt|gguf|pt|pth|bin|onnx)$/i, '')
    .toLowerCase();
}

export function classifyArtefactCategory(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  const lower = fileName.toLowerCase();
  if (ext === '.exe' || ext === '.dll') return 'engine';
  if (lower.includes('voice') || lower.includes('kokoro') || ext === '.onnx') return 'voice-pack';
  if (lower.includes('lora') || lower.includes('controlnet')) return 'lora-adapter';
  return 'model-weights';
}

function sha256FileSync(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead = 0;
    do {
      bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead));
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function walkFiles(dirPath, maxDepth, skipHash, baseLabel, results, skippedDirs) {
  if (!fs.existsSync(dirPath)) {
    skippedDirs.push({ path: dirPath, reason: 'not-found' });
    return;
  }
  let stat;
  try {
    stat = fs.lstatSync(dirPath);
  } catch (err) {
    skippedDirs.push({ path: dirPath, reason: err instanceof Error ? err.message : 'stat-failed' });
    return;
  }
  if (!stat.isDirectory()) {
    skippedDirs.push({ path: dirPath, reason: 'not-a-directory' });
    return;
  }

  function recurse(current, depth) {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'venv') continue;
        recurse(fullPath, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (!MODEL_AND_BINARY_EXTENSIONS.has(ext)) continue;
      const fileStat = fs.statSync(fullPath);
      const relativePath = path.relative(baseLabel, fullPath).replace(/\\/g, '/');
      results.push({
        name: entry.name,
        relativePath,
        canonicalKey: canonicalModelKey(entry.name),
        category: classifyArtefactCategory(entry.name),
        sizeBytes: fileStat.size,
        modifiedAt: fileStat.mtime.toISOString(),
        sha256: skipHash ? null : sha256FileSync(fullPath),
        status: 'unverified',
        note: 'Verify upstream model card, release revision, and licence terms before changing status in System Hub -> Licensing Register.',
      });
    }
  }

  recurse(dirPath, 0);
}

export function buildLocalModelAudit(options = {}) {
  const rootDir = options.rootDir ? path.resolve(options.rootDir) : DEFAULT_ROOT;
  const maxDepth = Number.isInteger(options.maxDepth) ? Math.max(0, Math.min(8, options.maxDepth)) : 4;
  const skipHash = Boolean(options.skipHash);
  const dirs =
    Array.isArray(options.dirs) && options.dirs.length > 0
      ? options.dirs.map((d) => path.resolve(d))
      : DEFAULT_SCAN_SUBDIRS.map((sub) => path.join(rootDir, sub));

  const files = [];
  const skippedDirs = [];
  for (const dir of dirs) {
    const baseLabel = dir.startsWith(rootDir) ? rootDir : path.dirname(dir);
    walkFiles(dir, maxDepth, skipHash, baseLabel, files, skippedDirs);
  }
  files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

  return {
    generatedAt: new Date().toISOString(),
    readOnly: true,
    disclaimer:
      'Read-only local file and SHA-256 inventory only — not legal advice. Does not modify files, download models, or establish commercial clearance. Never scan or alter external folders unless explicitly passed with --dir.',
    scannedDirs: dirs,
    skippedDirs,
    totalFiles: files.length,
    totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
    files,
  };
}

function parseCliArgs(argv) {
  const dirs = [];
  let json = false;
  let skipHash = false;
  let maxDepth = 4;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') json = true;
    else if (arg === '--no-hash') skipHash = true;
    else if (arg === '--dir' && argv[i + 1]) {
      dirs.push(argv[i + 1]);
      i += 1;
    } else if (arg === '--max-depth' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed)) maxDepth = parsed;
      i += 1;
    }
  }
  return { dirs, json, skipHash, maxDepth };
}

function printHumanSummary(report) {
  console.log(`PanelForge Read-Only Local Model & Binary Audit (${report.generatedAt})`);
  console.log(`Files found: ${report.totalFiles} (${(report.totalBytes / 1048576).toFixed(2)} MiB)`);
  console.log('Scanned directories:');
  for (const dir of report.scannedDirs) {
    const skipped = report.skippedDirs.find((s) => s.path === dir);
    console.log(`  - ${dir}${skipped ? ` [skipped: ${skipped.reason}]` : ''}`);
  }
  if (report.files.length > 0) {
    console.log('\nDiscovered artefacts (all remain unverified until checked upstream):');
    for (const file of report.files) {
      const hashPreview = file.sha256 ? file.sha256.slice(0, 16) + '...' : 'skipped';
      console.log(
        `  - [${file.category}] ${file.relativePath} (${(file.sizeBytes / 1048576).toFixed(2)} MiB, sha256: ${hashPreview}, key: ${file.canonicalKey})`,
      );
    }
  } else {
    console.log('\nNo model weights, voice packs, or tool binaries found in the scanned directories.');
  }
  console.log(`\nDisclaimer: ${report.disclaimer}`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const opts = parseCliArgs(process.argv.slice(2));
  const report = buildLocalModelAudit({
    rootDir: DEFAULT_ROOT,
    dirs: opts.dirs.length > 0 ? opts.dirs : undefined,
    maxDepth: opts.maxDepth,
    skipHash: opts.skipHash,
  });
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHumanSummary(report);
  }
}
