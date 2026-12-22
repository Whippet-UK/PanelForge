import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, AudioLines, Check, Copy, Dice5, Download, Heart, Lock, Plus, Play, RotateCcw, Search, Sparkles, Square, Trash2, Upload, Wand2, UserCheck, X, Share2 } from 'lucide-react';
import { useInlineConfirm } from '../common/InlineConfirmDialog';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

interface VoiceRecord {
  voice_id:string; speaker_name:string; speaker_name_xtts:string|null; gender:string; age_group:string; primary_language:string; accent_dialect:string;
  tone_tags:string[]; engine_compatibility:string[]; xtts_embedding_path:string|null; bark_prompt_path:string|null;
  preview_audio_url:string|null; category:'system'|'cloned'|'community'; favorite:boolean;
}
interface Row { id:string; text:string; engine:'bark'|'xtts_v2'; voiceId:string; language:string; }

const LANGUAGES = ['en','es','fr','de','it','pt','pl','tr','ru','nl','cs','ar','zh-cn','ja','ko','hu'];
const BARK_TAGS = ['[applause]','[laughter]','[sighs]','[gasps]','[clears throat]','[hesitation]','[whispers]','[music]','♪','...'];
const DEFAULT_ROWS: Row[] = [{ id:'row_1', text:'', engine:'bark', voiceId:'bark_en_speaker_6', language:'en' }];

function makeSeed() { return Math.floor(Math.random() * 2147483647); }

export const VoiceGeneratorWorkspace: React.FC<{ onAddLog?: (level:'INFO'|'WARN'|'SEC'|'RULE', message:string) => void }> = ({ onAddLog }) => {
  const [engine, setEngine] = useState<'bark'|'xtts_v2'>('bark');
  const [mode, setMode] = useState<'standard'|'hybrid'>('standard');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>(DEFAULT_ROWS);
  const [voices, setVoices] = useState<VoiceRecord[]>([]);
  const [voiceSearch, setVoiceSearch] = useState('');
  const [voiceCategory, setVoiceCategory] = useState<'all'|'system'|'cloned'|'community'>('all');
  const [engineFilter, setEngineFilter] = useState<'all'|'bark'|'xtts_v2'>('all');
  const [voiceId, setVoiceId] = useState('bark_en_speaker_6');
  const [customBarkPreset, setCustomBarkPreset] = useState('');
  const [language, setLanguage] = useState('en');
  const [clonePath, setClonePath] = useState<string|null>(null);
  const [uploadedCloneVoiceId, setUploadedCloneVoiceId] = useState<string|null>(null);
  const [temperature, setTemperature] = useState(0.7);
  const [repetitionPenalty, setRepetitionPenalty] = useState(2);
  const [lengthPenalty, setLengthPenalty] = useState(0);
  const [seed, setSeed] = useState(-1);
  const [seedLocked, setSeedLocked] = useState(false);
  const [stripTags, setStripTags] = useState(true);
  const [autoSplit, setAutoSplit] = useState(true);
  const [normalize, setNormalize] = useState(true);
  const [trimSilence, setTrimSilence] = useState(true);
  const [pitchShiftSemitones, setPitchShiftSemitones] = useState(0);
  const [formantShift, setFormantShift] = useState(1);
  const [speedFactor, setSpeedFactor] = useState(1);
  const [enableStreaming, setEnableStreaming] = useState(false);
  const [format, setFormat] = useState<'wav'|'mp3'|'flac'>('wav');
  const [batchSize, setBatchSize] = useState(1);
  const [batchMode, setBatchMode] = useState<'iterate_seeds'|'iterate_voices'>('iterate_seeds');
  const [generating, setGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<{stage:string; percent:number; message:string; engine?:string; row?:number; totalRows?:number} | null>(null);
  const [error, setError] = useState<string|null>(null);
  const [audioDiagnostics, setAudioDiagnostics] = useState<{
    ok:boolean; pythonVersion?:string|null; pythonExecutable?:string|null; modules?:Record<string,boolean>;
    engines?:{
      bark?:{ready:boolean;package?:boolean;cache?:boolean;cachePath?:string|null;modelFilesFound?:string[];modelFilesMissing?:string[];cacheSearch?:string[];blockers?:string[]};
      xtts_v2?:{ready:boolean;package?:boolean;cache?:boolean;cachePath?:string|null;modelFilesFound?:string[];modelFilesMissing?:string[];cacheSearch?:string[];blockers?:string[]};
    };
    ffmpeg?:boolean; ffprobe?:boolean; databaseReady?:boolean; coquiTermsAccepted?:boolean; error?:string|null;
  } | null>(null);
  const [startingEngine, setStartingEngine] = useState(false);
  const [voiceStartupMessage, setVoiceStartupMessage] = useState<string | null>(null);
  const [voiceStartupState, setVoiceStartupState] = useState<'success' | 'error' | null>(null);
  const [result, setResult] = useState<{url:string; path:string; bytes:number; seed:number; assetId?:string|null; assetVersion?:number|null; assetRegistrationError?:string|null}|null>(null);
  const [batchResults, setBatchResults] = useState<Array<{url:string;path:string;bytes:number;seed:number;assetId?:string|null;assetVersion?:number|null;assetRegistrationError?:string|null}>>([]);
  const [previewUrl, setPreviewUrl] = useState<string|null>(null);
  const [previewLabel, setPreviewLabel] = useState<string|null>(null);
  const [copiedAssetKey, setCopiedAssetKey] = useState<string|null>(null);
  const [activeRowId, setActiveRowId] = useState('row_1');
  const [showAddVoiceModal, setShowAddVoiceModal] = useState(false);
  const [newVoiceName, setNewVoiceName] = useState('');
  const [newVoiceEngine, setNewVoiceEngine] = useState<'bark'|'xtts'|'both'>('xtts');
  const [newVoiceGender, setNewVoiceGender] = useState('female');
  const [newVoiceAge, setNewVoiceAge] = useState('adult');
  const [newVoiceLang, setNewVoiceLang] = useState('en');
  const [newVoiceAccent, setNewVoiceAccent] = useState('standard');
  const [newVoiceSpeakerName, setNewVoiceSpeakerName] = useState('');
  const [newVoiceBarkPrompt, setNewVoiceBarkPrompt] = useState('');
  const [newVoiceEmbeddingPath, setNewVoiceEmbeddingPath] = useState('');
  const [addingVoice, setAddingVoice] = useState(false);
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement|null>>({});
  const abortControllerRef = useRef<AbortController | null>(null);
  const streamedUrlsRef = useRef<string[]>([]);
  const { confirmDialog, requestConfirm } = useInlineConfirm();

  const revokeStreamedUrls = useCallback(() => {
    for (const url of streamedUrlsRef.current) {
      try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    }
    streamedUrlsRef.current = [];
  }, []);

  useEffect(() => () => {
    abortControllerRef.current?.abort();
    revokeStreamedUrls();
  }, [revokeStreamedUrls]);

  const fetchDiagnostics = useCallback(async () => {
    try {
      const r = await fetch('/api/voice-generator/diagnostics', { cache:'no-store' });
      const d = await r.json().catch(() => ({}));
      setAudioDiagnostics({ ok: r.ok && Boolean(d.ok), ...d });
      pushWorkspaceActivity({
        scope: 'voicegen',
        source: 'Diagnostics',
        tone: r.ok && Boolean(d.ok) ? 'success' : 'warn',
        title: r.ok && Boolean(d.ok) ? 'Local audio engines ready' : 'Local audio diagnostics reported issues',
        detail: `Bark: ${d.engines?.bark?.ready ? 'ready' : 'unavailable'} · XTTS v2: ${d.engines?.xtts_v2?.ready ? 'ready' : 'unavailable'}`,
      });
    } catch (e: any) {
      const msg = e?.message || 'Audio diagnostics request failed.';
      setAudioDiagnostics({ ok: false, error: msg });
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Diagnostics', tone: 'error', title: 'Diagnostics request failed', detail: msg });
    }
  }, []);

  const startVoiceEngine = async () => {
    setStartingEngine(true);
    setVoiceStartupMessage(null);
    setVoiceStartupState(null);
    setError(null);
    try {
      const target = mode === 'hybrid' ? 'both' : engine;
      setWorkspaceActiveRun('voicegen', { active: true, stepLabel: `Warming ${target === 'both' ? 'Bark + XTTS v2' : target}…`, startedAt: Date.now() });
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Warm-up', title: `Starting local warm-up (${target})` });
      const response = await fetch('/api/voice-generator/start', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: target }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || `Voice engine warm-up failed (HTTP ${response.status}).`);
      const warmedMsg = data.message || 'Voice engine startup warm-up passed.';
      setVoiceStartupMessage(warmedMsg);
      setVoiceStartupState('success');
      onAddLog?.('SEC', `Voice Generator startup warm-up passed: ${Array.isArray(data.warmedEngines) ? data.warmedEngines.join(' + ') : target}.`);
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Warm-up', tone: 'success', title: 'Voice engine warm-up passed', detail: warmedMsg });
      await fetchDiagnostics();
    } catch (cause: any) {
      const msg = cause?.message || 'Voice engine startup warm-up failed.';
      setVoiceStartupMessage(msg);
      setVoiceStartupState('error');
      setError(msg);
      onAddLog?.('WARN', msg);
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Warm-up', tone: 'error', title: 'Voice engine warm-up failed', detail: msg });
    } finally {
      setWorkspaceActiveRun('voicegen', { active: false, stepLabel: '', startedAt: null });
      setStartingEngine(false);
    }
  };

  const loadVoices = useCallback(async () => {
    try {
      const r = await fetch('/api/voice-generator/voices', { cache:'no-store' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      setVoices(Array.isArray(d.voices) ? d.voices : []);
    } catch (e:any) { setError(e?.message || 'Unable to load voice database.'); }
  }, []);

  useEffect(() => { void loadVoices(); }, [loadVoices]);

  useEffect(() => {
    void fetchDiagnostics();
  }, [fetchDiagnostics]);

  useEffect(() => { if (mode === 'hybrid' && batchMode === 'iterate_voices') setBatchMode('iterate_seeds'); }, [mode, batchMode]);

  // Keep the selected voice compatible whenever Standard engine or mode changes.
  useEffect(() => {
    const targetCompat = (engine === 'xtts_v2' || mode === 'hybrid') ? 'xtts' : 'bark';
    const current = voices.find(v => v.voice_id === voiceId);
    if (voices.length > 0 && (!current || !current.engine_compatibility.includes(targetCompat))) {
      const match = voices.find(v => v.engine_compatibility.includes(targetCompat));
      if (match) setVoiceId(match.voice_id);
    }
  }, [voices, engine, mode, voiceId]);

  const selectedVoice = useMemo(() => voices.find(v => v.voice_id === voiceId) || null, [voices, voiceId]);
  const activeVoiceEngine = mode === 'hybrid' ? 'xtts_v2' : engine;

  const handleEngineChange = (nextEngine: 'bark' | 'xtts_v2') => {
    setEngine(nextEngine);
    const targetCompat = nextEngine === 'bark' ? 'bark' : 'xtts';
    const curr = voices.find(v => v.voice_id === voiceId);
    if (!curr || !curr.engine_compatibility.includes(targetCompat)) {
      const match = voices.find(v => v.engine_compatibility.includes(targetCompat));
      if (match) setVoiceId(match.voice_id);
    }
  };

  const filteredVoices = useMemo(() => voices.filter(v => {
    if (voiceCategory !== 'all' && v.category !== voiceCategory) return false;
    if (engineFilter === 'bark' && !v.engine_compatibility.includes('bark')) return false;
    if (engineFilter === 'xtts_v2' && !v.engine_compatibility.includes('xtts')) return false;
    if (voiceSearch.trim()) {
      const q = voiceSearch.toLowerCase();
      const match = v.speaker_name.toLowerCase().includes(q) ||
        Boolean(v.speaker_name_xtts?.toLowerCase().includes(q)) ||
        v.primary_language.toLowerCase().includes(q) ||
        v.accent_dialect.toLowerCase().includes(q) ||
        v.tone_tags.some(t => t.toLowerCase().includes(q));
      if (!match) return false;
    }
    return true;
  }), [voices, voiceCategory, engineFilter, voiceSearch]);

  const toggleVoiceCategory = async (voice: VoiceRecord) => {
    try {
      const nextCategory = voice.category === 'community' ? 'cloned' : 'community';
      const r = await fetch(`/api/voice-generator/voices/${encodeURIComponent(voice.voice_id)}/category`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: nextCategory })
      });
      const d = await r.json();
      if (!r.ok || !d.ok) throw new Error(d.error || 'Failed to update category');
      onAddLog?.('INFO', `Voice "${voice.speaker_name}" moved to ${nextCategory === 'community' ? 'Shared' : 'Custom / Clones'}.`);
      await loadVoices();
    } catch (e: any) {
      setError(e?.message || 'Unable to update voice category.');
    }
  };

  const uploadClone = useCallback(async (file:File) => {
    setError(null);
    try {
      const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
      if (!['.wav','.mp3'].includes(ext)) throw new Error('XTTS voice cloning accepts WAV or MP3.');
      if (file.size > 30 * 1024 * 1024) throw new Error('Voice sample is limited to 30 MB.');
      const r = await fetch('/api/voice-generator/voice-clone', { method:'POST', headers:{'Content-Type':file.type || 'application/octet-stream','X-Voice-Filename':encodeURIComponent(file.name)}, body:await file.arrayBuffer() });
      const d = await r.json(); if (!r.ok || !d.ok) throw new Error(d.error || `Upload failed (HTTP ${r.status})`);
      setClonePath(d.path); setNewVoiceEmbeddingPath(d.path); setVoiceId(d.voice?.voice_id || ''); setUploadedCloneVoiceId(d.voice?.voice_id || null); setNewVoiceName(prev => prev.trim() ? prev : file.name.replace(/\.[^.]+$/, '')); setVoiceCategory('cloned'); setEngine('xtts_v2');
      await loadVoices();
      onAddLog?.('INFO', `XTTS voice reference '${file.name}' is stored locally and ready for cloning.`);
    } catch (e:any) { setError(e?.message || 'Voice sample upload failed.'); }
  }, [loadVoices, onAddLog]);


  const insertTag = (tag:string, rowId?:string) => {
    const id = rowId || activeRowId;
    const el = textareaRefs.current[id];
    if (!el) {
      if (mode === 'standard') setText(prev => `${prev}${prev ? ' ' : ''}${tag}`);
      else setRows(prev => prev.map(row => row.id === id ? {...row,text:`${row.text}${row.text ? ' ' : ''}${tag}`} : row));
      return;
    }
    const value = mode === 'standard' ? text : rows.find(r => r.id === id)?.text || '';
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? start;
    const next = `${value.slice(0,start)}${tag}${value.slice(end)}`;
    if (mode === 'standard') setText(next); else setRows(prev => prev.map(row => row.id === id ? {...row,text:next} : row));
    requestAnimationFrame(() => { el.focus(); const caret=start + tag.length; el.setSelectionRange(caret,caret); });
  };

  const toggleFavorite = async (voice:VoiceRecord) => {
    try { await fetch(`/api/voice-generator/voices/${encodeURIComponent(voice.voice_id)}/favorite`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({favorite:!voice.favorite})}); await loadVoices(); }
    catch (e:any) { setError(e?.message || 'Unable to update favorite.'); }
  };

  const deleteVoice = async (voice: VoiceRecord) => {
    const confirmed = await requestConfirm({
      title: `Delete voice "${voice.speaker_name}"?`,
      message: 'This removes the voice record from your local voice database.',
      confirmLabel: 'Delete voice',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      const res = await fetch(`/api/voice-generator/voices/${encodeURIComponent(voice.voice_id)}`, { method: 'DELETE' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to delete voice');
      onAddLog?.('INFO', `Voice "${voice.speaker_name}" deleted.`);
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Voices', title: `Deleted voice "${voice.speaker_name}"` });
      await loadVoices();
    } catch (e: any) {
      const msg = e?.message || 'Failed to delete voice.';
      setError(msg);
      pushWorkspaceActivity({ scope: 'voicegen', source: 'Voices', tone: 'error', title: 'Voice delete failed', detail: msg });
    }
  };

  const createCustomVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVoiceName.trim()) { setError('Speaker name is required'); return; }
    setAddingVoice(true);
    setError(null);
    try {
      const compat: string[] = [];
      if (newVoiceEngine === 'bark' || newVoiceEngine === 'both') compat.push('bark');
      if (newVoiceEngine === 'xtts' || newVoiceEngine === 'both') compat.push('xtts');

      const payload = {
        voice_id: clonePath && uploadedCloneVoiceId && uploadedCloneVoiceId === voiceId ? uploadedCloneVoiceId : `custom_${Date.now()}_${newVoiceName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        speaker_name: newVoiceName.trim(),
        gender: newVoiceGender,
        age_group: newVoiceAge,
        primary_language: newVoiceLang,
        accent_dialect: newVoiceAccent,
        tone_tags: ['custom'],
        engine_compatibility: compat,
        xtts_embedding_path: newVoiceEmbeddingPath.trim() || (clonePath || null),
        bark_prompt_path: newVoiceBarkPrompt.trim() || null,
        speaker_name_xtts: (newVoiceEngine === 'xtts' || newVoiceEngine === 'both')
          ? (newVoiceSpeakerName.trim() || (newVoiceEmbeddingPath.trim() ? null : newVoiceName.trim()))
          : null,
        preview_audio_url: null,
        category: 'cloned' as const,
        favorite: true,
      };

      const res = await fetch('/api/voice-generator/voices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to save voice to database.');

      setShowAddVoiceModal(false);
      setNewVoiceName('');
      setNewVoiceBarkPrompt('');
      setNewVoiceEmbeddingPath('');
      setNewVoiceSpeakerName('');
      setVoiceCategory('cloned');
      await loadVoices();
      setVoiceId(payload.voice_id);
      onAddLog?.('SEC', `Custom voice "${payload.speaker_name}" registered.`);
    } catch (err: any) {
      setError(err?.message || 'Failed to register custom voice.');
    } finally {
      setAddingVoice(false);
    }
  };

  const resolvePreviewEngine = useCallback((voice: VoiceRecord): 'bark' | 'xtts_v2' => {
    const preferredKey = activeVoiceEngine === 'xtts_v2' ? 'xtts' : 'bark';
    if (voice.engine_compatibility.includes(preferredKey)) return activeVoiceEngine;
    return voice.engine_compatibility.includes('bark') ? 'bark' : 'xtts_v2';
  }, [activeVoiceEngine]);

  const previewVoice = async (voice:VoiceRecord) => {
    setError(null);
    try {
      const previewEngine = resolvePreviewEngine(voice);
      if (previewEngine === 'xtts_v2' && !voice.xtts_embedding_path && !(voice.speaker_name_xtts || voice.speaker_name)) {
        throw new Error('This XTTS voice has no speaker ID or reference recording.');
      }
      const r = await fetch('/api/voice-generator/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({voice_id:voice.voice_id,engine:previewEngine})});
      const d = await r.json(); if (!r.ok || !d.ok) throw new Error(d.error || 'Preview failed.');
      setPreviewUrl(d.url);
      setPreviewLabel(`${voice.speaker_name} · ${previewEngine === 'xtts_v2' ? 'XTTS v2' : 'Bark'}`);
    } catch (e:any) { setError(e?.message || 'Voice preview failed.'); }
  };

  const addRow = (rowEngine: 'bark' | 'xtts_v2' = 'xtts_v2') => {
    const defaultVoiceId = rowEngine === 'bark' ? 'bark_en_speaker_3' : (selectedVoice?.engine_compatibility.includes('xtts') ? selectedVoice.voice_id : '');
    const id = `row_${Date.now()}_${Math.random().toString(36).slice(2,5)}`;
    setRows(prev => [...prev, { id, text: '', engine: rowEngine, voiceId: defaultVoiceId, language }]);
    setActiveRowId(id);
  };
  const removeRow = (id:string) => setRows(prev => prev.length > 1 ? prev.filter(r => r.id !== id) : prev);
  const moveRow = (id: string, direction: -1 | 1) => setRows(prev => {
    const index = prev.findIndex(r => r.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= prev.length) return prev;
    const next = [...prev];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    return next;
  });
  const duplicateRow = (id: string) => setRows(prev => {
    const index = prev.findIndex(r => r.id === id);
    if (index < 0) return prev;
    const source = prev[index];
    const copy: Row = { ...source, id: `row_${Date.now()}_${Math.random().toString(36).slice(2,5)}` };
    const next = [...prev];
    next.splice(index + 1, 0, copy);
    return next;
  });

  const copyAssetRef = async (assetId: string, version?: number | null) => {
    const ref = `${assetId}@v${version || 1}`;
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedAssetKey(ref);
      window.setTimeout(() => setCopiedAssetKey(prev => prev === ref ? null : prev), 1800);
    } catch {
      setError(`Could not copy asset ref automatically. Reference: ${ref}`);
    }
  };

  const clearTakes = () => {
    revokeStreamedUrls();
    setResult(null);
    setBatchResults([]);
  };

  const cancelGeneration = () => {
    abortControllerRef.current?.abort();
  };

  const voicesForEngine = useCallback((rowEngine:'bark'|'xtts_v2') => {
    const key = rowEngine === 'bark' ? 'bark' : 'xtts';
    return voices.filter(v => v.engine_compatibility.includes(key));
  }, [voices]);

  const canGenerate = mode === 'standard'
    ? Boolean(text.trim())
    : Boolean(rows.some(r => r.text.trim()));
  const engineReadyForCurrentMode = mode === 'hybrid'
    ? Boolean(audioDiagnostics?.engines?.bark?.ready && audioDiagnostics?.engines?.xtts_v2?.ready)
    : Boolean(audioDiagnostics?.engines?.[engine]?.ready);

  const generate = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    revokeStreamedUrls();
    setGenerating(true); setError(null); setResult(null); setBatchResults([]);
    setGenerationProgress({stage:'QUEUED', percent:0, message:'Starting local audio generation…'});
    setWorkspaceActiveRun('voicegen', { active: true, stepLabel: `Generating ${mode === 'hybrid' ? 'hybrid timeline' : engine === 'bark' ? 'Bark' : 'XTTS v2'} audio…`, startedAt: Date.now() });
    pushWorkspaceActivity({ scope: 'voicegen', source: 'Generate', title: `Queued ${batchSize} variation${batchSize === 1 ? '' : 's'} (${mode})` });
    try {
      const trimmedCustomPreset = customBarkPreset.trim();
      const effectiveVoicePreset = (engine === 'bark' && mode === 'standard' && trimmedCustomPreset)
        ? trimmedCustomPreset
        : (selectedVoice?.bark_prompt_path || (engine === 'bark' ? (selectedVoice?.category === 'cloned' ? (selectedVoice.gender.toLowerCase() === 'male' ? 'v2/en_speaker_0' : 'v2/en_speaker_6') : (selectedVoice?.speaker_name || 'v2/en_speaker_6')) : undefined));
      const effectiveSpeaker = selectedVoice?.speaker_name_xtts || selectedVoice?.speaker_name || (engine === 'xtts_v2' && !clonePath ? 'Ana Florence' : undefined);
      const effectiveSpeakerWav = clonePath || selectedVoice?.xtts_embedding_path || undefined;

      const basePayload:any = {
        engine,
        mode,
        text,
        voice_id: selectedVoice?.voice_id,
        custom_bark_preset: (engine === 'bark' && mode === 'standard' && trimmedCustomPreset) ? trimmedCustomPreset : undefined,
        timeline: rows.map(r => {
          const rv = voices.find(v => v.voice_id === r.voiceId) || null;
          const globalCompatible = selectedVoice && selectedVoice.engine_compatibility.includes(r.engine === 'bark' ? 'bark' : 'xtts') ? selectedVoice : null;
          const effective = rv || globalCompatible;
          return {
            id: r.id,
            text: r.text,
            engine: r.engine,
            voice_id: effective?.voice_id,
            language: r.language,
            voice_preset: effective ? (effective.bark_prompt_path || (effective.category === 'cloned' ? (effective.gender.toLowerCase() === 'male' ? 'v2/en_speaker_0' : 'v2/en_speaker_6') : effective.speaker_name)) : (r.engine === 'bark' ? 'v2/en_speaker_6' : undefined),
            speaker: effective ? (effective.speaker_name_xtts || effective.speaker_name || undefined) : (r.engine === 'xtts_v2' ? 'Ana Florence' : undefined),
            speaker_wav: effective ? (effective.xtts_embedding_path || undefined) : undefined,
          };
        }),
        voice_preset: effectiveVoicePreset,
        speaker: effectiveSpeaker,
        speaker_wav: effectiveSpeakerWav,
        language,
        temperature,
        repetition_penalty: repetitionPenalty,
        length_penalty: lengthPenalty,
        seed,
        seed_locked: seedLocked,
        strip_tags_on_xtts: stripTags,
        auto_split_chunks: autoSplit,
        normalize,
        trim_silence: trimSilence,
        pitch_shift_semitones: pitchShiftSemitones,
        formant_shift: formantShift,
        speed_factor: speedFactor,
        enable_streaming: enableStreaming && batchSize === 1,
        output_format: format,
      };

      const results:any[] = [];
      for (let i=0; i<Math.max(1,Math.min(4,batchSize)); i++) {
        if (controller.signal.aborted) {
          throw new DOMException('Generation cancelled.', 'AbortError');
        }
        const payload = {...basePayload};
        if (batchMode === 'iterate_seeds') payload.seed = seedLocked ? seed : (seed < 0 ? makeSeed() : seed + i);
        if (batchMode === 'iterate_voices' && filteredVoices[i]) {
          payload.voice_id = filteredVoices[i].voice_id;
          payload.custom_bark_preset = undefined;
          payload.voice_preset = filteredVoices[i].bark_prompt_path || filteredVoices[i].speaker_name;
          payload.speaker = filteredVoices[i].speaker_name_xtts || filteredVoices[i].speaker_name;
          payload.speaker_wav = filteredVoices[i].xtts_embedding_path || payload.speaker_wav;
        }
        const useAudioStream = enableStreaming && batchSize === 1;
        const r = await fetch(useAudioStream ? '/api/voice-generator/generate' : '/api/voice-generator/generate-stream',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:controller.signal});
        if (useAudioStream) {
          if (!r.ok) { const failure = await r.json().catch(() => ({})); throw new Error(failure.error || `Generation failed (HTTP ${r.status})`); }
          setGenerationProgress({stage:'DOWNLOADING', percent:100, message:'Generation complete; receiving audio…'});
          const blob = await r.blob();
          const url = URL.createObjectURL(blob);
          streamedUrlsRef.current.push(url);
          results.push({ok:true,url,path:'streamed',bytes:blob.size,seed:Number(payload.seed),assetId:r.headers.get('X-Creative-Asset-Id'),assetVersion:Number(r.headers.get('X-Creative-Asset-Version') || 0) || null,assetRegistrationError:r.headers.get('X-Creative-Asset-Registration-Error')});
        } else {
          if (!r.ok || !r.body) { const failure = await r.json().catch(() => ({})); throw new Error(failure.error || `Generation failed (HTTP ${r.status})`); }
          const reader = r.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let finalResult:any = null;
          while (true) {
            const chunk = await reader.read();
            buffer += decoder.decode(chunk.value || new Uint8Array(), {stream: !chunk.done});
            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.trim()) continue;
              const event = JSON.parse(line);
              if (event.type === 'progress') setGenerationProgress(event);
              else if (event.type === 'result') finalResult = event;
              else if (event.type === 'error') throw new Error(event.error || 'Generation failed.');
            }
            if (chunk.done) break;
          }
          if (buffer.trim()) {
            const event = JSON.parse(buffer.trim());
            if (event.type === 'progress') setGenerationProgress(event);
            else if (event.type === 'result') finalResult = event;
            else if (event.type === 'error') throw new Error(event.error || 'Generation failed.');
          }
          if (!finalResult?.ok) throw new Error(finalResult?.error || 'Generation completed without an audio result.');
          results.push(finalResult);
        }
      }
      const first = results[0];
      setResult(first);
      setBatchResults(results);
      onAddLog?.('SEC', `Voice Generator generated ${results.length} variation${results.length===1?'':'s'} using ${mode === 'hybrid' ? 'Hybrid (Bark + XTTS v2)' : engine === 'bark' ? 'Bark' : 'XTTS v2'}.`);
      pushWorkspaceActivity({
        scope: 'voicegen',
        source: mode === 'hybrid' ? 'Hybrid' : engine === 'bark' ? 'Bark' : 'XTTS v2',
        tone: 'success',
        title: `Generated ${results.length} audio variation${results.length === 1 ? '' : 's'}`,
        detail: first?.bytes ? `${Math.round(first.bytes / 1024)} KB · seed ${first.seed}` : undefined,
      });
    } catch (e:any) {
      if (e?.name === 'AbortError') {
        const msg = 'Generation cancelled.';
        setError(msg);
        setGenerationProgress(prev => prev ? {...prev, stage:'CANCELLED', message:msg} : {stage:'CANCELLED', percent:0, message:msg});
        pushWorkspaceActivity({ scope: 'voicegen', source: 'Generate', tone: 'warn', title: msg });
      } else {
        const msg = e?.message || 'Voice Generator generation failed.';
        setError(msg);
        setGenerationProgress(prev => prev ? {...prev, stage:'ERROR', message:msg} : {stage:'ERROR', percent:0, message:msg});
        pushWorkspaceActivity({ scope: 'voicegen', source: 'Generate', tone: 'error', title: 'Generation failed', detail: msg });
      }
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setWorkspaceActiveRun('voicegen', { active: false, stepLabel: '', startedAt: null });
      setGenerating(false);
    }
  };

  return <section className="h-[calc(100dvh-7.5rem)] min-h-0 max-h-none overflow-y-auto overscroll-contain rounded-xl border border-slate-800 bg-slate-950/95 p-3 shadow-xl space-y-3 sm:p-4">
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
      <div>
        <div className="text-[10px] uppercase tracking-[.25em] text-emerald-400 font-bold">Voice Audio Generation Engine</div>
        <div className="flex items-center gap-2 mt-1">
          <h2 className="text-xl font-semibold text-slate-100 flex items-center gap-2"><AudioLines className="w-5 h-5 text-emerald-400"/>Bark + XTTS v2 Voice Audio Generation</h2>
          <InfoTooltip label="Voice Audio Generator" description="Standard mode generates speech using Bark or XTTS v2. Hybrid / Stitched mode combines XTTS v2 dialogue with Bark non-verbal cues on a single timeline. All outputs stay local; no models are downloaded automatically." />
        </div>
        <p className="text-xs text-slate-500 mt-1">Local, self-hosted speech generation, cloning and stitched multi-engine timelines.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {mode === 'hybrid' ? (
          <div className="px-3 py-2 rounded border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Hybrid: XTTS Speech + Bark Non-Verbal
          </div>
        ) : (
          (['bark','xtts_v2'] as const).map(id => (
            <button
              key={id}
              onClick={()=>handleEngineChange(id)}
              className={`px-4 py-2 rounded border text-[10px] font-bold uppercase tracking-wider transition-colors ${engine===id?'border-emerald-400 bg-emerald-500/15 text-emerald-300':'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'}`}
            >
              {id==='bark'?'BARK':'XTTS v2'}
            </button>
          ))
        )}
        <select
          value={mode}
          onChange={e=>{
            const next = e.target.value as 'standard'|'hybrid';
            if (next==='hybrid') {
              setEngine('xtts_v2');
              setVoiceCategory('system');
              setRows(prev => (prev.length === 1 && prev[0].engine === 'bark' && !prev[0].text.trim()) ? [
                {id:'row_bark_pre',text:'',engine:'bark',voiceId:'bark_en_speaker_3',language},
                {id:'row_xtts',text:text.trim(),engine:'xtts_v2',voiceId:'xtts_ana_florence',language},
                {id:'row_bark_post',text:'',engine:'bark',voiceId:'bark_en_speaker_3',language}
              ] : prev);
            } else if (mode==='hybrid' && !text.trim()) {
              const dialogue = rows.filter(row => row.engine === 'xtts_v2' && row.text.trim()).map(row => row.text.trim()).join('\n');
              if (dialogue) setText(dialogue);
            }
            setMode(next);
          }}
          className="bg-slate-900 border border-slate-700 rounded px-3 py-2 text-[10px] font-bold uppercase text-slate-300"
        >
          <option value="standard">Standard</option>
          <option value="hybrid">Hybrid / Stitched</option>
        </select>
      </div>
    </div>

    <div className="sticky top-0 z-30 -mx-1 bg-slate-950/95 pb-1 backdrop-blur">
      <LiveActivityLogPanel
        scope="voicegen"
        title="Live Action Feed — Voice Generator"
        variant="panel"
        defaultCollapsed
        emptyText="Diagnostics, engine warm-up, voice library updates, and local synthesis runs appear here."
      />
    </div>

    {/* Read-only local engine diagnostics: no repair, install or download actions. */}
    <div className={`rounded-lg border p-3 text-[9px] font-mono ${audioDiagnostics?.ok ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`font-bold uppercase tracking-widest ${audioDiagnostics?.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
          {audioDiagnostics?.ok ? 'LOCAL AUDIO ENGINE READY' : 'LOCAL AUDIO ENGINE NEEDS ATTENTION'}
        </span>
        <span className="text-slate-500">Python {audioDiagnostics?.pythonVersion || 'not detected'}</span>
        <span className={audioDiagnostics?.engines?.bark?.ready ? 'text-emerald-300' : 'text-slate-500'}>Bark {audioDiagnostics?.engines?.bark?.ready ? 'ready' : 'unavailable'}</span>
        <span className={audioDiagnostics?.engines?.xtts_v2?.ready ? 'text-emerald-300' : 'text-slate-500'}>XTTS v2 {audioDiagnostics?.engines?.xtts_v2?.ready ? 'ready' : 'unavailable'}</span>
      </div>
      {!audioDiagnostics?.ok && <p className="mt-2 text-[10px] text-amber-200/80">{audioDiagnostics?.error || 'One or more engine requirements are not satisfied. Expand each engine below for the exact reason.'} No packages or models will be installed or downloaded.</p>}
      {audioDiagnostics?.pythonExecutable && <p className="mt-1 break-all text-[9px] text-slate-500">Interpreter: {audioDiagnostics.pythonExecutable}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[9px] text-slate-500">
        <span>FFmpeg {audioDiagnostics?.ffmpeg ? 'ready' : 'missing'}</span><span>FFprobe {audioDiagnostics?.ffprobe ? 'ready' : 'missing'}</span><span>Voice DB {audioDiagnostics?.databaseReady ? 'ready' : 'unavailable'}</span><span>Coqui terms {audioDiagnostics?.coquiTermsAccepted ? 'acknowledged' : 'not acknowledged'}</span>
        <button type="button" onClick={() => void fetchDiagnostics()} className="ml-auto rounded border border-slate-700 px-2 py-1 text-slate-300 hover:border-emerald-500/60">Refresh status</button>
        <button type="button" onClick={() => void startVoiceEngine()} disabled={startingEngine} title="Run a short local model warm-up using the selected engine; no audio is saved and no models are downloaded." className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50">{startingEngine ? 'Starting / warming…' : mode === 'hybrid' ? 'Start Both Engines' : 'Start Voice Engine'}</button>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
        {(['bark', 'xtts_v2'] as const).map(engineKey => {
          const engineStatus = audioDiagnostics?.engines?.[engineKey];
          const title = engineKey === 'bark' ? 'Bark diagnostics' : 'XTTS v2 diagnostics';
          const blockers = engineStatus?.blockers || [];
          return (
            <details key={engineKey} className="rounded border border-slate-800 bg-slate-950/40 p-2">
              <summary className="cursor-pointer text-[9px] font-bold text-slate-300">{title}: {engineStatus?.ready ? 'READY' : 'NOT READY'} · {blockers.length} blocker(s)</summary>
              <ul className="mt-2 space-y-1 text-[9px] text-amber-200/90">
                {blockers.length ? blockers.map((item, index) => <li key={index}>• {item}</li>) : <li className="text-emerald-300">All read-only requirements detected.</li>}
              </ul>
              <p className="mt-2 break-all text-[8px] text-slate-500">Detected model cache: {engineStatus?.cachePath || 'not found'}</p>
              {engineKey === 'bark' && (engineStatus?.modelFilesFound?.length || engineStatus?.modelFilesMissing?.length) ? <p className="mt-1 text-[8px] text-slate-500">Bark checkpoints found: {(engineStatus.modelFilesFound || []).join(', ') || 'none'}{engineStatus.modelFilesMissing?.length ? ` · Missing: ${engineStatus.modelFilesMissing.join(', ')}` : ''}</p> : null}
              {engineStatus?.cacheSearch?.length ? <p className="mt-1 break-all text-[8px] text-slate-600">Searched: {engineStatus.cacheSearch.join(' · ')}</p> : null}
            </details>
          );
        })}
      </div>
      <p className="mt-2 text-[9px] text-slate-500">Startup runs a short local warm-up and discards its test audio. Models are loaded by each generation worker and are not kept resident between jobs. No installation or model download is attempted.</p>
      {voiceStartupMessage && <p role="status" className={`mt-2 text-[10px] ${voiceStartupState === 'error' ? 'text-red-300' : 'text-emerald-200/90'}`}>{voiceStartupMessage}</p>}
    </div>

    <ModelLicenseNotice
      models={[
        ...(mode === 'hybrid'
          ? [
              { name: 'coqui/xtts-v2', role: 'Dialogue engine (XTTS v2)' },
              { name: 'suno/bark', role: 'Non-verbal engine (Bark)' },
            ]
          : [
              {
                name: engine === 'xtts_v2' ? 'coqui/xtts-v2' : 'suno/bark',
                role: engine === 'xtts_v2' ? 'Selected engine (XTTS v2)' : 'Selected engine (Bark)',
              },
            ]),
        ...(clonePath ? [{ name: 'Uploaded cloned voice reference', role: 'Consent required' }] : []),
      ]}
      compact
      defaultExpanded={mode === 'hybrid' || engine === 'xtts_v2'}
    />

    {/* Mode Description */}
    <div className={`rounded-lg border p-3 ${mode === 'hybrid' ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-slate-800 bg-slate-900/50'}`}>
      {mode === 'hybrid' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[9px]">
          <div><div className="font-bold uppercase tracking-widest text-emerald-300">1 · Main voice</div><div className="text-slate-400 mt-1">XTTS v2 speaks the dialogue. Select an XTTS system voice or cloned reference recording.</div></div>
          <div><div className="font-bold uppercase tracking-widest text-sky-300">2 · Non-verbal layer</div><div className="text-slate-400 mt-1">Bark handles rows such as [sigh], [laughter], [gasp], ambience and other expressive cues.</div></div>
          <div><div className="font-bold uppercase tracking-widest text-slate-300">3 · Stitch</div><div className="text-slate-400 mt-1">PanelForge renders each row with its own engine, then stitches the timeline into one output.</div></div>
        </div>
      ) : (
        <div className="text-[9px] text-slate-500">
          Standard mode generates speech for the full text using {engine === 'bark' ? 'Bark' : 'XTTS v2'}. Select any voice preset or custom voice from the database.
        </div>
      )}
    </div>

    <div className="grid grid-cols-12 gap-5 min-w-0">
      <div className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
        
        {/* Active Voice Selection Card */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400"/>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Active Speaker & Voice Binding</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded uppercase ${activeVoiceEngine === 'bark' ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}`}>
                {activeVoiceEngine === 'bark' ? 'Bark Voice' : 'XTTS Voice'}
              </span>
              <button
                onClick={() => setShowAddVoiceModal(true)}
                className="px-2 py-0.5 rounded border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-[9px] font-semibold flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3 h-3"/> Add Voice
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center pt-1">
            <div>
              <label className="block text-[8px] uppercase tracking-wider text-slate-500 mb-1">Select from Database</label>
              <select
                value={voiceId}
                onChange={e => setVoiceId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/60"
              >
                {voicesForEngine(activeVoiceEngine).map(v => (
                  <option key={v.voice_id} value={v.voice_id}>
                    {v.speaker_name} ({v.gender} · {v.accent_dialect}) {v.category === 'cloned' ? '★ Custom' : v.category === 'community' ? '✦ Shared' : ''}
                  </option>
                ))}
              </select>
            </div>

            {activeVoiceEngine === 'bark' ? (
              <div>
                <div className="flex items-center gap-1 mb-1">
                  <label className="text-[8px] uppercase tracking-wider text-slate-500">Custom Bark Preset Code (Optional)</label>
                  <InfoTooltip label="Custom Bark Preset Code" description="Overrides the selected database preset for Bark Standard generation. Accepts only safe built-in codes matching v2/<lang>_speaker_<0-9>, such as v2/en_speaker_9. Arbitrary file paths are rejected." />
                </div>
                <input
                  type="text"
                  value={customBarkPreset}
                  onChange={e => setCustomBarkPreset(e.target.value)}
                  placeholder="e.g. v2/en_speaker_9 or v2/es_speaker_0"
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 font-mono placeholder:text-slate-600 outline-none focus:border-sky-500/60"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[8px] uppercase tracking-wider text-slate-500 mb-1">Language</label>
                <select
                  value={language}
                  onChange={e => setLanguage(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500/60"
                >
                  {LANGUAGES.map(l => (
                    <option key={l} value={l}>{l.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {selectedVoice && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[8px] text-slate-500 border-t border-slate-800/80">
              <span className="text-slate-400 font-semibold">{selectedVoice.speaker_name}</span>
              <span>•</span>
              <span>{selectedVoice.gender}</span>
              <span>•</span>
              <span>{selectedVoice.age_group}</span>
              <span>•</span>
              <span>{selectedVoice.accent_dialect}</span>
              {selectedVoice.tone_tags.map(t => (
                <span key={t} className="px-1.5 py-0.5 rounded bg-slate-800/70 text-slate-400">{t}</span>
              ))}
              {clonePath && (
                <span className="ml-auto text-emerald-300 font-mono">Reference: {clonePath.split(/[\\/]/).pop()}</span>
              )}
            </div>
          )}
        </div>

        {/* Text Input Block */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                {mode==='standard'?'Main Text':'Hybrid Timeline'}
              </span>
              {mode === 'hybrid' && (
                <InfoTooltip label="Hybrid / Stitched Timeline" description="Each row is rendered with its own engine and voice in top-to-bottom order, then stitched into one audio deliverable. Reorder, duplicate, or insert XTTS dialogue and Bark non-verbal cue rows." />
              )}
            </div>
            {mode==='hybrid' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => addRow('xtts_v2')} className="px-2 py-1 rounded border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-[9px] flex items-center gap-1">
                  <Plus className="w-3 h-3"/> XTTS Dialogue
                </button>
                <button type="button" onClick={() => addRow('bark')} className="px-2 py-1 rounded border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 text-[9px] flex items-center gap-1">
                  <Plus className="w-3 h-3"/> Bark Cue
                </button>
              </div>
            ) : text.length > 0 && (
              <button type="button" onClick={() => setText('')} className="px-2 py-0.5 rounded border border-slate-700 text-slate-400 hover:text-slate-200 text-[9px]">
                Clear
              </button>
            )}
          </div>
          {mode==='standard' ? (
            <div>
              <textarea
                ref={el=>{textareaRefs.current.row_1=el}}
                value={text}
                onFocus={()=>setActiveRowId('row_1')}
                onChange={e=>setText(e.target.value)}
                rows={9}
                placeholder={engine==='bark'?'Write expressive dialogue and use the Bark quick-insert cues below…':'Write clean narration or paste your script…'}
                className="w-full resize-y min-h-[180px] bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-slate-200 outline-none focus:border-emerald-500/50"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[8px] text-slate-600">
                <span>Sentence splitting: {autoSplit?'ON':'OFF'} · tags stripped on XTTS: {stripTags?'ON':'OFF'}</span>
                <span className="font-mono text-slate-500">{text.trim() ? text.trim().split(/\s+/).length : 0} words · {text.length} chars</span>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {rows.map((row,index)=>(
                <div key={row.id} className={`rounded border bg-slate-950 p-2 ${row.engine === 'bark' ? 'border-sky-500/25' : 'border-emerald-500/25'}`}>
                  <div className="flex items-center gap-2 mb-2 flex-wrap">
                    <span className="text-[8px] font-mono text-slate-500">ROW {index+1}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[7px] font-bold uppercase tracking-wider ${row.engine === 'bark' ? 'bg-sky-500/15 text-sky-300 border border-sky-500/25' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'}`}>
                      {row.engine === 'bark' ? 'Non-Verbal Cue' : 'Dialogue'}
                    </span>
                    <select
                      value={row.engine}
                      onChange={e=>{
                        const nextEngine=e.target.value as 'bark'|'xtts_v2';
                        setRows(prev=>prev.map(r=>r.id===row.id?{...r,engine:nextEngine,voiceId:''}:r));
                      }}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[9px] text-slate-300"
                    >
                      <option value="bark">Bark</option>
                      <option value="xtts_v2">XTTS v2</option>
                    </select>
                    <select
                      value={row.voiceId}
                      onChange={e=>setRows(prev=>prev.map(r=>r.id===row.id?{...r,voiceId:e.target.value}:r))}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[9px] text-slate-300 max-w-[160px]"
                    >
                      <option value="">Default voice</option>
                      {voicesForEngine(row.engine).map(v=>(
                        <option key={v.voice_id} value={v.voice_id}>{v.speaker_name}</option>
                      ))}
                    </select>
                    <select
                      value={row.language}
                      onChange={e=>setRows(prev=>prev.map(r=>r.id===row.id?{...r,language:e.target.value}:r))}
                      className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[9px] text-slate-300"
                    >
                      {LANGUAGES.map(l=><option key={l}>{l}</option>)}
                    </select>
                    <div className="ml-auto flex items-center gap-1">
                      <button type="button" title="Move row up" aria-label={`Move row ${index+1} up`} disabled={index === 0} onClick={()=>moveRow(row.id, -1)} className="p-1 rounded border border-slate-800 text-slate-500 hover:text-slate-200 disabled:opacity-30">
                        <ArrowUp className="w-3 h-3"/>
                      </button>
                      <button type="button" title="Move row down" aria-label={`Move row ${index+1} down`} disabled={index === rows.length - 1} onClick={()=>moveRow(row.id, 1)} className="p-1 rounded border border-slate-800 text-slate-500 hover:text-slate-200 disabled:opacity-30">
                        <ArrowDown className="w-3 h-3"/>
                      </button>
                      <button type="button" title="Duplicate row" aria-label={`Duplicate row ${index+1}`} onClick={()=>duplicateRow(row.id)} className="p-1 rounded border border-slate-800 text-slate-500 hover:text-emerald-300">
                        <Copy className="w-3 h-3"/>
                      </button>
                      <button type="button" title="Remove row" aria-label={`Remove row ${index+1}`} disabled={rows.length <= 1} onClick={()=>removeRow(row.id)} className="p-1 rounded border border-slate-800 text-slate-500 hover:text-rose-300 disabled:opacity-30">
                        <Trash2 className="w-3 h-3"/>
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={el=>{textareaRefs.current[row.id]=el}}
                    value={row.text}
                    onFocus={()=>setActiveRowId(row.id)}
                    onChange={e=>setRows(prev=>prev.map(r=>r.id===row.id?{...r,text:e.target.value}:r))}
                    rows={3}
                    placeholder={row.engine === 'bark' ? `Bark cue or expressive line ${index+1} (e.g. [sighs], [laughter])…` : `XTTS dialogue block ${index+1}…`}
                    className="w-full bg-slate-900 border border-slate-800 rounded p-2 text-xs text-slate-200 outline-none focus:border-emerald-500/50"
                  />
                  {row.engine==='bark'&& (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {BARK_TAGS.map(tag=>(
                        <button type="button" key={tag} onClick={()=>insertTag(tag,row.id)} className="px-1.5 py-1 rounded bg-slate-900 border border-slate-700 text-[8px] text-sky-300 hover:border-sky-400/50">
                          {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {engine==='bark' && (
          <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3">
            <div className="text-[9px] font-bold uppercase tracking-widest text-sky-300 mb-2">Bark Quick Insert</div>
            <div className="flex flex-wrap gap-1.5">
              {BARK_TAGS.map(tag=>(
                <button key={tag} onClick={()=>insertTag(tag)} className="px-2 py-1 rounded border border-sky-500/20 bg-slate-950 text-[9px] text-sky-300 hover:border-sky-400/40">
                  {tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-3">
            <div className="flex items-center gap-1.5">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Hyperparameters</div>
              <InfoTooltip label="Generation Hyperparameters" description="Temperature controls expressiveness vs stability. Repetition and length penalties apply to XTTS v2 phrasing. Use a fixed seed and lock it to reproduce the same take." />
            </div>
            <label className="block text-[9px] text-slate-500">
              Temperature <b className="text-slate-300">{temperature.toFixed(2)}</b>
              <input type="range" min="0.1" max="1.2" step="0.05" value={temperature} onChange={e=>setTemperature(Number(e.target.value))} className="w-full"/>
            </label>
            {(engine==='xtts_v2' || mode==='hybrid')&& (
              <>
                <label className="block text-[9px] text-slate-500">
                  Repetition Penalty <b className="text-slate-300">{repetitionPenalty.toFixed(2)}</b>
                  <input type="range" min="1" max="3" step="0.05" value={repetitionPenalty} onChange={e=>setRepetitionPenalty(Number(e.target.value))} className="w-full"/>
                </label>
                <label className="block text-[9px] text-slate-500">
                  Length Penalty <b className="text-slate-300">{lengthPenalty.toFixed(2)}</b>
                  <input type="range" min="-1" max="1" step="0.05" value={lengthPenalty} onChange={e=>setLengthPenalty(Number(e.target.value))} className="w-full"/>
                </label>
              </>
            )}
            <div className="flex gap-2">
              <input type="number" aria-label="Generation seed" value={seed} onChange={e=>setSeed(Number(e.target.value))} className="flex-1 bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-300"/>
              <button type="button" title="Randomize seed" onClick={()=>setSeed(makeSeed())} className="p-2 rounded border border-slate-700 text-slate-300 hover:border-emerald-500/50"><Dice5 className="w-4 h-4"/></button>
              <button type="button" title={seedLocked ? 'Seed locked (click to unlock)' : 'Lock seed for reproducible takes'} onClick={()=>setSeedLocked(v=>!v)} className={`p-2 rounded border ${seedLocked?'border-emerald-400 text-emerald-300 bg-emerald-500/10':'border-slate-700 text-slate-500'}`}><Lock className="w-4 h-4"/></button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 space-y-3">
            <div className="flex items-center gap-1.5">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Output Hub</div>
              <InfoTooltip label="Output Hub" description="Select WAV (uncompressed master), MP3, or FLAC output. Normalization evens loudness; trimming removes dead air; auto-split chunks long scripts; auto-strip removes Bark tags from XTTS dialogue." />
            </div>
            <div className="flex gap-2">
              {(['wav','mp3','flac'] as const).map(f=>(
                <button type="button" key={f} onClick={()=>setFormat(f)} className={`flex-1 py-1.5 rounded border text-[9px] font-bold uppercase ${format===f?'border-emerald-400 text-emerald-300 bg-emerald-500/10':'border-slate-700 text-slate-500'}`}>
                  {f}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={normalize} onChange={e=>setNormalize(e.target.checked)}/> Loudness normalization</label>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={trimSilence} onChange={e=>setTrimSilence(e.target.checked)}/> Trim leading/trailing silence</label>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={autoSplit} onChange={e=>setAutoSplit(e.target.checked)}/> Auto-split sentences</label>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={stripTags} onChange={e=>setStripTags(e.target.checked)}/> Auto-strip tags on XTTS</label>
            <label className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={enableStreaming} onChange={e=>setEnableStreaming(e.target.checked)} disabled={batchSize > 1}/> HTTP audio streaming (single variation)</label>
          </div>
        </div>

        <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <div className="text-[9px] font-bold uppercase tracking-widest text-violet-300">Physical Audio Manipulation</div>
                <InfoTooltip label="Physical Audio Manipulation" description="Runs local post-processing after synthesis: pitch shift changes musical pitch, formant shift alters vocal tract warmth/brightness, and playback rate stretches tempo without chipmunking." />
              </div>
              <div className="text-[8px] text-slate-500 mt-1">Post-processes the final rendered audio locally, after Bark/XTTS generation.</div>
            </div>
            {(pitchShiftSemitones !== 0 || formantShift !== 1 || speedFactor !== 1) && (
              <button
                type="button"
                onClick={() => { setPitchShiftSemitones(0); setFormantShift(1); setSpeedFactor(1); }}
                className="px-2 py-1 rounded border border-violet-500/30 bg-violet-500/10 text-[9px] text-violet-200 hover:bg-violet-500/20 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3"/> Reset
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block text-[9px] text-slate-500">
              Pitch Tuning <b className="text-slate-300">{pitchShiftSemitones > 0 ? '+' : ''}{pitchShiftSemitones} st</b>
              <input aria-label="Pitch Tuning Slider" type="range" min="-12" max="12" step="1" value={pitchShiftSemitones} onChange={e=>setPitchShiftSemitones(Number(e.target.value))} className="w-full"/>
              <span className="text-[8px] text-slate-600">-12 to +12 semitones</span>
            </label>
            <label className="block text-[9px] text-slate-500">
              Formant Shifter <b className="text-slate-300">{formantShift.toFixed(2)}x</b>
              <input aria-label="Formant Shifter" type="range" min="0.5" max="1.5" step="0.01" value={formantShift} onChange={e=>setFormantShift(Number(e.target.value))} className="w-full"/>
              <span className="text-[8px] text-slate-600">0.5x deeper · 1.5x brighter</span>
            </label>
            <label className="block text-[9px] text-slate-500">
              Playback Rate <b className="text-slate-300">{speedFactor.toFixed(2)}x</b>
              <input aria-label="Playback Rate" type="range" min="0.5" max="2" step="0.01" value={speedFactor} onChange={e=>setSpeedFactor(Number(e.target.value))} className="w-full"/>
              <span className="text-[8px] text-slate-600">Pitch-preserving time stretch</span>
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Batch Variations</div>
              <InfoTooltip label="Batch Variations" description="Generate 1 to 4 sequential takes using incremented/random seeds or across the currently filtered voices (Standard mode only)." />
            </div>
            <div className="flex items-center gap-2">
              <input type="range" min="1" max="4" value={batchSize} onChange={e=>setBatchSize(Number(e.target.value))}/>
              <span className="text-xs font-mono text-emerald-300">{batchSize}</span>
              <select value={batchMode} onChange={e=>setBatchMode(e.target.value as any)} className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[9px] text-slate-300">
                <option value="iterate_seeds">Iterate Seeds</option>
                <option value="iterate_voices" disabled={mode === 'hybrid'}>Iterate Voices</option>
              </select>
            </div>
          </div>
          {mode === 'hybrid' && <p className="mt-2 text-[8px] text-slate-500">Hybrid mode keeps each row's assigned speaker; batch variations iterate seeds only.</p>}
        </div>

        {generationProgress && (generating || generationProgress.stage === 'COMPLETE' || generationProgress.stage === 'ERROR') && (
          <div className="rounded-lg border border-emerald-500/20 bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="text-[9px] font-bold uppercase tracking-widest text-emerald-300">Live Generation Progress</div>
              <div className="text-[9px] font-mono text-slate-500">{generationProgress.percent}%</div>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-400 transition-all duration-300" style={{width:`${generationProgress.percent}%`}} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px]">
              <span className="font-bold text-slate-200">{generationProgress.stage}</span>
              <span className="text-slate-500">{generationProgress.message}</span>
              {generationProgress.engine && <span className="text-emerald-300">{generationProgress.engine === 'xtts_v2' ? 'XTTS v2' : 'Bark'}</span>}
              {generationProgress.row && generationProgress.totalRows && <span className="text-slate-600">Row {generationProgress.row}/{generationProgress.totalRows}</span>}
            </div>
          </div>
        )}

        {error && <div className="p-3 rounded border border-rose-500/30 bg-rose-500/5 text-xs text-rose-300">{error}</div>}

        <div className="sticky bottom-0 z-20 flex gap-2 border-t border-slate-800 bg-slate-950/95 p-2 shadow-[0_-8px_18px_rgba(2,6,23,0.55)] backdrop-blur">
          <button
            type="button"
            onClick={()=>void generate()}
            disabled={generating || !canGenerate || !engineReadyForCurrentMode}
            className="flex-1 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold uppercase tracking-widest text-[10px] disabled:opacity-30 flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {generating ? <><Sparkles className="w-4 h-4 animate-pulse"/> Generating locally…</> : <><Wand2 className="w-4 h-4"/> Generate Audio</>}
          </button>
          {generating && (
            <button
              type="button"
              onClick={cancelGeneration}
              className="px-4 py-3 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 font-bold uppercase tracking-widest text-[10px] flex items-center gap-2 transition-colors"
            >
              <Square className="w-3.5 h-3.5"/> Cancel
            </button>
          )}
        </div>

        {result && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[9px] font-bold uppercase tracking-widest text-emerald-300">Generated Audio · {result.path}</div>
              <div className="flex items-center gap-2">
                {result.assetId && (
                  <button
                    type="button"
                    onClick={() => void copyAssetRef(result.assetId!, result.assetVersion)}
                    className="text-[9px] text-slate-300 hover:text-emerald-300 flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-700"
                  >
                    {copiedAssetKey === `${result.assetId}@v${result.assetVersion || 1}` ? <><Check className="w-3 h-3 text-emerald-300"/> Copied ref</> : <><Copy className="w-3 h-3"/> Copy asset ref</>}
                  </button>
                )}
                <a href={result.url} download className="text-[9px] text-emerald-300 hover:underline flex items-center gap-1"><Download className="w-3 h-3"/>Download</a>
                <button type="button" onClick={clearTakes} className="text-[9px] text-slate-500 hover:text-rose-300">Clear</button>
              </div>
            </div>
            <audio controls src={result.url} className="w-full"/>
            {result.assetId ? <p className="text-[9px] text-emerald-300">Registered in Creative Assets · {result.assetId.slice(0,8)} · v{result.assetVersion || 1}. Available to AudioDeck, Video Studio and StreamInject.</p> : result.assetRegistrationError ? <p className="text-[9px] text-amber-300">Audio generated, but Creative Asset registration failed: {result.assetRegistrationError}</p> : <p className="text-[9px] text-slate-500">Local audio output is ready.</p>}
          </div>
        )}

        {batchResults.length > 0 && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="text-[9px] uppercase tracking-widest text-emerald-300 font-bold">Batch Matrix · {batchResults.length} variation{batchResults.length===1?'':'s'}</div>
              <button type="button" onClick={clearTakes} className="text-[9px] text-slate-500 hover:text-rose-300">Clear takes</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {batchResults.map((item,index)=>(
                <div key={`${item.seed}-${index}`} className="rounded border border-slate-800 bg-slate-950 p-2">
                  <div className="flex items-center justify-between gap-2 text-[8px] font-mono text-slate-500">
                    <span className="truncate">Take {index+1} · Seed {item.seed}{item.assetId ? ' · v' + (item.assetVersion || 1) : ''}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.assetId && (
                        <button type="button" onClick={() => void copyAssetRef(item.assetId!, item.assetVersion)} className="text-slate-400 hover:text-emerald-300">
                          {copiedAssetKey === `${item.assetId}@v${item.assetVersion || 1}` ? 'Copied' : 'Copy ref'}
                        </button>
                      )}
                      <a href={item.url} download className="text-emerald-300 flex items-center gap-1 hover:underline"><Download className="w-3 h-3"/>Save</a>
                    </div>
                  </div>
                  <audio controls src={item.url} className="w-full mt-2"/>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Voice Database Aside */}
      <aside className="col-span-12 lg:col-span-4 rounded-lg border border-slate-800 bg-slate-900/50 p-3 min-w-0 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div>
            <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Voice Database</div>
            <div className="text-[8px] text-slate-600 mt-0.5">{voices.length} voices registered</div>
          </div>
          <button
            onClick={() => setShowAddVoiceModal(true)}
            className="px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] font-bold flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3"/> New Voice
          </button>
        </div>

        {/* Engine Filter Tabs */}
        <div className="flex gap-1 mb-2">
          {(['all', 'bark', 'xtts_v2'] as const).map(f => (
            <button
              key={f}
              onClick={() => setEngineFilter(f)}
              className={`flex-1 py-1 rounded border text-[8px] font-bold uppercase transition-colors ${engineFilter === f ? 'border-emerald-400 text-emerald-300 bg-emerald-500/15' : 'border-slate-800 text-slate-500 hover:text-slate-300'}`}
            >
              {f === 'all' ? 'All' : f === 'bark' ? 'Bark' : 'XTTS v2'}
            </button>
          ))}
        </div>

        {/* Category Tabs */}
        <div className="flex gap-1 mb-2">
          {(['all', 'system', 'cloned', 'community'] as const).map(c => (
            <button
              key={c}
              onClick={() => setVoiceCategory(c)}
              className={`flex-1 py-1.5 rounded border text-[8px] font-bold uppercase transition-colors ${voiceCategory === c ? 'border-emerald-400 text-emerald-300 bg-emerald-500/15' : 'border-slate-800 text-slate-500 hover:text-slate-300'}`}
            >
              {c === 'all' ? 'All' : c === 'cloned' ? 'Custom / Clones' : c === 'community' ? 'Shared' : 'System'}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative mb-3">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5"/>
          <input
            value={voiceSearch}
            onChange={e=>setVoiceSearch(e.target.value)}
            placeholder="Search speaker, accent or tone…"
            className="w-full bg-slate-950 border border-slate-800 rounded pl-8 pr-2 py-1.5 text-xs text-slate-300 placeholder:text-slate-600 outline-none focus:border-emerald-500/50"
          />
        </div>

        {/* Voice List */}
        <div className="space-y-1.5 max-h-[420px] overflow-y-auto custom-scrollbar flex-1">
          {filteredVoices.map(v => (
            <div
              key={v.voice_id}
              className={`p-2 rounded border transition-colors ${voiceId===v.voice_id?'border-emerald-500/50 bg-emerald-500/10':'border-slate-800 bg-slate-950 hover:border-slate-700'}`}
            >
              <div className="flex items-start gap-2">
                <button
                  onClick={()=>setVoiceId(v.voice_id)}
                  className="flex-1 text-left min-w-0 cursor-pointer"
                >
                  <div className="text-xs text-slate-200 font-semibold truncate flex items-center gap-1.5">
                    {v.speaker_name}
                    {v.category === 'cloned' && <span className="text-[8px] text-amber-400 font-normal">★ Custom</span>}
                    {v.category === 'community' && <span className="text-[8px] text-emerald-400 font-normal">✦ Shared</span>}
                  </div>
                  <div className="text-[8px] text-slate-500 truncate">
                    {v.gender} · {v.age_group} · {v.primary_language.toUpperCase()} · {v.accent_dialect}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {v.engine_compatibility.map(e => (
                      <span key={e} className={`px-1 rounded text-[7px] font-bold uppercase ${e==='xtts'?'bg-emerald-500/15 text-emerald-300':'bg-sky-500/15 text-sky-300'}`}>
                        {e==='xtts'?'XTTS':'BARK'}
                      </span>
                    ))}
                    {v.bark_prompt_path && (
                      <span className="px-1 rounded bg-slate-800 text-sky-400 font-mono text-[7px]">
                        {v.bark_prompt_path}
                      </span>
                    )}
                    {v.tone_tags.slice(0,3).map(t=>(
                      <span key={t} className="px-1 rounded bg-slate-800 text-slate-500 text-[7px]">{t}</span>
                    ))}
                  </div>
                </button>
                <button
                  type="button"
                  title={v.engine_compatibility.includes('xtts') && !v.xtts_embedding_path && !(v.speaker_name_xtts || v.speaker_name) ? 'XTTS requires a speaker ID or reference recording' : `Preview with ${resolvePreviewEngine(v) === 'xtts_v2' ? 'XTTS v2' : 'Bark'}`}
                  disabled={(resolvePreviewEngine(v) === 'xtts_v2' && !v.xtts_embedding_path && !(v.speaker_name_xtts || v.speaker_name)) || !audioDiagnostics?.engines?.[resolvePreviewEngine(v)]?.ready}
                  onClick={()=>void previewVoice(v)}
                  className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-slate-200 disabled:opacity-40"
                >
                  <Play className="w-3 h-3"/>
                </button>
                <button
                  title="Favorite"
                  onClick={()=>void toggleFavorite(v)}
                  className={`p-1.5 rounded border ${v.favorite?'border-amber-400/50 text-amber-300':'border-slate-700 text-slate-600'}`}
                >
                  <Heart className="w-3 h-3" fill={v.favorite?'currentColor':'none'}/>
                </button>
                {(v.category === 'cloned' || v.category === 'community') && (
                  <button
                    title={v.category === 'cloned' ? 'Publish voice to Shared / Community Tab' : 'Move voice to Custom / Clones Tab'}
                    onClick={()=>void toggleVoiceCategory(v)}
                    className={`p-1.5 rounded border transition-colors ${v.category === 'community' ? 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10' : 'border-slate-700 text-slate-500 hover:text-slate-200'}`}
                  >
                    <Share2 className="w-3 h-3"/>
                  </button>
                )}
                {v.category === 'cloned' && (
                  <button
                    title="Delete voice"
                    onClick={()=>void deleteVoice(v)}
                    className="p-1.5 rounded border border-slate-800 text-slate-600 hover:text-rose-400 hover:border-rose-500/40"
                  >
                    <Trash2 className="w-3 h-3"/>
                  </button>
                )}
              </div>
            </div>
          ))}
          {!filteredVoices.length && (
            <div className="text-[10px] text-slate-500 text-center py-6 px-3 border border-dashed border-slate-800 rounded-lg">
              {voiceCategory === 'cloned' ? (
                <div>
                  <div className="font-semibold text-slate-300 mb-1">No Custom Cloned Voices Yet</div>
                  <p className="text-slate-500 text-[9px] mb-2">Drop a 3–10s WAV/MP3 voice reference below or click 'New Voice' to create one.</p>
                </div>
              ) : voiceCategory === 'community' ? (
                <div>
                  <div className="font-semibold text-slate-300 mb-1">No Shared Voices Found</div>
                  <p className="text-slate-500 text-[9px]">Click the Share icon on any custom cloned voice to publish it to the Shared tab.</p>
                </div>
              ) : (
                <div>No matching voices found.</div>
              )}
            </div>
          )}
        </div>

        {/* XTTS reference upload stays inside PanelForge storage. */}
        {(engine === 'xtts_v2' || mode === 'hybrid' || voiceCategory === 'cloned') && (
          <label
            className="mt-3 block rounded-lg border border-dashed border-slate-700 bg-slate-950 p-4 text-center transition-colors hover:border-emerald-500/60"
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void uploadClone(file); }}
          >
            <input type="file" accept=".wav,.mp3,audio/wav,audio/mpeg" className="hidden" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadClone(file); event.currentTarget.value = ''; }} />
            <Upload className="mx-auto h-5 w-5 text-emerald-300"/>
            <div className="mt-2 text-[9px] font-bold text-slate-300">Drop or choose a 3–10s XTTS reference</div>
            <div className="mt-1 text-[8px] text-slate-600">WAV or MP3 · max 30 MB · stored in PanelForge only</div>
            {clonePath && <div className="mt-2 truncate font-mono text-[8px] text-emerald-300">Reference ready: {clonePath.split(/[\\/]/).pop()}</div>}
          </label>
        )}

        {previewUrl && (
          <div className="mt-3 rounded border border-emerald-500/20 bg-slate-950 p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                Preview{previewLabel ? ` · ${previewLabel}` : ''}
              </span>
              <button
                type="button"
                aria-label="Close voice preview"
                onClick={() => { setPreviewUrl(null); setPreviewLabel(null); }}
                className="text-slate-500 hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5"/>
              </button>
            </div>
            <audio controls src={previewUrl} className="w-full"/>
          </div>
        )}
      </aside>
    </div>

    {/* Add Custom Voice Modal */}
    {showAddVoiceModal && (
      <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-700 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400"/> Add Voice to Database
            </h3>
            <button
              onClick={() => setShowAddVoiceModal(false)}
              className="text-slate-500 hover:text-slate-300"
            >
              <X className="w-4 h-4"/>
            </button>
          </div>

          <form onSubmit={e => void createCustomVoice(e)} className="space-y-3">
            <div>
              <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Speaker / Display Name *</label>
              <input
                type="text"
                required
                value={newVoiceName}
                onChange={e => setNewVoiceName(e.target.value)}
                placeholder="e.g. British Storyteller or Maria"
                className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Target Engine</label>
                <select
                  value={newVoiceEngine}
                  onChange={e => setNewVoiceEngine(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="xtts">XTTS v2</option>
                  <option value="bark">Bark</option>
                  <option value="both">Both Engines</option>
                </select>
              </div>
              <div>
                <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Language</label>
                <select
                  value={newVoiceLang}
                  onChange={e => setNewVoiceLang(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  {LANGUAGES.map(l => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Gender</label>
                <select
                  value={newVoiceGender}
                  onChange={e => setNewVoiceGender(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="neutral">Neutral</option>
                </select>
              </div>
              <div>
                <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Age</label>
                <select
                  value={newVoiceAge}
                  onChange={e => setNewVoiceAge(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value="youth">Youth</option>
                  <option value="adult">Adult</option>
                  <option value="mature">Mature</option>
                </select>
              </div>
              <div>
                <label className="block text-[9px] uppercase font-bold text-slate-400 mb-1">Accent</label>
                <input
                  type="text"
                  value={newVoiceAccent}
                  onChange={e => setNewVoiceAccent(e.target.value)}
                  placeholder="standard / RP"
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200"
                />
              </div>
            </div>

            {(newVoiceEngine === 'bark' || newVoiceEngine === 'both') && (
              <div>
                <label className="block text-[9px] uppercase font-bold text-sky-400 mb-1">Bark Prompt Path / Code</label>
                <input
                  type="text"
                  value={newVoiceBarkPrompt}
                  onChange={e => setNewVoiceBarkPrompt(e.target.value)}
                  placeholder="e.g. v2/en_speaker_9 or custom path to .npz"
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder:text-slate-600 outline-none focus:border-sky-500"
                />
              </div>
            )}

            {(newVoiceEngine === 'xtts' || newVoiceEngine === 'both') && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[9px] uppercase font-bold text-emerald-400 mb-1">XTTS Model Speaker ID (Optional if sample uploaded)</label>
                  <input
                    type="text"
                    value={newVoiceSpeakerName}
                    onChange={e => setNewVoiceSpeakerName(e.target.value)}
                    placeholder="e.g. Ana Florence, Damien Black, Claribel Dervla"
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-600 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[9px] uppercase font-bold text-emerald-400 mb-1">XTTS Reference Sample (uploaded above)</label>
                  <input
                    type="text"
                    value={newVoiceEmbeddingPath}
                    readOnly
                    placeholder={clonePath || 'Upload a reference sample above'}
                    className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-200 placeholder:text-slate-600 outline-none focus:border-emerald-500"
                  />
                  {clonePath && (
                    <button
                      type="button"
                      onClick={() => setNewVoiceEmbeddingPath(clonePath)}
                      className="mt-1 text-[8px] text-emerald-400 underline cursor-pointer"
                    >
                      Use currently uploaded clone audio ({clonePath.split(/[\\/]/).pop()})
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddVoiceModal(false)}
                className="px-3 py-1.5 rounded border border-slate-700 text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addingVoice}
                className="px-4 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs uppercase disabled:opacity-50"
              >
                {addingVoice ? 'Saving...' : 'Save Voice'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

    {confirmDialog}
  </section>;
};
