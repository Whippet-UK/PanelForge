import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import {
  buildGameStarter,
  GAME_STARTER_DIFFICULTIES,
  GAME_STARTER_PALETTES,
  GAME_STARTER_TEMPLATES,
  sanitizeGameStarterConfig,
  type GameAssetRole,
  type GameStarterConfig,
} from './jinky-game-starter.ts';
import { buildStoredZipBuffer, type StoredZipFileEntry } from './jinky-stored-zip.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const INPUT_KEYS = new Set(['template', 'title', 'palette', 'difficulty', 'speedScale', 'objectiveCount']);
const MAX_ASSET_BYTES = 18 * 1024 * 1024;
const MAX_TOTAL_ZIP_BYTES = 48 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null),
  );
}

export function validateJinkyGameBuilderInputs(value: unknown): GameStarterConfig {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error('Game builder accepts only template, title, palette, difficulty, speedScale and objectiveCount.');
  }
  if (value.template !== undefined && (typeof value.template !== 'string' || !(GAME_STARTER_TEMPLATES as readonly string[]).includes(value.template))) {
    throw new Error(`Game template must be one of: ${GAME_STARTER_TEMPLATES.join(', ')}.`);
  }
  if (value.palette !== undefined && (typeof value.palette !== 'string' || !(GAME_STARTER_PALETTES as readonly string[]).includes(value.palette))) {
    throw new Error(`Game palette must be one of: ${GAME_STARTER_PALETTES.join(', ')}.`);
  }
  if (value.difficulty !== undefined && (typeof value.difficulty !== 'string' || !(GAME_STARTER_DIFFICULTIES as readonly string[]).includes(value.difficulty))) {
    throw new Error(`Game difficulty must be one of: ${GAME_STARTER_DIFFICULTIES.join(', ')}.`);
  }
  if (value.title !== undefined && (typeof value.title !== 'string' || !value.title.trim() || value.title.trim().length > 100)) {
    throw new Error('Game title must contain 1–100 characters.');
  }
  if (value.speedScale !== undefined && (typeof value.speedScale !== 'number' || !Number.isFinite(value.speedScale) || value.speedScale < 0.5 || value.speedScale > 2.0)) {
    throw new Error('Game speedScale must be between 0.5 and 2.0.');
  }
  if (value.objectiveCount !== undefined && (typeof value.objectiveCount !== 'number' || !Number.isInteger(value.objectiveCount) || value.objectiveCount < 1 || value.objectiveCount > 50)) {
    throw new Error('Game objectiveCount must be an integer between 1 and 50.');
  }
  return sanitizeGameStarterConfig({
    template: value.template as GameStarterConfig['template'] | undefined,
    title: value.title as string | undefined,
    palette: value.palette as GameStarterConfig['palette'] | undefined,
    difficulty: value.difficulty as GameStarterConfig['difficulty'] | undefined,
    speedScale: value.speedScale as number | undefined,
    objectiveCount: value.objectiveCount as number | undefined,
  });
}

function safeSlug(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return slug || 'jinky-game';
}

export function createJinkyGameBuilderExecutor(
  registerAssetFile: typeof registerCreativeAssetFile = registerCreativeAssetFile,
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const config = validateJinkyGameBuilderInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Game build was cancelled before dispatch.');
    context.onProgress(`Building offline HTML5 ${config.template} starter "${config.title}" (${config.palette}, ${config.difficulty}).`);

    const assetFiles: Partial<Record<GameAssetRole, string>> = {};
    const mediaEntries: StoredZipFileEntry[] = [];
    const sourceRefs: Array<{ assetId: string; version: number }> = [];
    const usedRoles = new Set<GameAssetRole>();
    let mediaBytes = 0;

    for (const ref of node.inputAssets) {
      if (context.signal?.aborted) throw new Error('Game build was cancelled while verifying input assets.');
      if (!UUID.test(ref.assetId)) continue;
      const resolved = await resolveAsset(ref.assetId, ref.version);
      if (resolved.record.sizeBytes > MAX_ASSET_BYTES || mediaBytes + resolved.record.sizeBytes > MAX_TOTAL_ZIP_BYTES) {
        throw new Error(`Pinned asset ${ref.assetId} v${ref.version} exceeds the game bundle size limit.`);
      }
      let role: GameAssetRole | undefined;
      if (resolved.record.mediaFamily === 'audio' || resolved.record.mediaFamily === 'music') {
        if (!usedRoles.has('audio')) role = 'audio';
      } else if (resolved.record.mediaFamily === 'image') {
        role = (['player', 'collectible', 'background'] as const).find(candidate => !usedRoles.has(candidate));
      }
      if (!role) continue;
      const ext = resolved.record.extension.replace(/^\./, '').toLowerCase();
      if (!/^[a-z0-9]{2,5}$/i.test(ext)) continue;
      usedRoles.add(role);
      const zipName = `assets/${role}.${ext}`;
      assetFiles[role] = zipName;
      const data = await fs.readFile(resolved.filePath);
      mediaBytes += data.length;
      mediaEntries.push({ name: zipName, data });
      sourceRefs.push({ assetId: resolved.record.assetId, version: resolved.record.version });
    }

    const builtFiles = buildGameStarter(config, { assetFiles });
    const textEntries: StoredZipFileEntry[] = Object.entries(builtFiles).map(([name, content]) => ({
      name,
      data: Buffer.from(content, 'utf8'),
    }));
    const zipEntries = [...textEntries, ...mediaEntries];
    const zipBuffer = buildStoredZipBuffer(zipEntries);
    if (zipBuffer.length > MAX_TOTAL_ZIP_BYTES) {
      throw new Error('Generated game bundle exceeds the 48 MB shared-asset limit.');
    }

    const slug = safeSlug(config.title);
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-game-'));
    const zipPath = path.join(tempDir, `${slug}.zip`);
    let asset;
    try {
      await fs.writeFile(zipPath, zipBuffer);
      asset = await registerAssetFile(zipPath, tempDir, {
        name: `Game (${config.template}): ${config.title}`,
        originalFileName: `${slug}.zip`,
        mediaFamily: 'other',
        source: { studio: 'game-builder', jobId: node.id, operation: 'game' },
        origin: 'generated',
        ...(sourceRefs[0] ? { parent: sourceRefs[0] } : {}),
        technical: {
          template: config.template,
          palette: config.palette,
          difficulty: config.difficulty,
          speedScale: config.speedScale,
          objectiveCount: config.objectiveCount,
          fileCount: zipEntries.length,
          bundledMediaCount: mediaEntries.length,
        },
        licensing: {
          status: 'unverified',
          warning: sourceRefs.length
            ? 'Review embedded third-party/generated media asset rights before distributing this game bundle.'
            : 'Deterministic offline HTML5 game starter. Review before external distribution.',
        },
      });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }

    context.onProgress(`Packaged ${zipEntries.length} offline game file(s) into a versioned ZIP asset.`);
    return {
      template: config.template,
      title: config.title,
      palette: config.palette,
      difficulty: config.difficulty,
      fileCount: zipEntries.length,
      files: zipEntries.map(entry => entry.name),
      bundledMediaCount: mediaEntries.length,
      assets: [asset],
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: `Built offline HTML5 ${config.template} game "${config.title}" (${zipEntries.length} file(s), ${mediaEntries.length} pinned media asset(s)) and registered it as a versioned ZIP asset.`,
    };
  };
}

export function registerJinkyGameBuilderExecutor(): () => void {
  return registerJinkyTaskExecutor('game-builder', 'game', createJinkyGameBuilderExecutor());
}
