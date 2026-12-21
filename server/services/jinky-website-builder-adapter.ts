import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import { buildStoredZipBuffer, type StoredZipFileEntry } from './jinky-stored-zip.ts';
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';
import { acceptsWebsiteAsset, WEBSITE_ASSET_ROLES, type WebsiteAssetRole } from './jinky-website-assets.ts';
import {
  buildWebsite,
  sanitizeWebsiteDraft,
  WEBSITE_LAYOUTS,
  WEBSITE_THEMES,
  type WebsiteDraft,
  type WebsiteLayout,
  type WebsiteTheme,
} from './jinky-website-builder.ts';

const INPUT_KEYS = new Set([
  'title',
  'tagline',
  'sections',
  'pages',
  'theme',
  'layout',
  'ctaLabel',
  'ctaHref',
  'heroAlt',
  'footerNote',
  'heroRole',
]);
const MAX_ASSET_BYTES = 24 * 1024 * 1024;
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

export interface JinkyWebsiteBuilderInputs {
  draft: WebsiteDraft;
  heroRole?: WebsiteAssetRole;
}

export function validateJinkyWebsiteBuilderInputs(value: unknown): JinkyWebsiteBuilderInputs {
  if (!isPlainRecord(value) || Object.keys(value).some(key => !INPUT_KEYS.has(key))) {
    throw new Error(
      'Website builder accepts only title, tagline, sections, pages, theme, layout, ctaLabel, ctaHref, heroAlt, footerNote and heroRole.',
    );
  }
  const title = typeof value.title === 'string' ? value.title.trim() : '';
  if (!title || title.length > 160) {
    throw new Error('Website builder requires a title of 1–160 characters.');
  }
  const tagline = typeof value.tagline === 'string' ? value.tagline.trim() : '';
  if (tagline.length > 400) {
    throw new Error('Website tagline must be at most 400 characters.');
  }
  const theme = value.theme === undefined ? 'slate' : value.theme;
  if (typeof theme !== 'string' || !(WEBSITE_THEMES as readonly string[]).includes(theme)) {
    throw new Error(`Website theme must be one of: ${WEBSITE_THEMES.join(', ')}.`);
  }
  const layout = value.layout === undefined ? 'editorial' : value.layout;
  if (typeof layout !== 'string' || !(WEBSITE_LAYOUTS as readonly string[]).includes(layout)) {
    throw new Error(`Website layout must be one of: ${WEBSITE_LAYOUTS.join(', ')}.`);
  }
  const heroRole = value.heroRole;
  if (heroRole !== undefined && (typeof heroRole !== 'string' || !(WEBSITE_ASSET_ROLES as readonly string[]).includes(heroRole))) {
    throw new Error(`Website heroRole must be one of: ${WEBSITE_ASSET_ROLES.join(', ')}.`);
  }

  let sectionsInput: unknown = value.sections;
  if (sectionsInput === undefined) {
    sectionsInput = [{ heading: 'Overview', body: tagline || `Starter static website for ${title}.` }];
  }
  if (!Array.isArray(sectionsInput) || sectionsInput.length < 1 || sectionsInput.length > 12) {
    throw new Error('Website builder requires 1–12 sections.');
  }

  const draft = sanitizeWebsiteDraft({
    title,
    tagline,
    sections: sectionsInput,
    pages: value.pages,
    theme: theme as WebsiteTheme,
    layout: layout as WebsiteLayout,
    ctaLabel: value.ctaLabel,
    ctaHref: value.ctaHref,
    heroAlt: value.heroAlt,
    footerNote: value.footerNote,
  });

  if (!draft || !draft.sections.length) {
    throw new Error('Website builder requires at least one valid section.');
  }

  return {
    draft,
    ...(heroRole ? { heroRole: heroRole as WebsiteAssetRole } : {}),
  };
}

function safeSlug(title: string): string {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return slug || 'jinky-website';
}

export function createJinkyWebsiteBuilderExecutor(
  registerAssetFile: typeof registerCreativeAssetFile = registerCreativeAssetFile,
  resolveAsset: typeof resolveCreativeAssetFile = resolveCreativeAssetFile,
): JinkyTaskNodeExecutor {
  return async (node, context) => {
    const inputs = validateJinkyWebsiteBuilderInputs(node.inputs);
    if (context.signal?.aborted) throw new Error('Website build was cancelled before dispatch.');
    context.onProgress(`Building static website starter "${inputs.draft.title}" (${inputs.draft.theme || 'slate'} / ${inputs.draft.layout || 'editorial'}).`);

    const rawPlan: Partial<Record<WebsiteAssetRole, { assetId: string; version: number }>> = {};
    const extensions: Partial<Record<WebsiteAssetRole, string>> = {};
    const mediaEntries: StoredZipFileEntry[] = [];
    let mediaBytes = 0;

    // Wire optional exact-version input assets safely into matching website media slots.
    const usedRoles = new Set<WebsiteAssetRole>();
    for (const ref of node.inputAssets) {
      if (context.signal?.aborted) throw new Error('Website build was cancelled while verifying input assets.');
      if (!UUID.test(ref.assetId)) continue;
      const resolved = await resolveAsset(ref.assetId, ref.version);
      if (resolved.record.sizeBytes > MAX_ASSET_BYTES || mediaBytes + resolved.record.sizeBytes > MAX_TOTAL_ZIP_BYTES) {
        throw new Error(`Pinned asset ${ref.assetId} v${ref.version} exceeds the website bundle size limit.`);
      }
      const preferredRole = inputs.heroRole && !usedRoles.has(inputs.heroRole) && acceptsWebsiteAsset(inputs.heroRole, resolved.record.mediaFamily)
        ? inputs.heroRole
        : WEBSITE_ASSET_ROLES.find(role => !usedRoles.has(role) && acceptsWebsiteAsset(role, resolved.record.mediaFamily));
      if (!preferredRole) continue;
      usedRoles.add(preferredRole);
      const ext = resolved.record.extension.replace(/^\./, '').toLowerCase();
      if (!/^[a-z0-9]{2,5}$/i.test(ext)) continue;
      rawPlan[preferredRole] = { assetId: resolved.record.assetId, version: resolved.record.version };
      extensions[preferredRole] = ext;
      const data = await fs.readFile(resolved.filePath);
      mediaBytes += data.length;
      mediaEntries.push({ name: `assets/${preferredRole}.${ext}`, data });
    }

    const built = buildWebsite(inputs.draft, rawPlan, extensions);
    const textEntries: StoredZipFileEntry[] = Object.entries(built.files).map(([name, content]) => ({
      name,
      data: Buffer.from(content, 'utf8'),
    }));
    const zipEntries = [...textEntries, ...mediaEntries];
    const zipBuffer = buildStoredZipBuffer(zipEntries);
    if (zipBuffer.length > MAX_TOTAL_ZIP_BYTES) {
      throw new Error('Generated website bundle exceeds the 48 MB shared-asset limit.');
    }

    const slug = safeSlug(inputs.draft.title);
    const sourceRefs = Object.values(rawPlan).filter((ref): ref is { assetId: string; version: number } => Boolean(ref));
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-web-'));
    const zipPath = path.join(tempDir, `${slug}.zip`);
    let asset;
    try {
      await fs.writeFile(zipPath, zipBuffer);
      asset = await registerAssetFile(zipPath, tempDir, {
        name: `Website: ${inputs.draft.title}`,
        originalFileName: `${slug}.zip`,
        mediaFamily: 'other',
        source: { studio: 'website-builder', jobId: node.id, operation: 'web-app' },
        origin: 'generated',
        ...(sourceRefs[0] ? { parent: sourceRefs[0] } : {}),
        technical: {
          fileCount: zipEntries.length,
          bundledMediaCount: mediaEntries.length,
          theme: inputs.draft.theme || 'slate',
          layout: inputs.draft.layout || 'editorial',
        },
        licensing: {
          status: 'unverified',
          warning: 'Review embedded media assets, copy and external links before publishing.',
        },
      });
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }

    context.onProgress(`Packaged ${zipEntries.length} website file(s) into a versioned ZIP asset.`);
    return {
      title: inputs.draft.title,
      theme: inputs.draft.theme || 'slate',
      layout: inputs.draft.layout || 'editorial',
      fileCount: zipEntries.length,
      files: zipEntries.map(entry => entry.name),
      bundledMediaCount: mediaEntries.length,
      assets: [asset],
      assetReferences: [{ assetId: asset.assetId, version: asset.version }],
      message: `Built static website starter "${inputs.draft.title}" (${zipEntries.length} file(s), ${mediaEntries.length} pinned media asset(s)) and registered it as a versioned ZIP asset. Review content and rights before publishing.`,
    };
  };
}

export function registerJinkyWebsiteBuilderExecutor(): () => void {
  return registerJinkyTaskExecutor('website-builder', 'web-app', createJinkyWebsiteBuilderExecutor());
}
