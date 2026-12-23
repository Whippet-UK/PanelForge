export interface JinkyVoiceStatus {
  sidecarOnline: boolean;
  managedByPanelForge: boolean;
  processRunning: boolean;
  scriptExists: boolean;
  modelExists: boolean;
  voicesExists: boolean;
  modelPath: string;
  voicesPath: string;
  voice: string;
  lang: string;
  speed: number;
  availableVoices?: string[];
  device: string;
  vramUsedGb: number;
  providers: string[];
  ttsReady: boolean;
  ttsLoaded: boolean;
  sttAvailable: boolean;
  sttLoaded: boolean;
  whisperModel: string;
  whisperComputeType: string;
  sidecarUrl: string;
  pythonBin?: string | null;
  lastError: string | null;
}

export interface VoiceSynthesisOverrides {
  voice?: string;
  lang?: string;
  speed?: number;
}

export const KOKORO_V1_FALLBACK_VOICES: ReadonlyArray<string> = [
  'bf_emma',
  'bf_alice',
  'bf_isabella',
  'bf_lily',
  'bm_daniel',
  'bm_fable',
  'bm_george',
  'bm_lewis',
  'af_heart',
  'af_alloy',
  'af_aoede',
  'af_bella',
  'af_jessica',
  'af_kore',
  'af_nicole',
  'af_nova',
  'af_river',
  'af_sarah',
  'af_sky',
  'am_adam',
  'am_echo',
  'am_eric',
  'am_fenrir',
  'am_liam',
  'am_michael',
  'am_onyx',
  'am_puck',
  'am_santa',
];

const VOICE_PREFIX_INFO: Record<string, { region: string; gender: string; lang: string }> = {
  bf: { region: 'British', gender: 'Female', lang: 'en-gb' },
  bm: { region: 'British', gender: 'Male', lang: 'en-gb' },
  af: { region: 'American', gender: 'Female', lang: 'en-us' },
  am: { region: 'American', gender: 'Male', lang: 'en-us' },
  ef: { region: 'Spanish', gender: 'Female', lang: 'es' },
  em: { region: 'Spanish', gender: 'Male', lang: 'es' },
  ff: { region: 'French', gender: 'Female', lang: 'fr-fr' },
  hf: { region: 'Hindi', gender: 'Female', lang: 'hi' },
  hm: { region: 'Hindi', gender: 'Male', lang: 'hi' },
  if: { region: 'Italian', gender: 'Female', lang: 'it' },
  im: { region: 'Italian', gender: 'Male', lang: 'it' },
  jf: { region: 'Japanese', gender: 'Female', lang: 'ja' },
  jm: { region: 'Japanese', gender: 'Male', lang: 'ja' },
  pf: { region: 'Portuguese', gender: 'Female', lang: 'pt-br' },
  pm: { region: 'Portuguese', gender: 'Male', lang: 'pt-br' },
  zf: { region: 'Mandarin', gender: 'Female', lang: 'cmn' },
  zm: { region: 'Mandarin', gender: 'Male', lang: 'cmn' },
};

export function inferKokoroLangFromVoice(voiceId: string): string {
  const prefix = voiceId.trim().toLowerCase().slice(0, 2);
  return VOICE_PREFIX_INFO[prefix]?.lang ?? 'en-gb';
}

export function formatKokoroVoiceLabel(voiceId: string): string {
  const trimmed = voiceId.trim();
  const parts = trimmed.split('_');
  if (parts.length < 2) return trimmed;
  const prefix = parts[0].toLowerCase();
  const rawName = parts.slice(1).join(' ');
  const displayName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const meta = VOICE_PREFIX_INFO[prefix];
  if (!meta) return `${displayName} (${trimmed})`;
  return `${displayName} · ${meta.region} ${meta.gender} (${trimmed})`;
}

const THOUGHT_TAG_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['<think>', '</think>'],
  ['<|channel>thought', '<channel|>'],
];

/**
 * Streaming filter that removes <think>...</think>, <|channel>thought...<channel|>,
 * and fenced ```...``` code blocks even when delimiters are split across SSE token chunks.
 * Emits a short spoken cue when a code block closes instead of reading code aloud.
 */
export class StreamingThoughtFilter {
  private activeClose: string | null = null;
  private inCodeBlock = false;
  private codeFenceLangBuffer = '';
  private readingCodeLang = false;
  private codeBlockAnnounced = false;
  private carry = '';

  reset(): void {
    this.activeClose = null;
    this.inCodeBlock = false;
    this.codeFenceLangBuffer = '';
    this.readingCodeLang = false;
    this.codeBlockAnnounced = false;
    this.carry = '';
  }

  /** Pre-seed state when resuming a continuation that stopped inside an unclosed code fence. */
  startInsideCodeBlock(): void {
    this.reset();
    this.inCodeBlock = true;
    this.codeBlockAnnounced = true;
  }

  feed(token: string): string {
    let text = this.carry + token;
    this.carry = '';
    const out: string[] = [];

    while (text.length > 0) {
      if (this.activeClose !== null) {
        const lowerText = text.toLowerCase();
        const lowerClose = this.activeClose.toLowerCase();
        const endIdx = lowerText.indexOf(lowerClose);
        if (endIdx >= 0) {
          text = text.slice(endIdx + this.activeClose.length);
          this.activeClose = null;
        } else {
          const keep = Math.max(0, this.activeClose.length - 1);
          this.carry = text.length > keep ? text.slice(-keep) : text;
          break;
        }
      } else if (this.inCodeBlock) {
        if (this.readingCodeLang) {
          const nlIdx = text.indexOf('\n');
          if (nlIdx >= 0) {
            this.codeFenceLangBuffer += text.slice(0, nlIdx);
            this.readingCodeLang = false;
            text = text.slice(nlIdx + 1);
          } else {
            this.codeFenceLangBuffer = (this.codeFenceLangBuffer + text).slice(0, 24);
            break;
          }
        }
        const closeIdx = text.indexOf('```');
        if (closeIdx >= 0) {
          if (!this.codeBlockAnnounced) {
            const lang = this.codeFenceLangBuffer.trim().toLowerCase();
            out.push(
              lang === 'html' || lang === 'htm'
                ? '\nI have written the HTML app. You can view it in the live preview panel.\n'
                : '\nI have written the code block on screen.\n',
            );
            this.codeBlockAnnounced = true;
          }
          this.inCodeBlock = false;
          this.readingCodeLang = false;
          this.codeFenceLangBuffer = '';
          this.codeBlockAnnounced = false;
          text = text.slice(closeIdx + 3);
        } else {
          const keep = 2;
          this.carry = text.length > keep ? text.slice(-keep) : text;
          break;
        }
      } else {
        const lowerText = text.toLowerCase();
        let earliestIdx = -1;
        let matchedKind: 'thought' | 'code' | null = null;
        let matchedOpen = '';
        let matchedClose = '';

        for (const [openTag, closeTag] of THOUGHT_TAG_PAIRS) {
          const idx = lowerText.indexOf(openTag);
          if (idx >= 0 && (earliestIdx < 0 || idx < earliestIdx)) {
            earliestIdx = idx;
            matchedKind = 'thought';
            matchedOpen = openTag;
            matchedClose = closeTag;
          }
        }

        const fenceIdx = text.indexOf('```');
        if (fenceIdx >= 0 && (earliestIdx < 0 || fenceIdx < earliestIdx)) {
          earliestIdx = fenceIdx;
          matchedKind = 'code';
          matchedOpen = '```';
          matchedClose = '```';
        }

        if (earliestIdx >= 0 && matchedKind === 'thought') {
          out.push(text.slice(0, earliestIdx));
          this.activeClose = matchedClose;
          text = text.slice(earliestIdx + matchedOpen.length);
        } else if (earliestIdx >= 0 && matchedKind === 'code') {
          out.push(text.slice(0, earliestIdx));
          this.inCodeBlock = true;
          this.readingCodeLang = true;
          this.codeFenceLangBuffer = '';
          this.codeBlockAnnounced = false;
          text = text.slice(earliestIdx + 3);
        } else {
          const maxPrefixLen = Math.max(2, ...THOUGHT_TAG_PAIRS.map(([open]) => open.length) ) - 1;
          let partialLen = 0;
          for (let k = Math.min(lowerText.length, maxPrefixLen); k > 0; k -= 1) {
            const suffix = lowerText.slice(lowerText.length - k);
            if (THOUGHT_TAG_PAIRS.some(([open]) => open.startsWith(suffix)) || '```'.startsWith(suffix)) {
              partialLen = k;
              break;
            }
          }
          if (partialLen > 0) {
            out.push(text.slice(0, -partialLen));
            this.carry = text.slice(-partialLen);
          } else {
            out.push(text);
          }
          break;
        }
      }
    }

    return out.join('');
  }

  flush(): string {
    if (this.activeClose !== null || this.inCodeBlock) {
      const wasCode = this.inCodeBlock && !this.codeBlockAnnounced;
      this.carry = '';
      this.activeClose = null;
      this.inCodeBlock = false;
      this.readingCodeLang = false;
      this.codeFenceLangBuffer = '';
      this.codeBlockAnnounced = false;
      return wasCode ? '\nI have written the code on screen.\n' : '';
    }
    const rem = this.carry;
    this.carry = '';
    return rem;
  }
}

function lineLooksLikeRawCode(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (/^(?:<!doctype\s+html|<\/?(?:html|head|body|meta|title|style|script|div|span|form|input|select|option|button|ul|li|header|main|footer|section|canvas|svg|h[1-6])\b)/i.test(trimmed)) {
    return true;
  }
  if (/^(?:const|let|var|function|return|import|export|class|@media|@keyframes|:root|\*)\b/.test(trimmed) && /[{}();=]/.test(trimmed)) {
    return true;
  }
  if (/document\.getElementById|addEventListener|localStorage\.|querySelector|innerHTML|border-radius|background-color|grid-template-columns|font-family/i.test(trimmed)) {
    return true;
  }
  const symbolCount = (trimmed.match(/[{};<>[\]=]/g) ?? []).length;
  return symbolCount >= 4 && symbolCount / trimmed.length > 0.12;
}

export function cleanForSpeech(text: string): string {
  const cleanedLines = text
    .replace(/```[\w-]*[\s\S]*?```/g, ' ')
    .replace(/```[\w-]*/g, ' ')
    .split(/\r?\n/)
    .filter((line) => !lineLooksLikeRawCode(line))
    .join(' ');
  return cleanedLines
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/`[^`]{24,}`/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[*#`~_>]+/g, '')
    .replace(/^\s*[-+•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitCompletedSentences(buffer: string): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let start = 0;
  const len = buffer.length;

  for (let i = 0; i < len; i += 1) {
    const ch = buffer[i];
    if (ch === '\n') {
      const chunk = buffer.slice(start, i).trim();
      if (chunk) sentences.push(chunk);
      start = i + 1;
      continue;
    }
    if (ch === '.' || ch === '!' || ch === '?') {
      const nextCh = i + 1 < len ? buffer[i + 1] : '';
      if (ch === '.' && /\d/.test(nextCh)) continue;
      if (nextCh === '.' || nextCh === '!' || nextCh === '?') continue;
      // Wait for trailing whitespace during streaming so decimals or abbreviations don't split prematurely.
      if (i + 1 < len && /\s/.test(nextCh)) {
        const chunk = buffer.slice(start, i + 1).trim();
        if (chunk) sentences.push(chunk);
        start = i + 1;
      }
    }
  }

  return {
    sentences,
    remainder: buffer.slice(start),
  };
}

export function normalizeVoiceCommand(rawText: string): 'stop_voice' | 'clear_memory' | null {
  const normalized = rawText
    .trim()
    .toLowerCase()
    .replace(/^[/"'\s]+|[.!?,;"'\s]+$/g, '');
  if (!normalized) return null;
  if (normalized === 'quit' || normalized === 'exit' || normalized === 'goodbye') {
    return 'stop_voice';
  }
  if (normalized === 'clear memory') {
    return 'clear_memory';
  }
  return null;
}

interface QueuedSpeechItem {
  epoch: number;
  text: string;
  controller: AbortController;
  audioPromise: Promise<Blob | null>;
}

export class JinkySpeechQueue {
  private epoch = 0;
  private queue: QueuedSpeechItem[] = [];
  private draining = false;
  private volume = 1;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activePlaybackFinish: (() => void) | null = null;
  private onSpeakingChange?: (speaking: boolean) => void;
  private onError?: (message: string) => void;

  constructor(callbacks?: {
    onSpeakingChange?: (speaking: boolean) => void;
    onError?: (message: string) => void;
    volume?: number;
  }) {
    this.onSpeakingChange = callbacks?.onSpeakingChange;
    this.onError = callbacks?.onError;
    if (typeof callbacks?.volume === 'number' && Number.isFinite(callbacks.volume)) {
      this.volume = Math.max(0, Math.min(1, callbacks.volume));
    }
  }

  setVolume(volume: number): void {
    const clamped = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 1;
    this.volume = clamped;
    if (this.activeAudio) {
      this.activeAudio.volume = clamped;
    }
  }

  enqueue(rawSentence: string, overrides?: VoiceSynthesisOverrides): void {
    const cleaned = cleanForSpeech(rawSentence);
    if (!cleaned || !/[A-Za-z0-9]/.test(cleaned)) return;

    const itemEpoch = this.epoch;
    const controller = new AbortController();
    const audioPromise = this.fetchSentenceAudio(cleaned, controller.signal, itemEpoch, overrides);

    this.queue.push({
      epoch: itemEpoch,
      text: cleaned,
      controller,
      audioPromise,
    });

    if (!this.draining) {
      void this.drain();
    }
  }

  cancelAll(): void {
    this.epoch += 1;
    for (const item of this.queue) {
      item.controller.abort();
    }
    this.queue = [];
    this.stopCurrentAudio();
    this.onSpeakingChange?.(false);
  }

  private stopCurrentAudio(): void {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.removeAttribute('src');
        this.activeAudio.load();
      } catch {
        // ignore audio teardown errors
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (this.activePlaybackFinish) {
      const finish = this.activePlaybackFinish;
      this.activePlaybackFinish = null;
      finish();
    }
  }

  private async fetchSentenceAudio(
    text: string,
    signal: AbortSignal,
    itemEpoch: number,
    overrides?: VoiceSynthesisOverrides,
  ): Promise<Blob | null> {
    try {
      const body: Record<string, unknown> = { text };
      if (overrides?.voice && overrides.voice.trim()) body.voice = overrides.voice.trim();
      if (overrides?.lang && overrides.lang.trim()) body.lang = overrides.lang.trim();
      if (typeof overrides?.speed === 'number' && Number.isFinite(overrides.speed)) {
        body.speed = Math.max(0.5, Math.min(2.0, overrides.speed));
      }
      const response = await fetch('/api/jinky/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
      if (signal.aborted || itemEpoch !== this.epoch) return null;
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        this.onError?.(data?.error || `Voice synthesis failed (HTTP ${response.status}).`);
        return null;
      }
      return await response.blob();
    } catch (error) {
      if (signal.aborted || itemEpoch !== this.epoch) return null;
      const msg = error instanceof Error ? error.message : 'Voice sidecar request failed.';
      this.onError?.(msg);
      return null;
    }
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    this.onSpeakingChange?.(true);
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift()!;
        if (item.epoch !== this.epoch) continue;
        const blob = await item.audioPromise;
        if (!blob || item.epoch !== this.epoch) continue;
        await this.playBlob(blob, item.epoch);
      }
    } finally {
      this.draining = false;
      if (this.queue.length === 0) {
        this.onSpeakingChange?.(false);
      } else {
        void this.drain();
      }
    }
  }

  private playBlob(blob: Blob, itemEpoch: number): Promise<void> {
    return new Promise((resolve) => {
      if (itemEpoch !== this.epoch) {
        resolve();
        return;
      }
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = this.volume;
      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        audio.onended = null;
        audio.onerror = null;
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          this.activeObjectUrl = null;
        } else {
          URL.revokeObjectURL(url);
        }
        if (this.activePlaybackFinish === cleanup) {
          this.activePlaybackFinish = null;
        }
        resolve();
      };
      this.activeAudio = audio;
      this.activeObjectUrl = url;
      this.activePlaybackFinish = cleanup;
      audio.onended = cleanup;
      audio.onerror = () => {
        this.onError?.('Browser could not play synthesized speech audio.');
        cleanup();
      };
      void audio.play().catch((err) => {
        if (itemEpoch === this.epoch) {
          this.onError?.(err instanceof Error ? err.message : 'Audio playback was blocked by the browser.');
        }
        cleanup();
      });
    });
  }
}

function downsampleTo16kMono(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === 16000 || input.length === 0) return input;
  const targetLen = Math.max(1, Math.round((input.length * 16000) / sourceRate));
  const out = new Float32Array(targetLen);
  const ratio = input.length / targetLen;
  for (let i = 0; i < targetLen; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] ?? 0;
    const b = input[Math.min(idx + 1, input.length - 1)] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

function encodeMono16kWavBase64(samples16k: Float32Array): string {
  const byteLength = 44 + samples16k.length * 2;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples16k.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 16000, true);
  view.setUint32(28, 16000 * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples16k.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples16k.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples16k[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export interface MicCaptureController {
  stop: () => void;
}

export async function startMicSilenceMonitor(options: {
  shouldPauseCapture: () => boolean;
  onSpeechStateChange: (state: 'listening' | 'recording' | 'transcribing') => void;
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
}): Promise<MicCaptureController> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone capture is not supported in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(2048, 1, 1);

  const sampleRate = audioCtx.sampleRate || 48000;
  const blockSec = 2048 / sampleRate;
  const preRollBlocks = Math.max(2, Math.round(0.35 / blockSec));
  const silenceBlocksNeeded = Math.max(4, Math.round(1.4 / blockSec));
  const minSpeechBlocks = Math.max(2, Math.round(0.25 / blockSec));
  const maxBlocks = Math.max(10, Math.round(30.0 / blockSec));
  const rmsThreshold = 0.015;

  let stopped = false;
  let transcribing = false;
  let speechStarted = false;
  let speechBlocks = 0;
  let silentBlocks = 0;
  let totalBlocks = 0;
  let preRoll: Float32Array[] = [];
  let recorded: Float32Array[] = [];

  const resetCaptureState = () => {
    speechStarted = false;
    speechBlocks = 0;
    silentBlocks = 0;
    totalBlocks = 0;
    preRoll = [];
    recorded = [];
  };

  const flushUtterance = async (chunks: Float32Array[]) => {
    if (stopped || transcribing) return;
    transcribing = true;
    options.onSpeechStateChange('transcribing');
    try {
      const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(totalLen);
      let pos = 0;
      for (const c of chunks) {
        merged.set(c, pos);
        pos += c.length;
      }
      const resampled = downsampleTo16kMono(merged, sampleRate);
      const audioBase64 = encodeMono16kWavBase64(resampled);
      const resp = await fetch('/api/jinky/stt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType: 'audio/wav' }),
      });
      if (stopped) return;
      const data = await resp.json().catch(() => null) as { text?: string; error?: string } | null;
      if (!resp.ok) {
        options.onError(data?.error || `Speech transcription failed (HTTP ${resp.status}).`);
        return;
      }
      const text = typeof data?.text === 'string' ? data.text.trim() : '';
      if (text) options.onTranscript(text);
    } catch (err) {
      if (!stopped) {
        options.onError(err instanceof Error ? err.message : 'Speech transcription failed.');
      }
    } finally {
      transcribing = false;
      if (!stopped) options.onSpeechStateChange('listening');
    }
  };

  options.onSpeechStateChange('listening');

  processor.onaudioprocess = (ev) => {
    if (stopped || transcribing || options.shouldPauseCapture()) {
      if (speechStarted) resetCaptureState();
      return;
    }
    const channelData = ev.inputBuffer.getChannelData(0);
    const copy = new Float32Array(channelData.length);
    copy.set(channelData);

    let sumSq = 0;
    for (let i = 0; i < copy.length; i += 1) {
      sumSq += copy[i] * copy[i];
    }
    const rms = Math.sqrt(sumSq / copy.length);

    if (!speechStarted) {
      preRoll.push(copy);
      if (preRoll.length > preRollBlocks) preRoll.shift();
      if (rms >= rmsThreshold) {
        speechStarted = true;
        speechBlocks = 1;
        silentBlocks = 0;
        totalBlocks = preRoll.length;
        recorded = [...preRoll];
        preRoll = [];
        options.onSpeechStateChange('recording');
      }
    } else {
      recorded.push(copy);
      totalBlocks += 1;
      if (rms >= rmsThreshold) {
        speechBlocks += 1;
        silentBlocks = 0;
      } else {
        silentBlocks += 1;
      }

      if ((silentBlocks >= silenceBlocksNeeded && speechBlocks >= minSpeechBlocks) || totalBlocks >= maxBlocks) {
        const finalized = speechBlocks >= minSpeechBlocks ? recorded : null;
        resetCaptureState();
        if (finalized) {
          void flushUtterance(finalized);
        } else {
          options.onSpeechStateChange('listening');
        }
      }
    }
  };

  source.connect(processor);
  processor.connect(audioCtx.destination);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      try {
        processor.disconnect();
        source.disconnect();
      } catch {
        // ignore
      }
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      void audioCtx.close().catch(() => undefined);
    },
  };
}
