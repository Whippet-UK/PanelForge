/**
 * Speech-band level meter for the avatar.
 *
 * - One shared AudioContext for the whole page, so React re-renders / remounts
 *   never create a second context.
 * - `createMediaElementSource` may only be called ONCE per element. Sources are
 *   cached in a WeakMap and reused, so a re-render can never throw
 *   "HTMLMediaElement already connected previously to a different MediaElementSourceNode".
 * - A media element source is always wired to `destination` as well, so the voice
 *   stays audible; the analyser is a side branch that is never connected onward.
 */

type AudioContextCtor = typeof AudioContext;

interface SourceEntry {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
}

const elementSources = new WeakMap<HTMLMediaElement, SourceEntry>();
let sharedContext: AudioContext | null = null;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export function getSharedAudioContext(): AudioContext | null {
  if (sharedContext && sharedContext.state !== 'closed') return sharedContext;
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  sharedContext = new Ctor();
  return sharedContext;
}

export const SPEECH_LOW_HZ = 85;
export const SPEECH_HIGH_HZ = 3000;

export class AvatarAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private bins: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(128));
  private connected: Array<{ from: AudioNode; to: AudioNode }> = [];
  private streamSource: MediaStreamAudioSourceNode | null = null;
  private smoothed = 0;
  private testStop: (() => void) | null = null;

  /** Creates (or re-creates for a different context) the analyser. */
  private ensureAnalyser(ctx: AudioContext): AnalyserNode {
    if (this.analyser && this.ctx === ctx) return this.analyser;
    this.detachAll();
    this.ctx = ctx;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.55;
    this.analyser = analyser;
    this.bins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    return analyser;
  }

  private link(from: AudioNode, to: AudioNode): void {
    from.connect(to);
    this.connected.push({ from, to });
  }

  private resume(ctx: AudioContext): void {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  /** Taps an <audio>/<video> element. Safe to call repeatedly with the same element. */
  attachElement(element: HTMLMediaElement): boolean {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    let entry = elementSources.get(element);
    if (!entry) {
      try {
        const source = ctx.createMediaElementSource(element);
        source.connect(ctx.destination); // keep the voice audible
        entry = { ctx, source };
        elementSources.set(element, entry);
      } catch {
        // Element already owned by a context we do not control: cannot be tapped.
        return false;
      }
    }
    const analyser = this.ensureAnalyser(entry.ctx);
    if (!this.connected.some((c) => c.from === entry.source && c.to === analyser)) {
      this.link(entry.source, analyser);
    }
    this.resume(entry.ctx);
    return true;
  }

  /** Taps any node from PanelForge's own graph. The node keeps its existing routing. */
  attachNode(node: AudioNode): boolean {
    const analyser = this.ensureAnalyser(node.context as AudioContext);
    if (!this.connected.some((c) => c.from === node && c.to === analyser)) this.link(node, analyser);
    return true;
  }

  /** Mic / loopback. Never routed to the speakers, so there is no feedback loop. */
  attachStream(stream: MediaStream): boolean {
    const ctx = getSharedAudioContext();
    if (!ctx || stream.getAudioTracks().length === 0) return false;
    const analyser = this.ensureAnalyser(ctx);
    this.streamSource?.disconnect();
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    this.streamSource = source;
    this.resume(ctx);
    return true;
  }

  detachStream(): void {
    this.streamSource?.disconnect();
    this.streamSource = null;
  }

  /** Removes only the analyser branches. Never touches the element -> destination path. */
  detachAll(): void {
    for (const { from, to } of this.connected) {
      try {
        from.disconnect(to);
      } catch {
        /* already disconnected */
      }
    }
    this.connected = [];
    this.detachStream();
  }

  /** ~1.6 s speech-band tone, amplitude-modulated at a syllable rate. */
  async playTestVoice(): Promise<void> {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    this.stopTest();
    const analyser = this.ensureAnalyser(ctx);
    await ctx.resume().catch(() => undefined);
    const now = ctx.currentTime;
    const duration = 1.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const out = ctx.createGain();
    out.gain.value = 0.12; // quiet: it is a test tone
    const oscs: OscillatorNode[] = [];
    for (const [freq, level] of [[140, 1], [420, 0.7], [900, 0.5], [1800, 0.25]] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level * 0.3;
      osc.connect(g).connect(gain);
      oscs.push(osc);
    }
    // syllable envelope: 5 bursts
    gain.gain.setValueAtTime(0, now);
    for (let i = 0; i < 5; i += 1) {
      const t = now + i * 0.32;
      gain.gain.linearRampToValueAtTime(1, t + 0.05);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.22);
      gain.gain.linearRampToValueAtTime(0, t + 0.3);
    }
    gain.connect(out);
    out.connect(ctx.destination);
    out.connect(analyser);
    for (const osc of oscs) {
      osc.start(now);
      osc.stop(now + duration);
    }
    const cleanup = (): void => {
      try {
        out.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
      this.testStop = null;
    };
    oscs[0].onended = cleanup;
    this.testStop = () => {
      for (const osc of oscs) {
        try {
          osc.stop();
        } catch {
          /* ignore */
        }
      }
      cleanup();
    };
  }

  stopTest(): void {
    this.testStop?.();
  }

  /**
   * Speech-band level 0..1 (85 Hz - 3 kHz bins of a 256-point FFT), smoothed with a
   * fast attack and slower release so the mouth snaps open and relaxes naturally.
   */
  readLevel(dtSeconds: number, sensitivity: number): number {
    const analyser = this.analyser;
    const ctx = this.ctx;
    if (!analyser || !ctx) {
      this.smoothed *= Math.exp(-dtSeconds * 10);
      return this.smoothed < 0.001 ? 0 : this.smoothed;
    }
    analyser.getByteFrequencyData(this.bins);
    const binHz = ctx.sampleRate / analyser.fftSize;
    const lo = Math.max(1, Math.ceil(SPEECH_LOW_HZ / binHz));
    const hi = Math.min(this.bins.length - 1, Math.floor(SPEECH_HIGH_HZ / binHz));
    let sum = 0;
    let n = 0;
    for (let i = lo; i <= hi; i += 1) {
      sum += this.bins[i];
      n += 1;
    }
    const mean = n > 0 ? sum / n / 255 : 0;
    const gated = Math.max(0, mean - 0.03);
    const target = Math.min(1, Math.pow(gated * sensitivity * 2.2, 0.8));
    const rate = target > this.smoothed ? 28 : 9;
    this.smoothed += (target - this.smoothed) * (1 - Math.exp(-dtSeconds * rate));
    return this.smoothed;
  }

  dispose(): void {
    this.stopTest();
    this.detachAll();
    this.analyser = null;
    this.ctx = null;
  }
}
