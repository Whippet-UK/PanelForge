import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';

interface Props { src: string; label: string; onDurationMs?: (durationMs: number) => void; }

export function AudioWaveform({ src, label, onDurationMs }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [duration, setDuration] = useState(0);
  const [message, setMessage] = useState('Reading audio waveform…');

  useEffect(() => {
    let cancelled = false;
    let context: AudioContext | null = null;
    const load = async () => {
      setPeaks([]);
      setMessage('Reading audio waveform…');
      try {
        const response = await fetch(src, { cache: 'no-store' });
        if (cancelled) return;
        if (!response.ok) throw new Error('Audio preview is unavailable.');
        const declared = Number(response.headers.get('content-length') || 0);
        if (declared > 30 * 1024 * 1024) { setMessage('Waveform preview skipped for this large audio file; use the player controls.'); return; }
        const bytes = await response.arrayBuffer();
        if (cancelled) return;
        if (bytes.byteLength > 30 * 1024 * 1024) { setMessage('Waveform preview skipped for this large audio file; use the player controls.'); return; }
        context = new AudioContext();
        const decoded = await context.decodeAudioData(bytes);
        if (cancelled) return;
        const channel = decoded.getChannelData(0);
        const count = 96;
        const values: number[] = [];
        const step = Math.max(1, Math.floor(channel.length / count));
        for (let bin = 0; bin < count; bin++) {
          const from = bin * step;
          const to = Math.min(channel.length, from + step);
          let peak = 0;
          for (let index = from; index < to; index += 1) peak = Math.max(peak, Math.abs(channel[index]));
          values.push(peak);
        }
        setPeaks(values);
        setDuration(decoded.duration);
        setMessage('');
      } catch (error) {
        if (!cancelled) setMessage(error instanceof Error ? error.message : 'Waveform could not be decoded in this browser.');
      } finally {
        if (context && context.state !== 'closed') await context.close().catch(() => undefined);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [src]);

  const seek = (event: MouseEvent<HTMLButtonElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    audio.currentTime = ratio * duration;
  };

  return <div className="space-y-1">
    <button type="button" className="flex h-12 w-full items-center justify-center gap-px overflow-hidden rounded border border-slate-800 bg-[#090D13] px-2" aria-label={'Seek waveform for ' + label} title="Click the waveform to seek" onClick={seek}>
      {peaks.length ? peaks.map((peak, index) => <span key={index} className="min-w-0 flex-1 rounded-sm bg-cyan-500/70" style={{ height: Math.min(100, Math.max(3, peak * 100)) + '%' }} />) : <span className="text-[10px] text-slate-500">{message || 'Waveform ready'}</span>}
    </button>
    <audio ref={audioRef} controls preload="none" className="w-full" src={src} onLoadedMetadata={event=>{const measured=event.currentTarget.duration;if(Number.isFinite(measured)&&measured>0){setDuration(measured);onDurationMs?.(Math.round(measured*1000));}}}/>
  </div>;
}
