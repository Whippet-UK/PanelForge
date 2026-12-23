import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  LicenseRegisterCategory,
  LicenseRegisterEntry,
  LicenseRegisterResponse,
  LicenseRegisterStatus,
} from '../../types/licenseRegister';
import { LICENSE_REGISTER_UPDATED_EVENT } from '../../utils/modelLicensing';
import { REFERENCE_LICENSE_CATALOG, type ReferenceLicenseEntry } from '../../data/referenceLicenseCatalog';

interface EntryDraft {
  name: string;
  category: LicenseRegisterCategory;
  studio: string;
  status: LicenseRegisterStatus;
  licenceName: string;
  spdxId: string;
  versionOrRevision: string;
  sha256: string;
  sourceUrl: string;
  weightsTermsNote: string;
  outputTermsNote: string;
  attributionNote: string;
  summary: string;
}

const EMPTY_DRAFT: EntryDraft = {
  name: '',
  category: 'model-weights',
  studio: 'general',
  status: 'unverified',
  licenceName: 'Not verified',
  spdxId: '',
  versionOrRevision: '',
  sha256: '',
  sourceUrl: '',
  weightsTermsNote: '',
  outputTermsNote: '',
  attributionNote: '',
  summary: '',
};

const STATUS_META: Record<LicenseRegisterStatus, { label: string; badge: string }> = {
  'commercial-permitted': {
    label: 'Commercial permitted',
    badge: 'border-emerald-700/70 bg-emerald-950/40 text-emerald-200',
  },
  'non-commercial-only': {
    label: 'Non-commercial only',
    badge: 'border-red-700/70 bg-red-950/40 text-red-200',
  },
  'restrictions-apply': {
    label: 'Restrictions apply',
    badge: 'border-amber-600/70 bg-amber-950/40 text-amber-200',
  },
  unverified: {
    label: 'Unverified',
    badge: 'border-slate-600 bg-slate-800/70 text-amber-200',
  },
};

const CATEGORY_LABELS: Record<LicenseRegisterCategory, string> = {
  engine: 'Engine / Package',
  'model-weights': 'Model weights',
  'voice-pack': 'Voice pack',
  'lora-adapter': 'LoRA / Adapter / Stack',
  font: 'Font',
  'media-asset': 'Media asset',
  other: 'Other',
};

function draftFromEntry(entry: LicenseRegisterEntry): EntryDraft {
  return {
    name: entry.name,
    category: entry.category,
    studio: entry.studio,
    status: entry.status,
    licenceName: entry.licenceName,
    spdxId: entry.spdxId ?? '',
    versionOrRevision: entry.versionOrRevision ?? '',
    sha256: entry.sha256 ?? '',
    sourceUrl: entry.sourceUrl ?? '',
    weightsTermsNote: entry.weightsTermsNote ?? '',
    outputTermsNote: entry.outputTermsNote ?? '',
    attributionNote: entry.attributionNote ?? '',
    summary: entry.summary,
  };
}

export interface LicenseRegisterPanelProps {
  onMutated?: () => void;
}

export function LicenseRegisterPanel({ onMutated }: LicenseRegisterPanelProps) {
  const [data, setData] = useState<LicenseRegisterResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [draft, setDraft] = useState<EntryDraft>(EMPTY_DRAFT);
  const [showReferenceGuide, setShowReferenceGuide] = useState(true);
  const [refFilter, setRefFilter] = useState('');

  const applyReferenceTemplate = (ref: ReferenceLicenseEntry) => {
    setEditingId(null);
    setDraft({
      name: ref.name,
      category: ref.category,
      studio: ref.studio,
      status: ref.status,
      licenceName: ref.licenceName,
      spdxId: ref.spdxId ?? '',
      versionOrRevision: '',
      sha256: '',
      sourceUrl: ref.sourceUrl,
      weightsTermsNote: ref.weightsTermsNote,
      outputTermsNote: ref.outputTermsNote,
      attributionNote: ref.attributionNote ?? '',
      summary: ref.summary,
    });
    setShowAddForm(true);
    setNotice(`Prefilled "${ref.name}" from the reference guide — verify exact local version/SHA-256 before saving.`);
  };

  const loadRegister = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const res = await fetch(`/api/license-register${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Could not load licensing register.');
      setData(payload as LicenseRegisterResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load licensing register.');
    } finally {
      setBusy(false);
    }
  }, [categoryFilter, search, statusFilter]);

  useEffect(() => {
    void loadRegister();
  }, [loadRegister]);

  const openAdd = () => {
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
    setShowAddForm(true);
    setError('');
    setNotice('');
  };

  const openEdit = (entry: LicenseRegisterEntry) => {
    setShowAddForm(false);
    setEditingId(entry.id);
    setDraft(draftFromEntry(entry));
    setError('');
    setNotice('');
  };

  const cancelForm = () => {
    setShowAddForm(false);
    setEditingId(null);
    setDraft(EMPTY_DRAFT);
  };

  const submitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const url = editingId
        ? `/api/license-register/entries/${encodeURIComponent(editingId)}`
        : '/api/license-register/entries';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Failed to save licence entry.');
      setNotice(editingId ? `Updated "${payload.entry?.name ?? draft.name}".` : `Added "${payload.entry?.name ?? draft.name}".`);
      cancelForm();
      await loadRegister();
      window.dispatchEvent(new CustomEvent(LICENSE_REGISTER_UPDATED_EVENT));
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save licence entry.');
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (entry: LicenseRegisterEntry) => {
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/license-register/entries/${encodeURIComponent(entry.id)}`, {
        method: 'DELETE',
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Could not remove entry.');
      setNotice(`Removed "${entry.name}".`);
      await loadRegister();
      window.dispatchEvent(new CustomEvent(LICENSE_REGISTER_UPDATED_EVENT));
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove entry.');
    }
  };

  const inputClass =
    'mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-100';

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-700/50 bg-amber-950/20 px-4 py-3 text-xs text-amber-100">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            {data?.disclaimer ??
              'Informational compliance register, not legal advice. Code packages, model weights, voice packs, datasets, LoRAs, fonts, and generated outputs can carry separate terms. User attestation does not override an upstream licence.'}
          </p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Total entries</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">{data?.summary.total ?? '—'}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Unverified</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-300">{data?.summary.unverified ?? '—'}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Non-commercial</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-red-300">{data?.summary.nonCommercialOnly ?? '—'}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Restrictions</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-200">{data?.summary.restrictionsApply ?? '—'}</p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0F131A] p-3">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Commercial permitted</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-300">{data?.summary.commercialPermitted ?? '—'}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#0F131A] p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search artefact, licence, studio, or SHA-256…"
          className="min-w-[200px] flex-1 rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs text-slate-100"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by licence status"
          className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-100"
        >
          <option value="">All statuses</option>
          <option value="unverified">Unverified</option>
          <option value="non-commercial-only">Non-commercial only</option>
          <option value="restrictions-apply">Restrictions apply</option>
          <option value="commercial-permitted">Commercial permitted</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by artefact category"
          className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-100"
        >
          <option value="">All categories</option>
          {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void loadRegister()}
          disabled={busy}
          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#141A24] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <a
          href="/api/license-register/export"
          download="panelforge-license-register.json"
          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#141A24] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export JSON
        </a>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add entry
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-700/50 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-700/50 bg-red-950/30 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Add / Edit Form */}
      {(showAddForm || editingId) && (
        <form onSubmit={(e) => void submitForm(e)} className="space-y-3 rounded-xl border border-slate-700 bg-[#0F131A] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100">
              {editingId ? 'Edit licence register entry' : 'Add licence register entry'}
            </h3>
            <button type="button" onClick={cancelForm} className="text-slate-400 hover:text-slate-200 cursor-pointer" aria-label="Close form">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-[11px] text-slate-300 md:col-span-2">
              Artefact name *
              <input className={inputClass} required maxLength={180} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Qwen2.5-7B-Instruct-Q4_K_M.gguf" />
            </label>
            <label className="text-[11px] text-slate-300">
              Studio / area
              <input className={inputClass} maxLength={64} value={draft.studio} onChange={(e) => setDraft({ ...draft, studio: e.target.value })} placeholder="jinky / image-studio / music-studio" />
            </label>
            <label className="text-[11px] text-slate-300">
              Status *
              <select className={inputClass} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as LicenseRegisterStatus })}>
                <option value="unverified">Unverified</option>
                <option value="non-commercial-only">Non-commercial only</option>
                <option value="restrictions-apply">Restrictions apply</option>
                <option value="commercial-permitted">Commercial permitted</option>
              </select>
            </label>
            <label className="text-[11px] text-slate-300">
              Category
              <select className={inputClass} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value as LicenseRegisterCategory })}>
                {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] text-slate-300">
              Licence name
              <input className={inputClass} maxLength={120} value={draft.licenceName} onChange={(e) => setDraft({ ...draft, licenceName: e.target.value })} placeholder="e.g. Apache-2.0, MIT, CPML" />
            </label>
            <label className="text-[11px] text-slate-300">
              SPDX ID
              <input className={inputClass} maxLength={64} value={draft.spdxId} onChange={(e) => setDraft({ ...draft, spdxId: e.target.value })} placeholder="e.g. MIT" />
            </label>
            <label className="text-[11px] text-slate-300">
              Version / revision
              <input className={inputClass} maxLength={120} value={draft.versionOrRevision} onChange={(e) => setDraft({ ...draft, versionOrRevision: e.target.value })} placeholder="commit SHA or release tag" />
            </label>
            <label className="text-[11px] text-slate-300">
              SHA-256 (optional, 64 hex)
              <input className={inputClass} maxLength={64} value={draft.sha256} onChange={(e) => setDraft({ ...draft, sha256: e.target.value })} placeholder="exact file digest" />
            </label>
            <label className="text-[11px] text-slate-300 md:col-span-3">
              Authoritative licence / model-card URL (required for Commercial permitted)
              <input className={inputClass} type="url" maxLength={500} value={draft.sourceUrl} onChange={(e) => setDraft({ ...draft, sourceUrl: e.target.value })} placeholder="https://..." />
            </label>
            <label className="text-[11px] text-slate-300 md:col-span-3">
              Plain-language summary *
              <textarea className={inputClass} rows={2} required maxLength={1000} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} placeholder="Summarize exact commercial, modification, and redistribution terms." />
            </label>
            <label className="text-[11px] text-slate-300">
              Weights / package terms note
              <textarea className={inputClass} rows={2} maxLength={600} value={draft.weightsTermsNote} onChange={(e) => setDraft({ ...draft, weightsTermsNote: e.target.value })} />
            </label>
            <label className="text-[11px] text-slate-300">
              Output terms note
              <textarea className={inputClass} rows={2} maxLength={600} value={draft.outputTermsNote} onChange={(e) => setDraft({ ...draft, outputTermsNote: e.target.value })} />
            </label>
            <label className="text-[11px] text-slate-300">
              Attribution / notice note
              <textarea className={inputClass} rows={2} maxLength={600} value={draft.attributionNote} onChange={(e) => setDraft({ ...draft, attributionNote: e.target.value })} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={cancelForm} className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 cursor-pointer">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add to register'}
            </button>
          </div>
        </form>
      )}

      {/* Entries List */}
      <div className="space-y-2.5">
        {(data?.entries ?? []).map((entry) => {
          const meta = STATUS_META[entry.status];
          const Icon =
            entry.status === 'commercial-permitted'
              ? ShieldCheck
              : entry.status === 'non-commercial-only'
                ? ShieldAlert
                : AlertTriangle;
          return (
            <article key={entry.id} className="rounded-xl border border-slate-800 bg-[#0F131A] p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-slate-100">{entry.name}</h4>
                    <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}>
                      <Icon className="h-3 w-3" />
                      {meta.label}
                    </span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                      {entry.licenceName}{entry.spdxId ? ` (${entry.spdxId})` : ''}
                    </span>
                    {entry.seedDefault && (
                      <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">Baseline</span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {CATEGORY_LABELS[entry.category]} · {entry.studio}
                    {entry.versionOrRevision ? ` · Rev ${entry.versionOrRevision}` : ''}
                    {entry.sha256 ? ` · SHA-256 ${entry.sha256.slice(0, 12)}…` : ''}
                    {' · Checked '}
                    {new Date(entry.lastCheckedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {entry.sourceUrl && (
                    <a
                      href={entry.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-sky-300 hover:bg-slate-800"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(entry)}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  {!entry.seedDefault && (
                    <button
                      type="button"
                      onClick={() => void deleteEntry(entry)}
                      className="inline-flex items-center gap-1 rounded border border-red-900/70 bg-[#0A0C10] px-2 py-1 text-[11px] text-red-300 hover:bg-red-950/50 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{entry.summary}</p>
              {(entry.weightsTermsNote || entry.outputTermsNote || entry.attributionNote) && (
                <div className="grid gap-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400 md:grid-cols-3">
                  {entry.weightsTermsNote && (
                    <p><strong className="text-slate-300">Weights/stack:</strong> {entry.weightsTermsNote}</p>
                  )}
                  {entry.outputTermsNote && (
                    <p><strong className="text-slate-300">Outputs:</strong> {entry.outputTermsNote}</p>
                  )}
                  {entry.attributionNote && (
                    <p><strong className="text-slate-300">Attribution:</strong> {entry.attributionNote}</p>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {!busy && data && data.entries.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-700 p-6 text-center text-xs text-slate-500">
            No licence register entries match the current filter.
          </p>
        )}
      </div>

      {/* Collapsible 17-entry Reference Engine & Model Licence Guide */}
      <section className="rounded-xl border border-slate-800 bg-[#0F131A] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Engine & Model Family Reference Guide ({REFERENCE_LICENSE_CATALOG.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Authoritative upstream licence links & non-commercial restrictions across ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs, Bark, XTTS v2, Kokoro, Whisper, ComfyUI, Forge, Wan, Blender, llama.cpp/GGUF, FFmpeg, RIFE, LHM, PresentMon & RTSS.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {showReferenceGuide && (
              <input
                type="search"
                value={refFilter}
                onChange={(e) => setRefFilter(e.target.value)}
                placeholder="Filter engines / models..."
                className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500"
              />
            )}
            <button
              type="button"
              onClick={() => setShowReferenceGuide((v) => !v)}
              className="rounded-md border border-slate-700 bg-[#141A24] px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              {showReferenceGuide ? 'Hide guide' : 'Show guide'}
            </button>
          </div>
        </div>
        {showReferenceGuide && (
          <div className="grid gap-2.5 md:grid-cols-2">
            {REFERENCE_LICENSE_CATALOG.filter((item) => {
              const q = refFilter.trim().toLowerCase();
              if (!q) return true;
              return (
                item.name.toLowerCase().includes(q) ||
                item.licenceName.toLowerCase().includes(q) ||
                item.studio.toLowerCase().includes(q) ||
                item.summary.toLowerCase().includes(q)
              );
            }).map((item) => {
              const meta = STATUS_META[item.status];
              return (
                <article key={item.id} className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3 space-y-1.5 text-[11px]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-semibold text-slate-100">{item.name}</h4>
                      <p className="text-[10px] text-slate-500">{item.studio} · {CATEGORY_LABELS[item.category]}</p>
                    </div>
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${meta.badge}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-snug">{item.summary}</p>
                  <p className="text-[10px] text-slate-400"><strong className="text-slate-300">Licence:</strong> {item.licenceName}</p>
                  <p className="text-[10px] text-slate-400"><strong className="text-slate-300">Weights:</strong> {item.weightsTermsNote}</p>
                  <p className="text-[10px] text-slate-400"><strong className="text-slate-300">Outputs:</strong> {item.outputTermsNote}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 underline underline-offset-2"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Upstream licence
                    </a>
                    <button
                      type="button"
                      onClick={() => applyReferenceTemplate(item)}
                      className="rounded border border-slate-700 bg-[#141A24] px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      Use as template
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
