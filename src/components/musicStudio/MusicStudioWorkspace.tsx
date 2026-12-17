import { useEffect, useState } from 'react';

const modes = ['Text to Song', 'Song Cover', 'Extend', 'Edit', 'AI Lyrics Generator', 'Stem Separator', 'Track Library'] as const;
const engines = ['ACE-Step', 'AudioCraft', 'Demucs'] as const;

export function MusicStudioWorkspace() {
  const [mode, setMode] = useState<(typeof modes)[number]>('Text to Song');
  const [engine, setEngine] = useState<(typeof engines)[number]>('ACE-Step');
  const [prompt, setPrompt] = useState('');
  const [tracks, setTracks] = useState<{ name: string; url: string }[]>([]);
  const [events, setEvents] = useState<string[]>([]);
  const [expanded, setExpanded] = useState(true);
  const log = (message: string) => setEvents(prev => [...prev, new Date().toLocaleTimeString() + ' · ' + message]);
  useEffect(() => () => { /* Browser releases object URLs when the page closes. */ }, []);
  
  function importTracks(files: FileList | null) {
    if (!files) return;
    const added = Array.from(files).filter(f => f.type.startsWith('audio/') || /\.(wav|mp3|flac|ogg|m4a)$/i.test(f.name))
      .map(f => ({ name: f.name, url: URL.createObjectURL(f) }));
    if (added.length) {
      setTracks(prev => [...prev.map(t => ({ ...t, url: t.url })), ...added]);
      log('Imported ' + added.length + ' audio file(s) for this session');
    }
  }
  return <section className="h-full overflow-auto p-6 space-y-4">
    <h1 className="text-2xl font-bold">Music Studio</h1>
    <p className="text-sm text-slate-400">Phase 20 · Workspace foundation</p>
    <div className="flex flex-wrap gap-2">{modes.map(m => <button key={m} onClick={() => { setMode(m); log('Selected ' + m); }} className={'rounded px-3 py-2 text-sm ' + (mode === m ? 'bg-red-700' : 'bg-slate-800')}>{m}</button>)}</div>
    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <h2 className="text-lg font-semibold">{mode}</h2>
      <label className="block text-sm">Engine
        <select className="ml-3 bg-slate-800 rounded p-2" value={engine} onChange={e => { setEngine(e.target.value as typeof engine); log('Selected ' + e.target.value); }}>
          {engines.map(e => <option key={e}>{e}</option>)}
        </select>
      </label>
      <p className="text-sm text-amber-300">Engine integration is not connected yet. No models are downloaded or loaded.</p>
      <label className="block text-sm">Prompt / notes
        <textarea className="block mt-2 w-full rounded bg-slate-900 border border-slate-700 p-3" value={prompt} onChange={e => setPrompt(e.target.value)} rows={4} />
      </label>
    </div>
    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <h2 className="text-lg font-semibold">Track Library</h2>
      <label className="block text-sm">Import audio for this session
        <input type="file" accept="audio/*,.flac" multiple className="block mt-2" onChange={e => { importTracks(e.target.files); e.target.value = ''; }} />
      </label>
      {tracks.map((t, i) => <div key={t.url} className="space-y-1"><p className="text-sm">{t.name}</p><audio controls src={t.url} /></div>)}
    </div>
    <div className="rounded-xl border border-slate-700 p-4">
      <div className="flex justify-between"><strong>Live Action Feed</strong><div className="flex gap-3 text-sm"><button onClick={() => setEvents([])}>Clear</button><button onClick={() => setExpanded(!expanded)}>{expanded ? 'Collapse' : 'Expand'}</button></div></div>
      {expanded && <div className="mt-2 text-xs text-slate-400">{events.length ? events.map((e, i) => <p key={i}>{e}</p>) : 'No activity yet.'}</div>}
    </div>
  </section>;
}
