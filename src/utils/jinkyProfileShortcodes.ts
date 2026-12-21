/**
 * Jinky Profile Shortcodes (Phase 23).
 *
 * Pure local-only reusable text snippets triggered with `::slug`.
 * Design guarantees:
 * - Single-pass text expansion only (non-recursive — cannot loop).
 * - Never modifies system instructions, safety rules, tool permissions, or approvals.
 * - Never expands inside fenced code blocks (```) or inline code spans (`).
 * - Scoped explicitly to either `global` or a single `projectId`.
 */

export const PROFILE_SHORTCODES_STORAGE_KEY = 'panelforge.jinky.profileShortcodes.v1';
export const PROFILE_SHORTCODES_SCHEMA_VERSION = 1;
export const MAX_PROFILE_SHORTCODES = 100;
export const MAX_SHORTCODE_SLUG_LENGTH = 32;
export const MAX_SHORTCODE_LABEL_LENGTH = 60;
export const MAX_SHORTCODE_DESCRIPTION_LENGTH = 240;
export const MAX_SHORTCODE_BODY_LENGTH = 4000;
export const MAX_EXPANDED_PROMPT_LENGTH = 32000;

export type ProfileShortcodeScope = 'global' | 'project';
export type ShortcodeImportConflictMode = 'skip' | 'overwrite' | 'rename';

export interface ProfileShortcode {
  id: string;
  slug: string;
  label: string;
  description: string;
  body: string;
  scope: ProfileShortcodeScope;
  projectId: string | null;
  enabled: boolean;
  updatedAt: string;
}

export interface ProfileShortcodeExportBundle {
  schemaVersion: 1;
  exportedAt: string;
  shortcodes: ProfileShortcode[];
}

export interface ShortcodeExpansionMatch {
  token: string;
  slug: string;
  scope: ProfileShortcodeScope;
  label: string;
  bodyLength: number;
  shadowedGlobal: boolean;
}

export interface ShortcodeExpansionResult {
  text: string;
  matches: ShortcodeExpansionMatch[];
  truncated: boolean;
  unknownSlugs: string[];
}

export interface ShortcodeImportResult {
  shortcodes: ProfileShortcode[];
  added: number;
  overwritten: number;
  renamed: number;
  skipped: number;
  errors: string[];
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,31}$/;
const TOKEN_REGEX = /(^|[\s([{"'])::([a-zA-Z0-9][a-zA-Z0-9_-]{0,31})(?=$|[\s.,;:!?)\]}"'])/g;

export const STARTER_PROFILE_SHORTCODES: ReadonlyArray<Omit<ProfileShortcode, 'id' | 'updatedAt' | 'projectId'>> = [
  {
    slug: 'concise',
    label: 'Concise reply',
    description: 'Keep the answer short, direct, and free of filler.',
    body: 'Keep your response concise, direct, and structured in short bullet points. Skip filler and restating my question.',
    scope: 'global',
    enabled: true,
  },
  {
    slug: 'uk-english',
    label: 'UK English spelling',
    description: 'Use British English spelling and phrasing.',
    body: 'Use UK English spelling and phrasing throughout (for example: colour, behaviour, optimise, licence).',
    scope: 'global',
    enabled: true,
  },
  {
    slug: 'review-ts',
    label: 'TypeScript review',
    description: 'Focus a code review on bugs, types, and edge cases.',
    body: 'Review this TypeScript code for real bugs, type-safety gaps, unhandled edge cases, and security issues. List findings by severity with concise fixes.',
    scope: 'global',
    enabled: true,
  },
  {
    slug: 'explain-simple',
    label: 'Plain-English explanation',
    description: 'Explain technical topics clearly for a non-specialist.',
    body: 'Explain this in plain English with minimal jargon. Define any unavoidable technical term in one short sentence and give one concrete example.',
    scope: 'global',
    enabled: true,
  },
];

function makeId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Normalize a raw shortcode trigger into a safe lowercase slug, or null if invalid. */
export function normalizeShortcodeSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/^:+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, MAX_SHORTCODE_SLUG_LENGTH);
  if (!cleaned || !SLUG_REGEX.test(cleaned)) return null;
  return cleaned;
}

export function sanitizeProfileShortcode(raw: unknown): ProfileShortcode | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const slug = normalizeShortcodeSlug(input.slug);
  if (!slug) return null;
  if (typeof input.body !== 'string') return null;
  const body = input.body.trim().slice(0, MAX_SHORTCODE_BODY_LENGTH);
  if (!body) return null;
  const scope: ProfileShortcodeScope = input.scope === 'project' ? 'project' : 'global';
  const rawProjectId = typeof input.projectId === 'string' && input.projectId.trim() ? input.projectId.trim().slice(0, 120) : null;
  if (scope === 'project' && !rawProjectId) return null;
  const label = (typeof input.label === 'string' && input.label.trim() ? input.label.trim() : slug).slice(0, MAX_SHORTCODE_LABEL_LENGTH);
  const description = (typeof input.description === 'string' ? input.description.trim() : '').slice(0, MAX_SHORTCODE_DESCRIPTION_LENGTH);
  const id = typeof input.id === 'string' && input.id.trim() ? input.id.trim().slice(0, 120) : makeId();
  const updatedAt =
    typeof input.updatedAt === 'string' && !Number.isNaN(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();
  return {
    id,
    slug,
    label,
    description,
    body,
    scope,
    projectId: scope === 'project' ? rawProjectId : null,
    enabled: input.enabled !== false,
    updatedAt,
  };
}

function scopeKey(scope: ProfileShortcodeScope, projectId: string | null, slug: string): string {
  return `${scope}:${scope === 'project' ? projectId ?? '' : '*'}:${slug}`;
}

/**
 * Resolve active shortcodes visible to the given project context.
 * Project-scoped shortcodes override global shortcodes with the same slug;
 * conflicts are explicitly flagged via `shadowedGlobal`.
 */
export function resolveActiveShortcodeMap(
  shortcodes: ReadonlyArray<ProfileShortcode>,
  activeProjectId: string | null,
): Map<string, { record: ProfileShortcode; shadowedGlobal: boolean }> {
  const globals = new Map<string, ProfileShortcode>();
  const resolved = new Map<string, { record: ProfileShortcode; shadowedGlobal: boolean }>();
  for (const sc of shortcodes) {
    if (!sc.enabled) continue;
    if (sc.scope === 'global') {
      globals.set(sc.slug, sc);
      resolved.set(sc.slug, { record: sc, shadowedGlobal: false });
    }
  }
  if (activeProjectId) {
    for (const sc of shortcodes) {
      if (!sc.enabled || sc.scope !== 'project' || sc.projectId !== activeProjectId) continue;
      resolved.set(sc.slug, {
        record: sc,
        shadowedGlobal: globals.has(sc.slug),
      });
    }
  }
  return resolved;
}

/** Returns slugs where a project shortcode shadows a global shortcode of the same name. */
export function findShortcodeConflicts(
  shortcodes: ReadonlyArray<ProfileShortcode>,
  activeProjectId: string | null,
): string[] {
  if (!activeProjectId) return [];
  const globalSlugs = new Set(
    shortcodes.filter((sc) => sc.scope === 'global' && sc.enabled).map((sc) => sc.slug),
  );
  const conflicts = new Set<string>();
  for (const sc of shortcodes) {
    if (sc.scope === 'project' && sc.projectId === activeProjectId && sc.enabled && globalSlugs.has(sc.slug)) {
      conflicts.add(sc.slug);
    }
  }
  return [...conflicts].sort();
}

/**
 * Split text into code and prose segments so `::slug` tokens inside fenced (```)
 * or inline (`) code spans are never rewritten.
 */
function splitCodeSegments(text: string): Array<{ isCode: boolean; value: string }> {
  const segments: Array<{ isCode: boolean; value: string }> = [];
  let cursor = 0;
  let inFence = false;
  let inInline = false;

  while (cursor < text.length) {
    if (!inInline && text.startsWith('```', cursor)) {
      const next = text.indexOf('```', cursor + 3);
      if (!inFence && next !== -1) {
        segments.push({ isCode: true, value: text.slice(cursor, next + 3) });
        cursor = next + 3;
        continue;
      }
      inFence = !inFence;
      segments.push({ isCode: true, value: '```' });
      cursor += 3;
      continue;
    }
    if (!inFence && text[cursor] === '`') {
      const next = text.indexOf('`', cursor + 1);
      if (!inInline && next !== -1 && text.slice(cursor + 1, next).indexOf('\n') === -1) {
        segments.push({ isCode: true, value: text.slice(cursor, next + 1) });
        cursor = next + 1;
        continue;
      }
      inInline = !inInline;
      segments.push({ isCode: true, value: '`' });
      cursor += 1;
      continue;
    }
    const start = cursor;
    while (cursor < text.length && text[cursor] !== '`') cursor += 1;
    segments.push({ isCode: inFence || inInline, value: text.slice(start, cursor) });
  }
  return segments;
}

/**
 * Expand `::slug` tokens in a user prompt in a single non-recursive pass.
 * Preserves code blocks, leaves unknown/disabled tokens untouched, and caps output length.
 */
export function expandProfileShortcodes(
  input: string,
  shortcodes: ReadonlyArray<ProfileShortcode>,
  activeProjectId: string | null,
  maxLength: number = MAX_EXPANDED_PROMPT_LENGTH,
): ShortcodeExpansionResult {
  if (!input || !input.includes('::')) {
    return { text: input, matches: [], truncated: false, unknownSlugs: [] };
  }
  const activeMap = resolveActiveShortcodeMap(shortcodes, activeProjectId);
  const matches: ShortcodeExpansionMatch[] = [];
  const unknownSet = new Set<string>();

  const segments = splitCodeSegments(input);
  let output = '';
  for (const segment of segments) {
    if (segment.isCode) {
      output += segment.value;
      continue;
    }
    output += segment.value.replace(TOKEN_REGEX, (fullMatch: string, prefix: string, rawSlug: string) => {
      const slug = rawSlug.toLowerCase();
      const hit = activeMap.get(slug);
      if (!hit) {
        unknownSet.add(slug);
        return fullMatch;
      }
      matches.push({
        token: `::${rawSlug}`,
        slug,
        scope: hit.record.scope,
        label: hit.record.label,
        bodyLength: hit.record.body.length,
        shadowedGlobal: hit.shadowedGlobal,
      });
      return `${prefix}${hit.record.body}`;
    });
  }

  let truncated = false;
  if (output.length > maxLength) {
    output = output.slice(0, maxLength);
    truncated = true;
  }

  return {
    text: output,
    matches,
    truncated,
    unknownSlugs: [...unknownSet].sort(),
  };
}

export function exportProfileShortcodesBundle(shortcodes: ReadonlyArray<ProfileShortcode>): ProfileShortcodeExportBundle {
  return {
    schemaVersion: PROFILE_SHORTCODES_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    shortcodes: shortcodes.slice(0, MAX_PROFILE_SHORTCODES).map((sc) => ({ ...sc })),
  };
}

function nextAvailableSlug(existingKeys: Set<string>, scope: ProfileShortcodeScope, projectId: string | null, base: string): string {
  for (let n = 2; n < 1000; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${base.slice(0, MAX_SHORTCODE_SLUG_LENGTH - suffix.length)}${suffix}`;
    if (!existingKeys.has(scopeKey(scope, projectId, candidate))) return candidate;
  }
  return `${base.slice(0, MAX_SHORTCODE_SLUG_LENGTH - 5)}-${Date.now().toString(36).slice(-4)}`;
}

export function importProfileShortcodesBundle(
  existing: ReadonlyArray<ProfileShortcode>,
  rawBundle: unknown,
  conflictMode: ShortcodeImportConflictMode = 'skip',
): ShortcodeImportResult {
  const errors: string[] = [];
  if (!rawBundle || typeof rawBundle !== 'object' || Array.isArray(rawBundle)) {
    return { shortcodes: [...existing], added: 0, overwritten: 0, renamed: 0, skipped: 0, errors: ['Import file must be a JSON object.'] };
  }
  const bundle = rawBundle as Record<string, unknown>;
  if (bundle.schemaVersion !== PROFILE_SHORTCODES_SCHEMA_VERSION) {
    return {
      shortcodes: [...existing],
      added: 0,
      overwritten: 0,
      renamed: 0,
      skipped: 0,
      errors: [`Unsupported schema version (expected ${PROFILE_SHORTCODES_SCHEMA_VERSION}).`],
    };
  }
  if (!Array.isArray(bundle.shortcodes)) {
    return {
      shortcodes: [...existing],
      added: 0,
      overwritten: 0,
      renamed: 0,
      skipped: 0,
      errors: ['Import file is missing a shortcodes array.'],
    };
  }

  const next = existing.map((sc) => ({ ...sc }));
  const keyToIndex = new Map<string, number>();
  const keySet = new Set<string>();
  next.forEach((sc, idx) => {
    const key = scopeKey(sc.scope, sc.projectId, sc.slug);
    keyToIndex.set(key, idx);
    keySet.add(key);
  });

  let added = 0;
  let overwritten = 0;
  let renamed = 0;
  let skipped = 0;

  for (let i = 0; i < bundle.shortcodes.length; i += 1) {
    const sanitized = sanitizeProfileShortcode(bundle.shortcodes[i]);
    if (!sanitized) {
      skipped += 1;
      errors.push(`Entry #${i + 1} skipped: invalid slug, scope, or empty body.`);
      continue;
    }
    const key = scopeKey(sanitized.scope, sanitized.projectId, sanitized.slug);
    const existingIdx = keyToIndex.get(key);
    if (existingIdx !== undefined) {
      if (conflictMode === 'skip') {
        skipped += 1;
        continue;
      }
      if (conflictMode === 'overwrite') {
        next[existingIdx] = { ...sanitized, id: next[existingIdx].id, updatedAt: new Date().toISOString() };
        overwritten += 1;
        continue;
      }
      if (next.length >= MAX_PROFILE_SHORTCODES) {
        skipped += 1;
        errors.push(`Entry "::${sanitized.slug}" skipped: limit of ${MAX_PROFILE_SHORTCODES} shortcodes reached.`);
        continue;
      }
      const renamedSlug = nextAvailableSlug(keySet, sanitized.scope, sanitized.projectId, sanitized.slug);
      const renamedRecord: ProfileShortcode = { ...sanitized, id: makeId(), slug: renamedSlug, updatedAt: new Date().toISOString() };
      const renamedKey = scopeKey(renamedRecord.scope, renamedRecord.projectId, renamedRecord.slug);
      keyToIndex.set(renamedKey, next.length);
      keySet.add(renamedKey);
      next.push(renamedRecord);
      renamed += 1;
      continue;
    }
    if (next.length >= MAX_PROFILE_SHORTCODES) {
      skipped += 1;
      errors.push(`Entry "::${sanitized.slug}" skipped: limit of ${MAX_PROFILE_SHORTCODES} shortcodes reached.`);
      continue;
    }
    keyToIndex.set(key, next.length);
    keySet.add(key);
    next.push(sanitized);
    added += 1;
  }

  return { shortcodes: next, added, overwritten, renamed, skipped, errors };
}

export function loadProfileShortcodes(): ProfileShortcode[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(PROFILE_SHORTCODES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).shortcodes)
        ? ((parsed as Record<string, unknown>).shortcodes as unknown[])
        : [];
    return list
      .map((item) => sanitizeProfileShortcode(item))
      .filter((item): item is ProfileShortcode => item !== null)
      .slice(0, MAX_PROFILE_SHORTCODES);
  } catch {
    return [];
  }
}

export function saveProfileShortcodes(shortcodes: ReadonlyArray<ProfileShortcode>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      PROFILE_SHORTCODES_STORAGE_KEY,
      JSON.stringify(exportProfileShortcodesBundle(shortcodes)),
    );
  } catch {
    // ignore quota errors gracefully
  }
}
