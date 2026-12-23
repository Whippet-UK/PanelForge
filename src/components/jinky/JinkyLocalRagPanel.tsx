import React, { useMemo, useRef, useState } from 'react';
import { BookOpen, FilePlus2, Search, Trash2, Upload } from 'lucide-react';
import {
  isAllowedRagFileName,
  MAX_RAG_CHAR_BUDGET,
  MAX_RAG_DOC_BYTES,
  MAX_RAG_DOCUMENTS,
  MAX_RAG_TOTAL_BYTES,
  MIN_RAG_CHAR_BUDGET,
  retrieveLocalRagContext,
  sanitizeRagDocument,
  totalRagBytes,
  type RagDocument,
  type RagDocumentScope,
  type RagRetrievalMode,
} from '../../utils/jinkyLocalRag';
import { InfoTooltip } from '../help/InfoTooltip';
import { useInlineConfirm } from '../common/InlineConfirmDialog';

interface JinkyLocalRagPanelProps {
  documents: RagDocument[];
  enabled: boolean;
  topK: number;
  charBudget: number;
  activeProjectId: string | null;
  activeProjectName: string | null;
  onEnabledChange: (enabled: boolean) => void;
  onTopKChange: (topK: number) => void;
  onCharBudgetChange: (budget: number) => void;
  onChange: (next: RagDocument[]) => void;
  onActivity?: (message: string, detail?: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const JinkyLocalRagPanel: React.FC<JinkyLocalRagPanelProps> = ({
  documents,
  enabled,
  topK,
  charBudget,
  activeProjectId,
  activeProjectName,
  onEnabledChange,
  onTopKChange,
  onCharBudgetChange,
  onChange,
  onActivity,
}) => {
  const { requestConfirm, confirmDialog } = useInlineConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [scope, setScope] = useState<RagDocumentScope>('global');
  const [retrievalMode, setRetrievalMode] = useState<RagRetrievalMode>('hybrid');
  const [embedStatus, setEmbedStatus] = useState<string>('');
  const [checkingEmbed, setCheckingEmbed] = useState(false);
  const [pasteName, setPasteName] = useState('');
  const [pasteBody, setPasteBody] = useState('');
  const [testQuery, setTestQuery] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const visibleDocs = useMemo(
    () =>
      documents.filter(
        (doc) => doc.scope === 'global' || (activeProjectId !== null && doc.projectId === activeProjectId),
      ),
    [documents, activeProjectId],
  );

  const usedBytes = useMemo(() => totalRagBytes(documents), [documents]);

  const previewResult = useMemo(() => {
    if (!testQuery.trim()) return null;
    return retrieveLocalRagContext(testQuery, documents, activeProjectId, { topK, charBudget, mode: retrievalMode });
  }, [testQuery, documents, activeProjectId, topK, charBudget, retrievalMode]);

  const checkLocalEmbeddings = async () => {
    setCheckingEmbed(true);
    setEmbedStatus('');
    try {
      const response = await fetch('/api/jinky/rag/embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: 'PanelForge embedding probe' }),
      });
      const data = await response.json() as { dimensions?: number; error?: string };
      if (!response.ok) {
        setEmbedStatus(data.error || 'Local llama.cpp embeddings unavailable — using offline n-gram vector + BM25 hybrid.');
        return;
      }
      setEmbedStatus(`Local llama.cpp embeddings live (${data.dimensions ?? '?'} dims).`);
      onActivity?.('Checked local embeddings', `${data.dimensions ?? '?'} dimensions`);
    } catch {
      setEmbedStatus('Local embeddings probe unreachable — using offline n-gram vector + BM25 hybrid.');
    } finally {
      setCheckingEmbed(false);
    }
  };

  const handleUploadFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    setError('');
    setFeedback('');

    const targetScope: RagDocumentScope = scope === 'project' && activeProjectId ? 'project' : 'global';
    const targetProjectId = targetScope === 'project' ? activeProjectId : null;
    const next = [...documents];
    let currentBytes = usedBytes;
    let added = 0;
    let skipped = 0;
    const warnings: string[] = [];

    for (const file of files) {
      if (next.length >= MAX_RAG_DOCUMENTS) {
        warnings.push(`Limit of ${MAX_RAG_DOCUMENTS} documents reached.`);
        skipped += 1;
        continue;
      }
      if (!isAllowedRagFileName(file.name)) {
        warnings.push(`${file.name}: unsupported file type (text/Markdown/code only).`);
        skipped += 1;
        continue;
      }
      if (file.size > MAX_RAG_DOC_BYTES) {
        warnings.push(`${file.name}: exceeds ${formatBytes(MAX_RAG_DOC_BYTES)} per-file limit.`);
        skipped += 1;
        continue;
      }
      if (currentBytes + file.size > MAX_RAG_TOTAL_BYTES) {
        warnings.push(`${file.name}: exceeds ${formatBytes(MAX_RAG_TOTAL_BYTES)} total index limit.`);
        skipped += 1;
        continue;
      }
      try {
        const content = await file.text();
        const doc = sanitizeRagDocument({
          name: file.name,
          content,
          scope: targetScope,
          projectId: targetProjectId,
          enabled: true,
        });
        if (!doc) {
          warnings.push(`${file.name}: empty or invalid text.`);
          skipped += 1;
          continue;
        }
        next.push(doc);
        currentBytes += doc.sizeBytes;
        added += 1;
      } catch {
        warnings.push(`${file.name}: could not read file.`);
        skipped += 1;
      }
    }

    if (added > 0) {
      onChange(next);
      onActivity?.('Added local RAG documents', `${added} added (${targetScope})`);
    }
    setFeedback(added > 0 ? `Indexed ${added} document${added === 1 ? '' : 's'}${skipped ? `, ${skipped} skipped` : ''}.` : '');
    if (warnings.length) setError(warnings[0]);
  };

  const handleAddNote = () => {
    setError('');
    setFeedback('');
    const name = pasteName.trim() || `note-${documents.length + 1}.md`;
    if (!pasteBody.trim()) {
      setError('Paste some text content before adding a note.');
      return;
    }
    if (documents.length >= MAX_RAG_DOCUMENTS) {
      setError(`Limit of ${MAX_RAG_DOCUMENTS} documents reached. Remove one first.`);
      return;
    }
    const targetScope: RagDocumentScope = scope === 'project' && activeProjectId ? 'project' : 'global';
    const doc = sanitizeRagDocument({
      name,
      content: pasteBody,
      scope: targetScope,
      projectId: targetScope === 'project' ? activeProjectId : null,
      enabled: true,
    });
    if (!doc) {
      setError(`Note must be valid text under ${formatBytes(MAX_RAG_DOC_BYTES)}.`);
      return;
    }
    if (usedBytes + doc.sizeBytes > MAX_RAG_TOTAL_BYTES) {
      setError(`Total index limit of ${formatBytes(MAX_RAG_TOTAL_BYTES)} reached.`);
      return;
    }
    onChange([...documents, doc]);
    setPasteName('');
    setPasteBody('');
    setFeedback(`Added "${doc.name}" (${formatBytes(doc.sizeBytes)}).`);
    onActivity?.('Added local RAG note', doc.name);
  };

  const handleRemove = async (doc: RagDocument) => {
    const ok = await requestConfirm({
      title: `Remove "${doc.name}" from local knowledge?`,
      message: 'This deletes the indexed copy from browser storage. Your original file on disk is untouched.',
      details: [`Scope: ${doc.scope}`, `Size: ${formatBytes(doc.sizeBytes)}`],
      confirmLabel: 'Remove',
      tone: 'danger',
    });
    if (!ok) return;
    onChange(documents.filter((item) => item.id !== doc.id));
    setFeedback(`Removed "${doc.name}".`);
    onActivity?.('Removed local RAG document', doc.name);
  };

  const handleClearAll = async () => {
    const ok = await requestConfirm({
      title: 'Clear all local knowledge documents?',
      message: `Removes all ${documents.length} indexed documents from browser storage. Original files on disk are untouched.`,
      confirmLabel: 'Clear index',
      tone: 'danger',
    });
    if (!ok) return;
    onChange([]);
    setFeedback('Local knowledge index cleared.');
    onActivity?.('Cleared local RAG index');
  };

  return (
    <section
      aria-label="Local RAG Knowledge Panel"
      className="mb-3 rounded-lg border border-slate-700 bg-[#0B0F15] p-3 text-xs text-slate-200 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5 text-emerald-300" />
          <h3 className="font-semibold text-slate-100">Local Knowledge (RAG)</h3>
          <InfoTooltip
            label="Local RAG Knowledge Panel"
            description="Offline keyword (BM25-lite) search over text/Markdown/code files you explicitly add here. Zero external APIs, embeddings, or background scanning. Top matching excerpts are cited by filename and line numbers as reference data only."
          />
          <span className="text-[10px] text-slate-500">
            {visibleDocs.length} visible · {documents.length}/{MAX_RAG_DOCUMENTS} · {formatBytes(usedBytes)} / {formatBytes(MAX_RAG_TOTAL_BYTES)}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onEnabledChange(e.target.checked)}
            />
            Attach matching excerpts on send
          </label>
          {documents.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearAll()}
              className="rounded border border-rose-500/40 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/10"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[10px]">
        <label className="inline-flex items-center gap-1 text-slate-400">
          Scope
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as RagDocumentScope)}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200"
          >
            <option value="global">Global</option>
            <option value="project" disabled={!activeProjectId}>
              Project{activeProjectName ? ` (${activeProjectName})` : ''}
            </option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1 text-slate-400">
          Top chunks
          <select
            value={String(topK)}
            onChange={(e) => onTopKChange(Number(e.target.value))}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200"
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={String(n)}>{n}</option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1 text-slate-400">
          Ranking
          <select
            value={retrievalMode}
            onChange={(e) => setRetrievalMode(e.target.value as RagRetrievalMode)}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200"
          >
            <option value="hybrid">Hybrid (BM25 + Vector)</option>
            <option value="vector">Vector (n-gram cosine)</option>
            <option value="lexical">Lexical (BM25-lite)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1 text-slate-400">
          Budget
          <input
            type="number"
            min={MIN_RAG_CHAR_BUDGET}
            max={MAX_RAG_CHAR_BUDGET}
            step={100}
            value={charBudget}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isFinite(value)) {
                onCharBudgetChange(Math.max(MIN_RAG_CHAR_BUDGET, Math.min(MAX_RAG_CHAR_BUDGET, Math.round(value))));
              }
            }}
            className="w-20 rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200 tabular-nums"
          />
          <span>chars</span>
        </label>
        <button
          type="button"
          disabled={checkingEmbed}
          onClick={() => void checkLocalEmbeddings()}
          className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          {checkingEmbed ? 'Checking…' : 'Probe llama.cpp embeddings'}
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-500/25"
        >
          <Upload className="h-3 w-3" /> Add local files
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".txt,.md,.markdown,.json,.csv,.ts,.tsx,.js,.jsx,.mjs,.cjs,.py,.css,.html,.yml,.yaml,.toml,.ini,.log,.sql"
          className="hidden"
          onChange={(e) => void handleUploadFiles(e)}
        />
      </div>

      <div className="grid gap-1.5 sm:grid-cols-[180px_1fr_auto] items-start">
        <input
          value={pasteName}
          maxLength={140}
          placeholder="Note name (e.g. specs.md)"
          onChange={(e) => setPasteName(e.target.value)}
          className="rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] text-slate-100"
        />
        <textarea
          value={pasteBody}
          rows={1}
          placeholder="Or paste reference notes here…"
          onChange={(e) => setPasteBody(e.target.value)}
          className="rounded border border-slate-700 bg-[#0D1016] px-2 py-1 text-[10px] text-slate-100"
        />
        <button
          type="button"
          onClick={handleAddNote}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800"
        >
          <FilePlus2 className="h-3 w-3" /> Add note
        </button>
      </div>

      {embedStatus && <p role="status" className="text-[10px] text-sky-300">{embedStatus}</p>}
      {error && <p role="alert" className="text-[10px] text-rose-300">{error}</p>}
      {feedback && <p role="status" className="text-[10px] text-emerald-300">{feedback}</p>}

      {visibleDocs.length > 0 ? (
        <div className="max-h-36 overflow-auto divide-y divide-slate-800 rounded border border-slate-800">
          {visibleDocs.map((doc) => (
            <div key={doc.id} className="flex items-center justify-between gap-2 px-2.5 py-1 text-[10px]">
              <div className="min-w-0 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={doc.enabled}
                  onChange={() =>
                    onChange(documents.map((item) => (item.id === doc.id ? { ...item, enabled: !item.enabled } : item)))
                  }
                  aria-label={`Include ${doc.name} in retrieval`}
                />
                <span className="truncate font-medium text-slate-200">{doc.name}</span>
                <span className="rounded border border-slate-700 px-1 text-[9px] text-slate-400">{doc.scope}</span>
                <span className="text-slate-500 tabular-nums">{formatBytes(doc.sizeBytes)}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleRemove(doc)}
                aria-label={`Remove ${doc.name}`}
                className="text-rose-300 hover:text-rose-200"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-slate-500">No local knowledge documents indexed yet. Add text/Markdown/code files or paste notes above.</p>
      )}

      <div className="rounded border border-slate-800 bg-[#0D1016] p-2 space-y-1.5">
        <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
          <Search className="h-3 w-3" />
          <span>Test retrieval &amp; citations</span>
          <input
            value={testQuery}
            onChange={(e) => setTestQuery(e.target.value)}
            placeholder="Type keywords to inspect matched chunks…"
            className="ml-1 flex-1 rounded border border-slate-700 bg-[#0B0F15] px-2 py-0.5 text-[10px] text-slate-100"
          />
        </label>
        {previewResult && (
          previewResult.hits.length > 0 ? (
            <div className="space-y-1 text-[10px]">
              {previewResult.hits.map((hit) => (
                <div key={`${hit.docId}-${hit.chunkIndex}`} className="rounded border border-slate-800 bg-[#0B0F15] p-1.5">
                  <div className="flex items-center justify-between text-emerald-300">
                    <span>{hit.docName} · lines {hit.lineStart}–{hit.lineEnd}</span>
                    <span className="text-slate-500 tabular-nums">
                      score {hit.score} (lex {hit.lexicalScore ?? 0} · vec {hit.vectorScore ?? 0})
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-slate-300">{hit.text}</p>
                </div>
              ))}
              {previewResult.truncated && (
                <p className="text-amber-300">Output truncated to {charBudget.toLocaleString()}-char budget.</p>
              )}
            </div>
          ) : (
            <p className="text-[10px] text-slate-500">No matching excerpts found for those keywords.</p>
          )
        )}
      </div>

      {confirmDialog}
    </section>
  );
};
