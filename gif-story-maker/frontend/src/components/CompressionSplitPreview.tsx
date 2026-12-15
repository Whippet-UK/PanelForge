import React, { useState } from 'react';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import type { CompressionPreviewResult } from '../types';

interface CompressionSplitPreviewProps {
  preview: CompressionPreviewResult | null;
  busy: boolean;
  onRefresh: () => void;
}

export const CompressionSplitPreview: React.FC<CompressionSplitPreviewProps> = ({
  preview,
  busy,
  onRefresh,
}) => {
  const [splitPct, setSplitPct] = useState(50);

  return (
    <div className="space-y-2.5 border-t border-slate-800/90 pt-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-semibold text-slate-200">Side-by-Side Compression Preview</h4>
          <p className="text-[11px] text-slate-400">
            Drag split divider to inspect raw frame (left) against two-pass palette output (right)
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
          <span>{busy ? 'Sampling...' : 'Sample Frame'}</span>
        </button>
      </div>

      {preview ? (
        <div className="space-y-2">
          <div className="relative h-44 w-full overflow-hidden rounded-md border border-slate-800 bg-[#07090D] select-none">
            <img
              src={preview.quantized_url}
              alt="Quantized GIF preview"
              className="absolute inset-0 h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <img
                src={preview.raw_url}
                alt="Raw source frame"
                className="h-full w-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div
              className="absolute inset-y-0 w-0.5 bg-amber-400"
              style={{ left: `${splitPct}%` }}
            >
              <div className="absolute top-1/2 -left-3 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border border-amber-400 bg-[#0B0D12] text-amber-300 shadow">
                <SlidersHorizontal className="w-3 h-3" />
              </div>
            </div>
            <span className="absolute left-2 top-2 bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 rounded">
              Raw PNG ({(preview.raw_bytes / 1024).toFixed(1)} KB)
            </span>
            <span className="absolute right-2 top-2 bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 rounded">
              Palette GIF ({(preview.quantized_frame_bytes / 1024).toFixed(1)} KB)
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={95}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            aria-label="Compression comparison split position"
            className="w-full accent-amber-500 cursor-ew-resize"
          />
        </div>
      ) : (
        <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-slate-800 bg-[#090B10] text-xs text-slate-500">
          Select a panel with media and click Sample Frame to inspect palette quantization.
        </div>
      )}
    </div>
  );
};
