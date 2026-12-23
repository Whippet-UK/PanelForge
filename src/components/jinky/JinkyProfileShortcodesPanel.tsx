import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  exportProfileShortcodesBundle,
  findShortcodeConflicts,
  importProfileShortcodesBundle,
  MAX_PROFILE_SHORTCODES,
  MAX_SHORTCODE_BODY_LENGTH,
  MAX_SHORTCODE_DESCRIPTION_LENGTH,
  MAX_SHORTCODE_LABEL_LENGTH,
  MAX_SHORTCODE_SLUG_LENGTH,
  normalizeShortcodeSlug,
  sanitizeProfileShortcode,
  STARTER_PROFILE_SHORTCODES,
  type ProfileShortcode,
  type ProfileShortcodeScope,
  type ShortcodeImportConflictMode,
} from '../../utils/jinkyProfileShortcodes';
import { InfoTooltip } from '../help/InfoTooltip';
import { useInlineConfirm } from '../common/InlineConfirmDialog';

interface JinkyProfileShortcodesPanelProps {
  shortcodes: ProfileShortcode[];
  activeProjectId: string | null;
  activeProjectName: string | null;
  onChange: (next: ProfileShortcode[]) => void;
  onInsertToken: (token: string) => void;
  onActivity?: (message: string, detail?: string) => void;
}

export const JinkyProfileShortcodesPanel: React.FC<JinkyProfileShortcodesPanelProps> = ({
  shortcodes,
  activeProjectId,
  activeProjectName,
  onChange,
  onInsertToken,
  onActivity,
}) => {
  const { requestConfirm, confirmDialog } = useInlineConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<ProfileShortcodeScope>('global');
  const [importConflictMode, setImportConflictMode] = useState<ShortcodeImportConflictMode>('skip');
  const [feedback, setFeedback] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  const conflicts = useMemo(
    () => new Set(findShortcodeConflicts(shortcodes, activeProjectId)),
    [shortcodes, activeProjectId],
  );

  const visibleShortcodes = useMemo(
    () =>
      shortcodes.filter(
        (sc) => sc.scope === 'global' || (activeProjectId !== null && sc.projectId === activeProjectId),
      ),
    [shortcodes, activeProjectId],
  );

  const resetForm = () => {
    setEditingId(null);
    setSlug('');
    setLabel('');
    setDescription('');
    setBody('');
    setScope('global');
    setFormError('');
  };

  const handleSave = () => {
    setFormError('');
    setFeedback('');
    const normalized = normalizeShortcodeSlug(slug);
    if (!normalized) {
      setFormError('Enter a valid slug using letters, numbers, hyphens, or underscores (max 32 chars).');
      return;
    }
    if (!body.trim()) {
      setFormError('Enter the text snippet that this shortcode should expand to.');
      return;
    }
    if (scope === 'project' && !activeProjectId) {
      setFormError('Open a project before saving a project-scoped shortcode.');
      return;
    }
    const targetProjectId = scope === 'project' ? activeProjectId : null;
    const duplicate = shortcodes.find(
      (sc) => sc.id !== editingId && sc.scope === scope && sc.projectId === targetProjectId && sc.slug === normalized,
    );
    if (duplicate) {
      setFormError(`A ${scope} shortcode named "::${normalized}" already exists. Edit it instead or choose a different slug.`);
      return;
    }
    if (!editingId && shortcodes.length >= MAX_PROFILE_SHORTCODES) {
      setFormError(`Limit of ${MAX_PROFILE_SHORTCODES} shortcodes reached. Remove one before adding another.`);
      return;
    }
    const candidate = sanitizeProfileShortcode({
      id: editingId ?? undefined,
      slug: normalized,
      label: label.trim() || normalized,
      description: description.trim(),
      body: body.trim(),
      scope,
      projectId: targetProjectId,
      enabled: editingId ? (shortcodes.find((s) => s.id === editingId)?.enabled ?? true) : true,
      updatedAt: new Date().toISOString(),
    });
    if (!candidate) {
      setFormError('Could not save shortcode. Check slug and snippet text.');
      return;
    }
    const next = editingId
      ? shortcodes.map((sc) => (sc.id === editingId ? candidate : sc))
      : [...shortcodes, candidate];
    onChange(next);
    setFeedback(editingId ? `Updated ::${candidate.slug}.` : `Saved ::${candidate.slug}.`);
    onActivity?.(editingId ? `Updated shortcode ::${candidate.slug}` : `Created shortcode ::${candidate.slug}`, `${candidate.scope} scope`);
    resetForm();
  };

  const handleEdit = (sc: ProfileShortcode) => {
    setEditingId(sc.id);
    setSlug(sc.slug);
    setLabel(sc.label);
    setDescription(sc.description);
    setBody(sc.body);
    setScope(sc.scope);
    setFormError('');
    setFeedback('');
  };

  const handleToggle = (id: string) => {
    onChange(
      shortcodes.map((sc) =>
        sc.id === id ? { ...sc, enabled: !sc.enabled, updatedAt: new Date().toISOString() } : sc,
      ),
    );
  };

  const handleDelete = async (sc: ProfileShortcode) => {
    const approved = await requestConfirm({
      title: `Delete shortcode ::${sc.slug}?`,
      message: 'This removes the local shortcut from browser storage. Existing chat messages are unaffected.',
      details: [`Scope: ${sc.scope}`, `Label: ${sc.label}`],
      confirmLabel: 'Delete shortcode',
      tone: 'danger',
    });
    if (!approved) return;
    onChange(shortcodes.filter((item) => item.id !== sc.id));
    if (editingId === sc.id) resetForm();
    setFeedback(`Deleted ::${sc.slug}.`);
    onActivity?.(`Deleted shortcode ::${sc.slug}`);
  };

  const handleLoadStarters = () => {
    const result = importProfileShortcodesBundle(
      shortcodes,
      exportProfileShortcodesBundle(
        STARTER_PROFILE_SHORTCODES.map((item) => ({
          ...item,
          id: `starter-${item.slug}`,
          projectId: null,
          updatedAt: new Date().toISOString(),
        })),
      ),
      'skip',
    );
    onChange(result.shortcodes);
    setFeedback(`Loaded ${result.added} starter shortcode${result.added === 1 ? '' : 's'} (${result.skipped} already existed).`);
    onActivity?.('Loaded starter profile shortcodes', `${result.added} added, ${result.skipped} skipped`);
  };

  const handleExport = () => {
    const bundle = exportProfileShortcodesBundle(shortcodes);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jinky-profile-shortcodes.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    setFeedback(`Exported ${bundle.shortcodes.length} shortcode${bundle.shortcodes.length === 1 ? '' : 's'} as JSON.`);
    onActivity?.('Exported profile shortcodes JSON', `${bundle.shortcodes.length} entries`);
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('Import file exceeds the 1 MB limit.');
      const parsed = JSON.parse(await file.text()) as unknown;
      const result = importProfileShortcodesBundle(shortcodes, parsed, importConflictMode);
      if (result.errors.length && result.added === 0 && result.overwritten === 0 && result.renamed === 0) {
        setFormError(result.errors[0]);
        return;
      }
      onChange(result.shortcodes);
      const summary = `Imported: ${result.added} added, ${result.overwritten} overwritten, ${result.renamed} renamed, ${result.skipped} skipped.`;
      setFeedback(result.errors.length ? `${summary} (${result.errors[0]})` : summary);
      setFormError('');
      onActivity?.('Imported profile shortcodes JSON', summary);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Could not import JSON file.');
    }
  };

  return (
    <section
      aria-label="Profile Shortcodes"
      className="mb-3 rounded-lg border border-slate-700 bg-[#0B0F15] p-3 text-xs text-slate-200 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-slate-100">Profile Shortcodes (::slug)</h3>
          <InfoTooltip
            label="Profile Shortcodes"
            description="Reusable local text snippets expanded once on send when written as ::slug outside code blocks. Pure text expansion only — never overrides system instructions, tool permissions, safety checks, or approvals."
          />
          <span className="text-[10px] text-slate-500">
            {visibleShortcodes.length} visible · {shortcodes.length}/{MAX_PROFILE_SHORTCODES} stored
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleLoadStarters}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
          >
            <Sparkles className="h-3 w-3 text-amber-300" /> Load starters
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={shortcodes.length === 0}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-40"
          >
            <Download className="h-3 w-3" /> Export JSON
          </button>
          <select
            aria-label="Import conflict behavior"
            value={importConflictMode}
            onChange={(e) => setImportConflictMode(e.target.value as ShortcodeImportConflictMode)}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-[10px] text-slate-300"
            title="How to handle duplicate scope+slug entries during JSON import"
          >
            <option value="skip">On conflict: Skip</option>
            <option value="overwrite">On conflict: Overwrite</option>
            <option value="rename">On conflict: Rename</option>
          </select>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
          >
            <Upload className="h-3 w-3" /> Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void handleImportFile(e)}
          />
        </div>
      </div>

      <p className="text-[10px] text-slate-400">
        Type <code className="rounded bg-slate-800 px-1 text-slate-200">::slug</code> in your prompt to insert reusable instructions on send. Tokens inside code spans or fenced blocks are left untouched. Project-scoped shortcodes override matching global slugs with an explicit warning.
      </p>

      {conflicts.size > 0 && (
        <div role="status" className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[10px] text-amber-200">
          Conflict notice: project shortcode{conflicts.size === 1 ? '' : 's'}{' '}
          {[...conflicts].map((s) => `::${s}`).join(', ')} override{conflicts.size === 1 ? 's' : ''} global definition{conflicts.size === 1 ? '' : 's'} while {activeProjectName || 'this project'} is active.
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-[10px] text-slate-400">
          Slug (trigger)
          <input
            value={slug}
            maxLength={MAX_SHORTCODE_SLUG_LENGTH + 2}
            placeholder="e.g. concise"
            onChange={(e) => setSlug(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-xs text-slate-100"
          />
        </label>
        <label className="text-[10px] text-slate-400">
          Label
          <input
            value={label}
            maxLength={MAX_SHORTCODE_LABEL_LENGTH}
            placeholder="Short display name"
            onChange={(e) => setLabel(e.target.value)}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-xs text-slate-100"
          />
        </label>
        <label className="text-[10px] text-slate-400">
          Scope
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ProfileShortcodeScope)}
            className="mt-1 w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-xs text-slate-100"
          >
            <option value="global">Global (all chats &amp; projects)</option>
            <option value="project" disabled={!activeProjectId}>
              Project{activeProjectName ? ` (${activeProjectName})` : ' (none active)'}
            </option>
          </select>
        </label>
      </div>
      <label className="block text-[10px] text-slate-400">
        Description (optional)
        <input
          value={description}
          maxLength={MAX_SHORTCODE_DESCRIPTION_LENGTH}
          placeholder="What this shortcut does"
          onChange={(e) => setDescription(e.target.value)}
          className="mt-1 w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-xs text-slate-100"
        />
      </label>
      <label className="block text-[10px] text-slate-400">
        Expanded text ({body.length}/{MAX_SHORTCODE_BODY_LENGTH})
        <textarea
          value={body}
          maxLength={MAX_SHORTCODE_BODY_LENGTH}
          rows={2}
          placeholder="Text inserted when ::slug is sent..."
          onChange={(e) => setBody(e.target.value)}
          className="mt-1 w-full rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-xs text-slate-100"
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-500/25"
        >
          <Plus className="h-3 w-3" /> {editingId ? 'Update shortcode' : 'Add shortcode'}
        </button>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800"
          >
            Cancel edit
          </button>
        )}
        {formError && <span role="alert" className="text-[10px] text-rose-300">{formError}</span>}
        {feedback && <span role="status" className="text-[10px] text-emerald-300">{feedback}</span>}
      </div>

      {visibleShortcodes.length > 0 ? (
        <div className="max-h-44 overflow-auto divide-y divide-slate-800 rounded border border-slate-800">
          {visibleShortcodes.map((sc) => {
            const shadowsGlobal = sc.scope === 'project' && conflicts.has(sc.slug);
            return (
              <div key={sc.id} className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[10px]">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onInsertToken(`::${sc.slug}`)}
                      className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-sky-300 hover:bg-slate-700"
                      title={`Insert ::${sc.slug} into your prompt`}
                    >
                      ::{sc.slug}
                    </button>
                    <span className="font-medium text-slate-200">{sc.label}</span>
                    <span className="rounded border border-slate-700 px-1 text-[9px] text-slate-400">{sc.scope}</span>
                    {shadowsGlobal && (
                      <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1 text-[9px] text-amber-200">
                        overrides global
                      </span>
                    )}
                    {!sc.enabled && <span className="text-[9px] text-slate-500">(disabled)</span>}
                  </div>
                  <p className="mt-0.5 truncate text-slate-400">{sc.description || sc.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-1 text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sc.enabled}
                      onChange={() => handleToggle(sc.id)}
                    />
                    On
                  </label>
                  <button
                    type="button"
                    onClick={() => handleEdit(sc)}
                    className="text-slate-300 hover:text-white"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(sc)}
                    className="inline-flex items-center text-rose-300 hover:text-rose-200"
                    aria-label={`Delete ::${sc.slug}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-[10px] text-slate-500">No shortcodes saved yet. Add one above or click Load starters.</p>
      )}
      {confirmDialog}
    </section>
  );
};
