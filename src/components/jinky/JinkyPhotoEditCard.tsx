import React, { useMemo, useState } from 'react';
import { Image as ImageIcon, Loader2, RotateCcw, Sparkles, Square } from 'lucide-react';
import {
  JINKY_PHOTO_ROLE_LABELS,
  buildImageStudioEditPayload,
  computeMatchedDimensions,
  type JinkyAttachedPhoto,
  type JinkyPhotoRole,
  type JinkyPhotoSummary,
} from '../../utils/jinkyPhotoAttachments';

interface GeneratedOutput {
  dataUrl: string;
  filename: string;
  assetId?: string;
  assetVersion?: number;
}

interface JinkyPhotoEditCardProps {
  initialPrompt: string;
  photos: JinkyPhotoSummary[];
  initialStrength?: number;
  onUseAsBase?: (photo: JinkyAttachedPhoto) => void;
  onActivity?: (title: string, detail?: string, tone?: 'normal' | 'success' | 'error') => void;
}

export const JinkyPhotoEditCard: React.FC<JinkyPhotoEditCardProps> = ({
  initialPrompt,
  photos: rawPhotos,
  initialStrength = 0.35,
  onUseAsBase,
  onActivity,
}) => {
  const usablePhotos = useMemo(
    () => rawPhotos.filter((p): p is JinkyAttachedPhoto => typeof p.dataUrl === 'string' && p.dataUrl.length > 0),
    [rawPhotos],
  );
  const [rolesById, setRolesById] = useState<Record<string, JinkyPhotoRole>>(() => {
    const map: Record<string, JinkyPhotoRole> = {};
    for (const p of usablePhotos) map[p.id] = p.role;
    return map;
  });
  const activePhotos = useMemo(
    () => usablePhotos.map((p) => ({ ...p, role: rolesById[p.id] ?? p.role })),
    [usablePhotos, rolesById],
  );
  const basePhoto = useMemo(() => activePhotos.find((p) => p.role === 'base') ?? null, [activePhotos]);
  const hasStyleOrStructureRef = useMemo(
    () => activePhotos.some((p) => (!basePhoto || p.id !== basePhoto.id) && (p.role === 'style-ref' || p.role === 'structure')),
    [activePhotos, basePhoto],
  );
  const hasFaceRef = useMemo(
    () => activePhotos.some((p) => (!basePhoto || p.id !== basePhoto.id) && p.role === 'face-ref'),
    [activePhotos, basePhoto],
  );

  const matched = useMemo(
    () => computeMatchedDimensions(basePhoto?.width ?? 1024, basePhoto?.height ?? 1024, 1024),
    [basePhoto?.width, basePhoto?.height],
  );

  const [editPrompt, setEditPrompt] = useState(initialPrompt);
  const [negativePrompt, setNegativePrompt] = useState('');
  const [strength, setStrength] = useState(Math.max(0.15, Math.min(0.68, initialStrength)));
  const [refWeight, setRefWeight] = useState(0.7);
  const [width, setWidth] = useState(matched.width);
  const [height, setHeight] = useState(matched.height);
  const [steps, setSteps] = useState(25);
  const [cfg, setCfg] = useState(6.5);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [result, setResult] = useState<GeneratedOutput | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);

  if (usablePhotos.length === 0) {
    return (
      <div className="mt-3 rounded-lg border border-slate-700/80 bg-[#0B0F15] p-3 text-[11px] text-slate-400">
        Uploaded image bytes are kept in memory for the current session only. Re-attach your photo(s) in the prompt box below to edit them again.
      </div>
    );
  }

  const strengthLabel = strength <= 0.25 ? 'Very subtle' : strength <= 0.42 ? 'Subtle edit' : strength <= 0.56 ? 'Balanced edit' : 'Strong edit';

  const setPhotoRole = (id: string, nextRole: JinkyPhotoRole) => {
    setRolesById((prev) => {
      const updated: Record<string, JinkyPhotoRole> = { ...prev, [id]: nextRole };
      if (nextRole === 'base') {
        for (const p of usablePhotos) {
          if (p.id !== id && (updated[p.id] ?? p.role) === 'base') {
            updated[p.id] = 'style-ref';
          }
        }
      }
      return updated;
    });
  };

  const runPhotoEdit = async () => {
    if (!editPrompt.trim() || running) return;
    setRunning(true);
    setError('');
    setResult(null);
    setElapsedSec(null);
    setStatusMessage('Sending photo edit to Image Studio (ComfyUI)…');
    const started = Date.now();
    onActivity?.('Photo edit started', `${activePhotos.length} photo(s) · strength ${strength.toFixed(2)}${hasFaceRef ? ' · FaceSwap' : ''}`, 'normal');
    try {
      const payload = buildImageStudioEditPayload(activePhotos, {
        prompt: editPrompt,
        negativePrompt,
        strength,
        referenceWeight: refWeight,
        width,
        height,
        steps,
        cfg,
      });
      const response = await fetch('/api/image-studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok || !Array.isArray(data.images) || !data.images[0]?.dataUrl) {
        throw new Error(typeof data?.error === 'string' ? data.error : `Image Studio returned HTTP ${response.status}.`);
      }
      const output: GeneratedOutput = {
        dataUrl: data.images[0].dataUrl,
        filename: String(data.images[0].filename || 'jinky_photo_edit.png'),
        assetId: typeof data.images[0].assetId === 'string' ? data.images[0].assetId : undefined,
        assetVersion: typeof data.images[0].assetVersion === 'number' ? data.images[0].assetVersion : undefined,
      };
      const secs = Number(((Date.now() - started) / 1000).toFixed(1));
      setResult(output);
      setElapsedSec(secs);
      setStatusMessage(
        output.assetId
          ? `Done in ${secs}s · Saved to Shared Asset Registry (${output.assetId}@v${output.assetVersion ?? 1}).`
          : `Done in ${secs}s.`,
      );
      onActivity?.('Photo edit completed', `${output.filename} · ${secs}s`, 'success');
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Photo edit failed.';
      setError(msg);
      setStatusMessage('');
      onActivity?.('Photo edit failed', msg, 'error');
    } finally {
      setRunning(false);
    }
  };

  const cancelEdit = async () => {
    setStatusMessage('Cancelling Image Studio job…');
    try {
      await fetch('/api/image-studio/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    } catch {
      // ignore cancel errors if backend is unreachable
    }
  };

  const handleUseAsBase = () => {
    if (!result || !onUseAsBase) return;
    onUseAsBase({
      id: `edited-${Date.now()}`,
      name: result.filename,
      mimeType: 'image/png',
      sizeBytes: Math.round((result.dataUrl.length * 3) / 4),
      width,
      height,
      dataUrl: result.dataUrl,
      role: 'base',
    });
  };

  return (
    <section className="mt-3 rounded-lg border border-sky-700/50 bg-[#0B0F15] p-3 space-y-2.5" aria-label="Photo edit and reference swap">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span>Photo Edit {hasFaceRef ? '· Face Swap' : hasStyleOrStructureRef ? '· Reference Match' : '· Image-to-Image'}</span>
        </div>
        <span className="text-[10px] text-slate-400">{width}×{height} · {steps} steps · CFG {cfg}</span>
      </div>

      <div className="flex flex-wrap gap-2">
        {activePhotos.map((photo) => (
          <div key={photo.id} className="flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#121721] p-1.5">
            <img
              src={photo.dataUrl}
              alt={photo.name}
              className="h-12 w-12 rounded object-cover border border-slate-700/60"
            />
            <div className="min-w-0 space-y-1">
              <div className="max-w-[130px] truncate text-[10px] font-medium text-slate-200" title={photo.name}>
                {photo.name}
              </div>
              <select
                value={photo.role}
                disabled={running}
                aria-label={`Role for ${photo.name}`}
                onChange={(e) => setPhotoRole(photo.id, e.target.value as JinkyPhotoRole)}
                className="rounded border border-slate-700 bg-[#0B0F15] px-1.5 py-0.5 text-[9px] text-slate-200"
              >
                {(Object.keys(JINKY_PHOTO_ROLE_LABELS) as JinkyPhotoRole[]).map((role) => (
                  <option key={role} value={role}>{JINKY_PHOTO_ROLE_LABELS[role]}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>

      <label className="block text-[10px] text-slate-300">
        Edit instructions
        <textarea
          value={editPrompt}
          disabled={running}
          rows={2}
          maxLength={6000}
          onChange={(e) => setEditPrompt(e.target.value)}
          className="mt-1 w-full rounded border border-slate-700 bg-[#121721] p-2 text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-60"
        />
      </label>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {basePhoto && (
          <label className="block text-[10px] text-slate-300">
            <div className="flex items-center justify-between">
              <span>Edit strength (denoise)</span>
              <span className="font-mono text-sky-300">{strength.toFixed(2)} · {strengthLabel}</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.68}
              step={0.01}
              value={strength}
              disabled={running}
              onChange={(e) => setStrength(Number(e.target.value))}
              className="mt-1 w-full accent-sky-500"
            />
          </label>
        )}
        {hasStyleOrStructureRef && (
          <label className="block text-[10px] text-slate-300">
            <div className="flex items-center justify-between">
              <span>Reference influence</span>
              <span className="font-mono text-sky-300">{refWeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.2}
              step={0.05}
              value={refWeight}
              disabled={running}
              onChange={(e) => setRefWeight(Number(e.target.value))}
              className="mt-1 w-full accent-sky-500"
            />
          </label>
        )}
      </div>

      <details className="rounded border border-slate-800 bg-[#10151D] px-2.5 py-1.5">
        <summary className="cursor-pointer text-[10px] text-slate-400 hover:text-slate-200">
          Advanced settings (negative prompt, size, steps, CFG)
        </summary>
        <div className="mt-2 space-y-2">
          <label className="block text-[10px] text-slate-300">
            Negative prompt (optional)
            <input
              value={negativePrompt}
              disabled={running}
              maxLength={4000}
              onChange={(e) => setNegativePrompt(e.target.value)}
              placeholder="blurry, distorted face, extra fingers…"
              className="mt-0.5 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1 text-[10px] text-slate-200"
            />
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="text-[10px] text-slate-300">Width
              <input type="number" min={512} max={1280} step={8} value={width} disabled={running} onChange={(e) => setWidth(Number(e.target.value) || matched.width)} className="mt-0.5 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1 text-[10px] text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-300">Height
              <input type="number" min={512} max={1280} step={8} value={height} disabled={running} onChange={(e) => setHeight(Number(e.target.value) || matched.height)} className="mt-0.5 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1 text-[10px] text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-300">Steps
              <input type="number" min={1} max={50} value={steps} disabled={running} onChange={(e) => setSteps(Number(e.target.value) || 25)} className="mt-0.5 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1 text-[10px] text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-300">CFG
              <input type="number" min={1} max={25} step={0.5} value={cfg} disabled={running} onChange={(e) => setCfg(Number(e.target.value) || 6.5)} className="mt-0.5 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1 text-[10px] text-slate-200" />
            </label>
          </div>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={running || !editPrompt.trim()}
          onClick={() => void runPhotoEdit()}
          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600/80 bg-emerald-950/60 px-3 py-1.5 text-[11px] font-medium text-emerald-100 hover:bg-emerald-900/70 disabled:opacity-40"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
          {running ? 'Editing photo…' : 'Edit photo (Approve & run)'}
        </button>
        {running && (
          <button
            type="button"
            onClick={() => void cancelEdit()}
            className="inline-flex items-center gap-1 rounded-md border border-rose-700 px-2.5 py-1.5 text-[10px] text-rose-200 hover:bg-rose-950/60"
          >
            <Square className="h-3 w-3" /> Cancel
          </button>
        )}
        <span className="text-[10px] text-slate-500">
          Runs via local ComfyUI Image Studio{hasFaceRef ? ' (ReActorFaceSwap)' : ''}. For pixel-exact masking, paint a mask in Image Studio.
        </span>
      </div>

      {statusMessage && <p className="text-[10px] text-slate-300">{statusMessage}</p>}
      {error && (
        <p role="alert" className="rounded border border-rose-800/60 bg-rose-950/30 px-2.5 py-1.5 text-[10px] text-rose-300">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-2 rounded-md border border-emerald-800/50 bg-[#0D131A] p-2.5">
          <div className="grid gap-2 sm:grid-cols-2">
            {basePhoto && (
              <figure className="space-y-1">
                <img src={basePhoto.dataUrl} alt="Original base photo" className="max-h-72 w-full rounded border border-slate-700 object-contain bg-black/30" />
                <figcaption className="text-[10px] text-slate-400">Before · {basePhoto.name}</figcaption>
              </figure>
            )}
            <figure className={basePhoto ? 'space-y-1' : 'space-y-1 sm:col-span-2'}>
              <img src={result.dataUrl} alt="Edited photo output" className="max-h-72 w-full rounded border border-emerald-700/60 object-contain bg-black/30" />
              <figcaption className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300">
                <span>After · {result.filename}{elapsedSec !== null ? ` (${elapsedSec}s)` : ''}</span>
                <div className="flex items-center gap-2">
                  {onUseAsBase && (
                    <button
                      type="button"
                      onClick={handleUseAsBase}
                      className="inline-flex items-center gap-1 rounded border border-sky-600/70 bg-sky-950/50 px-2 py-0.5 text-[10px] text-sky-200 hover:bg-sky-900/60"
                    >
                      <RotateCcw className="h-2.5 w-2.5" /> Use as new base
                    </button>
                  )}
                  <a href={result.dataUrl} download={result.filename} className="text-sky-300 underline">
                    Save PNG
                  </a>
                </div>
              </figcaption>
            </figure>
          </div>
        </div>
      )}
    </section>
  );
};
