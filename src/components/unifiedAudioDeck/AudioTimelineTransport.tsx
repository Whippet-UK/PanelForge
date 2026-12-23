import { useEffect, useRef, useState } from 'react';
import type { UnifiedAudioDeckTimelineTrack } from '../../types/unifiedAudioDeck';
import { computeTimelineDurationMs, formatTimecodeMs } from '../../utils/audioDeckHelpers';

interface Props {
  tracks: UnifiedAudioDeckTimelineTrack[];
  playheadMs?: number;
  onPlayheadChange?: (ms: number) => void;
}

export function AudioTimelineTransport({ tracks, playheadMs = 0, onPlayheadChange }: Props) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loop, setLoop] = useState(false);
  const [error, setError] = useState('');
  const contextRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const playTokenRef = useRef(0);
  const onPlayheadChangeRef = useRef(onPlayheadChange);
  const loopRef = useRef(loop);

  useEffect(() => {
    onPlayheadChangeRef.current = onPlayheadChange;
  }, [onPlayheadChange]);

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  const stop = () => {
    playTokenRef.current += 1;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    for (const source of sourcesRef.current) {
      try { source.stop(); } catch { /* source may already have ended */ }
    }
    sourcesRef.current = [];
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== 'closed') void context.close();
    setPlaying(false);
    setLoading(false);
  };

  const playFrom = async (requestedStartMs: number) => {
    stop();
    const playToken = playTokenRef.current;
    const startOffsetSec = Math.max(0, requestedStartMs / 1000);
    setError('');
    setLoading(true);
    try {
      const soloExists = tracks.some(track => track.solo && !track.muted);
      const active = tracks.filter(track => !track.muted && (!soloExists || track.solo));
      const clips = active.flatMap(track => track.clips.map(clip => ({ track, clip })));
      if (!clips.length) throw new Error('There are no audible timeline clips to preview.');
      let totalBytes = 0;
      const decoded: Array<{ track: UnifiedAudioDeckTimelineTrack; clip: (typeof clips)[number]['clip']; buffer: AudioBuffer }> = [];
      const bufferCache = new Map<string, AudioBuffer>();
      const context = new AudioContext();
      contextRef.current = context;
      await context.resume();
      for (const item of clips) {
        if (playToken !== playTokenRef.current) return;
        const cacheKey = item.clip.asset.assetId + '@' + item.clip.asset.version;
        let buffer = bufferCache.get(cacheKey);
        if (!buffer) {
          const url = '/api/creative-assets/' + encodeURIComponent(item.clip.asset.assetId) + '/' + item.clip.asset.version + '/content';
          const response = await fetch(url, { cache: 'no-store' });
          if (playToken !== playTokenRef.current) return;
          if (!response.ok) throw new Error('Could not load timeline asset ' + item.clip.asset.assetId + ' v' + item.clip.asset.version + '.');
          const bytes = await response.arrayBuffer();
          if (playToken !== playTokenRef.current) return;
          totalBytes += bytes.byteLength;
          if (totalBytes > 40 * 1024 * 1024) throw new Error('Preview is limited to 40 MB of unique source audio at a time to protect system memory. Export can process longer projects separately.');
          buffer = await context.decodeAudioData(bytes);
          if (playToken !== playTokenRef.current) return;
          bufferCache.set(cacheKey, buffer);
        }
        decoded.push({ ...item, buffer });
      }
      if (playToken !== playTokenRef.current) return;

      const mixStartAt = context.currentTime + 0.12;
      let endAt = mixStartAt;
      let scheduledCount = 0;

      for (const item of decoded) {
        const sourceIn = Math.max(0, (item.clip.sourceInMs ?? 0) / 1000);
        const sourceOut = item.clip.sourceOutMs === undefined ? item.buffer.duration : Math.min(item.buffer.duration, item.clip.sourceOutMs / 1000);
        const clipDuration = sourceOut - sourceIn;
        if (clipDuration <= 0) continue;

        const clipTimelineStart = item.clip.startMs / 1000;
        const clipTimelineEnd = clipTimelineStart + clipDuration;
        if (clipTimelineEnd <= startOffsetSec) continue;

        const skippedSec = Math.max(0, startOffsetSec - clipTimelineStart);
        const adjustedSourceIn = sourceIn + skippedSec;
        const remainingDuration = clipDuration - skippedSec;
        const scheduledStart = mixStartAt + Math.max(0, clipTimelineStart - startOffsetSec);
        const scheduledEnd = scheduledStart + remainingDuration;

        const source = context.createBufferSource();
        const gain = context.createGain();
        const trackGain = Math.pow(10, (item.track.gainDb ?? 0) / 20);
        const clipGain = Math.pow(10, (item.clip.gainDb ?? 0) / 20);
        const targetGain = trackGain * clipGain;
        const fadeIn = Math.min(clipDuration / 2, Math.max(0, (item.clip.fadeInMs ?? 0) / 1000));
        const fadeOut = Math.min(clipDuration / 2, Math.max(0, (item.clip.fadeOutMs ?? 0) / 1000));

        source.buffer = item.buffer;
        source.connect(gain);
        gain.connect(context.destination);

        if (skippedSec < fadeIn && fadeIn > 0) {
          const initialRatio = skippedSec / fadeIn;
          gain.gain.setValueAtTime(targetGain * initialRatio, scheduledStart);
          gain.gain.linearRampToValueAtTime(targetGain, scheduledStart + (fadeIn - skippedSec));
        } else {
          gain.gain.setValueAtTime(targetGain, scheduledStart);
        }

        if (fadeOut > 0) {
          const fadeOutStartFromClipStart = Math.max(fadeIn, clipDuration - fadeOut);
          if (skippedSec < fadeOutStartFromClipStart) {
            const fadeOutAt = scheduledStart + (fadeOutStartFromClipStart - skippedSec);
            gain.gain.setValueAtTime(targetGain, fadeOutAt);
            gain.gain.linearRampToValueAtTime(0, scheduledEnd);
          } else {
            const intoFadeRatio = Math.max(0, Math.min(1, (skippedSec - fadeOutStartFromClipStart) / fadeOut));
            gain.gain.setValueAtTime(targetGain * (1 - intoFadeRatio), scheduledStart);
            gain.gain.linearRampToValueAtTime(0, scheduledEnd);
          }
        }

        source.start(scheduledStart, adjustedSourceIn, remainingDuration);
        sourcesRef.current.push(source);
        scheduledCount += 1;
        endAt = Math.max(endAt, scheduledEnd);
      }

      if (scheduledCount === 0) {
        stop();
        setError('Nothing plays after the current playhead position. Rewind to 00:00.0 or move the playhead earlier.');
        return;
      }

      setLoading(false);
      setPlaying(true);

      const tick = () => {
        if (playToken !== playTokenRef.current) return;
        const elapsedMs = Math.max(0, (context.currentTime - mixStartAt) * 1000);
        onPlayheadChangeRef.current?.(Math.round(requestedStartMs + elapsedMs));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      timerRef.current = window.setTimeout(() => {
        if (playToken !== playTokenRef.current) return;
        if (loopRef.current) {
          void playFrom(0);
        } else {
          stop();
        }
      }, Math.max(0, (endAt - context.currentTime) * 1000) + 120);
    } catch (cause) {
      if (playToken !== playTokenRef.current) return;
      stop();
      setError(cause instanceof Error ? cause.message : 'Timeline preview failed.');
    }
  };

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    playTokenRef.current += 1;
    for (const source of sourcesRef.current) {
      try { source.stop(); } catch { /* source may already have ended */ }
    }
    const context = contextRef.current;
    if (context && context.state !== 'closed') void context.close();
  }, []);

  const totalDurationMs = computeTimelineDurationMs(tracks);
  const hasClips = tracks.some(track => track.clips.length > 0);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#090D13] p-3">
      <button
        type="button"
        className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40"
        disabled={loading || !hasClips}
        onClick={() => void playFrom(playheadMs)}
      >
        {loading ? 'Preparing preview…' : playheadMs > 0 ? 'Play from ' + formatTimecodeMs(playheadMs) : 'Play timeline mix'}
      </button>
      <button
        type="button"
        className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40"
        disabled={!playing && !loading && playheadMs === 0}
        onClick={() => {
          stop();
          onPlayheadChange?.(0);
        }}
        title="Stop playback and rewind playhead to 00:00.0"
      >
        Rewind
      </button>
      <button
        type="button"
        className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 hover:bg-slate-700 disabled:opacity-40"
        disabled={!playing && !loading}
        onClick={stop}
      >
        Stop
      </button>
      <label className="flex items-center gap-1.5 px-1 text-[11px] text-slate-300">
        <input
          type="checkbox"
          checked={loop}
          onChange={event => setLoop(event.target.checked)}
        />
        Loop
      </label>
      <span className="font-mono text-[11px] text-cyan-300">
        {formatTimecodeMs(playheadMs)} / {formatTimecodeMs(totalDurationMs)}
      </span>
      <span className="text-[10px] text-slate-500">
        {loading
          ? 'Loading and decoding source audio locally…'
          : playing
            ? 'Playing scheduled tracks with track/clip gain and fades.'
            : 'Preview plays overlapping tracks together; solo, mute and playhead seek are respected.'}
      </span>
      {error && <p role="alert" className="w-full text-[11px] text-red-300">{error}</p>}
    </div>
  );
}
