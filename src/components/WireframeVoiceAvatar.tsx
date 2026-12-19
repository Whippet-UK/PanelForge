import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { Crosshair, ImagePlus, Maximize2, Mic, Minimize2, RotateCcw, Settings, Volume2 } from 'lucide-react';
import { AvatarAudioEngine } from './wireframe-avatar/audioEngine';
import { installSpeechAudioTap, subscribeSpeechAudio } from './wireframe-avatar/audioTap';
import { BlinkTimer, fitImage, renderFrame, type ImageRect } from './wireframe-avatar/renderer';
import {
  clearSettings,
  cloneDefaults,
  loadCustomImage,
  loadMode,
  loadSettings,
  saveCustomImage,
  saveMode,
  saveSettings,
} from './wireframe-avatar/storage';
import { AVATAR_BG, DEFAULT_IMAGE_SRC, type Anchor, type AvatarMode, type AvatarSettings } from './wireframe-avatar/types';

export interface WireframeVoiceAvatarProps {
  /** PanelForge's TTS <audio>/Audio element. Tapped without changing playback. */
  audioElement?: HTMLAudioElement | null;
  /** Any AudioNode from your own Web Audio graph (analysed, not re-routed). */
  audioNode?: AudioNode | null;
  /** A live MediaStream (mic or loopback device). Never sent to the speakers. */
  mediaStream?: MediaStream | null;
  /** True while waiting for LLM / TTS output: shows the holographic scan wave. */
  isThinking?: boolean;
  /**
   * Opt in to wrapping `window.Audio` so the avatar hears speech that PanelForge plays
   * with `new Audio(blobUrl)` (JinkySpeechQueue) without editing that file.
   */
  autoTapSpeechAudio?: boolean;
  /** Portrait path. Defaults to /assets/wireframe-avatar.png. */
  imageSrc?: string;
  /** Initial display mode when the user has not chosen one yet. */
  defaultMode?: AvatarMode;
  className?: string;
}

type AnchorKey = 'mouth' | 'leftEye' | 'rightEye';

const ANCHOR_STYLE: Record<AnchorKey, { color: string; label: string }> = {
  mouth: { color: '#ff5d8f', label: 'Mouth' },
  leftEye: { color: '#4ade80', label: 'Left eye' },
  rightEye: { color: '#fbbf24', label: 'Right eye' },
};

interface DragState {
  key: AnchorKey;
  kind: 'move' | 'radius';
}

const btn =
  'inline-flex h-7 w-7 items-center justify-center rounded border border-cyan-400/30 bg-[#0a1424]/80 text-cyan-200 transition hover:border-cyan-300 hover:bg-cyan-400/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300';
const btnOn = 'border-cyan-300 bg-cyan-400/25 text-white';
const field = 'flex items-center justify-between gap-3 text-[11px] text-cyan-100/90';

export default function WireframeVoiceAvatar({
  audioElement = null,
  audioNode = null,
  mediaStream = null,
  isThinking = false,
  autoTapSpeechAudio = false,
  imageSrc = DEFAULT_IMAGE_SRC,
  defaultMode = 'docked',
  className,
}: WireframeVoiceAvatarProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<AvatarAudioEngine | null>(null);
  const blinkRef = useRef(new BlinkTimer());
  const imageRef = useRef<HTMLImageElement | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const hudTimerRef = useRef<number | null>(null);

  const [settings, setSettings] = useState<AvatarSettings>(() => loadSettings());
  const [customImage, setCustomImage] = useState<string | null>(() => loadCustomImage());
  const [mode, setMode] = useState<AvatarMode>(() => loadMode(defaultMode));
  const [imageSize, setImageSize] = useState({ w: 0, h: 0 });
  const [imageFailed, setImageFailed] = useState(false);
  const [rect, setRect] = useState<ImageRect>({ x: 0, y: 0, w: 0, h: 0 });
  const [hudVisible, setHudVisible] = useState(true);
  const [calibrating, setCalibrating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [floatPos, setFloatPos] = useState({ right: 16, bottom: 16 });
  const [liveSpeaking, setLiveSpeaking] = useState(false);

  // Latest values for the animation loop (no loop restart on every change).
  const settingsRef = useRef(settings);
  const thinkingRef = useRef(isThinking);
  const calibratingRef = useRef(calibrating);
  const speakingStateRef = useRef(false);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    thinkingRef.current = isThinking;
  }, [isThinking]);
  useEffect(() => {
    calibratingRef.current = calibrating;
  }, [calibrating]);

  // ---------- persistence ----------
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);
  useEffect(() => {
    saveMode(mode);
  }, [mode]);

  // ---------- audio engine lifecycle ----------
  useEffect(() => {
    const engine = new AvatarAudioEngine();
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (engine && audioElement) engine.attachElement(audioElement);
  }, [audioElement]);

  useEffect(() => {
    const engine = engineRef.current;
    if (engine && audioNode) engine.attachNode(audioNode);
  }, [audioNode]);

  useEffect(() => {
    const engine = engineRef.current;
    const stream = mediaStream ?? micStream;
    if (engine && stream) engine.attachStream(stream);
    return () => {
      if (stream) engine?.detachStream();
    };
  }, [mediaStream, micStream]);

  useEffect(() => {
    if (!autoTapSpeechAudio) return undefined;
    installSpeechAudioTap();
    return subscribeSpeechAudio((element) => {
      engineRef.current?.attachElement(element);
    });
  }, [autoTapSpeechAudio]);

  // Release the microphone when the component unmounts or the toggle is switched off.
  useEffect(() => {
    return () => {
      micStream?.getTracks().forEach((t) => t.stop());
    };
  }, [micStream]);

  // ---------- portrait loading ----------
  const activeSrc = customImage ?? imageSrc;
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      imageRef.current = img;
      setImageSize({ w: img.naturalWidth, h: img.naturalHeight });
      setImageFailed(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      imageRef.current = null;
      setImageSize({ w: 0, h: 0 });
      setImageFailed(true);
    };
    img.src = activeSrc;
    return () => {
      cancelled = true;
    };
  }, [activeSrc]);

  // ---------- canvas sizing ----------
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;
    const apply = (): void => {
      const bounds = container.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(bounds.width));
      const h = Math.max(1, Math.round(bounds.height));
      sizeRef.current = { w, h, dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(container);
    return () => observer.disconnect();
  }, [mode]);

  useEffect(() => {
    const { w, h } = sizeRef.current;
    setRect(fitImage(w || 1, h || 1, imageSize.w || 3, imageSize.h || 4));
  }, [imageSize, mode, settingsOpen, hudVisible]);

  // ---------- animation loop ----------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    let raf = 0;
    let last = performance.now();
    const start = last;
    let latestRect: ImageRect = { x: 0, y: 0, w: 0, h: 0 };
    let rectTick = 0;

    const frame = (now: number): void => {
      raf = window.requestAnimationFrame(frame);
      if (document.hidden) {
        last = now;
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { w, h, dpr } = sizeRef.current;
      if (w < 2 || h < 2) return;
      const s = settingsRef.current;
      const level = engineRef.current?.readLevel(dt, s.sensitivity) ?? 0;
      const speaking = level > 0.04;
      if (speaking !== speakingStateRef.current) {
        speakingStateRef.current = speaking;
        setLiveSpeaking(speaking);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const img = imageRef.current;
      const time = (now - start) / 1000;
      latestRect = renderFrame({
        ctx,
        width: w,
        height: h,
        image: img,
        imageWidth: img?.naturalWidth ?? 0,
        imageHeight: img?.naturalHeight ?? 0,
        settings: s,
        time,
        level,
        speaking,
        thinking: thinkingRef.current && !speaking,
        blink: blinkRef.current.update(time),
      });
      // Keep the calibration overlay aligned without re-rendering every frame.
      rectTick += 1;
      if (calibratingRef.current && rectTick % 20 === 0) setRect(latestRect);
    };
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // ---------- auto-hiding HUD ----------
  const pokeHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => setHudVisible(false), 2800);
  }, []);
  useEffect(() => {
    pokeHud();
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    };
  }, [pokeHud]);
  const hudShown = hudVisible || calibrating || settingsOpen;

  // ---------- actions ----------
  const updateSettings = (patch: Partial<AvatarSettings>): void => setSettings((s) => ({ ...s, ...patch }));

  const testVoice = (): void => {
    void engineRef.current?.playTestVoice();
  };

  const toggleMic = async (): Promise<void> => {
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      setMicStream(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      setMicStream(stream);
      setNotice(null);
    } catch (error) {
      setNotice(error instanceof Error ? `Microphone unavailable: ${error.message}` : 'Microphone unavailable.');
    }
  };

  const swapImage = (file: File): void => {
    if (!file.type.startsWith('image/')) {
      setNotice('Choose an image file (PNG, JPG or WebP).');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // Downscale to keep the stored copy small enough for localStorage.
      const maxSide = 1024;
      const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/png');
      URL.revokeObjectURL(url);
      const saved = saveCustomImage(dataUrl);
      setCustomImage(dataUrl);
      setNotice(saved ? null : 'Portrait loaded for this session only (browser storage is full).');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setNotice('That file could not be read as an image.');
    };
    img.src = url;
  };

  const resetPortrait = (): void => {
    saveCustomImage(null);
    setCustomImage(null);
  };

  const resetDefaults = (): void => {
    clearSettings();
    setSettings(cloneDefaults());
  };

  // ---------- calibration dragging ----------
  const dragRef = useRef<DragState | null>(null);
  const overlayRef = useRef<SVGSVGElement>(null);

  const onHandleDown = (event: ReactPointerEvent<SVGElement>, key: AnchorKey, kind: DragState['kind']): void => {
    event.preventDefault();
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    dragRef.current = { key, kind };
  };

  const onHandleMove = (event: ReactPointerEvent<SVGElement>): void => {
    const drag = dragRef.current;
    const svg = overlayRef.current;
    if (!drag || !svg || rect.w <= 0) return;
    const b = svg.getBoundingClientRect();
    const px = event.clientX - b.left;
    const py = event.clientY - b.top;
    setSettings((s) => {
      const a = s[drag.key];
      let next: Anchor;
      if (drag.kind === 'move') {
        next = {
          ...a,
          x: Math.min(1, Math.max(0, (px - rect.x) / rect.w)),
          y: Math.min(1, Math.max(0, (py - rect.y) / rect.h)),
        };
      } else {
        const dist = Math.hypot(px - (rect.x + a.x * rect.w), py - (rect.y + a.y * rect.h));
        next = { ...a, r: Math.min(0.35, Math.max(0.02, dist / rect.w)) };
      }
      return { ...s, [drag.key]: next };
    });
  };

  const onHandleUp = (): void => {
    dragRef.current = null;
  };

  // ---------- floating drag ----------
  const floatDragRef = useRef<{ sx: number; sy: number; right: number; bottom: number } | null>(null);
  const onFloatDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if ((event.target as HTMLElement).closest('button, input, label')) return;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    floatDragRef.current = { sx: event.clientX, sy: event.clientY, right: floatPos.right, bottom: floatPos.bottom };
  };
  const onFloatMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const d = floatDragRef.current;
    if (!d) return;
    setFloatPos({
      right: Math.max(0, d.right - (event.clientX - d.sx)),
      bottom: Math.max(0, d.bottom - (event.clientY - d.sy)),
    });
  };
  const onFloatUp = (): void => {
    floatDragRef.current = null;
  };

  const wrapperStyle: CSSProperties = useMemo(
    () =>
      mode === 'floating'
        ? {
            position: 'fixed',
            right: floatPos.right,
            bottom: floatPos.bottom,
            width: 'min(260px, 60vw)',
            aspectRatio: '3 / 4',
            zIndex: 60,
            background: AVATAR_BG,
          }
        : { position: 'relative', width: '100%', aspectRatio: '3 / 4', maxHeight: '70vh', background: AVATAR_BG },
    [mode, floatPos],
  );

  const status = isThinking && !liveSpeaking ? 'Thinking' : liveSpeaking ? 'Speaking' : 'Idle';

  return (
    <div
      className={`overflow-hidden rounded-lg border border-cyan-400/20 shadow-[0_0_24px_rgba(40,160,255,0.12)] ${className ?? ''}`}
      style={wrapperStyle}
      onPointerMove={pokeHud}
      onPointerDown={mode === 'floating' ? onFloatDown : undefined}
      onPointerUp={mode === 'floating' ? onFloatUp : undefined}
      onPointerCancel={mode === 'floating' ? onFloatUp : undefined}
      onPointerMoveCapture={mode === 'floating' ? onFloatMove : undefined}
      onFocus={pokeHud}
      role="img"
      aria-label={`Voice avatar, ${status.toLowerCase()}`}
    >
      <div ref={containerRef} className="absolute inset-0">
        <canvas ref={canvasRef} className="block" />
        {imageFailed && !customImage && !settingsOpen && !notice && (
          <p className="pointer-events-none absolute bottom-1.5 left-2 right-2 text-center text-[9px] text-cyan-200/65">
            Default portrait missing ({imageSrc}) — open Settings to upload a portrait
          </p>
        )}
      </div>

      {calibrating && rect.w > 0 && (
        <svg ref={overlayRef} className="absolute inset-0 h-full w-full touch-none" aria-label="Mesh calibration handles">
          <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill="none" stroke="rgba(80,220,255,0.25)" strokeDasharray="4 4" />
          {(Object.keys(ANCHOR_STYLE) as AnchorKey[]).map((key) => {
            const a = settings[key];
            const cx = rect.x + a.x * rect.w;
            const cy = rect.y + a.y * rect.h;
            const r = a.r * rect.w;
            const { color, label } = ANCHOR_STYLE[key];
            return (
              <g key={key}>
                <circle cx={cx} cy={cy} r={r} fill={`${color}14`} stroke={color} strokeWidth={1.5} strokeDasharray="3 3" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={9}
                  fill={`${color}55`}
                  stroke={color}
                  strokeWidth={2}
                  className="cursor-move"
                  onPointerDown={(e) => onHandleDown(e, key, 'move')}
                  onPointerMove={onHandleMove}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                >
                  <title>{`${label}: drag to move`}</title>
                </circle>
                <circle
                  cx={cx + r}
                  cy={cy}
                  r={6}
                  fill={color}
                  stroke="#060b14"
                  strokeWidth={1.5}
                  className="cursor-ew-resize"
                  onPointerDown={(e) => onHandleDown(e, key, 'radius')}
                  onPointerMove={onHandleMove}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                >
                  <title>{`${label}: drag to resize`}</title>
                </circle>
                <text x={cx + 12} y={cy - 12} fill={color} fontSize={10} className="pointer-events-none select-none">
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      <div
        className={`absolute left-0 right-0 top-0 flex items-center justify-between gap-1 bg-gradient-to-b from-[#060b14] to-transparent px-2 py-1.5 transition-opacity duration-300 ${
          hudShown ? 'opacity-100' : 'pointer-events-none opacity-0'
        } ${mode === 'floating' ? 'cursor-grab' : ''}`}
      >
        <span className="text-[10px] text-cyan-200/80" aria-live="polite">
          {status}
        </span>
        <div className="flex items-center gap-1">
          <button type="button" className={btn} onClick={testVoice} title="Test voice: plays a short speech-band tone" aria-label="Test voice">
            <Volume2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={`${btn} ${micStream ? btnOn : ''}`}
            onClick={() => void toggleMic()}
            title="Mic / loopback input (never played back)"
            aria-pressed={Boolean(micStream)}
            aria-label="Mic or loopback input"
          >
            <Mic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={`${btn} ${calibrating ? btnOn : ''}`}
            onClick={() => setCalibrating((v) => !v)}
            title="Calibrate mesh"
            aria-pressed={calibrating}
            aria-label="Calibrate mesh"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={`${btn} ${settingsOpen ? btnOn : ''}`}
            onClick={() => setSettingsOpen((v) => !v)}
            title="Avatar settings"
            aria-pressed={settingsOpen}
            aria-label="Avatar settings"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => setMode((m) => (m === 'docked' ? 'floating' : 'docked'))}
            title={mode === 'docked' ? 'Switch to floating HUD' : 'Dock panel'}
            aria-label={mode === 'docked' ? 'Switch to floating HUD' : 'Dock panel'}
          >
            {mode === 'docked' ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {settingsOpen && (
        <div className="absolute inset-x-2 bottom-2 max-h-[70%] space-y-2 overflow-y-auto rounded-md border border-cyan-400/30 bg-[#08101e]/95 p-3 backdrop-blur-sm">
          <label className={field}>
            Voice sensitivity
            <input type="range" min={0.25} max={4} step={0.05} value={settings.sensitivity} onChange={(e) => updateSettings({ sensitivity: Number(e.target.value) })} />
          </label>
          <label className={field}>
            Jaw travel
            <input type="range" min={0.2} max={1.6} step={0.05} value={settings.jaw} onChange={(e) => updateSettings({ jaw: Number(e.target.value) })} />
          </label>
          <label className={field}>
            Lip and cheek glow
            <input type="range" min={0} max={1.5} step={0.05} value={settings.glow} onChange={(e) => updateSettings({ glow: Number(e.target.value) })} />
          </label>
          <label className={field}>
            Edge vignette
            <input type="range" min={0} max={1} step={0.05} value={settings.vignette} onChange={(e) => updateSettings({ vignette: Number(e.target.value) })} />
          </label>
          <label className={field}>
            Screen blend (hides black backgrounds)
            <input type="checkbox" checked={settings.screenBlend} onChange={(e) => updateSettings({ screenBlend: e.target.checked })} />
          </label>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-cyan-400/30 px-2 py-1 text-[11px] text-cyan-100 hover:bg-cyan-400/10">
              <ImagePlus className="h-3.5 w-3.5" /> Swap portrait
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) swapImage(file);
                  e.currentTarget.value = '';
                }}
              />
            </label>
            {customImage && (
              <button type="button" onClick={resetPortrait} className="rounded border border-cyan-400/30 px-2 py-1 text-[11px] text-cyan-100 hover:bg-cyan-400/10">
                Use default portrait
              </button>
            )}
            <button type="button" onClick={resetDefaults} className="inline-flex items-center gap-1.5 rounded border border-cyan-400/30 px-2 py-1 text-[11px] text-cyan-100 hover:bg-cyan-400/10">
              <RotateCcw className="h-3.5 w-3.5" /> Reset defaults
            </button>
          </div>
        </div>
      )}

      {notice && (
        <p className="absolute inset-x-2 bottom-2 rounded border border-amber-400/40 bg-[#1a1408]/90 px-2 py-1 text-[11px] text-amber-200" role="alert">
          {notice}{' '}
          <button type="button" className="underline" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </p>
      )}
    </div>
  );
}

export { WireframeVoiceAvatar };
