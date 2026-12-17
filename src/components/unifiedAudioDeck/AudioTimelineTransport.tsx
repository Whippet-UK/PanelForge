import { useEffect, useRef, useState } from 'react';
import type { UnifiedAudioDeckTimelineTrack } from '../../types/unifiedAudioDeck';

interface Props { tracks: UnifiedAudioDeckTimelineTrack[]; }

export function AudioTimelineTransport({ tracks }: Props) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const contextRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const timerRef = useRef<number | null>(null);
  const playTokenRef = useRef(0);

  const stop = () => {
    playTokenRef.current += 1;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    for (const source of sourcesRef.current) { try { source.stop(); } catch { /* source may already have ended */ } }
    sourcesRef.current = [];
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== 'closed') void context.close();
    setPlaying(false);
    setLoading(false);
  };

  const play = async () => {
    stop();
    const playToken = playTokenRef.current;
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
      const startAt = context.currentTime + 0.12;
      let endAt = startAt;
      for (const item of decoded) {
        const sourceIn = Math.max(0, (item.clip.sourceInMs ?? 0) / 1000);
        const sourceOut = item.clip.sourceOutMs === undefined ? item.buffer.duration : Math.min(item.buffer.duration, item.clip.sourceOutMs / 1000);
        const duration = sourceOut - sourceIn;
        if (duration <= 0) continue;
        const scheduledStart = startAt + item.clip.startMs / 1000;
        const scheduledEnd = scheduledStart + duration;
        const source = context.createBufferSource();
        const gain = context.createGain();
        const trackGain = Math.pow(10, (item.track.gainDb ?? 0) / 20);
        const clipGain = Math.pow(10, (item.clip.gainDb ?? 0) / 20);
        const targetGain = trackGain * clipGain;
        const fadeIn = Math.min(duration / 2, Math.max(0, (item.clip.fadeInMs ?? 0) / 1000));
        const fadeOut = Math.min(duration / 2, Math.max(0, (item.clip.fadeOutMs ?? 0) / 1000));
        source.buffer = item.buffer;
        source.connect(gain);
        gain.connect(context.destination);
        gain.gain.setValueAtTime(fadeIn > 0 ? 0 : targetGain, scheduledStart);
        if (fadeIn > 0) gain.gain.linearRampToValueAtTime(targetGain, scheduledStart + fadeIn);
        if (fadeOut > 0) {
          const fadeOutStart = Math.max(scheduledStart + fadeIn, scheduledEnd - fadeOut);
          gain.gain.setValueAtTime(targetGain, fadeOutStart);
          gain.gain.linearRampToValueAtTime(0, scheduledEnd);
        }
        source.start(scheduledStart, sourceIn, duration);
        sourcesRef.current.push(source);
        endAt = Math.max(endAt, scheduledEnd);
      }
      setLoading(false);
      setPlaying(true);
      timerRef.current = window.setTimeout(stop, Math.max(0, (endAt - context.currentTime) * 1000) + 250);
    } catch (cause) {
      if (playToken !== playTokenRef.current) return;
      stop();
      setError(cause instanceof Error ? cause.message : 'Timeline preview failed.');
    }
  };

  useEffect(() => () => { if (timerRef.current !== null) window.clearTimeout(timerRef.current); playTokenRef.current += 1; for (const source of sourcesRef.current) { try { source.stop(); } catch { /* source may already have ended */ } } const context = contextRef.current; if (context && context.state !== 'closed') void context.close(); }, []);

  return <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#090D13] p-3">
    <button className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 disabled:opacity-40" disabled={loading || !tracks.some(track => track.clips.length)} onClick={() => void play()}>{loading ? 'Preparing preview…' : 'Play timeline mix'}</button>
    <button className="rounded-md border border-slate-700 bg-[#171D27] px-3 py-2 text-xs text-slate-200 disabled:opacity-40" disabled={!playing && !loading} onClick={stop}>Stop</button>
    <span className="text-[10px] text-slate-500">{loading ? 'Loading and decoding source audio locally…' : playing ? 'Playing scheduled tracks with track/clip gain and fades.' : 'Preview plays overlapping tracks together; solo and mute are respected.'}</span>
    {error && <p role="alert" className="w-full text-[11px] text-red-300">{error}</p>}
  </div>;
}
