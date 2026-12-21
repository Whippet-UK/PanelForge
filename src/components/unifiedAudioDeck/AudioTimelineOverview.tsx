import { useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { UnifiedAudioDeckTimelineClip, UnifiedAudioDeckTimelineTrack } from '../../types/unifiedAudioDeck';
import {
  computeTimelineDurationMs,
  formatTimecodeMs,
  getClipDurationMs,
  snapMsToGrid,
  type AudioDeckAssetSummary,
} from '../../utils/audioDeckHelpers';

interface AudioTimelineOverviewProps {
  tracks: UnifiedAudioDeckTimelineTrack[];
  assets: AudioDeckAssetSummary[];
  playheadMs: number;
  snapGridMs: number;
  onPlayheadChange: (ms: number) => void;
  onSnapGridChange: (gridMs: number) => void;
  onMoveClip: (trackId: string, clipId: string, nextStartMs: number) => void;
  onSplitAtPlayhead: () => void;
  canSplitAtPlayhead: boolean;
}

const ROLE_COLORS: Record<UnifiedAudioDeckTimelineTrack['role'], string> = {
  narration: 'bg-cyan-700/80 border-cyan-400/70 text-cyan-50',
  dialogue: 'bg-emerald-700/80 border-emerald-400/70 text-emerald-50',
  music: 'bg-indigo-700/80 border-indigo-400/70 text-indigo-50',
  ambience: 'bg-teal-700/80 border-teal-400/70 text-teal-50',
  effects: 'bg-amber-700/80 border-amber-400/70 text-amber-50',
  other: 'bg-slate-600/80 border-slate-400/70 text-slate-50',
};

interface DragState {
  trackId: string;
  clipId: string;
  initialClientX: number;
  initialStartMs: number;
  laneWidthPx: number;
  previewStartMs: number;
}

export function AudioTimelineOverview({
  tracks,
  assets,
  playheadMs,
  snapGridMs,
  onPlayheadChange,
  onSnapGridChange,
  onMoveClip,
  onSplitAtPlayhead,
  canSplitAtPlayhead,
}: AudioTimelineOverviewProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const totalMs = useMemo(() => {
    const contentEnd = computeTimelineDurationMs(tracks);
    return Math.max(10000, Math.ceil((Math.max(contentEnd, playheadMs) + 2000) / 5000) * 5000);
  }, [tracks, playheadMs]);

  const ticks = useMemo(() => {
    const stepMs = totalMs <= 20000 ? 2000 : totalMs <= 60000 ? 5000 : totalMs <= 180000 ? 15000 : 30000;
    const list: number[] = [];
    for (let ms = 0; ms <= totalMs; ms += stepMs) list.push(ms);
    return list;
  }, [totalMs]);

  const assetNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const asset of assets) {
      map.set(`${asset.assetId}@${asset.version}`, asset.name);
    }
    return map;
  }, [assets]);

  const scrubFromClientX = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onPlayheadChange(snapMsToGrid(ratio * totalMs, snapGridMs));
  };

  const handleClipPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
    track: UnifiedAudioDeckTimelineTrack,
    clip: UnifiedAudioDeckTimelineClip,
  ) => {
    if (track.locked) return;
    event.stopPropagation();
    const lane = event.currentTarget.parentElement;
    if (!lane) return;
    const rect = lane.getBoundingClientRect();
    if (rect.width <= 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      trackId: track.id,
      clipId: clip.id,
      initialClientX: event.clientX,
      initialStartMs: clip.startMs,
      laneWidthPx: rect.width,
      previewStartMs: clip.startMs,
    });
  };

  const handleClipPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag || drag.laneWidthPx <= 0) return;
    const deltaPx = event.clientX - drag.initialClientX;
    const deltaMs = (deltaPx / drag.laneWidthPx) * totalMs;
    const nextStartMs = snapMsToGrid(drag.initialStartMs + deltaMs, snapGridMs);
    setDrag(current => (current ? { ...current, previewStartMs: nextStartMs } : null));
  };

  const handleClipPointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const { trackId, clipId, initialStartMs, previewStartMs } = drag;
    setDrag(null);
    if (previewStartMs !== initialStartMs) {
      onMoveClip(trackId, clipId, previewStartMs);
    }
  };

  const playheadPercent = Math.max(0, Math.min(100, (playheadMs / totalMs) * 100));

  return (
    <div className="space-y-2 rounded-lg border border-slate-800 bg-[#090D13] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span className="font-semibold text-slate-200">Timeline Map</span>
          <span className="font-mono text-cyan-300">Playhead {formatTimecodeMs(playheadMs)}</span>
          <span className="text-slate-500">· Span {formatTimecodeMs(totalMs)}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
            Snap grid
            <select
              className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[10px] text-slate-200 focus:border-red-500 focus:outline-none"
              value={snapGridMs}
              onChange={event => onSnapGridChange(Number(event.target.value) || 0)}
              aria-label="Timeline snap grid"
            >
              <option value={0}>Off</option>
              <option value={100}>0.1 s</option>
              <option value={250}>0.25 s</option>
              <option value={500}>0.5 s</option>
              <option value={1000}>1.0 s</option>
            </select>
          </label>
          <button
            type="button"
            className="rounded border border-slate-700 bg-[#171D27] px-2.5 py-1 text-[10px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            disabled={!canSplitAtPlayhead}
            onClick={onSplitAtPlayhead}
            title="Split any unlocked clip crossed by the current playhead line"
          >
            Split at playhead
          </button>
        </div>
      </div>

      <p className="text-[10px] text-slate-500">
        Click the time ruler to move the playhead. Drag any clip bar left or right to reposition it on its track; changes join Undo / Redo.
      </p>

      <div className="overflow-x-auto">
        <div className="min-w-[560px] space-y-1.5">
          {/* Time Ruler */}
          <div className="grid grid-cols-[136px_1fr] items-end gap-2">
            <span className="text-[10px] uppercase tracking-wider text-slate-500">Track</span>
            <div
              ref={rulerRef}
              role="slider"
              tabIndex={0}
              aria-label="Timeline playhead ruler"
              aria-valuemin={0}
              aria-valuemax={totalMs}
              aria-valuenow={Math.round(playheadMs)}
              className="relative h-6 cursor-pointer rounded border border-slate-800 bg-[#0D131C]"
              onClick={event => scrubFromClientX(event.clientX, event.currentTarget)}
              onKeyDown={event => {
                const step = snapGridMs > 0 ? snapGridMs : 500;
                if (event.key === 'ArrowRight') {
                  event.preventDefault();
                  onPlayheadChange(Math.min(totalMs, playheadMs + step));
                } else if (event.key === 'ArrowLeft') {
                  event.preventDefault();
                  onPlayheadChange(Math.max(0, playheadMs - step));
                } else if (event.key === 'Home') {
                  event.preventDefault();
                  onPlayheadChange(0);
                }
              }}
            >
              {ticks.map(tick => (
                <div
                  key={tick}
                  className="pointer-events-none absolute top-0 bottom-0 border-l border-slate-700/70"
                  style={{ left: `${(tick / totalMs) * 100}%` }}
                >
                  <span className="ml-1 font-mono text-[9px] text-slate-500">{formatTimecodeMs(tick)}</span>
                </div>
              ))}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-red-500"
                style={{ left: `${playheadPercent}%` }}
              />
            </div>
          </div>

          {/* Track Lanes */}
          {tracks.map(track => (
            <div key={track.id} className="grid grid-cols-[136px_1fr] items-center gap-2">
              <div className="truncate text-[10px]">
                <p className="truncate font-medium text-slate-200">{track.name}</p>
                <p className="text-[9px] uppercase tracking-wide text-slate-500">
                  {track.role}
                  {track.muted ? ' · muted' : track.solo ? ' · solo' : ''}
                  {track.locked ? ' · locked' : ''}
                </p>
              </div>
              <div
                className="relative h-9 rounded border border-slate-800/90 bg-[#0D1219]"
                onClick={event => scrubFromClientX(event.clientX, event.currentTarget)}
              >
                {track.clips.map(clip => {
                  const isDragging = drag?.trackId === track.id && drag?.clipId === clip.id;
                  const effectiveStartMs = isDragging ? drag.previewStartMs : clip.startMs;
                  const durationMs = getClipDurationMs(clip);
                  const leftPct = Math.max(0, Math.min(100, (effectiveStartMs / totalMs) * 100));
                  const widthPct = Math.max(1.2, Math.min(100 - leftPct, (durationMs / totalMs) * 100));
                  const label = assetNameMap.get(`${clip.asset.assetId}@${clip.asset.version}`) ?? clip.asset.assetId.slice(0, 8);
                  const roleTone = ROLE_COLORS[track.role] ?? ROLE_COLORS.other;

                  return (
                    <button
                      key={clip.id}
                      type="button"
                      disabled={Boolean(track.locked)}
                      onPointerDown={event => handleClipPointerDown(event, track, clip)}
                      onPointerMove={handleClipPointerMove}
                      onPointerUp={handleClipPointerUp}
                      onPointerCancel={handleClipPointerUp}
                      onClick={event => event.stopPropagation()}
                      title={`${label} (v${clip.asset.version}) · starts ${formatTimecodeMs(effectiveStartMs)} · duration ${formatTimecodeMs(durationMs)}${track.locked ? ' (track locked)' : ' (drag to move)'}`}
                      className={`absolute top-1 bottom-1 overflow-hidden rounded border px-1.5 text-left text-[9px] font-medium whitespace-nowrap transition-opacity ${roleTone} ${track.muted ? 'opacity-40' : 'opacity-95'} ${track.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'} ${isDragging ? 'ring-1 ring-white/80' : ''}`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    >
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-red-500/80"
                  style={{ left: `${playheadPercent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
