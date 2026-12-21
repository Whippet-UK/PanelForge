import React, { useRef, useState } from 'react';
import { Download, Eye, Layers, Sparkles, Trash2, Upload, Wand2 } from 'lucide-react';
import type {
  EnhancementOrder,
  ImageStudioCatalog,
  ReferenceSlotConfig,
  ReferenceSlotMode,
  VaryUpscaleMode,
} from '../../types/imageStudio';
import { removeTargetColorWithFeather } from '../../utils/backgroundRemoval';

interface ImageInputDeckProps {
  references: ReferenceSlotConfig[];
  varyUpscaleMode: VaryUpscaleMode;
  enhancementOrder: EnhancementOrder;
  activeGeneratedUrl: string | null;
  catalog: ImageStudioCatalog | null;
  onUpdateReference: (index: number, patch: Partial<ReferenceSlotConfig>) => void;
  onChangeVaryUpscale: (mode: VaryUpscaleMode) => void;
  onChangeEnhancementOrder: (order: EnhancementOrder) => void;
  onApplyDescribedPrompt: (prompt: string, negativeHint: string, suggestedPreset?: 'quality' | 'speed' | 'extreme_speed') => void;
  onStageCutoutToDesigner?: (dataUrl: string, label: string) => void;
  onSendImageToInpaint: (dataUrl: string) => void;
  onLogVisionEvent: (title: string, detail?: string, tone?: 'normal' | 'success' | 'warn' | 'error') => void;
}

type InputSubTab = 'references' | 'vary' | 'describe' | 'bg-remove';

export const ImageInputDeck: React.FC<ImageInputDeckProps> = ({
  references,
  varyUpscaleMode,
  enhancementOrder,
  activeGeneratedUrl,
  catalog,
  onUpdateReference,
  onChangeVaryUpscale,
  onChangeEnhancementOrder,
  onApplyDescribedPrompt,
  onStageCutoutToDesigner,
  onSendImageToInpaint,
  onLogVisionEvent,
}) => {
  const [subTab, setSubTab] = useState<InputSubTab>('references');

  // Describe Image state
  const [describeSource, setDescribeSource] = useState<string | null>(null);
  const [describeMode, setDescribeMode] = useState<'photo' | 'anime'>('photo');
  const [describeFocus, setDescribeFocus] = useState('');
  const [describeBusy, setDescribeBusy] = useState(false);
  const [describeResult, setDescribeResult] = useState<{
    description: string;
    negativeHint: string;
    suggestedPreset: 'quality' | 'speed' | 'extreme_speed';
    modelUsed: string;
    mmprojUsed: string;
  } | null>(null);
  const [describeError, setDescribeError] = useState<string | null>(null);
  const describeFileRef = useRef<HTMLInputElement | null>(null);

  // Standalone Flat BG Remover state
  const [bgSource, setBgSource] = useState<string | null>(null);
  const [bgOutput, setBgOutput] = useState<string | null>(null);
  const [autoCorner, setAutoCorner] = useState(true);
  const [targetHex, setTargetHex] = useState('#ffffff');
  const [tolerance, setTolerance] = useState(36);
  const [feather, setFeather] = useState(4);
  const [bgBusy, setBgBusy] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const bgFileRef = useRef<HTMLInputElement | null>(null);

  const readFileAsDataUrl = (file: File, onLoaded: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRunDescribe = async () => {
    const src = describeSource || activeGeneratedUrl;
    if (!src) {
      setDescribeError('Upload an image or generate an image first.');
      return;
    }
    setDescribeBusy(true);
    setDescribeError(null);
    onLogVisionEvent('Running Describe Image', `Mode: ${describeMode}`, 'normal');
    try {
      const resp = await fetch('/api/image-studio/describe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: src,
          mode: describeMode,
          ...(describeFocus.trim() ? { focusHint: describeFocus.trim() } : {}),
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(typeof payload.error === 'string' ? payload.error : `HTTP ${resp.status}`);
      setDescribeResult({
        description: payload.description || '',
        negativeHint: payload.negativeHint || '',
        suggestedPreset: payload.suggestedPreset || 'quality',
        modelUsed: payload.modelUsed || 'local-vision',
        mmprojUsed: payload.mmprojUsed || 'mmproj',
      });
      onLogVisionEvent('Image described cleanly', `Model: ${payload.modelUsed ?? 'Vision GGUF'}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Vision describe failed.';
      setDescribeError(msg);
      onLogVisionEvent('Describe Image failed', msg, 'error');
    } finally {
      setDescribeBusy(false);
    }
  };

  const handleRunBgRemoval = async () => {
    const src = bgSource || activeGeneratedUrl;
    if (!src) {
      setBgError('Upload or load an active image first.');
      return;
    }
    setBgBusy(true);
    setBgError(null);
    try {
      const cutUrl = await removeTargetColorWithFeather(src, {
        autoCornerSample: autoCorner,
        targetHex,
        tolerance,
        feather,
      });
      setBgOutput(cutUrl);
      onLogVisionEvent('Background cutout complete', `Tolerance ${tolerance}, feather ${feather}px`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cutout failed.';
      setBgError(msg);
      onLogVisionEvent('Background cutout failed', msg, 'error');
    } finally {
      setBgBusy(false);
    }
  };

  const handlePickPixelColor = (e: React.MouseEvent<HTMLImageElement>) => {
    const imgEl = e.currentTarget;
    const rect = imgEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const canvas = document.createElement('canvas');
    canvas.width = imgEl.naturalWidth || imgEl.width;
    canvas.height = imgEl.naturalHeight || imgEl.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(imgEl, 0, 0);
    const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(nx * canvas.width)));
    const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(ny * canvas.height)));
    const d = ctx.getImageData(px, py, 1, 1).data;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    setTargetHex(`#${toHex(d[0])}${toHex(d[1])}${toHex(d[2])}`);
    setAutoCorner(false);
  };

  const visionCapableModels = (catalog?.jinkyModels ?? []).filter((m) => m.hasMmprojMatch);

  return (
    <div className="bg-[#11151C] border border-slate-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex flex-wrap items-center gap-1" role="tablist">
          {(
            [
              { id: 'references', label: '4-Slot References' },
              { id: 'vary', label: 'Vary & Upscale' },
              { id: 'describe', label: 'Describe Image' },
              { id: 'bg-remove', label: 'BG Remover' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === t.id
                  ? 'bg-red-600 text-white'
                  : 'bg-[#0A0C10] text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-slate-400">
          {subTab === 'references'
            ? `${references.filter((r) => r.enabled && r.imageDataUrl).length}/4 active`
            : subTab === 'vary'
              ? varyUpscaleMode
              : subTab === 'describe'
                ? `${visionCapableModels.length} vision GGUFs ready`
                : 'Flat alpha cutout'}
        </span>
      </div>

      {/* Tab 1: 4-Slot Reference System */}
      {subTab === 'references' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {references.map((slot, idx) => {
            const nodeMissing =
              (slot.mode === 'ImagePrompt' && catalog?.online && !catalog.capabilities.ipadapter) ||
              ((slot.mode === 'PyraCanny' || slot.mode === 'CPDS') && catalog?.online && !catalog.capabilities.controlnet) ||
              (slot.mode === 'FaceSwap' && catalog?.online && !catalog.capabilities.reactor);
            return (
              <div key={slot.id} className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slot.enabled}
                      onChange={(e) => onUpdateReference(idx, { enabled: e.target.checked })}
                      className="accent-red-500"
                    />
                    <span>Slot {idx + 1}</span>
                  </label>
                  <select
                    value={slot.mode}
                    onChange={(e) => onUpdateReference(idx, { mode: e.target.value as ReferenceSlotMode })}
                    className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-200"
                  >
                    <option value="ImagePrompt">ImagePrompt</option>
                    <option value="FaceSwap">FaceSwap</option>
                    <option value="PyraCanny">PyraCanny</option>
                    <option value="CPDS">CPDS</option>
                  </select>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded border border-slate-800 bg-[#11151C] flex items-center justify-center">
                    {slot.imageDataUrl ? (
                      <img
                        src={slot.imageDataUrl}
                        alt={`Reference slot ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-slate-600">Empty</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#161B24] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer">
                        <Upload className="h-3 w-3" />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              readFileAsDataUrl(f, (url) =>
                                onUpdateReference(idx, { imageDataUrl: url, label: f.name, enabled: true }),
                              );
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                      {activeGeneratedUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateReference(idx, {
                              imageDataUrl: activeGeneratedUrl,
                              label: 'Active render',
                              enabled: true,
                            })
                          }
                          className="rounded border border-slate-700 bg-[#161B24] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                        >
                          Use Render
                        </button>
                      )}
                      {slot.imageDataUrl && (
                        <button
                          type="button"
                          onClick={() => onUpdateReference(idx, { imageDataUrl: null, enabled: false, label: '' })}
                          className="rounded border border-slate-800 p-1 text-slate-400 hover:text-red-300 cursor-pointer"
                          title="Clear slot"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 font-mono tabular-nums">
                      <label className="flex flex-col">
                        <span>Wt {slot.weight.toFixed(2)}</span>
                        <input
                          type="range"
                          min={0.1}
                          max={1.5}
                          step={0.05}
                          value={slot.weight}
                          onChange={(e) => onUpdateReference(idx, { weight: Number(e.target.value) })}
                          className="accent-red-500"
                        />
                      </label>
                      <label className="flex flex-col">
                        <span>Stop {slot.stopAt.toFixed(2)}</span>
                        <input
                          type="range"
                          min={0.1}
                          max={1.0}
                          step={0.05}
                          value={slot.stopAt}
                          onChange={(e) => onUpdateReference(idx, { stopAt: Number(e.target.value) })}
                          className="accent-red-500"
                        />
                      </label>
                    </div>
                  </div>
                </div>
                {nodeMissing && (
                  <p className="text-[10px] text-amber-300">
                    Optional ComfyUI node for {slot.mode} is not installed yet — slot will be skipped safely if queued.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Vary & Upscale */}
      {subTab === 'vary' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-200">Vary &amp; Upscale Mode</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'disabled', label: 'Disabled' },
                  { id: 'vary_subtle', label: 'Vary (Subtle · 0.35)' },
                  { id: 'vary_strong', label: 'Vary (Strong · 0.65)' },
                  { id: 'upscale_1_5x', label: 'Upscale (1.5×)' },
                  { id: 'upscale_2x', label: 'Upscale (2× Model)' },
                  { id: 'upscale_fast_2x', label: 'Upscale (Fast 2×)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeVaryUpscale(opt.id)}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                    varyUpscaleMode === opt.id
                      ? 'border-red-500 bg-red-600/15 text-red-200'
                      : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-200">Enhancement Processing Order</label>
            <div className="space-y-1.5">
              {(
                [
                  {
                    id: 'before',
                    label: 'Before First Enhancement',
                    desc: 'Runs FaceSwap & Sharpen before final Upscale pass.',
                  },
                  {
                    id: 'after',
                    label: 'After Last Enhancement',
                    desc: 'Upscales base render first, then applies FaceSwap & Sharpen cleanly (recommended).',
                  },
                ] as const
              ).map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onChangeEnhancementOrder(ord.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    enhancementOrder === ord.id
                      ? 'border-red-500 bg-red-600/15 text-red-100'
                      : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{ord.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{ord.desc}</div>
                </button>
              ))}
            </div>
            {(varyUpscaleMode === 'vary_subtle' || varyUpscaleMode === 'vary_strong') && (
              <p className="text-[11px] text-slate-400">
                Vary uses the image loaded in the Inpaint tab as its source image (no mask required).
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Describe Image (Qwen VL / Gemma 4 / Qwen 3.5) */}
      {subTab === 'describe' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => describeFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Image</span>
              </button>
              <input
                ref={describeFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readFileAsDataUrl(f, setDescribeSource);
                  e.target.value = '';
                }}
                className="hidden"
              />
              {activeGeneratedUrl && (
                <button
                  type="button"
                  onClick={() => setDescribeSource(activeGeneratedUrl)}
                  className="rounded-lg border border-slate-700 bg-[#161B24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Use Active Render
                </button>
              )}
              <div className="flex items-center rounded-lg border border-slate-800 bg-[#0A0C10] p-0.5">
                {(['photo', 'anime'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDescribeMode(m)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize cursor-pointer ${
                      describeMode === m ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={describeBusy || !(describeSource || activeGeneratedUrl)}
              onClick={handleRunDescribe}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{describeBusy ? 'Describing…' : 'Describe Image'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={describeFocus}
              maxLength={180}
              onChange={(e) => setDescribeFocus(e.target.value)}
              placeholder="Optional focus hint (e.g., outfit texture, lighting, camera angle)"
              aria-label="Optional vision description focus hint"
              className="flex-1 min-w-52 rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 focus:border-red-500/60 focus:outline-none"
            />
            {(describeSource || describeResult || describeError) && (
              <button
                type="button"
                onClick={() => {
                  setDescribeSource(null);
                  setDescribeResult(null);
                  setDescribeError(null);
                  setDescribeFocus('');
                }}
                className="rounded-lg border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="text-[11px] text-slate-400">
            Local Vision Runtime:{' '}
            {catalog?.jinkyReady ? (
              catalog.jinkyMmprojPath ? (
                <span className="text-emerald-300">
                  Ready ({catalog.jinkyActiveModel} + --mmproj)
                </span>
              ) : (
                <span className="text-amber-300">
                  {catalog.jinkyActiveModel} is running without --mmproj (switch to Qwen2.5-VL-7B, Qwen3.5-9B, Gemma-4-E4B, or Gemma-3-12B in Jinky)
                </span>
              )
            ) : (
              <span>
                Start Jinky with Qwen2.5-VL-7B, Qwen3.5-9B, Gemma-4-E4B, or Gemma-3-12B (auto-pairs --mmproj).
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-3 items-start">
            <div className="h-36 w-full overflow-hidden rounded-lg border border-slate-800 bg-[#0A0C10] flex items-center justify-center">
              {describeSource || activeGeneratedUrl ? (
                <img
                  src={describeSource || activeGeneratedUrl || ''}
                  alt="Vision describe source"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs text-slate-500">No image</span>
              )}
            </div>
            <div className="space-y-2">
              {describeError && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2.5 text-xs text-red-300">
                  {describeError}
                </div>
              )}
              {describeResult ? (
                <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <span>Model: <strong className="text-emerald-300">{describeResult.modelUsed}</strong></span>
                    <span>Projector: <strong className="text-cyan-300">{describeResult.mmprojUsed}</strong></span>
                  </div>
                  <div className="text-xs text-slate-200 leading-relaxed">{describeResult.description}</div>
                  {describeResult.negativeHint && (
                    <div className="text-[11px] text-slate-400">Negative hint: {describeResult.negativeHint}</div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onApplyDescribedPrompt(describeResult.description, describeResult.negativeHint)}
                      className="rounded-lg border border-slate-700 bg-[#161B24] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      Insert Prompt Only
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyDescribedPrompt(
                          describeResult.description,
                          describeResult.negativeHint,
                          describeResult.suggestedPreset,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Apply Prompt + Tune ({describeResult.suggestedPreset})</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Upload any reference photo or anime frame and click Describe Image to draft an accurate prompt using your local vision model.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Standalone Flat Background Remover */}
      {subTab === 'bg-remove' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => bgFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Image</span>
              </button>
              <input
                ref={bgFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setBgOutput(null);
                    readFileAsDataUrl(f, setBgSource);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
              {activeGeneratedUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setBgOutput(null);
                    setBgSource(activeGeneratedUrl);
                  }}
                  className="rounded-lg border border-slate-700 bg-[#161B24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  Use Active Render
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={bgBusy || !(bgSource || activeGeneratedUrl)}
              onClick={handleRunBgRemoval}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>{bgBusy ? 'Removing…' : 'Remove Background'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCorner}
                onChange={(e) => setAutoCorner(e.target.checked)}
                className="accent-red-500"
              />
              <span>Auto-sample edge color</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <span>Target Color</span>
              <input
                type="color"
                value={targetHex}
                onChange={(e) => {
                  setTargetHex(e.target.value);
                  setAutoCorner(false);
                }}
                className="h-6 w-8 rounded border border-slate-700 bg-[#0A0C10]"
              />
              <span className="font-mono text-[11px] text-slate-400">{targetHex}</span>
            </label>
            <label className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span>Tol {tolerance}</span>
              <input
                type="range"
                min={4}
                max={140}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-24 accent-red-500"
              />
            </label>
            <label className="inline-flex items-center gap-2 font-mono tabular-nums">
              <span>Feather {feather}px</span>
              <input
                type="range"
                min={0}
                max={12}
                value={feather}
                onChange={(e) => setFeather(Number(e.target.value))}
                className="w-20 accent-red-500"
              />
            </label>
          </div>

          {bgError && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-2 text-xs text-red-300">{bgError}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-2">
              <div className="text-[10px] text-slate-400 mb-1">Source (click pixel to sample target color)</div>
              <div className="h-40 flex items-center justify-center overflow-hidden rounded bg-[#0D1016]">
                {bgSource || activeGeneratedUrl ? (
                  <img
                    src={bgSource || activeGeneratedUrl || ''}
                    alt="Background removal source"
                    referrerPolicy="no-referrer"
                    onClick={handlePickPixelColor}
                    className="max-h-full max-w-full object-contain cursor-crosshair"
                  />
                ) : (
                  <span className="text-xs text-slate-600">Load image</span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-2">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] text-slate-400">Cutout Result (Transparent Alpha)</span>
                {bgOutput && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSendImageToInpaint(bgOutput)}
                      className="text-[10px] text-slate-300 hover:text-white underline cursor-pointer"
                    >
                      Inpaint
                    </button>
                    {onStageCutoutToDesigner && (
                      <button
                        type="button"
                        onClick={() => onStageCutoutToDesigner(bgOutput, 'Image Studio Cutout')}
                        className="inline-flex items-center gap-1 text-[10px] text-emerald-300 hover:text-emerald-200 cursor-pointer"
                      >
                        <Layers className="h-3 w-3" />
                        <span>Designer</span>
                      </button>
                    )}
                    <a
                      href={bgOutput}
                      download={`jinkymark-cutout-${Date.now()}.png`}
                      className="inline-flex items-center gap-1 text-[10px] text-red-300 hover:text-red-200"
                    >
                      <Download className="h-3 w-3" />
                      <span>PNG</span>
                    </a>
                  </div>
                )}
              </div>
              <div
                className="h-40 flex items-center justify-center overflow-hidden rounded"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #161B24 25%, transparent 25%), linear-gradient(-45deg, #161B24 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #161B24 75%), linear-gradient(-45deg, transparent 75%, #161B24 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                  backgroundColor: '#0D1016',
                }}
              >
                {bgOutput ? (
                  <img
                    src={bgOutput}
                    alt="Transparent cutout output"
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-500">Click Remove Background</span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
