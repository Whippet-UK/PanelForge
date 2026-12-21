import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  CheckCircle2,
  Cpu,
  Download,
  Eraser,
  FlipHorizontal,
  Image as ImageIcon,
  Layers,
  PaintBucket,
  PlugZap,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { removeUniformImageBackground } from '../../utils/backgroundRemoval';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

interface PanelForgeRenderStudioProps {
  onApplyRasterAsBackground: (dataUrl: string) => void;
  onAddRasterWidgetToPanel: (dataUrl: string, name: string) => void;
}

interface GeneratedImageItem {
  id: string;
  dataUrl: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
  createdAt: number;
}

interface MultiPromptSegment {
  id: string;
  text: string;
  weight: number;
  enabled: boolean;
}

interface ImagePromptSlot {
  id: string;
  enabled: boolean;
  imageDataUrl: string;
  mode: 'ip-adapter' | 'canny' | 'depth' | 'cpds';
  weight: number;
  stopAt: number;
}

interface LoraEntry {
  name: string;
  weight: number;
  enabled: boolean;
}

type InputDeckTab = 'prompts' | 'inpaint' | 'image-prompts' | 'face-swap' | 'models';

const STYLE_PRESETS: Array<{ id: string; label: string; suffix: string }> = [
  {
    id: 'pf-photorealistic',
    label: 'Jinkymark Photorealistic',
    suffix: 'raw photo, DSLR, 8k, realistic studio lighting, crisp surface detail, photorealistic',
  },
  {
    id: 'pf-cinematic',
    label: 'Cinematic Studio',
    suffix: 'cinematic film still, shallow depth of field, moody rim lighting, subtle specular contrast',
  },
  {
    id: 'pf-hardware-pod',
    label: 'Hardware Macro Pod',
    suffix: 'macro product photography, CNC anodized titanium bezel, smoked glass, hex bolts, obsidian backdrop',
  },
  {
    id: 'pf-carbon-titanium',
    label: '3K Carbon & Titanium',
    suffix: '3k twill carbon fiber weave and brushed titanium plate, anisotropic metallic grain, studio highlights',
  },
  {
    id: 'pf-crimson-hud',
    label: 'Crimson HUD Glow',
    suffix: 'dark futuristic telemetry panel chassis, subtle crimson LED edge-lit acrylic glow, recessed circular dial bays, no text',
  },
  {
    id: 'pf-knurled-brass',
    label: 'Knurled Brass',
    suffix: 'diamond knurled solid brass instrument ring, warm oil-rubbed bronze sheen, photorealistic',
  },
];

const ASPECT_PRESETS = [
  { id: '1:1-sdxl', label: '1:1 SDXL Native (1024 × 1024)', w: 1024, h: 1024 },
  { id: '16:9-sdxl', label: '16:9 QHD/FHD Panel (1344 × 768)', w: 1344, h: 768 },
  { id: '21:9-bar', label: '21:9 Case Strip (1408 × 640)', w: 1408, h: 640 },
  { id: '4:3-sdxl', label: '4:3 Instrument (1152 × 896)', w: 1152, h: 896 },
  { id: '3:2-sdxl', label: '3:2 Photo (1152 × 768)', w: 1152, h: 768 },
  { id: '9:16-vert', label: '9:16 Vertical (768 × 1344)', w: 768, h: 1344 },
  { id: 'custom', label: 'Custom Dimensions (px)', w: 1024, h: 1024 },
];

const QUICK_PROMPTS = [
  'Dark obsidian 1440p PC telemetry dashboard chassis with 3k carbon fiber strips, brushed gunmetal plates, and empty circular crimson neon dial bays, no text, no numbers',
  'Macro studio photograph of a CNC machined brushed titanium circular gauge bezel with smoked sapphire glass and subtle red edge backlight, centered, dark background',
  'Skeuomorphic knurled brass instrument dial pod mounted on matte black anodized aluminum plate, warm rim light, photorealistic',
];

const HARDWARE_PROFILES = [
  {
    id: 'rtx-3070ti-8gb-sdxl',
    label: 'RTX 3070 Ti 8GB · SDXL Quality & Prompt Accuracy (24 steps)',
    steps: 24,
    cfg: 6.5,
    sampler: 'DPM++ 2M',
    scheduler: 'Karras',
    enableHr: false,
    denoisingStrength: 0.65,
  },
  {
    id: 'rtx-3070ti-8gb',
    label: 'RTX 3070 Ti 8GB · SDXL Lightning / Turbo (6 steps)',
    steps: 6,
    cfg: 2.0,
    sampler: 'DPM++ SDE',
    scheduler: 'Karras',
    enableHr: false,
    denoisingStrength: 0.65,
  },
  {
    id: 'rtx-3070ti-8gb-flux',
    label: 'RTX 3070 Ti 8GB · FLUX.1 Dev Q4/FP8 (18 steps)',
    steps: 18,
    cfg: 3.5,
    sampler: 'Euler',
    scheduler: 'Simple',
    enableHr: false,
    denoisingStrength: 0.65,
  },
  {
    id: 'low-vram-sd15',
    label: 'RTX 3070 Ti 8GB · SD 1.5 High Speed (22 steps)',
    steps: 22,
    cfg: 6.5,
    sampler: 'DPM++ 2M',
    scheduler: 'Karras',
    enableHr: false,
    denoisingStrength: 0.65,
  },
  {
    id: 'high-vram-quality',
    label: 'RTX 3070 Ti 8GB · SDXL + Hires.fix 1.5× (26 steps)',
    steps: 26,
    cfg: 6.5,
    sampler: 'DPM++ 2M',
    scheduler: 'Karras',
    enableHr: true,
    denoisingStrength: 0.42,
  },
];

function detectForgeProfileForModel(modelTitle: string): string {
  const lower = (modelTitle || '').toLowerCase();
  if (/flux/i.test(lower)) return 'rtx-3070ti-8gb-flux';
  if (/lightning|turbo|lcm|hyper|dmd/i.test(lower)) return 'rtx-3070ti-8gb';
  if (/1\.5|v1-5|dreamshaper|epic|realisticvision/i.test(lower) && !/xl/i.test(lower)) {
    return 'low-vram-sd15';
  }
  return 'rtx-3070ti-8gb-sdxl';
}

function parseA1111Weights(text: string): Array<{ term: string; weight: number }> {
  const results: Array<{ term: string; weight: number }> = [];
  const regex = /\(([^():]+):([0-9.]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const w = parseFloat(match[2]);
    if (!Number.isNaN(w)) {
      results.push({ term: match[1].trim(), weight: w });
    }
  }
  return results;
}

async function applyStylePostProcess(
  dataUrl: string,
  contrast: number,
  saturation: number,
  sharpness: number
): Promise<string> {
  if (Math.abs(contrast - 1) < 0.02 && Math.abs(saturation - 1) < 0.02 && sharpness < 0.1) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.filter = `contrast(${contrast.toFixed(2)}) saturate(${saturation.toFixed(2)})`;
      ctx.drawImage(img, 0, 0);
      ctx.filter = 'none';

      // Lightweight unsharp contrast blend when sharpness > 0
      if (sharpness > 0.2) {
        ctx.globalAlpha = Math.min(0.28, sharpness * 0.03);
        ctx.globalCompositeOperation = 'overlay';
        ctx.drawImage(canvas, 0, 0);
      }
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const PanelForgeRenderStudio: React.FC<PanelForgeRenderStudioProps> = ({
  onApplyRasterAsBackground,
  onAddRasterWidgetToPanel,
}) => {
  const [deckTab, setDeckTab] = useState<InputDeckTab>('prompts');

  // Prompt & Multi-Prompt State
  const [prompt, setPrompt] = useState(QUICK_PROMPTS[0]);
  const [multiPrompts, setMultiPrompts] = useState<MultiPromptSegment[]>([]);
  const [negativePrompt, setNegativePrompt] = useState(
    'unrealistic, cartoon, anime, painting, sketch, watermark, blurry, text, numbers, distorted, lowres'
  );
  const [reweightTerm, setReweightTerm] = useState('brushed titanium');
  const [reweightVal, setReweightVal] = useState(1.25);

  // Style Controls (default empty so prompts stay 100% pure unless presets are toggled)
  const [selectedStyles, setSelectedStyles] = useState<string[]>([]);
  const [contrast, setContrast] = useState(1.0);
  const [saturation, setSaturation] = useState(1.0);
  const [sharpness, setSharpness] = useState(1.5);

  // Performance, Aspect Ratios & Hardware (RTX 3070 Ti 8GB optimal defaults + auto-tune on checkpoint change)
  const [hwProfileId, setHwProfileId] = useState('rtx-3070ti-8gb');
  const [autoTuneOnModelSwitch, setAutoTuneOnModelSwitch] = useState(true);
  const [aspectId, setAspectId] = useState('1:1-sdxl');
  const [customWidth, setCustomWidth] = useState(1024);
  const [customHeight, setCustomHeight] = useState(1024);
  const [steps, setSteps] = useState(6);
  const [cfgScale, setCfgScale] = useState(2.0);
  const [samplerName, setSamplerName] = useState('DPM++ SDE');
  const [scheduler, setScheduler] = useState('Karras');
  const [batchSize, setBatchSize] = useState(1);
  const [seedInput, setSeedInput] = useState('-1');
  const [enableHr, setEnableHr] = useState(false);
  const [hrScale, setHrScale] = useState(1.5);
  const [denoisingStrength, setDenoisingStrength] = useState(0.65);

  // Models, Refiner & LoRAs
  const [baseUrl, setBaseUrl] = useState('http://127.0.0.1:7860');
  const [connStatus, setConnStatus] = useState<'idle' | 'ok' | 'error'>('idle');
  const [connMessage, setConnMessage] = useState<string | null>(null);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [availableSamplers, setAvailableSamplers] = useState<string[]>([
    'DPM++ 2M',
    'DPM++ 2M SDE',
    'DPM++ SDE',
    'Euler',
    'Euler a',
    'UniPC',
  ]);
  const [availableLoras, setAvailableLoras] = useState<string[]>([]);
  const [activeModel, setActiveModel] = useState('');
  const [switchingModel, setSwitchingModel] = useState(false);
  const [refinerCheckpoint, setRefinerCheckpoint] = useState('');
  const [refinerSwitchAt, setRefinerSwitchAt] = useState(0.8);
  const [loraStack, setLoraStack] = useState<LoraEntry[]>([]);
  const [cutoutTolerance, setCutoutTolerance] = useState(28);
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [cutoutError, setCutoutError] = useState<string | null>(null);

  // Inpainting & Outpainting Canvas State
  const [inpaintBaseUrl, setInpaintBaseUrl] = useState<string>('');
  const [brushSize, setBrushSize] = useState(34);
  const [brushMode, setBrushMode] = useState<'paint' | 'erase'>('paint');
  const [inpaintMode, setInpaintMode] = useState<'inpaint' | 'modify' | 'detail'>('inpaint');
  const [inpaintFullRes, setInpaintFullRes] = useState(true);
  const [maskBlur, setMaskBlur] = useState(6);
  const [hasMaskStrokes, setHasMaskStrokes] = useState(false);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paintingRef = useRef(false);

  // Seamless Image Prompts (up to 4 slots)
  const [useControlNet, setUseControlNet] = useState(false);
  const [imagePrompts, setImagePrompts] = useState<ImagePromptSlot[]>([
    { id: 'slot-1', enabled: true, imageDataUrl: '', mode: 'ip-adapter', weight: 0.75, stopAt: 0.8 },
    { id: 'slot-2', enabled: false, imageDataUrl: '', mode: 'canny', weight: 0.65, stopAt: 0.75 },
    { id: 'slot-3', enabled: false, imageDataUrl: '', mode: 'depth', weight: 0.6, stopAt: 0.7 },
    { id: 'slot-4', enabled: false, imageDataUrl: '', mode: 'cpds', weight: 0.55, stopAt: 0.7 },
  ]);

  // High-Quality Face Swap (InsightFace / ReActor)
  const [faceSwapEnabled, setFaceSwapEnabled] = useState(false);
  const [faceSourceUrl, setFaceSourceUrl] = useState('');
  const [targetFaceIndex, setTargetFaceIndex] = useState(0);
  const [faceRestoreModel, setFaceRestoreModel] = useState<'CodeFormer' | 'GFPGAN' | 'None'>('CodeFormer');
  const [faceRestoreVisibility, setFaceRestoreVisibility] = useState(0.85);

  // Generation State & Gallery
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GeneratedImageItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [forgeProgress, setForgeProgress] = useState<{
    progress: number;
    etaRelative: number;
    step: number;
    steps: number;
    iterPerSec: number | null;
    secPerIter: number | null;
  } | null>(null);
  const forgeSamplesRef = useRef<Array<{ step: number; t: number }>>([]);

  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!generating) {
      forgeSamplesRef.current = [];
      setForgeProgress(null);
      return;
    }
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch('/api/local-sd/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ baseUrl }),
        });
        if (!res.ok || cancelled) return;
        const json = await res.json() as {
          ok?: boolean;
          progress?: number;
          etaRelative?: number;
          state?: { sampling_step?: number; sampling_steps?: number } | null;
        };
        if (!json.ok || cancelled) return;
        const curStep = Number(json.state?.sampling_step ?? 0);
        const totalSteps = Number(json.state?.sampling_steps ?? 0);
        const now = Date.now();
        const samples = forgeSamplesRef.current;
        if (samples.length > 0 && curStep < samples[samples.length - 1].step) {
          forgeSamplesRef.current = [];
        }
        if (curStep > 0 && (forgeSamplesRef.current.length === 0 || curStep > forgeSamplesRef.current[forgeSamplesRef.current.length - 1].step)) {
          forgeSamplesRef.current.push({ step: curStep, t: now });
          if (forgeSamplesRef.current.length > 6) forgeSamplesRef.current.shift();
        }
        let iterPerSec: number | null = null;
        let secPerIter: number | null = null;
        if (forgeSamplesRef.current.length >= 2) {
          const first = forgeSamplesRef.current[0];
          const last = forgeSamplesRef.current[forgeSamplesRef.current.length - 1];
          const dSteps = last.step - first.step;
          const dtSec = (last.t - first.t) / 1000;
          if (dSteps > 0 && dtSec >= 0.05) {
            iterPerSec = Number((dSteps / dtSec).toFixed(3));
            secPerIter = Number((1 / iterPerSec).toFixed(2));
          }
        }
        setForgeProgress({
          progress: typeof json.progress === 'number' ? json.progress : 0,
          etaRelative: typeof json.etaRelative === 'number' ? json.etaRelative : 0,
          step: curStep,
          steps: totalSteps,
          iterPerSec,
          secPerIter,
        });
      } catch {
        // ignore transient poll failures
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 800);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [generating, baseUrl]);

  const activeImage = useMemo(
    () => gallery.find((item) => item.id === activeId) ?? gallery[0] ?? null,
    [gallery, activeId]
  );

  const targetDims = useMemo(() => {
    if (aspectId === 'custom') {
      return { w: customWidth, h: customHeight };
    }
    const found = ASPECT_PRESETS.find((a) => a.id === aspectId) ?? ASPECT_PRESETS[0];
    return { w: found.w, h: found.h };
  }, [aspectId, customWidth, customHeight]);

  const parsedWeights = useMemo(() => parseA1111Weights(prompt), [prompt]);

  const compiledPrompt = useMemo(() => {
    const parts: string[] = [];
    if (prompt.trim()) parts.push(prompt.trim());

    for (const seg of multiPrompts) {
      if (seg.enabled && seg.text.trim()) {
        parts.push(
          Math.abs(seg.weight - 1) > 0.02
            ? `(${seg.text.trim()}:${seg.weight.toFixed(2)})`
            : seg.text.trim()
        );
      }
    }

    const activeStyles = STYLE_PRESETS.filter((s) => selectedStyles.includes(s.id)).map((s) => s.suffix);
    if (activeStyles.length > 0) parts.push(activeStyles.join(', '));

    const activeLoraTags = loraStack
      .filter((l) => l.enabled && l.name)
      .map((l) => `<lora:${l.name}:${l.weight.toFixed(2)}>`);

    const baseJoined = parts.length > 1 && multiPrompts.some((m) => m.enabled && m.text.trim())
      ? parts.join(' BREAK ')
      : parts.join(', ');

    return [baseJoined, ...activeLoraTags].filter(Boolean).join(' ');
  }, [prompt, multiPrompts, selectedStyles, loraStack]);

  // Keep inpainting mask canvas sized cleanly when base image loads
  useEffect(() => {
    const canvas = maskCanvasRef.current;
    if (!canvas || !inpaintBaseUrl) return;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      setHasMaskStrokes(false);
    };
    img.src = inpaintBaseUrl;
  }, [inpaintBaseUrl]);

  const handleTestConnection = async () => {
    setConnMessage('Probing SD WebUI Forge...');
    setConnStatus('idle');
    pushWorkspaceActivity({ scope: 'vector', tone: 'normal', title: 'Probing SD WebUI Forge API', detail: baseUrl, source: 'Forge' });
    try {
      const res = await fetch('/api/local-sd/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setConnStatus('error');
        const msg = json.error || 'SD WebUI Forge did not respond.';
        setConnMessage(msg);
        pushWorkspaceActivity({ scope: 'vector', tone: 'error', title: 'SD WebUI Forge ping failed', detail: msg, source: 'Forge' });
        return;
      }
      setConnStatus('ok');
      const models = Array.isArray(json.models) ? json.models : [];
      const samplers = Array.isArray(json.samplers) ? json.samplers : [];
      const loras = Array.isArray(json.loras) ? json.loras : [];
      setAvailableModels(models);
      if (samplers.length > 0) setAvailableSamplers(samplers);
      setAvailableLoras(loras);
      const detectedModel = json.activeModel || models[0] || '';
      setActiveModel(detectedModel);
      if (autoTuneOnModelSwitch && detectedModel) {
        handleApplyHardwareProfile(detectForgeProfileForModel(detectedModel));
      }
      const okMsg = `Connected! ${models.length} checkpoint(s), ${loras.length} LoRA(s) ready.`;
      setConnMessage(okMsg);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'success',
        title: 'Connected to SD WebUI Forge',
        detail: `${models.length} checkpoints · active: ${detectedModel || 'unknown'}`,
        source: 'Forge',
      });
    } catch (err) {
      setConnStatus('error');
      const msg = err instanceof Error ? err.message : 'Unable to reach SD WebUI Forge.';
      setConnMessage(msg);
      pushWorkspaceActivity({ scope: 'vector', tone: 'error', title: 'SD WebUI Forge unreachable', detail: msg, source: 'Forge' });
    }
  };

  const handleSwitchModel = async (modelTitle: string) => {
    setActiveModel(modelTitle);
    if (autoTuneOnModelSwitch && modelTitle) {
      handleApplyHardwareProfile(detectForgeProfileForModel(modelTitle));
    }
    setSwitchingModel(true);
    pushWorkspaceActivity({ scope: 'vector', tone: 'normal', title: `Switching Forge checkpoint to ${modelTitle}`, detail: baseUrl, source: 'Forge' });
    try {
      const res = await fetch('/api/local-sd/set-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseUrl, model: modelTitle }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Model switch failed');
      setConnMessage(`Active checkpoint switched to ${modelTitle}`);
      pushWorkspaceActivity({ scope: 'vector', tone: 'success', title: `Active checkpoint ready: ${modelTitle}`, source: 'Forge' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to switch model';
      setConnMessage(msg);
      pushWorkspaceActivity({ scope: 'vector', tone: 'error', title: `Model switch failed (${modelTitle})`, detail: msg, source: 'Forge' });
    } finally {
      setSwitchingModel(false);
    }
  };

  const handleApplyHardwareProfile = (profileId: string) => {
    setHwProfileId(profileId);
    const p = HARDWARE_PROFILES.find((item) => item.id === profileId);
    if (!p) return;
    setSteps(p.steps);
    setCfgScale(p.cfg);
    setSamplerName(p.sampler);
    setScheduler(p.scheduler);
    setEnableHr(p.enableHr);
    if (typeof p.denoisingStrength === 'number') {
      setDenoisingStrength(p.denoisingStrength);
    }
    pushWorkspaceActivity({
      scope: 'vector',
      tone: 'normal',
      title: `Applied Forge profile "${p.label}"`,
      detail: `${p.steps} steps · CFG ${p.cfg} · ${p.sampler}`,
      source: 'Forge',
    });
  };

  const applyA1111Weight = (delta?: number) => {
    const el = promptTextareaRef.current;
    if (el && el.selectionStart !== el.selectionEnd) {
      const selected = prompt.slice(el.selectionStart, el.selectionEnd).trim();
      const match = selected.match(/^\((.+):([0-9.]+)\)$/);
      const baseTerm = match ? match[1] : selected;
      const curWeight = match ? parseFloat(match[2]) : 1.0;
      const nextWeight = Math.max(0.1, Math.min(2.0, Number((curWeight + (delta ?? 0.15)).toFixed(2))));
      const replacement = Math.abs(nextWeight - 1) < 0.02 ? baseTerm : `(${baseTerm}:${nextWeight.toFixed(2)})`;
      setPrompt(prompt.slice(0, el.selectionStart) + replacement + prompt.slice(el.selectionEnd));
      return;
    }
    if (!reweightTerm.trim()) return;
    const tag = `(${reweightTerm.trim()}:${reweightVal.toFixed(2)})`;
    setPrompt((prev) => (prev.trim() ? `${prev.trim()}, ${tag}` : tag));
  };

  const getMaskDataUrl = (): string => {
    const canvas = maskCanvasRef.current;
    if (!canvas || !hasMaskStrokes) return '';
    // Export solid black-background + white-stroke mask required by A1111/Forge img2img inpainting
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return '';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
    return out.toDataURL('image/png');
  };

  const paintOnMask = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!paintingRef.current) return;
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    if (brushMode === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#FFFFFF';
    }
    ctx.beginPath();
    ctx.arc(x, y, (brushSize * scaleX) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    setHasMaskStrokes(true);
  };

  const handleInvertMask = () => {
    const canvas = maskCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const isPainted = d[i + 3] > 20;
      if (isPainted) {
        d[i + 3] = 0;
      } else {
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    setHasMaskStrokes(true);
  };

  const handleOutpaintExpand = (dir: 'left' | 'right' | 'top' | 'bottom') => {
    if (!inpaintBaseUrl) return;
    const img = new Image();
    img.onload = () => {
      const padX = dir === 'left' || dir === 'right' ? Math.round(img.width * 0.25) : 0;
      const padY = dir === 'top' || dir === 'bottom' ? Math.round(img.height * 0.25) : 0;
      const newW = img.width + padX;
      const newH = img.height + padY;

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = newW;
      baseCanvas.height = newH;
      const bctx = baseCanvas.getContext('2d');
      if (!bctx) return;
      bctx.fillStyle = '#11151C';
      bctx.fillRect(0, 0, newW, newH);
      const drawX = dir === 'left' ? padX : 0;
      const drawY = dir === 'top' ? padY : 0;
      bctx.drawImage(img, drawX, drawY);
      const nextUrl = baseCanvas.toDataURL('image/png');
      setInpaintBaseUrl(nextUrl);

      window.setTimeout(() => {
        const mc = maskCanvasRef.current;
        if (!mc) return;
        mc.width = newW;
        mc.height = newH;
        const mctx = mc.getContext('2d');
        if (!mctx) return;
        mctx.clearRect(0, 0, newW, newH);
        mctx.fillStyle = '#FFFFFF';
        if (dir === 'left') mctx.fillRect(0, 0, padX, newH);
        if (dir === 'right') mctx.fillRect(img.width, 0, padX, newH);
        if (dir === 'top') mctx.fillRect(0, 0, newW, padY);
        if (dir === 'bottom') mctx.fillRect(0, img.height, newW, padY);
        setHasMaskStrokes(true);
      }, 80);
    };
    img.src = inpaintBaseUrl;
  };

  const handleFileUpload = (file: File, onLoaded: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoaded(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!compiledPrompt.trim() || generating) return;
    setGenerating(true);
    setGenError(null);

    const numericSeed = Number.isFinite(Number(seedInput)) ? Number(seedInput) : -1;
    const maskUrl = getMaskDataUrl();
    const inpaintFillCode = inpaintMode === 'modify' ? 1 : inpaintMode === 'detail' ? 0 : 2;
    const modeLabel = inpaintBaseUrl ? (maskUrl ? 'Inpaint' : 'Img2Img') : 'Txt2Img';
    const startedAt = Date.now();

    setWorkspaceActiveRun('vector', {
      active: true,
      stepLabel: `Rendering ${modeLabel} (${targetDims.w}×${targetDims.h})`,
      startedAt,
      steps: [
        { id: 'dispatch', label: `Dispatch ${modeLabel} to Forge`, status: 'active' },
        { id: 'post', label: 'Apply post-processing', status: 'pending' },
      ],
    });
    pushWorkspaceActivity({
      scope: 'vector',
      tone: 'normal',
      title: `Starting ${modeLabel} render (${targetDims.w}×${targetDims.h}, ${steps} steps, batch ${batchSize})`,
      detail: compiledPrompt.slice(0, 120),
      source: 'Forge',
    });

    try {
      const res = await fetch('/api/local-sd/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl,
          prompt: compiledPrompt,
          negativePrompt,
          width: targetDims.w,
          height: targetDims.h,
          steps,
          cfgScale,
          seed: numericSeed,
          batchSize,
          samplerName,
          scheduler,
          enableHr,
          hrScale,
          denoisingStrength,
          refinerCheckpoint,
          refinerSwitchAt,
          initImageDataUrl: inpaintBaseUrl,
          maskDataUrl: maskUrl,
          inpaintingFill: inpaintFillCode,
          inpaintFullRes,
          maskBlur,
          useControlNet,
          imagePrompts: imagePrompts.filter((ip) => ip.enabled && ip.imageDataUrl),
          faceSwap: faceSwapEnabled
            ? {
                enabled: true,
                sourceImageDataUrl: faceSourceUrl,
                targetFaceIndex,
                restoreModel: faceRestoreModel,
                restoreVisibility: faceRestoreVisibility,
              }
            : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `Generation failed (${res.status})`);
      }

      const rawList: string[] = Array.isArray(json.images)
        ? json.images
        : json.imageDataUrl
          ? [json.imageDataUrl]
          : [];
      if (rawList.length === 0) throw new Error('Engine returned no images.');

      setWorkspaceActiveRun('vector', {
        active: true,
        stepLabel: 'Applying studio tone post-processing',
        startedAt,
        steps: [
          { id: 'dispatch', label: `Dispatch ${modeLabel} to Forge`, status: 'done' },
          { id: 'post', label: 'Apply post-processing', status: 'active' },
        ],
      });
      const processed = await Promise.all(
        rawList.map((imgUrl) => applyStylePostProcess(imgUrl, contrast, saturation, sharpness))
      );

      const created: GeneratedImageItem[] = processed.map((dataUrl, i) => ({
        id: `render-${Date.now()}-${i}`,
        dataUrl,
        prompt: prompt.trim(),
        width: targetDims.w,
        height: targetDims.h,
        seed: Number(json.seed ?? numericSeed),
        createdAt: Date.now(),
      }));

      setGallery((prev) => [...created, ...prev].slice(0, 20));
      setActiveId(created[0].id);
      setConnStatus('ok');
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'success',
        title: `Rendered ${created.length} frame(s) via SD WebUI Forge`,
        detail: `Seed ${created[0].seed} · ${targetDims.w}×${targetDims.h}`,
        source: 'Forge',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image generation failed.';
      setGenError(msg);
      pushWorkspaceActivity({
        scope: 'vector',
        tone: 'error',
        title: 'SD WebUI Forge render failed',
        detail: msg,
        source: 'Forge',
      });
    } finally {
      setWorkspaceActiveRun('vector', { active: false, stepLabel: '', startedAt: null });
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left / Main Viewport + Prompt & Input Studio */}
      <div className="xl:col-span-8 space-y-4">
        <div className="bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-100">
                Jinkymark Render Studio (SDXL &amp; Forge Engine)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Full studio suite: Inpainting &amp; Outpainting, Multi-Prompting, A1111 Reweighting, Image Prompts, Style Tuning, LoRAs &amp; InsightFace Swap.
              </p>
            </div>
            {activeImage && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setInpaintBaseUrl(activeImage.dataUrl);
                    setDeckTab('inpaint');
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                >
                  <Brush className="w-3.5 h-3.5" />
                  <span>Send to Inpaint</span>
                </button>
                <button
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = activeImage.dataUrl;
                    a.download = `panelforge-render-${activeImage.id}.png`;
                    a.click();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  onClick={() =>
                    onAddRasterWidgetToPanel(activeImage.dataUrl, 'Rendered Concept Asset')
                  }
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Layer</span>
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#161B24] px-2 py-1">
                  <button
                    type="button"
                    disabled={cutoutBusy}
                    onClick={() => {
                      setCutoutBusy(true);
                      setCutoutError(null);
                      removeUniformImageBackground(activeImage.dataUrl, cutoutTolerance)
                        .then((cutDataUrl) => onAddRasterWidgetToPanel(cutDataUrl, 'Rendered Cutout Asset'))
                        .catch((err) => setCutoutError(err instanceof Error ? err.message : 'Alpha cutout failed.'))
                        .finally(() => setCutoutBusy(false));
                    }}
                    title="Removes flat edge background from this render and sends a transparent PNG layer straight onto the active Designer canvas"
                    className="flex items-center gap-1.5 text-xs font-medium text-emerald-300 hover:text-emerald-200 disabled:opacity-50"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{cutoutBusy ? 'Cutting…' : 'Cutout & Add Layer'}</span>
                  </button>
                  <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 border-l border-slate-700 pl-2">
                    <span>Tol</span>
                    <input
                      type="number"
                      min={4}
                      max={120}
                      value={cutoutTolerance}
                      onChange={(e) => setCutoutTolerance(Math.max(4, Math.min(120, Number(e.target.value) || 28)))}
                      className="w-11 bg-[#0A0C10] border border-slate-700 rounded px-1 py-0.5 text-[10px] text-slate-200"
                    />
                  </label>
                </div>
                <button
                  onClick={() => onApplyRasterAsBackground(activeImage.dataUrl)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Set Panel Background</span>
                </button>
              </div>
            )}
          </div>
          {cutoutError && (
            <div className="rounded border border-red-500/40 bg-red-950/30 px-3 py-1.5 text-xs text-red-300">
              {cutoutError}
            </div>
          )}

          {/* Main Render Viewport */}
          <div className="bg-[#07090D] border border-slate-800 rounded-xl flex flex-col overflow-hidden">
            <div className="min-h-[340px] flex items-center justify-center p-4">
              {activeImage ? (
                <img
                  src={activeImage.dataUrl}
                  alt={activeImage.prompt}
                  referrerPolicy="no-referrer"
                  style={{
                    filter: `contrast(${contrast}) saturate(${saturation})`,
                  }}
                  className="max-h-[430px] max-w-full rounded-lg object-contain shadow-2xl"
                />
              ) : (
                <div className="text-center max-w-md space-y-2 py-10">
                  <ImageIcon className="w-10 h-10 text-slate-600 mx-auto" />
                  <div className="text-sm font-medium text-slate-300">
                    Jinkymark SDXL Render Viewport
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Connect to your local SD WebUI Forge engine (:7860) on the right, compose prompts or paint an inpaint mask below, and click <strong className="text-slate-300">Generate</strong>.
                  </p>
                </div>
              )}
            </div>
            {generating && (
              <div className="border-t border-slate-800/90 bg-[#0B0E14] px-3 py-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="text-slate-200">
                    {forgeProgress && forgeProgress.steps > 0
                      ? `SD WebUI Forge · step ${forgeProgress.step}/${forgeProgress.steps} (${Math.round((forgeProgress.progress || forgeProgress.step / forgeProgress.steps) * 100)}%)`
                      : 'Dispatching to SD WebUI Forge…'}
                  </span>
                  <span className="text-cyan-300">
                    {forgeProgress?.iterPerSec && forgeProgress.iterPerSec > 0
                      ? `${
                          forgeProgress.iterPerSec >= 1
                            ? `${forgeProgress.iterPerSec.toFixed(2)} it/s`
                            : `${(forgeProgress.secPerIter ?? 1 / forgeProgress.iterPerSec).toFixed(1)} s/it (${forgeProgress.iterPerSec.toFixed(2)} it/s)`
                        }${forgeProgress.etaRelative > 0 ? ` · ETA ${forgeProgress.etaRelative.toFixed(1)}s` : ''}`
                      : forgeProgress && forgeProgress.etaRelative > 0
                        ? `ETA ${forgeProgress.etaRelative.toFixed(1)}s`
                        : 'Waiting for first step…'}
                  </span>
                </div>
                <div className="h-1 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded bg-red-500 transition-[width] duration-200"
                    style={{
                      width: `${
                        forgeProgress && (forgeProgress.progress > 0 || forgeProgress.steps > 0)
                          ? Math.min(100, Math.max(4, Math.round((forgeProgress.progress || (forgeProgress.step / forgeProgress.steps)) * 100)))
                          : 12
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}
            <LiveActivityLogPanel
              scope="vector"
              title="Render Studio Live Action Feed"
              variant="preview-dock"
              defaultCollapsed
            />
          </div>

          {/* Filmstrip Gallery */}
          {gallery.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {gallery.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setActiveId(item.id)}
                  className={`relative w-16 h-16 shrink-0 rounded-lg overflow-hidden border cursor-pointer ${
                    activeImage?.id === item.id
                      ? 'border-red-500 ring-1 ring-red-500'
                      : 'border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <img src={item.dataUrl} alt="Render thumbnail" className="w-full h-full object-cover" />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setGallery((prev) => prev.filter((g) => g.id !== item.id));
                    }}
                    className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-slate-300 hover:text-red-400"
                    title="Remove"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Primary Prompt + Generate Bar */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                ref={promptTextareaRef}
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe your scene or hardware design (supports A1111 weighting like (brushed titanium:1.25))..."
                className="flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-red-500 resize-none"
              />
              <button
                onClick={handleGenerate}
                disabled={generating || !compiledPrompt.trim()}
                className="px-6 py-3 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>{generating ? 'Rendering...' : 'Generate'}</span>
              </button>
            </div>

            {genError && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                {genError}
              </div>
            )}

            {/* Quick Starters & Deck Tab Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_PROMPTS.map((qp, idx) => (
                <button
                  key={idx}
                  onClick={() => setPrompt(qp)}
                  className="px-2.5 py-1 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-800 text-[11px] text-slate-300"
                >
                  {idx === 0 ? '1440p Carbon Chassis' : idx === 1 ? 'Titanium Gauge Pod' : 'Knurled Brass Dial'}
                </button>
              ))}
            </div>

            {/* 5-Tab Input & Editing Deck */}
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
              {(
                [
                  { id: 'prompts', label: 'Multi-Prompt & Reweight', icon: Wand2 },
                  { id: 'inpaint', label: 'Advanced Inpaint / Outpaint', icon: Brush },
                  { id: 'image-prompts', label: 'Image Prompts (4 Slots)', icon: ImageIcon },
                  { id: 'face-swap', label: 'Face Swap (InsightFace)', icon: UserCheck },
                  { id: 'models', label: 'Models, LoRAs & Styles', icon: SlidersHorizontal },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setDeckTab(tab.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                      deckTab === tab.id
                        ? 'bg-red-600 text-white'
                        : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Deck Tab 1: Multi-Prompt + A1111 Prompt Reweighting */}
            {deckTab === 'prompts' && (
              <div className="bg-[#0A0C10] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">
                      Multi-Prompt Segments (Simultaneous BREAK Blending)
                    </span>
                    <button
                      onClick={() =>
                        setMultiPrompts((prev) => [
                          ...prev,
                          { id: `mp-${Date.now()}`, text: '', weight: 1.0, enabled: true },
                        ])
                      }
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-[11px] text-slate-200"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Prompt Row</span>
                    </button>
                  </div>

                  {multiPrompts.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Add secondary prompts to blend lighting, materials, or foreground subjects simultaneously using BREAK segments.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {multiPrompts.map((seg) => (
                        <div key={seg.id} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={seg.enabled}
                            onChange={(e) =>
                              setMultiPrompts((prev) =>
                                prev.map((s) => (s.id === seg.id ? { ...s, enabled: e.target.checked } : s))
                              )
                            }
                            className="accent-red-500"
                          />
                          <input
                            type="text"
                            value={seg.text}
                            onChange={(e) =>
                              setMultiPrompts((prev) =>
                                prev.map((s) => (s.id === seg.id ? { ...s, text: e.target.value } : s))
                              )
                            }
                            placeholder="Secondary prompt segment..."
                            className="flex-1 bg-[#11151C] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                          />
                          <input
                            type="number"
                            min={0.2}
                            max={2.0}
                            step={0.05}
                            value={seg.weight}
                            onChange={(e) =>
                              setMultiPrompts((prev) =>
                                prev.map((s) =>
                                  s.id === seg.id ? { ...s, weight: Number(e.target.value) } : s
                                )
                              )
                            }
                            className="w-16 bg-[#11151C] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-200"
                          />
                          <button
                            onClick={() =>
                              setMultiPrompts((prev) => prev.filter((s) => s.id !== seg.id))
                            }
                            className="p-1.5 text-slate-400 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* A1111 Prompt Reweighting */}
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200">
                      <span>A1111 Prompt Reweighting</span>
                      <InfoTooltip
                        label="Prompt Attention Weights"
                        description="Wraps selected terms in Forge/A1111 emphasis syntax (term:1.25) to boost or reduce concept strength without rewriting the prompt."
                      />
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => applyA1111Weight(-0.1)}
                        className="px-2 py-1 rounded bg-[#161B24] border border-slate-700 text-[11px] font-mono text-slate-200"
                      >
                        Selection -0.1
                      </button>
                      <button
                        onClick={() => applyA1111Weight(0.1)}
                        className="px-2 py-1 rounded bg-[#161B24] border border-slate-700 text-[11px] font-mono text-slate-200"
                      >
                        Selection +0.1
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={reweightTerm}
                      onChange={(e) => setReweightTerm(e.target.value)}
                      placeholder="Term to emphasize..."
                      className="flex-1 min-w-[160px] bg-[#11151C] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    <input
                      type="number"
                      min={0.2}
                      max={2.0}
                      step={0.05}
                      value={reweightVal}
                      onChange={(e) => setReweightVal(Number(e.target.value))}
                      className="w-20 bg-[#11151C] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                    />
                    <button
                      onClick={() => applyA1111Weight()}
                      className="px-3 py-1.5 rounded bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-xs font-medium text-red-200"
                    >
                      Insert (term:{reweightVal.toFixed(2)})
                    </button>
                  </div>
                  {parsedWeights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parsedWeights.map((pw, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded bg-[#161B24] border border-slate-800 text-[11px] font-mono text-emerald-300"
                        >
                          {pw.term} ×{pw.weight.toFixed(2)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Negative Prompt
                  </label>
                  <input
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    className="w-full bg-[#11151C] border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300"
                  />
                </div>
              </div>
            )}

            {/* Deck Tab 2: Advanced Inpainting & Outpainting */}
            {deckTab === 'inpaint' && (
              <div className="bg-[#0A0C10] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-slate-200">
                      Advanced Inpaint &amp; Outpaint Mask Editor
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Paint white mask regions to replace/fill or expand edges with Outpaint.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Base Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(f, setInpaintBaseUrl);
                        }}
                      />
                    </label>
                    {inpaintBaseUrl && (
                      <button
                        onClick={() => {
                          setInpaintBaseUrl('');
                          setHasMaskStrokes(false);
                        }}
                        className="px-2.5 py-1.5 rounded bg-[#161B24] border border-slate-800 text-xs text-slate-400 hover:text-red-400"
                      >
                        Clear Base
                      </button>
                    )}
                  </div>
                </div>

                {inpaintBaseUrl ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        onClick={() => setBrushMode('paint')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                          brushMode === 'paint'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#161B24] text-slate-300 border border-slate-800'
                        }`}
                      >
                        <Brush className="w-3.5 h-3.5" />
                        <span>Paint Mask</span>
                      </button>
                      <button
                        onClick={() => setBrushMode('erase')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                          brushMode === 'erase'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#161B24] text-slate-300 border border-slate-800'
                        }`}
                      >
                        <Eraser className="w-3.5 h-3.5" />
                        <span>Erase</span>
                      </button>
                      <button
                        onClick={handleInvertMask}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#161B24] border border-slate-800 text-slate-300"
                      >
                        <FlipHorizontal className="w-3.5 h-3.5" />
                        <span>Invert</span>
                      </button>
                      <button
                        onClick={() => {
                          const c = maskCanvasRef.current;
                          const ctx = c?.getContext('2d');
                          if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
                          setHasMaskStrokes(false);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#161B24] border border-slate-800 text-slate-300"
                      >
                        <PaintBucket className="w-3.5 h-3.5" />
                        <span>Reset Mask</span>
                      </button>
                      <div className="flex items-center gap-2 ml-auto">
                        <span className="text-[11px] text-slate-400">Brush {brushSize}px</span>
                        <input
                          type="range"
                          min={8}
                          max={120}
                          value={brushSize}
                          onChange={(e) => setBrushSize(Number(e.target.value))}
                          className="w-24 accent-red-500"
                        />
                      </div>
                    </div>

                    <div className="relative inline-block max-w-full border border-slate-800 rounded-lg overflow-hidden bg-black">
                      <img
                        src={inpaintBaseUrl}
                        alt="Inpaint base"
                        className="max-h-72 object-contain block select-none pointer-events-none"
                      />
                      <canvas
                        ref={maskCanvasRef}
                        onPointerDown={(e) => {
                          paintingRef.current = true;
                          paintOnMask(e);
                        }}
                        onPointerMove={paintOnMask}
                        onPointerUp={() => (paintingRef.current = false)}
                        onPointerLeave={() => (paintingRef.current = false)}
                        className="absolute inset-0 w-full h-full opacity-60 cursor-crosshair touch-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="flex items-center gap-1 text-[11px] text-slate-400 mb-1">
                          <span>Inpaint Method</span>
                          <InfoTooltip
                            label="Forge Inpaint Fill Mode"
                            description="Latent Noise replaces masked pixels cleanly (best for new objects/outpainting). Original + Noise modifies existing colors; Fill preserves nearby borders."
                          />
                        </label>
                        <select
                          value={inpaintMode}
                          onChange={(e) =>
                            setInpaintMode(e.target.value as 'inpaint' | 'modify' | 'detail')
                          }
                          className="w-full bg-[#11151C] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
                        >
                          <option value="inpaint">Inpaint / Outpaint (Latent Noise)</option>
                          <option value="modify">Modify Content (Original + Noise)</option>
                          <option value="detail">Improve Detail (Fill)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Denoising Strength ({denoisingStrength.toFixed(2)})
                        </label>
                        <input
                          type="range"
                          min={0.1}
                          max={1.0}
                          step={0.05}
                          value={denoisingStrength}
                          onChange={(e) => setDenoisingStrength(Number(e.target.value))}
                          className="w-full accent-red-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Outpaint Canvas Expand (+25%)
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {(['left', 'right', 'top', 'bottom'] as const).map((dir) => (
                            <button
                              key={dir}
                              onClick={() => handleOutpaintExpand(dir)}
                              className="py-1 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-800 text-[10px] uppercase text-slate-300"
                            >
                              {dir}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={inpaintFullRes}
                          onChange={(e) => setInpaintFullRes(e.target.checked)}
                          className="accent-red-500"
                        />
                        <span>Inpaint Only Masked Area (Full Res)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <span>Mask Blur: {maskBlur}px</span>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={maskBlur}
                          onChange={(e) => setMaskBlur(Number(e.target.value))}
                          className="w-24 accent-red-500"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    Upload an image or click &ldquo;Send to Inpaint&rdquo; on any rendered image above to paint masks or outpaint edges.
                  </p>
                )}
              </div>
            )}

            {/* Deck Tab 3: Seamless Image Prompts (4 Slots) */}
            {deckTab === 'image-prompts' && (
              <div className="bg-[#0A0C10] border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Seamless Image Prompts (ControlNet / IP-Adapter / Img2Img)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useControlNet}
                      onChange={(e) => setUseControlNet(e.target.checked)}
                      className="accent-red-500"
                    />
                    <span className="inline-flex items-center gap-1">
                      <span>Send via Forge ControlNet Extension (unchecked = Img2Img fallback)</span>
                      <InfoTooltip
                        label="ControlNet vs Img2Img"
                        description="Uses Forge's ControlNet extension (IP-Adapter, Canny, Depth, CPDS) when installed; uncheck to guide via standard img2img instead."
                      />
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {imagePrompts.map((slot, idx) => (
                    <div
                      key={slot.id}
                      className="bg-[#11151C] border border-slate-800 rounded-lg p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
                          <input
                            type="checkbox"
                            checked={slot.enabled}
                            onChange={(e) =>
                              setImagePrompts((prev) =>
                                prev.map((s) =>
                                  s.id === slot.id ? { ...s, enabled: e.target.checked } : s
                                )
                              )
                            }
                            className="accent-red-500"
                          />
                          <span>Image Prompt #{idx + 1}</span>
                        </label>
                        <select
                          value={slot.mode}
                          onChange={(e) =>
                            setImagePrompts((prev) =>
                              prev.map((s) =>
                                s.id === slot.id
                                  ? { ...s, mode: e.target.value as ImagePromptSlot['mode'] }
                                  : s
                              )
                            )
                          }
                          className="bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200"
                        >
                          <option value="ip-adapter">ImagePrompt (IP-Adapter)</option>
                          <option value="canny">PyraCanny (Edges)</option>
                          <option value="depth">Depth Structure</option>
                          <option value="cpds">CPDS Structural</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded bg-[#07090D] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                          {slot.imageDataUrl ? (
                            <img
                              src={slot.imageDataUrl}
                              alt={`Slot ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-600" />
                          )}
                        </div>
                        <div className="flex-1 space-y-1.5">
                          <div className="flex flex-wrap gap-1.5">
                            <label className="px-2.5 py-1 rounded bg-[#161B24] border border-slate-700 text-[11px] text-slate-200 cursor-pointer">
                              Upload
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) {
                                    handleFileUpload(f, (url) =>
                                      setImagePrompts((prev) =>
                                        prev.map((s) =>
                                          s.id === slot.id
                                            ? { ...s, imageDataUrl: url, enabled: true }
                                            : s
                                        )
                                      )
                                    );
                                  }
                                }}
                              />
                            </label>
                            {slot.imageDataUrl && (
                              <button
                                onClick={() =>
                                  setImagePrompts((prev) =>
                                    prev.map((s) =>
                                      s.id === slot.id ? { ...s, imageDataUrl: '', enabled: false } : s
                                    )
                                  )
                                }
                                className="px-2 py-1 rounded bg-[#161B24] border border-slate-800 text-[11px] text-slate-400 hover:text-red-400"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                            <label>
                              Weight {slot.weight.toFixed(2)}
                              <input
                                type="range"
                                min={0}
                                max={2}
                                step={0.05}
                                value={slot.weight}
                                onChange={(e) =>
                                  setImagePrompts((prev) =>
                                    prev.map((s) =>
                                      s.id === slot.id ? { ...s, weight: Number(e.target.value) } : s
                                    )
                                  )
                                }
                                className="w-full accent-red-500"
                              />
                            </label>
                            <label>
                              Stop At {slot.stopAt.toFixed(2)}
                              <input
                                type="range"
                                min={0.1}
                                max={1}
                                step={0.05}
                                value={slot.stopAt}
                                onChange={(e) =>
                                  setImagePrompts((prev) =>
                                    prev.map((s) =>
                                      s.id === slot.id ? { ...s, stopAt: Number(e.target.value) } : s
                                    )
                                  )
                                }
                                className="w-full accent-red-500"
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Deck Tab 4: InsightFace High-Quality Face Swap */}
            {deckTab === 'face-swap' && (
              <div className="bg-[#0A0C10] border border-slate-800 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200">
                      <span>High-Quality Face Swap (InsightFace / ReActor in SD WebUI Forge)</span>
                      <InfoTooltip
                        label="ReActor / InsightFace"
                        description="Requires the optional ReActor extension in forge-webui and inswapper_128.onnx. Restores faces with CodeFormer or GFPGAN."
                      />
                    </span>
                    <p className="text-[11px] text-slate-400">
                      Upload a reference face photo to swap onto generated portraits or custom panel avatars via InsightFace (`inswapper_128`).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={faceSwapEnabled}
                      onChange={(e) => setFaceSwapEnabled(e.target.checked)}
                      className="accent-red-500"
                    />
                    <span>Enable Face Swap</span>
                  </label>
                </div>

                <ModelLicenseNotice
                  models={[
                    { name: 'inswapper_128.onnx', role: 'InsightFace / ReActor face-swap weights' },
                  ]}
                  compact
                  defaultExpanded={faceSwapEnabled}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <div className="flex items-center gap-3">
                    <div className="w-20 h-20 rounded-lg bg-[#11151C] border border-slate-800 flex items-center justify-center overflow-hidden shrink-0">
                      {faceSourceUrl ? (
                        <img src={faceSourceUrl} alt="Source face" className="w-full h-full object-cover" />
                      ) : (
                        <UserCheck className="w-6 h-6 text-slate-600" />
                      )}
                    </div>
                    <label className="px-3 py-1.5 rounded bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 cursor-pointer">
                      Upload Face
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            handleFileUpload(f, (url) => {
                              setFaceSourceUrl(url);
                              setFaceSwapEnabled(true);
                            });
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Face Restoration Model</label>
                    <select
                      value={faceRestoreModel}
                      onChange={(e) =>
                        setFaceRestoreModel(e.target.value as 'CodeFormer' | 'GFPGAN' | 'None')
                      }
                      className="w-full bg-[#11151C] border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    >
                      <option value="CodeFormer">CodeFormer (Recommended)</option>
                      <option value="GFPGAN">GFPGAN</option>
                      <option value="None">None</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Restore Visibility</span>
                        <span className="font-mono">{faceRestoreVisibility.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={faceRestoreVisibility}
                        onChange={(e) => setFaceRestoreVisibility(Number(e.target.value))}
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400">Target Face Index</label>
                      <input
                        type="number"
                        min={0}
                        max={5}
                        value={targetFaceIndex}
                        onChange={(e) => setTargetFaceIndex(Number(e.target.value))}
                        className="w-full bg-[#11151C] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Deck Tab 5: Models, LoRAs, Refiner & Advanced Style Controls */}
            {deckTab === 'models' && (
              <div className="bg-[#0A0C10] border border-slate-800 rounded-xl p-4 space-y-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-semibold text-slate-200">
                      Jinkymark Style Presets {selectedStyles.length > 0 ? `(${selectedStyles.length} appended to prompt)` : '(Off · exact prompt preserved)'}
                    </label>
                    {selectedStyles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedStyles([])}
                        className="text-[11px] text-slate-400 hover:text-slate-200"
                      >
                        Clear styles
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STYLE_PRESETS.map((st) => {
                      const active = selectedStyles.includes(st.id);
                      return (
                        <button
                          key={st.id}
                          onClick={() =>
                            setSelectedStyles((prev) =>
                              prev.includes(st.id)
                                ? prev.filter((x) => x !== st.id)
                                : [...prev, st.id]
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-red-600 text-white'
                              : 'bg-[#161B24] text-slate-300 border border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Style Contrast / Saturation / Sharpness */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>Style Contrast</span>
                      <span className="font-mono">{contrast.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={contrast}
                      onChange={(e) => setContrast(Number(e.target.value))}
                      className="w-full accent-red-500"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>Color Saturation</span>
                      <span className="font-mono">{saturation.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={saturation}
                      onChange={(e) => setSaturation(Number(e.target.value))}
                      className="w-full accent-red-500"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>Sharpness</span>
                      <span className="font-mono">{sharpness.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      step={0.5}
                      value={sharpness}
                      onChange={(e) => setSharpness(Number(e.target.value))}
                      className="w-full accent-red-500"
                    />
                  </div>
                </div>

                {/* SDXL Checkpoint & Refiner */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Active SDXL / SD Checkpoint
                    </label>
                    <select
                      value={activeModel}
                      disabled={switchingModel || availableModels.length === 0}
                      onChange={(e) => handleSwitchModel(e.target.value)}
                      className="w-full bg-[#11151C] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100 disabled:opacity-50"
                    >
                      {availableModels.length === 0 ? (
                        <option value="">RealVisXL_V4.0_Lightning (Connect Forge)</option>
                      ) : (
                        availableModels.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <ModelLicenseNotice models={[
                    ...(activeModel ? [{ name: activeModel, role: 'Active SD WebUI Forge checkpoint' }] : []),
                    ...(refinerCheckpoint ? [{ name: refinerCheckpoint, role: 'Refiner checkpoint' }] : []),
                    ...loraStack.filter((item) => item.enabled && item.name).map((item) => ({ name: item.name, role: 'Active LoRA' })),
                  ]} compact />

                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      Refiner Checkpoint (Optional)
                    </label>
                    <select
                      value={refinerCheckpoint}
                      onChange={(e) => setRefinerCheckpoint(e.target.value)}
                      className="w-full bg-[#11151C] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="">None</option>
                      {availableModels.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Refiner Switch At</span>
                      <span className="font-mono">{refinerSwitchAt.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.95}
                      step={0.05}
                      value={refinerSwitchAt}
                      onChange={(e) => setRefinerSwitchAt(Number(e.target.value))}
                      className="w-full accent-red-500"
                    />
                  </div>
                </div>

                {/* LoRA Stack */}
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">SDXL LoRA Stack</span>
                    <button
                      onClick={() =>
                        setLoraStack((prev) => [
                          ...prev.slice(0, 4),
                          { name: availableLoras[0] || '', weight: 0.75, enabled: true },
                        ])
                      }
                      className="px-2.5 py-1 rounded bg-[#161B24] border border-slate-700 text-[11px] text-slate-200"
                    >
                      + Add LoRA
                    </button>
                  </div>
                  {loraStack.map((lora, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={lora.enabled}
                        onChange={(e) =>
                          setLoraStack((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, enabled: e.target.checked } : l))
                          )
                        }
                        className="accent-red-500"
                      />
                      {availableLoras.length > 0 ? (
                        <select
                          value={lora.name}
                          onChange={(e) =>
                            setLoraStack((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, name: e.target.value } : l))
                            )
                          }
                          className="flex-1 bg-[#11151C] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                        >
                          {availableLoras.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={lora.name}
                          onChange={(e) =>
                            setLoraStack((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, name: e.target.value } : l))
                            )
                          }
                          placeholder="LoRA filename (without .safetensors)..."
                          className="flex-1 bg-[#11151C] border border-slate-800 rounded px-2.5 py-1 text-xs text-slate-100"
                        />
                      )}
                      <input
                        type="number"
                        min={-1}
                        max={2}
                        step={0.05}
                        value={lora.weight}
                        onChange={(e) =>
                          setLoraStack((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, weight: Number(e.target.value) } : l
                            )
                          )
                        }
                        className="w-16 bg-[#11151C] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-200"
                      />
                      <button
                        onClick={() => setLoraStack((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-slate-400 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Column: Hardware Profile, Aspect Ratio, Sampler & Forge Connection */}
      <div className="xl:col-span-4 space-y-4">
        <div className="bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-red-400" />
            <h3 className="text-sm font-semibold text-slate-100">Render &amp; Hardware Controls</h3>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="flex items-center gap-1 text-[11px] text-slate-400">
                <span>Hardware Performance Profile</span>
                <InfoTooltip
                  label="RTX 3070 Ti 8GB Profiles"
                  description="Tuned for RTX 3070 Ti (8 GB VRAM) + Ryzen 5600X. Auto-selects optimal steps, CFG scale, sampler, and scheduler when connecting or switching checkpoints."
                />
              </label>
              <label className="inline-flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTuneOnModelSwitch}
                  onChange={(e) => setAutoTuneOnModelSwitch(e.target.checked)}
                  className="accent-red-500"
                />
                <span>Auto-tune</span>
              </label>
            </div>
            <select
              value={hwProfileId}
              onChange={(e) => handleApplyHardwareProfile(e.target.value)}
              className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100"
            >
              {HARDWARE_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Aspect Ratio Preset</label>
            <select
              value={aspectId}
              onChange={(e) => setAspectId(e.target.value)}
              className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-2.5 py-2 text-xs text-slate-100"
            >
              {ASPECT_PRESETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {aspectId === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Width (px)</label>
                <input
                  type="number"
                  step={64}
                  min={512}
                  max={2048}
                  value={customWidth}
                  onChange={(e) => setCustomWidth(Number(e.target.value))}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Height (px)</label>
                <input
                  type="number"
                  step={64}
                  min={512}
                  max={2048}
                  value={customHeight}
                  onChange={(e) => setCustomHeight(Number(e.target.value))}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Steps</span>
                <span className="font-mono">{steps}</span>
              </div>
              <input
                type="range"
                min={2}
                max={60}
                value={steps}
                onChange={(e) => setSteps(Number(e.target.value))}
                className="w-full accent-red-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Guidance (CFG)</span>
                <span className="font-mono">{cfgScale}</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={cfgScale}
                onChange={(e) => setCfgScale(Number(e.target.value))}
                className="w-full accent-red-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Sampler</label>
              <select
                value={samplerName}
                onChange={(e) => setSamplerName(e.target.value)}
                className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
              >
                {availableSamplers.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Scheduler</label>
              <select
                value={scheduler}
                onChange={(e) => setScheduler(e.target.value)}
                className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
              >
                <option value="Karras">Karras</option>
                <option value="Exponential">Exponential</option>
                <option value="Simple">Simple</option>
                <option value="Beta">Beta</option>
                <option value="SGM Uniform">SGM Uniform</option>
                <option value="Automatic">Automatic</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Batch Images</label>
              <select
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
              >
                <option value={1}>1 Image</option>
                <option value={2}>2 Images</option>
                <option value={4}>4 Images</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Seed (-1 = Random)</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                />
                <button
                  onClick={() => setSeedInput('-1')}
                  className="px-2 rounded bg-[#161B24] border border-slate-800 text-slate-300 hover:text-white"
                  title="Randomize seed"
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={enableHr}
                onChange={(e) => setEnableHr(e.target.checked)}
                className="accent-red-500"
              />
              <span>Hires.fix Upscale ({hrScale}×)</span>
            </label>
            {enableHr && (
              <input
                type="number"
                min={1.1}
                max={2.0}
                step={0.1}
                value={hrScale}
                onChange={(e) => setHrScale(Number(e.target.value))}
                className="w-16 bg-[#0A0C10] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
              />
            )}
          </div>
        </div>

        {/* SD WebUI Forge Connection Card */}
        <div className="bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PlugZap className="w-4 h-4 text-red-400" />
              <h3 className="text-sm font-semibold text-slate-100">SD WebUI Forge Bridge</h3>
            </div>
            {connStatus === 'ok' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Online
              </span>
            )}
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Local SD WebUI Forge URL
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
              <button
                onClick={handleTestConnection}
                className="px-3 py-1.5 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                Connect
              </button>
            </div>
          </div>

          {connMessage && (
            <p
              className={`text-[11px] leading-relaxed ${
                connStatus === 'ok'
                  ? 'text-emerald-400'
                  : connStatus === 'error'
                    ? 'text-amber-300'
                    : 'text-slate-400'
              }`}
            >
              {connMessage}
            </p>
          )}

          <div className="p-3 rounded-lg bg-[#0A0C10] border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            Run <strong className="text-slate-200">Install-PanelForge.bat</strong> in{' '}
            <code className="text-slate-300">C:\PanelForge</code> to install SD WebUI Forge +{' '}
            <strong className="text-slate-200">RealVisXL V4.0 Lightning</strong> (~6.5 GB) tuned for your RTX 3070 Ti 8 GB + Ryzen 5600X.
          </div>
        </div>
      </div>
    </div>
  );
};
