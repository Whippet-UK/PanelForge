# Exact Source Archive — v1.6.117

Complete current snapshots of all source, Help and project-record files created or modified in v1.6.117. Changelog and archive files are self-referential records and are excluded from their own snapshots. The master archive append remains outstanding as recorded in DOC-ARCH-001.


## src/components/common/ModelLicenseNotice.tsx

```tsx
import React from 'react';
import { assessModelLicence } from '../../utils/modelLicensing';

export interface ModelLicenseNoticeItem { name: string; role: string; }
interface ModelLicenseNoticeProps { models: ModelLicenseNoticeItem[]; compact?: boolean; }

const statusTone: Record<string, string> = {
  'commercial-permitted': 'border-emerald-800 bg-emerald-950/30 text-emerald-200',
  'non-commercial-only': 'border-red-800 bg-red-950/35 text-red-200',
  'restrictions-apply': 'border-amber-800 bg-amber-950/30 text-amber-200',
  unverified: 'border-amber-800 bg-amber-950/30 text-amber-200',
};

export const ModelLicenseNotice: React.FC<ModelLicenseNoticeProps> = ({ models, compact = false }) => {
  const selected = models.filter((item) => item.name.trim());
  if (!selected.length) return null;
  const assessments = selected.map((item) => ({ ...item, assessment: assessModelLicence(item.name) }));
  const hasUnverified = assessments.some((item) => item.assessment.status === 'unverified');
  const hasNonCommercial = assessments.some((item) => item.assessment.status === 'non-commercial-only');
  return (
    <section className={`rounded-lg border p-3 space-y-2 ${hasNonCommercial ? statusTone['non-commercial-only'] : statusTone.unverified}`} aria-label="Model licence status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs">Model &amp; third-party asset licence check</strong>
        <span className="text-[10px] font-semibold uppercase tracking-wide">{hasNonCommercial ? 'Non-commercial restriction found' : hasUnverified ? 'Review required' : 'Licence record'}</span>
      </div>
      <p className="text-xs leading-relaxed">{hasNonCommercial ? 'At least one selected artefact is marked non-commercial only. Do not use it for commercial work unless you have separate written permission.' : 'Do not assume commercial permission from a model family or filename. Check each exact model, adapter, encoder, VAE and asset before commercial use or redistribution.'}</p>
      <div className={compact ? 'space-y-1' : 'grid gap-2 sm:grid-cols-2'}>
        {assessments.map(({ name, role, assessment }) => (
          <div key={`${role}:${name}`} className="rounded border border-current/20 bg-black/10 p-2">
            <div className="flex flex-wrap items-center justify-between gap-1"><span className="text-[10px] uppercase tracking-wide opacity-75">{role}</span><span className="text-[10px] font-semibold">{assessment.label}</span></div>
            <p className="mt-1 break-all text-xs font-medium">{name}</p>
            <p className="mt-1 text-[11px] leading-relaxed opacity-90">{assessment.summary}</p>
            <p className="mt-1 text-[10px] opacity-75">Licence: {assessment.licence} · {assessment.assessedArtefact}</p>
            <a className="mt-1 inline-block text-[10px] underline underline-offset-2" href={assessment.sourceUrl} target="_blank" rel="noreferrer">{assessment.status === 'unverified' ? 'Open project licence register' : 'Open licence source'}</a>
          </div>
        ))}
      </div>
      <p className="text-[10px] opacity-80">A status is informational, not a licence grant. Code, weights, datasets, voices, LoRAs, fonts and generated outputs may have separate terms.</p>
    </section>
  );
};
```

## src/components/vector/PanelForgeRenderStudio.tsx

```tsx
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

```

## src/components/jinky/JinkyServiceWorkspace.tsx

```tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AppWindow, Bot, Check, ChevronDown, ChevronRight, CircleStop, Clock, Copy, Cpu, ExternalLink, Eye, Globe, HelpCircle, Mic, MicOff, Play, Radio, RefreshCw, Send, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { JinkyCodePreviewPanel, extractPreviewArtifact } from './JinkyCodePreviewPanel';
import { InfoTooltip } from '../help/InfoTooltip';
import {
  JinkySpeechQueue,
  type JinkyVoiceStatus,
  KOKORO_V1_FALLBACK_VOICES,
  type MicCaptureController,
  StreamingThoughtFilter,
  type VoiceSynthesisOverrides,
  formatKokoroVoiceLabel,
  inferKokoroLangFromVoice,
  normalizeVoiceCommand,
  splitCompletedSentences,
  startMicSilenceMonitor,
} from '../../utils/jinkyVoice';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';

interface JinkyModelOption {
  path: string;
  fileName: string;
  alias: string;
  sizeBytes: number;
  isQwen3: boolean;
}

interface JinkyServiceStatus {
  runtimeExists: boolean;
  modelExists: boolean;
  runtimePath: string;
  modelPath: string;
  modelName: string;
  modelAlias?: string;
  modelSizeBytes?: number | null;
  modelsDir?: string;
  availableModels?: JinkyModelOption[];
  selectedModelIsQwen3?: boolean;
  loadedModelName: string | null;
  apiUrl: string;
  processRunning: boolean;
  managedByPanelForge: boolean;
  ready: boolean;
  configuredContextSize: number;
  configuredGpuLayers: number;
  configuredCpuThreads: number;
  flashAttnEnabled?: boolean;
  mmprojPath?: string | null;
  availableMmprojModels?: Array<{ path: string; fileName: string; sizeBytes: number }>;
  workspacePath: string;
  startedAt: number | null;
  lastError: string | null;
  diagnostics: string | null;
  promptRulesVersion?: string;
  tavilyConfigured?: boolean;
  contextTelemetry?: {
    slotAvailable: boolean;
    runtimeContextSize: number | null;
    slotTokensUsed: number | null;
    slotProcessing: boolean | null;
    source: 'slots' | 'props' | 'unavailable';
  } | null;
  lastUsage?: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    reportedAt: number;
  } | null;
}

interface InferenceMetrics {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  contextSize: number | null;
  tokensPerSecond: number | null;
  timeToFirstTokenMs: number | null;
  totalTimeMs: number;
}

interface WebSource {
  title: string;
  url: string;
}

type ScrapeCommandCategory = 'deals' | 'extract' | 'coding' | 'utils';

interface ScrapeCommandMeta {
  command: string;
  aliases?: string[];
  category: ScrapeCommandCategory;
  syntax: string;
  description: string;
  example: string;
}

interface PreviewLayout {
  dockMode: 'right' | 'bottom';
  widthPct: number;
  heightPx: number;
}

type ChatRole = 'user' | 'assistant';
type JinkyIntent = 'question' | 'explanation' | 'research' | 'plan' | 'build';
type IntentSetting = 'auto' | JinkyIntent;
type JinkyProfile = 'auto' | 'analyst' | 'planner' | 'repository-explorer' | 'frontend-specialist' | 'backend-sensor-specialist' | 'implementer' | 'verifier-reviewer';
type JinkyResponseLength = 'auto' | 'concise' | 'detailed';
type HistoryLimit = '4' | '6' | '12' | 'all';
type MessageState = 'streaming' | 'stopped' | 'failed' | 'interrupted';
type TurnActionSummary = {
  workedMs: number;
  thoughtMs?: number;
  intent: JinkyIntent;
  profile: string;
  modelName?: string;
  filesRead?: Array<{ path: string; detail: string }>;
  webSearch?: { query?: string; count: number; sources?: WebSource[] };
  slashCommand?: { command: string; detail: string };
  patchCheck?: { ok: boolean; files: string[]; error?: string };
  filesEdited?: string[];
  validationRuns?: Array<{ script: 'lint' | 'build'; ok: boolean; durationMs: number; exitCode: number | null }>;
};

interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  reasoning?: string;
  state?: MessageState;
  buildPlan?: boolean;
  awaitingBuildClarification?: boolean;
  sources?: WebSource[];
  actionSummary?: TurnActionSummary;
}

interface ActivityGroupItem {
  label: string;
  detail?: string;
  tone?: 'normal' | 'success' | 'error';
}

interface ActivityEntry {
  id: number;
  time: string;
  title: string;
  detail?: string;
  tone: 'normal' | 'success' | 'error';
  groupKey?: string;
  items?: ActivityGroupItem[];
}

interface BuildChecklistStep {
  id: 'route' | 'context' | 'generate' | 'diff' | 'apply' | 'validate';
  label: string;
  status: 'pending' | 'active' | 'done' | 'error' | 'skipped';
  detail?: string;
}

interface ActiveTurnLiveState {
  messageId: string;
  startedAt: number;
  thinkStartedAt: number | null;
  thinkEndedAt: number | null;
  stepLabel: string;
  intent: JinkyIntent;
  profile: string;
  filesRead: Array<{ path: string; detail: string }>;
  webSearch?: { query?: string; count: number };
  slashCommand?: { command: string; detail: string };
}

interface WorkspaceEntry {
  name: string;
  path: string;
  type: 'directory' | 'file';
}

interface WorkspaceFile {
  path: string;
  content: string;
  sourceBytes: number;
  truncated: boolean;
  sliced?: boolean;
  totalLines?: number;
  lineRange?: { startLine: number; endLine: number } | null;
  sha256: string;
}

interface PendingPatch {
  files: Array<{ path: string; baseHash: string }>;
  patch: string;
  state: 'checking' | 'ready' | 'applying' | 'error';
  error?: string;
}

interface ValidationResult {
  ok: boolean;
  script: 'lint' | 'build';
  command: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  output: string;
  outputTruncated: boolean;
  timedOut: boolean;
}

const MESSAGE_STORAGE_KEY = 'panelforge.jinky.messages.v1';
const PROMPT_STORAGE_KEY = 'panelforge.jinky.prompt-history.v1';
const PREVIEW_LAYOUT_STORAGE_KEY = 'panelforge.jinky.preview-layout.v1';
const VOICE_MODE_STORAGE_KEY = 'panelforge.jinky.voice-mode.v2';
const VOICE_SETTINGS_STORAGE_KEY = 'panelforge.jinky.voice-settings.v1';
const DEFAULT_PREVIEW_LAYOUT: PreviewLayout = { dockMode: 'right', widthPct: 46, heightPx: 640 };
const MAX_SAVED_MESSAGES = 100;

interface VoiceUiSettings {
  voice: string;
  lang: string; // 'auto' or explicit lang code like 'en-gb', 'en-us'
  speed: number;
  volume: number;
}

const DEFAULT_VOICE_UI_SETTINGS: VoiceUiSettings = {
  voice: 'bf_emma',
  lang: 'auto',
  speed: 1.05,
  volume: 1.0,
};

function readStoredVoiceMode(): boolean {
  try {
    return localStorage.getItem(VOICE_MODE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readStoredVoiceSettings(): VoiceUiSettings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return DEFAULT_VOICE_UI_SETTINGS;
    const data = raw as Partial<VoiceUiSettings>;
    const voice = typeof data.voice === 'string' && data.voice.trim() ? data.voice.trim() : DEFAULT_VOICE_UI_SETTINGS.voice;
    const lang = typeof data.lang === 'string' && data.lang.trim() ? data.lang.trim() : DEFAULT_VOICE_UI_SETTINGS.lang;
    const speed = typeof data.speed === 'number' && Number.isFinite(data.speed)
      ? Math.max(0.7, Math.min(1.5, Math.round(data.speed * 20) / 20))
      : DEFAULT_VOICE_UI_SETTINGS.speed;
    const volume = typeof data.volume === 'number' && Number.isFinite(data.volume)
      ? Math.max(0, Math.min(1, Math.round(data.volume * 20) / 20))
      : DEFAULT_VOICE_UI_SETTINGS.volume;
    return { voice, lang, speed, volume };
  } catch {
    return DEFAULT_VOICE_UI_SETTINGS;
  }
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatContextUsageDisplay(
  usedTokens: number | null,
  maxContext: number | null,
  sourceNote?: string,
): { text: string; tone: 'normal' | 'warn' | 'critical'; pct: number | null } {
  if (usedTokens === null || maxContext === null || maxContext <= 0) {
    return { text: 'Unavailable (not reported by runtime)', tone: 'normal', pct: null };
  }
  const pct = Math.min(999, Math.round((usedTokens / maxContext) * 100));
  const tone: 'normal' | 'warn' | 'critical' = pct >= 92 ? 'critical' : pct >= 80 ? 'warn' : 'normal';
  return {
    text: `${usedTokens.toLocaleString()} / ${maxContext.toLocaleString()} (${pct}%)${sourceNote ? ' · ' + sourceNote : ''}`,
    tone,
    pct,
  };
}

function readStoredPreviewLayout(): PreviewLayout {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREVIEW_LAYOUT_STORAGE_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return DEFAULT_PREVIEW_LAYOUT;
    const raw = value as Partial<PreviewLayout>;
    const dockMode = raw.dockMode === 'bottom' ? 'bottom' : 'right';
    const widthPct = typeof raw.widthPct === 'number' && Number.isFinite(raw.widthPct)
      ? Math.max(28, Math.min(68, Math.round(raw.widthPct)))
      : DEFAULT_PREVIEW_LAYOUT.widthPct;
    const heightPx = typeof raw.heightPx === 'number' && Number.isFinite(raw.heightPx)
      ? Math.max(320, Math.min(900, Math.round(raw.heightPx)))
      : DEFAULT_PREVIEW_LAYOUT.heightPx;
    return { dockMode, widthPct, heightPx };
  } catch {
    return DEFAULT_PREVIEW_LAYOUT;
  }
}

function readStoredMessages(): ChatMessage[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(MESSAGE_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is ChatMessage =>
      item && typeof item.id === 'string' &&
      (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string' &&
      (item.buildPlan === undefined || typeof item.buildPlan === 'boolean') &&
      (item.awaitingBuildClarification === undefined || typeof item.awaitingBuildClarification === 'boolean'),
    ).map((item): ChatMessage => {
      const validSources = Array.isArray(item.sources)
        ? item.sources.filter((src): src is WebSource =>
          Boolean(src) && typeof src.title === 'string' && typeof src.url === 'string' && isSafeHttpUrl(src.url),
        )
        : undefined;
      const validSummary = item.actionSummary && typeof item.actionSummary === 'object' && typeof item.actionSummary.workedMs === 'number'
        ? item.actionSummary
        : undefined;
      return {
        ...item,
        reasoning: typeof item.reasoning === 'string' && item.reasoning ? item.reasoning : undefined,
        state: item.state === 'streaming' ? 'interrupted' : item.state,
        sources: validSources && validSources.length > 0 ? validSources : undefined,
        actionSummary: validSummary,
      };
    }).slice(-MAX_SAVED_MESSAGES);
  } catch {
    return [];
  }
}

function readStoredPrompts(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PROMPT_STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    const body = await response.text().catch(() => '');
    if (body.trimStart().toLowerCase().startsWith('<!doctype html') || body.includes('/@vite/client')) {
      throw new Error('The Jinkymark Studio server is running an older version without the Jinky API. Restart Jinkymark Studio from its normal launcher to load the new service routes.');
    }
    throw new Error('The Jinkymark Studio server returned a non-JSON response for the Jinky service. Restart Jinkymark Studio and try again.');
  }
  return await response.json() as Record<string, unknown>;
}

function makeMessageId(): string {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + String(Math.floor(Math.random() * 1_000_000));
}

function formatElapsed(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? minutes + 'm ' + seconds + 's' : seconds + 's';
}

function formatGigabytes(bytes: number | null | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  return (bytes / (1024 ** 3)).toFixed(2) + ' GiB';
}

function splitThinkTags(rawContent: string, externalReasoning = ''): { reasoning: string; content: string } {
  const thinkParts: string[] = [];
  if (externalReasoning.trim()) thinkParts.push(externalReasoning.trim());
  let visible = rawContent
    .replace(/<think>([\s\S]*?)<\/think>/gi, (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) thinkParts.push(trimmed);
      return '';
    })
    .replace(/<\|channel>thought\b([\s\S]*?)<channel\|>/gi, (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) thinkParts.push(trimmed);
      return '';
    });
  const openTagMatch = visible.match(/<think>|<\|channel>thought\b/i);
  if (openTagMatch && openTagMatch.index !== undefined) {
    const partial = visible.slice(openTagMatch.index + openTagMatch[0].length).trim();
    if (partial) thinkParts.push(partial);
    visible = visible.slice(0, openTagMatch.index);
  }
  return {
    reasoning: thinkParts.join('\n\n'),
    content: visible.replace(/^\s*\n+/, ''),
  };
}

function stripVerboseHistoryForPayload(content: string): string {
  return content
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|channel>thought\b[\s\S]*?<channel\|>/gi, '')
    .replace(/<untrusted_web_context>[\s\S]*?<\/untrusted_web_context>/gi, '[previous scraped web context omitted]')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractUnifiedDiffProposal(raw: string): string | null {
  const diffStart = raw.indexOf('diff --git ');
  if (diffStart < 0) return null;
  let candidate = raw.slice(diffStart);
  const closingFence = candidate.search(/\r?\n```(?:\s|$)/);
  if (closingFence >= 0) {
    candidate = candidate.slice(0, closingFence);
  }
  const trimmed = candidate.trim();
  return trimmed.startsWith('diff --git ') ? trimmed : null;
}

function resolveIntent(setting: IntentSetting, promptText: string): { intent: JinkyIntent; reason: string } {
  if (setting !== 'auto') return { intent: setting, reason: 'Selected by the user.' };
  const rules: Array<{ intent: JinkyIntent; expression: RegExp; cue: string }> = [
    {
      intent: 'research',
      expression: /\b(research|web search|search(?: the)? (?:web|internet|online)|look up|find sources|compare sources|latest news|latest updates?|latest info(?:rmation)?|current information|recent news|most recent|who is (?:the )?(?:current|latest|most recent|new)|current (?:uk |us )?(?:prime minister|president|leader|governor|ceo|news|events|weather|price|version|release)|today's news|right now)\b/i,
      cue: 'research or current-information wording',
    },
    { intent: 'explanation', expression: /\b(explain|why does|how does|how do (?:i|we|you)|what does|what is meant by|what is)\b/i, cue: 'explanation wording' },
    { intent: 'plan', expression: /\b(plan|outline|steps only|planning)\b/i, cue: 'planning wording' },
    { intent: 'build', expression: /\b(build|implement|add|create|edit|fix|change|refactor|update|make|modify|remove|delete|repair|generate|integrate|enable|disable|scaffold|wire)\b/i, cue: 'implementation wording' },
  ];
  const match = rules.find((rule) => rule.expression.test(promptText));
  if (match) return { intent: match.intent, reason: 'Automatic route matched ' + match.cue + '.' };
  return { intent: 'question', reason: 'No task-specific cue matched; routed as a question.' };
}

function resolveProfile(setting: JinkyProfile, intent: JinkyIntent, promptText = '', hasAttachedFiles = false): Exclude<JinkyProfile, 'auto'> {
  if (setting !== 'auto') return setting;
  if (intent === 'plan') return 'planner';
  if (intent === 'build') return 'implementer';
  if (intent === 'research') return hasAttachedFiles ? 'repository-explorer' : 'analyst';
  if (/\b(find (?:all )?bugs?|bugs?|code review|review (?:this|the) (?:code|snippet)|audit|defects?)\b/i.test(promptText)) {
    return 'verifier-reviewer';
  }
  return 'analyst';
}

export const JinkyServiceWorkspace: React.FC = () => {
  const [status, setStatus] = useState<JinkyServiceStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [intentSetting, setIntentSetting] = useState<IntentSetting>('auto');
  const [profileSetting, setProfileSetting] = useState<JinkyProfile>('auto');
  const [messages, setMessages] = useState<ChatMessage[]>(readStoredMessages);
  const [promptHistory, setPromptHistory] = useState<string[]>(readStoredPrompts);
  const [workspaceFolder, setWorkspaceFolder] = useState('');
  const [workspaceEntries, setWorkspaceEntries] = useState<WorkspaceEntry[]>([]);
  const [workspaceFilePath, setWorkspaceFilePath] = useState('');
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>([]);
  const [pendingPatch, setPendingPatch] = useState<PendingPatch | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [attachWorkspaceFiles, setAttachWorkspaceFiles] = useState(true);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [historyLimit, setHistoryLimit] = useState<HistoryLimit>('6');
  const [responseLength, setResponseLength] = useState<JinkyResponseLength>('auto');
  const [showLineRangeOptions, setShowLineRangeOptions] = useState(false);
  const [rangeStartLine, setRangeStartLine] = useState('');
  const [rangeEndLine, setRangeEndLine] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [enableThinking, setEnableThinking] = useState(false);
  const [patchRequestArmed, setPatchRequestArmed] = useState(false);
  const [validationScript, setValidationScript] = useState<'lint' | 'build' | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityCollapsed, setActivityCollapsed] = useState(false);
  const [autoCollapseActivity, setAutoCollapseActivity] = useState(false);
  const [expandedActivityIds, setExpandedActivityIds] = useState<Record<number, boolean>>({});
  const [expandedTurnHistoryIds, setExpandedTurnHistoryIds] = useState<Record<string, boolean>>({});
  const [liveTurnIdsCollapsed, setLiveTurnIdsCollapsed] = useState<Record<string, boolean>>({});
  const [activeTurnLive, setActiveTurnLive] = useState<ActiveTurnLiveState | null>(null);
  const [liveTimerTick, setLiveTimerTick] = useState(0);
  const [buildChecklist, setBuildChecklist] = useState<BuildChecklistStep[] | null>(null);
  const [buildChecklistCollapsed, setBuildChecklistCollapsed] = useState(false);
  const [showFollowActivity, setShowFollowActivity] = useState(false);
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null);
  const [busyAction, setBusyAction] = useState<'start' | 'stop' | 'refresh' | 'model' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autoPreview, setAutoPreview] = useState(true);
  const [previewMessageId, setPreviewMessageId] = useState<string | null>(null);
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>(readStoredPreviewLayout);
  const [resizingWidth, setResizingWidth] = useState(false);
  const [scrapeCommands, setScrapeCommands] = useState<ScrapeCommandMeta[]>([]);
  const [showCommandsCard, setShowCommandsCard] = useState(false);
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [launchCtxSize, setLaunchCtxSize] = useState<2048 | 4096 | 8192>(4096);
  const [launchGpuLayers, setLaunchGpuLayers] = useState(28);
  const [launchCpuThreads, setLaunchCpuThreads] = useState(6);
  const [launchFlashAttn, setLaunchFlashAttn] = useState(true);
  const [launchMmprojPath, setLaunchMmprojPath] = useState('');
  const [voiceMode, setVoiceMode] = useState<boolean>(readStoredVoiceMode);
  const [voiceSettings, setVoiceSettings] = useState<VoiceUiSettings>(readStoredVoiceSettings);
  const [useMic, setUseMic] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<JinkyVoiceStatus | null>(null);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceInstalling, setVoiceInstalling] = useState(false);
  const [voiceCardFeedback, setVoiceCardFeedback] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [micState, setMicState] = useState<'off' | 'listening' | 'recording' | 'transcribing'>('off');
  const launchSyncedOnceRef = useRef(false);
  const voiceAutoStartAttemptedRef = useRef(false);
  const voiceSidecarStoppedManuallyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const validationControllerRef = useRef<AbortController | null>(null);
  const messageSaveTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const initialBrowseDoneRef = useRef(false);
  const messagesRef = useRef(messages);
  const voiceModeRef = useRef(voiceMode);
  const voiceSettingsRef = useRef(voiceSettings);
  const generatingRef = useRef(generating);
  const voiceSpeakingRef = useRef(voiceSpeaking);
  const statusReadyRef = useRef(Boolean(status?.ready));
  const pendingPatchRef = useRef(pendingPatch);
  const speechQueueRef = useRef<JinkySpeechQueue | null>(null);
  const thoughtFilterRef = useRef<StreamingThoughtFilter>(new StreamingThoughtFilter());
  const sentenceBufferRef = useRef('');
  const micControllerRef = useRef<MicCaptureController | null>(null);
  const runInferenceTurnRef = useRef<((options: { promptText: string; clearInput: boolean }) => Promise<void>) | null>(null);
  const clearConversationRef = useRef<(() => void) | null>(null);
  const activityIdRef = useRef(0);
  const lastObservedServiceState = useRef<string | null>(null);
  const lastStatusError = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const activityScrollRef = useRef<HTMLDivElement>(null);
  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const followActivityRef = useRef(true);
  const lastAssistantTurnIdRef = useRef<string | null>(null);
  const hasBuildPlan = messages.some((message) => message.role === 'assistant' && message.buildPlan === true);
  const latestMessage = messages[messages.length - 1];
  const awaitingBuildClarification = latestMessage?.role === 'assistant' && latestMessage.awaitingBuildClarification === true;
  const firstPromptToken = prompt.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const isDirectHelpPrompt =
    firstPromptToken === '/help-scrape' ||
    firstPromptToken === '/?' ||
    ((firstPromptToken === '/lhm' || firstPromptToken === '/fps' || firstPromptToken === '/forge') &&
      !/(?:^|\s)--ask(?:\s|$)/i.test(prompt));
  const slashSuggestions = useMemo(() => {
    if (autocompleteDismissed || generating || scrapeCommands.length === 0) return [];
    if (!prompt.startsWith('/')) return [];
    if (/\s/.test(prompt)) return [];
    if (prompt.slice(1).includes('/')) return [];
    const query = prompt.toLowerCase();
    return scrapeCommands.filter((item) => {
      if (item.command.toLowerCase().startsWith(query)) return true;
      return Boolean(item.aliases?.some((alias) => alias.toLowerCase().startsWith(query)));
    });
  }, [autocompleteDismissed, generating, prompt, scrapeCommands]);
  const groupedScrapeCommands = useMemo(() => {
    const groups: Array<{ category: ScrapeCommandCategory; label: string; items: ScrapeCommandMeta[] }> = [
      { category: 'deals', label: 'Deals', items: [] },
      { category: 'extract', label: 'Extract', items: [] },
      { category: 'coding', label: 'Coding', items: [] },
      { category: 'utils', label: 'Utils', items: [] },
    ];
    for (const item of scrapeCommands) {
      const target = groups.find((group) => group.category === item.category);
      if (target) target.items.push(item);
    }
    return groups.filter((group) => group.items.length > 0);
  }, [scrapeCommands]);

  const recordActivity = useCallback((
    title: string,
    detail?: string,
    tone: ActivityEntry['tone'] = 'normal',
    options?: { groupKey?: string; groupTitle?: (count: number) => string; item?: ActivityGroupItem; items?: ActivityGroupItem[] },
  ) => {
    const time = new Date().toLocaleTimeString();
    setActivity((current) => {
      if (options?.groupKey && options.item && current.length > 0) {
        const last = current[current.length - 1];
        if (last.groupKey === options.groupKey) {
          const nextItems = [...(last.items ?? []), options.item];
          const nextTitle = options.groupTitle ? options.groupTitle(nextItems.length) : title;
          const nextTone: ActivityEntry['tone'] =
            tone === 'error' || last.tone === 'error' ? 'error' : tone === 'success' || last.tone === 'success' ? 'success' : 'normal';
          const updatedLast: ActivityEntry = {
            ...last,
            time,
            title: nextTitle,
            detail: `${nextItems.length} item${nextItems.length === 1 ? '' : 's'} (click to expand)`,
            tone: nextTone,
            items: nextItems,
          };
          return [...current.slice(0, -1), updatedLast].slice(-120);
        }
      }
      const initialItems = options?.items ?? (options?.item ? [options.item] : undefined);
      const entry: ActivityEntry = {
        id: ++activityIdRef.current,
        time,
        title: options?.groupKey && options.groupTitle && initialItems ? options.groupTitle(initialItems.length) : title,
        detail: options?.groupKey && initialItems && initialItems.length > 1
          ? `${initialItems.length} items (click to expand)`
          : detail,
        tone,
        ...(options?.groupKey ? { groupKey: options.groupKey } : {}),
        ...(initialItems && initialItems.length > 0 ? { items: initialItems } : {}),
      };
      return [...current, entry].slice(-120);
    });
  }, []);

  const updateBuildChecklistStep = useCallback((
    stepId: BuildChecklistStep['id'],
    status: BuildChecklistStep['status'],
    detail?: string,
  ) => {
    setBuildChecklist((current) => {
      if (!current) return current;
      return current.map((step) =>
        step.id === stepId ? { ...step, status, ...(detail !== undefined ? { detail } : {}) } : step,
      );
    });
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/status', { cache: 'no-store' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Jinky status is unavailable.');
      const nextStatus = data as unknown as JinkyServiceStatus;
      setStatus(nextStatus);
      setStatusError(null);
      if (lastStatusError.current) recordActivity('Service status restored', undefined, 'success');
      lastStatusError.current = null;
      const observedState = nextStatus.ready ? 'ready' : nextStatus.processRunning ? 'loading' : 'stopped';
      if (lastObservedServiceState.current !== observedState) {
        if (observedState === 'ready') {
          recordActivity('Local model ready', nextStatus.loadedModelName ?? nextStatus.modelName, 'success');
          if (lastObservedServiceState.current === 'loading' && nextStatus.startedAt !== null) {
            recordActivity('Model load time measured', formatElapsed(Date.now() - nextStatus.startedAt), 'success');
          }
        }
        else if (observedState === 'loading') recordActivity('Model process is loading', 'Waiting for the local model health endpoint.');
        else if (lastObservedServiceState.current !== null) recordActivity('Local model stopped');
        lastObservedServiceState.current = observedState;
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Jinky status is unavailable.';
      setStatus(null);
      setStatusError(message);
      lastObservedServiceState.current = null;
      if (lastStatusError.current !== message) recordActivity('Service status unavailable', message, 'error');
      lastStatusError.current = message;
    }
  }, [recordActivity]);

  const cancelVoiceOutput = useCallback(() => {
    thoughtFilterRef.current.reset();
    sentenceBufferRef.current = '';
    speechQueueRef.current?.cancelAll();
    setVoiceSpeaking(false);
  }, []);

  const refreshVoiceStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/voice/status', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await readJsonResponse(response);
      setVoiceStatus(data as unknown as JinkyVoiceStatus);
    } catch {
      // Voice sidecar is optional; keep text chat working silently when unavailable.
    }
  }, []);

  const browseWorkspace = useCallback(async (relativePath: string, logActivity = true) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const response = await fetch('/api/jinky/workspace/files?path=' + encodeURIComponent(relativePath), { cache: 'no-store' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not list the workspace folder.');
      const path = typeof data.path === 'string' ? data.path : '';
      const entries = Array.isArray(data.entries) ? data.entries as WorkspaceEntry[] : [];
      setWorkspaceFolder(path);
      setWorkspaceEntries(entries);
      if (logActivity) {
        recordActivity('Workspace folder listed', (path || '(root)') + ' · ' + entries.length.toLocaleString() + ' entries');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not list the workspace folder.';
      setWorkspaceError(message);
      setWorkspaceEntries([]);
      if (logActivity) recordActivity('Workspace folder list failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  }, [recordActivity]);

  const readWorkspaceFile = useCallback(async (relativePath: string, overrideRange?: { startLine?: number; endLine?: number } | null) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const requestBody: { path: string; startLine?: number; endLine?: number } = { path: relativePath };
      if (overrideRange === undefined && showLineRangeOptions) {
        const startRaw = rangeStartLine.trim();
        const endRaw = rangeEndLine.trim();
        if (startRaw) {
          const parsedStart = Number(startRaw);
          if (!Number.isInteger(parsedStart) || parsedStart < 1) throw new Error('Start line must be a whole number starting at 1.');
          requestBody.startLine = parsedStart;
        }
        if (endRaw) {
          const parsedEnd = Number(endRaw);
          if (!Number.isInteger(parsedEnd) || parsedEnd < 1) throw new Error('End line must be a whole number starting at 1.');
          requestBody.endLine = parsedEnd;
        }
      } else if (overrideRange && (overrideRange.startLine !== undefined || overrideRange.endLine !== undefined)) {
        if (overrideRange.startLine !== undefined) requestBody.startLine = overrideRange.startLine;
        if (overrideRange.endLine !== undefined) requestBody.endLine = overrideRange.endLine;
      }

      const response = await fetch('/api/jinky/workspace/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not read the workspace file.');
      const rawLineRange = data.lineRange && typeof data.lineRange === 'object'
        ? data.lineRange as { startLine?: unknown; endLine?: unknown }
        : null;
      const lineRange = rawLineRange && typeof rawLineRange.startLine === 'number' && typeof rawLineRange.endLine === 'number'
        ? { startLine: rawLineRange.startLine, endLine: rawLineRange.endLine }
        : null;
      const file: WorkspaceFile = {
        path: String(data.relativePath ?? relativePath),
        content: String(data.content ?? ''),
        sourceBytes: Number(data.sourceBytes ?? 0),
        truncated: data.truncated === true,
        sliced: data.sliced === true,
        totalLines: typeof data.totalLines === 'number' ? data.totalLines : undefined,
        lineRange,
        sha256: String(data.sha256 ?? ''),
      };
      setWorkspaceFilePath(file.path);
      const existingFiles = workspaceFiles.filter((item) => item.path !== file.path);
      if (existingFiles.length >= 5) throw new Error('You can select up to five files. Remove one before adding another.');
      if (file.content.length + existingFiles.reduce((total, item) => total + item.content.length, 0) > 12000) {
        throw new Error('Selected file context is limited to 12,000 characters total. Remove a file or use a narrower line range.');
      }
      setWorkspaceFiles([...existingFiles, file]);
      setAttachWorkspaceFiles(true);
      const rangeNote = file.sliced && file.lineRange ? `lines ${file.lineRange.startLine}-${file.lineRange.endLine}` : 'full file';
      const readDetail = `${file.sourceBytes.toLocaleString()} bytes · ${rangeNote}${file.truncated ? ' · truncated to 12,000 chars' : ''}`;
      recordActivity(
        'Project file read',
        `${file.path} · ${readDetail}`,
        'success',
        {
          groupKey: 'file-read',
          groupTitle: (count) => (count === 1 ? `Read 1 file (${file.path})` : `Read ${count} files`),
          item: { label: file.path, detail: readDetail, tone: 'success' },
        },
      );
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not read the workspace file.';
      setWorkspaceError(message);
      recordActivity('Project file read failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  }, [rangeEndLine, rangeStartLine, recordActivity, showLineRangeOptions, workspaceFiles]);

  useEffect(() => {
    voiceModeRef.current = voiceMode;
    try {
      localStorage.setItem(VOICE_MODE_STORAGE_KEY, voiceMode ? 'true' : 'false');
    } catch {
      // ignore storage failures for voice mode preference
    }
  }, [voiceMode]);

  useEffect(() => {
    voiceSettingsRef.current = voiceSettings;
    speechQueueRef.current?.setVolume(voiceSettings.volume);
    try {
      localStorage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(voiceSettings));
    } catch {
      // ignore storage failures for voice preferences
    }
  }, [voiceSettings]);

  const getActiveVoiceOverrides = useCallback((): VoiceSynthesisOverrides => {
    const cur = voiceSettingsRef.current;
    return {
      voice: cur.voice,
      lang: cur.lang === 'auto' ? inferKokoroLangFromVoice(cur.voice) : cur.lang,
      speed: cur.speed,
    };
  }, []);

  const availableVoiceOptions = useMemo(() => {
    const discovered = voiceStatus?.availableVoices && voiceStatus.availableVoices.length > 0
      ? voiceStatus.availableVoices
      : [...KOKORO_V1_FALLBACK_VOICES];
    const combined = Array.from(new Set([voiceSettings.voice, ...discovered].filter(Boolean)));
    const rankPrefix = (id: string) => {
      const p = id.slice(0, 2).toLowerCase();
      if (id === 'bf_emma') return 0;
      if (p === 'bf') return 1;
      if (p === 'bm') return 2;
      if (p === 'af') return 3;
      if (p === 'am') return 4;
      return 5;
    };
    return combined.sort((a, b) => rankPrefix(a) - rankPrefix(b) || a.localeCompare(b));
  }, [voiceStatus?.availableVoices, voiceSettings.voice]);

  const effectiveVoiceLang = voiceSettings.lang === 'auto'
    ? inferKokoroLangFromVoice(voiceSettings.voice)
    : voiceSettings.lang;

  useEffect(() => {
    generatingRef.current = generating;
  }, [generating]);

  useEffect(() => {
    voiceSpeakingRef.current = voiceSpeaking;
  }, [voiceSpeaking]);

  useEffect(() => {
    statusReadyRef.current = Boolean(status?.ready);
  }, [status?.ready]);

  useEffect(() => {
    pendingPatchRef.current = pendingPatch;
  }, [pendingPatch]);

  useEffect(() => {
    const queue = new JinkySpeechQueue({
      volume: voiceSettingsRef.current.volume,
      onSpeakingChange: (speaking) => {
        setVoiceSpeaking(speaking);
        if (!speaking) {
          setVoiceCardFeedback((curr) => (curr?.tone === 'info' && curr.text.startsWith('Synthesizing') ? null : curr));
        }
      },
      onError: (msg) => {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
        recordActivity('Voice playback unavailable', msg, 'error');
      },
    });
    speechQueueRef.current = queue;
    return () => {
      queue.cancelAll();
      speechQueueRef.current = null;
      micControllerRef.current?.stop();
      micControllerRef.current = null;
    };
  }, [recordActivity]);

  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (generatingRef.current || voiceSpeakingRef.current) {
        cancelVoiceOutput();
        abortRef.current?.abort();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [cancelVoiceOutput]);

  useEffect(() => {
    void refreshStatus();
    void refreshVoiceStatus();
    const timer = window.setInterval(() => {
      void refreshStatus();
      void refreshVoiceStatus();
    }, 3000);
    return () => {
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      abortRef.current?.abort();
      validationControllerRef.current?.abort();
    };
  }, [refreshStatus, refreshVoiceStatus]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/scrape-commands', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { commands?: ScrapeCommandMeta[] } | null) => {
        if (!cancelled && data && Array.isArray(data.commands)) {
          setScrapeCommands(data.commands);
        }
      })
      .catch(() => {
        // ignore optional scrape-commands metadata load failure
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status?.workspacePath && !initialBrowseDoneRef.current) {
      initialBrowseDoneRef.current = true;
      void browseWorkspace('', false);
    }
  }, [status?.workspacePath, browseWorkspace]);

  useEffect(() => {
    if (!status || launchSyncedOnceRef.current) return;
    launchSyncedOnceRef.current = true;
    const ctx = status.configuredContextSize;
    if (ctx === 2048 || ctx === 4096 || ctx === 8192) {
      setLaunchCtxSize(ctx);
    }
    if (Number.isFinite(status.configuredGpuLayers)) {
      setLaunchGpuLayers(Math.max(0, Math.min(40, Math.round(status.configuredGpuLayers))));
    }
    if (Number.isFinite(status.configuredCpuThreads)) {
      setLaunchCpuThreads(Math.max(2, Math.min(12, Math.round(status.configuredCpuThreads))));
    }
    if (typeof status.flashAttnEnabled === 'boolean') {
      setLaunchFlashAttn(status.flashAttnEnabled);
    }
    if (typeof status.mmprojPath === 'string') {
      setLaunchMmprojPath(status.mmprojPath);
    }
  }, [status]);

  useEffect(() => {
    if (!patchRequestArmed) return;
    const stillValid =
      intentSetting === 'build' &&
      profileSetting === 'implementer' &&
      attachWorkspaceFiles &&
      workspaceFiles.length > 0 &&
      workspaceFiles.every((file) => !file.truncated && !file.sliced);
    if (!stillValid) setPatchRequestArmed(false);
  }, [patchRequestArmed, intentSetting, profileSetting, attachWorkspaceFiles, workspaceFiles]);

  useEffect(() => {
    messagesRef.current = messages;
    if (messageSaveTimerRef.current !== null) window.clearTimeout(messageSaveTimerRef.current);
    messageSaveTimerRef.current = window.setTimeout(() => {
      messageSaveTimerRef.current = null;
      try {
        localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messages));
      } catch {
        setNotice('Conversation could not be saved in this browser storage.');
      }
    }, 250);
  }, [messages]);

  useEffect(() => {
    for (let i = messagesRef.current.length - 1; i >= 0; i -= 1) {
      const msg = messagesRef.current[i];
      if (msg.role === 'assistant' && msg.state !== 'streaming' && extractPreviewArtifact(msg.content)) {
        setPreviewMessageId(msg.id);
        break;
      }
    }
  }, []);

  useEffect(() => () => {
    if (messageSaveTimerRef.current !== null) window.clearTimeout(messageSaveTimerRef.current);
    try {
      localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messagesRef.current));
    } catch {
      // Keep the latest conversation in memory when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(promptHistory));
    } catch {
      setNotice('Prompt history could not be saved in this browser storage.');
    }
  }, [promptHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(PREVIEW_LAYOUT_STORAGE_KEY, JSON.stringify(previewLayout));
    } catch {
      // Ignore storage failures for preview layout preferences.
    }
  }, [previewLayout]);

  useEffect(() => {
    if (!resizingWidth) return;
    const onPointerMove = (event: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((rect.right - event.clientX) / rect.width) * 100;
      const nextPct = Math.max(28, Math.min(68, Math.round(rawPct)));
      setPreviewLayout((current) => current.widthPct === nextPct ? current : { ...current, widthPct: nextPct });
    };
    const onPointerUp = () => setResizingWidth(false);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [resizingWidth]);

  useEffect(() => {
    const element = chatScrollRef.current;
    if (element && followLatestRef.current) {
      element.scrollTop = element.scrollHeight;
      setShowJumpToLatest(false);
    }
  }, [messages]);

  useEffect(() => {
    if (activityCollapsed) return;
    const element = activityScrollRef.current;
    if (element && followActivityRef.current) {
      element.scrollTop = element.scrollHeight;
      setShowFollowActivity(false);
    }
  }, [activity, activityCollapsed, buildChecklist]);

  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => setLiveTimerTick(performance.now()), 100);
    return () => window.clearInterval(timer);
  }, [generating]);

  const selectModel = async (modelPath: string) => {
    setBusyAction('model');
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/jinky/model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelPath }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not switch Jinky model.');
      const nextStatus = data.status as JinkyServiceStatus | undefined;
      if (nextStatus) {
        setStatus(nextStatus);
        if (nextStatus.configuredContextSize === 2048 || nextStatus.configuredContextSize === 4096 || nextStatus.configuredContextSize === 8192) {
          setLaunchCtxSize(nextStatus.configuredContextSize);
        }
        if (Number.isFinite(nextStatus.configuredGpuLayers)) {
          setLaunchGpuLayers(Math.max(0, Math.min(40, Math.round(nextStatus.configuredGpuLayers))));
        }
        if (Number.isFinite(nextStatus.configuredCpuThreads)) {
          setLaunchCpuThreads(Math.max(2, Math.min(12, Math.round(nextStatus.configuredCpuThreads))));
        }
        if (typeof nextStatus.flashAttnEnabled === 'boolean') {
          setLaunchFlashAttn(nextStatus.flashAttnEnabled);
        }
        setLaunchMmprojPath(typeof nextStatus.mmprojPath === 'string' ? nextStatus.mmprojPath : '');
      }
      const message = typeof data.message === 'string' ? data.message : 'Selected GGUF model updated.';
      setNotice(message);
      recordActivity('Model selected', nextStatus?.modelName ?? modelPath, 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not switch Jinky model.';
      setError(message);
      recordActivity('Model switch failed', message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const controlService = async (action: 'start' | 'stop') => {
    setBusyAction(action);
    setError(null);
    setNotice(null);
    recordActivity(action === 'start' ? 'Start requested' : 'Stop requested');
    try {
      const response = await fetch('/api/jinky/' + action, {
        method: 'POST',
        ...(action === 'start'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...(status?.modelPath ? { modelPath: status.modelPath } : {}),
                ctxSize: launchCtxSize,
                gpuLayers: launchGpuLayers,
                cpuThreads: launchCpuThreads,
                flashAttn: launchFlashAttn,
                mmprojPath: launchMmprojPath || null,
              }),
            }
          : {}),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not ' + action + ' Jinky.');
      const message = typeof data.message === 'string' ? data.message : 'Jinky ' + action + ' request sent.';
      setNotice(message);
      recordActivity(action === 'start' ? 'Local model start accepted' : 'Local model stop accepted', message, 'success');
      await refreshStatus();
      if (action === 'start') {
        voiceSidecarStoppedManuallyRef.current = false;
        void refreshVoiceStatus();
        window.setTimeout(() => { void refreshVoiceStatus(); }, 1500);
        window.setTimeout(() => { void refreshVoiceStatus(); }, 3500);
      } else {
        void refreshVoiceStatus();
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not ' + action + ' Jinky.';
      setError(message);
      recordActivity('Service control failed', message, 'error');
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const controlVoiceSidecar = useCallback(async (action: 'start' | 'stop', opts?: { silent?: boolean }) => {
    if (action === 'stop') voiceSidecarStoppedManuallyRef.current = true;
    else voiceSidecarStoppedManuallyRef.current = false;
    setVoiceBusy(true);
    try {
      const response = await fetch('/api/jinky/voice/' + action, { method: 'POST' });
      const data = await readJsonResponse(response);
      if (data.status && typeof data.status === 'object') {
        setVoiceStatus(data.status as JinkyVoiceStatus);
      }
      if (!response.ok) {
        const msg = typeof data.error === 'string' ? data.error : `Voice sidecar ${action} failed.`;
        if (!opts?.silent) {
          setNotice(msg);
          setVoiceCardFeedback({ tone: 'error', text: msg });
        }
        recordActivity(`Voice sidecar ${action} failed`, msg, 'error');
        return;
      }
      const msg = typeof data.message === 'string' ? data.message : `Voice sidecar ${action} completed.`;
      if (!opts?.silent) {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'success', text: msg });
      }
      recordActivity(action === 'start' ? 'Voice sidecar started (CPU)' : 'Voice sidecar stopped', msg, 'success');
      await refreshVoiceStatus();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : `Voice sidecar ${action} failed.`;
      if (!opts?.silent) {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
      }
      recordActivity(`Voice sidecar ${action} failed`, msg, 'error');
    } finally {
      setVoiceBusy(false);
    }
  }, [recordActivity, refreshVoiceStatus]);

  const installVoicePackages = useCallback(async () => {
    setVoiceInstalling(true);
    const startMsg = 'Downloading & installing kokoro-onnx, faster-whisper, and numpy via pip on CPU…';
    setNotice(startMsg);
    setVoiceCardFeedback({ tone: 'info', text: startMsg });
    recordActivity('Installing CPU voice packages', 'pip install --upgrade kokoro-onnx faster-whisper numpy');
    try {
      const response = await fetch('/api/jinky/voice/install', { method: 'POST' });
      const data = await readJsonResponse(response);
      if (data.status && typeof data.status === 'object') {
        setVoiceStatus(data.status as JinkyVoiceStatus);
      }
      if (!response.ok) {
        const msg = typeof data.error === 'string' ? data.error : 'Voice package installation failed.';
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
        recordActivity('Voice package install failed', msg, 'error');
        return;
      }
      const msg = typeof data.message === 'string' ? data.message : 'Installed CPU voice packages and restarted voice sidecar.';
      setNotice(msg);
      setVoiceCardFeedback({ tone: 'success', text: msg });
      recordActivity('Voice packages ready (CPU)', msg, 'success');
      await refreshVoiceStatus();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Voice package installation failed.';
      setNotice(msg);
      setVoiceCardFeedback({ tone: 'error', text: msg });
      recordActivity('Voice package install failed', msg, 'error');
    } finally {
      setVoiceInstalling(false);
    }
  }, [recordActivity, refreshVoiceStatus]);

  useEffect(() => {
    if (
      voiceMode &&
      (status?.ready || status?.processRunning) &&
      voiceStatus &&
      !voiceStatus.sidecarOnline &&
      !voiceStatus.processRunning &&
      voiceStatus.scriptExists &&
      voiceStatus.modelExists &&
      voiceStatus.voicesExists &&
      !voiceAutoStartAttemptedRef.current &&
      !voiceSidecarStoppedManuallyRef.current &&
      !voiceBusy &&
      !voiceInstalling
    ) {
      voiceAutoStartAttemptedRef.current = true;
      void controlVoiceSidecar('start', { silent: true });
    }
  }, [voiceMode, status?.ready, status?.processRunning, voiceStatus, voiceBusy, voiceInstalling, controlVoiceSidecar]);

  const toggleVoiceMode = () => {
    if (voiceMode) {
      cancelVoiceOutput();
      setVoiceMode(false);
      recordActivity('Voice mode turned off');
      return;
    }
    setVoiceMode(true);
    recordActivity('Voice mode turned on', voiceStatus?.sidecarOnline ? `CPU · ${voiceStatus.voice} (${voiceStatus.lang})` : 'Sidecar offline — starts automatically with Start Jinky');
    if (
      (status?.ready || status?.processRunning) &&
      voiceStatus &&
      !voiceStatus.sidecarOnline &&
      voiceStatus.scriptExists &&
      voiceStatus.modelExists &&
      voiceStatus.voicesExists &&
      !voiceBusy
    ) {
      void controlVoiceSidecar('start');
    }
  };

  const stopGeneration = () => {
    cancelVoiceOutput();
    abortRef.current?.abort();
  };

  const clearConversation = () => {
    cancelVoiceOutput();
    if (generating) abortRef.current?.abort();
    lastAssistantTurnIdRef.current = null;
    setMessages([]);
    setMetrics(null);
    setBuildChecklist(null);
    setPatchRequestArmed(false);
    setPreviewMessageId(null);
    setNotice(null);
    setError(null);
    try {
      localStorage.removeItem(MESSAGE_STORAGE_KEY);
    } catch {
      // The in-memory conversation is still cleared if browser storage is unavailable.
    }
    recordActivity('Conversation cleared');
  };

  clearConversationRef.current = clearConversation;

  useEffect(() => {
    if (!useMic) {
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setMicState('off');
      return;
    }
    let cancelled = false;
    void startMicSilenceMonitor({
      shouldPauseCapture: () => generatingRef.current || voiceSpeakingRef.current,
      onSpeechStateChange: (state) => {
        if (!cancelled) setMicState(state);
      },
      onTranscript: (text) => {
        if (cancelled) return;
        const cmd = normalizeVoiceCommand(text);
        if (cmd === 'stop_voice') {
          cancelVoiceOutput();
          abortRef.current?.abort();
          setVoiceMode(false);
          setUseMic(false);
          setNotice('Voice and microphone stopped via voice command.');
          recordActivity('Voice command: stop voice', text);
          return;
        }
        if (cmd === 'clear_memory') {
          clearConversationRef.current?.();
          recordActivity('Voice command: clear memory', text);
          return;
        }
        if (!generatingRef.current && statusReadyRef.current && !pendingPatchRef.current) {
          recordActivity('Mic transcript captured', text, 'success');
          void runInferenceTurnRef.current?.({ promptText: text, clearInput: false });
        } else {
          setPrompt((prev) => (prev ? `${prev} ${text}` : text));
          setNotice('Captured speech into prompt box.');
        }
      },
      onError: (msg) => {
        if (cancelled) return;
        setNotice(msg);
        recordActivity('Microphone input error', msg, 'error');
        if (/denied|not allowed|not supported|requested device not found/i.test(msg)) {
          setUseMic(false);
        }
      },
    }).then((controller) => {
      if (cancelled) {
        controller.stop();
      } else {
        micControllerRef.current = controller;
      }
    }).catch((cause) => {
      if (cancelled) return;
      const msg = cause instanceof Error ? cause.message : 'Could not start microphone capture.';
      setNotice(msg);
      recordActivity('Microphone start failed', msg, 'error');
      setUseMic(false);
      setMicState('off');
    });

    return () => {
      cancelled = true;
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setMicState('off');
    };
  }, [cancelVoiceOutput, recordActivity, useMic]);

  const removeMessage = (id: string) => {
    setMessages((current) => current.filter((message) => message.id !== id));
    setPreviewMessageId((current) => (current === id ? null : current));
    recordActivity('Conversation message removed');
  };

  const openPreviewForMessage = (id: string, kindLabel?: string, characterCount?: number) => {
    setPreviewMessageId(id);
    if (kindLabel && typeof characterCount === 'number') {
      recordActivity('Live app preview opened', kindLabel + ' · ' + characterCount.toLocaleString() + ' characters');
    }
    window.requestAnimationFrame(() => {
      previewWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const copyToClipboard = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      setNotice('Clipboard access was denied by the browser.');
    }
  };

  const refreshSelectedFiles = async () => {
    if (workspaceFiles.length === 0 || workspaceBusy || generating || pendingPatch !== null) return;
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const refreshed: WorkspaceFile[] = [];
      for (const existing of workspaceFiles) {
        const response = await fetch('/api/jinky/workspace/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: existing.path,
            ...(existing.sliced && existing.lineRange ? existing.lineRange : {}),
          }),
        });
        const data = await readJsonResponse(response);
        if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not refresh ' + existing.path + '.');
        const rawLineRange = data.lineRange && typeof data.lineRange === 'object'
          ? data.lineRange as { startLine?: unknown; endLine?: unknown }
          : null;
        const lineRange = rawLineRange && typeof rawLineRange.startLine === 'number' && typeof rawLineRange.endLine === 'number'
          ? { startLine: rawLineRange.startLine, endLine: rawLineRange.endLine }
          : null;
        refreshed.push({
          path: String(data.relativePath ?? existing.path),
          content: String(data.content ?? ''),
          sourceBytes: Number(data.sourceBytes ?? 0),
          truncated: data.truncated === true,
          sliced: data.sliced === true,
          totalLines: typeof data.totalLines === 'number' ? data.totalLines : undefined,
          lineRange,
          sha256: String(data.sha256 ?? ''),
        });
      }
      if (refreshed.reduce((total, item) => total + item.content.length, 0) > 12000) {
        throw new Error('Refreshed selected files exceed the 12,000 character total limit. Remove a file and try again.');
      }
      setWorkspaceFiles(refreshed);
      recordActivity('Selected files refreshed', refreshed.map((file) => file.path).join(', '), 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not refresh selected files.';
      setWorkspaceError(message);
      recordActivity('Selected files refresh failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const runValidation = async (script: 'lint' | 'build') => {
    if (validationScript !== null) return;
    const command = 'npm run ' + script;
    const detail = script === 'build'
      ? 'This runs the existing Vite production build and writes generated files to dist/.'
      : 'This runs the existing TypeScript check with no output files.';
    if (!window.confirm('Run ' + command + '?\n\n' + detail + '\n\nOnly this allowlisted command will run.')) return;
    const controller = new AbortController();
    validationControllerRef.current = controller;
    setValidationScript(script);
    setValidationResult(null);
    setValidationError(null);
    recordActivity('Validation started', command);
    try {
      const response = await fetch('/api/jinky/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script }),
        signal: controller.signal,
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The validation command could not be run.');
      const result: ValidationResult = {
        ok: data.ok === true,
        script,
        command: typeof data.command === 'string' ? data.command : command,
        exitCode: typeof data.exitCode === 'number' ? data.exitCode : null,
        signal: typeof data.signal === 'string' ? data.signal : null,
        durationMs: Number(data.durationMs ?? 0),
        output: typeof data.output === 'string' ? data.output : '',
        outputTruncated: data.outputTruncated === true,
        timedOut: data.timedOut === true,
      };
      setValidationResult(result);
      const summary = result.timedOut ? 'Timed out after 10 minutes.' : 'Exit code ' + String(result.exitCode) + ' · ' + formatElapsed(result.durationMs);
      const outputTailLines = result.output.trim().split(/\r?\n/).slice(-4).filter(Boolean);
      recordActivity(
        result.ok ? `Validated npm run ${script}` : `Validation failed (npm run ${script})`,
        command + ' · ' + summary,
        result.ok ? 'success' : 'error',
        {
          items: [
            { label: `${command} · ${summary}`, tone: result.ok ? 'success' : 'error' },
            ...outputTailLines.map((line) => ({ label: line.slice(0, 140), tone: (result.ok ? 'normal' : 'error') as ActivityGroupItem['tone'] })),
          ],
        },
      );
      updateBuildChecklistStep('validate', result.ok ? 'done' : 'error', summary);
      const targetMsgId = lastAssistantTurnIdRef.current;
      if (targetMsgId) {
        setMessages((current) => current.map((msg) => {
          if (msg.id !== targetMsgId || !msg.actionSummary) return msg;
          const prevRuns = msg.actionSummary.validationRuns ?? [];
          return {
            ...msg,
            actionSummary: {
              ...msg.actionSummary,
              validationRuns: [...prevRuns, { script, ok: result.ok, durationMs: result.durationMs, exitCode: result.exitCode }],
            },
          };
        }));
      }
    } catch (cause) {
      if (controller.signal.aborted) {
        recordActivity('Validation cancelled', command);
      } else {
        const message = cause instanceof Error ? cause.message : 'The validation command failed.';
        setValidationError(message);
        recordActivity('Validation could not run', message, 'error');
      }
    } finally {
      if (validationControllerRef.current === controller) validationControllerRef.current = null;
      setValidationScript(null);
    }
  };

  const cancelValidation = () => {
    if (!validationControllerRef.current) return;
    recordActivity('Validation cancellation requested');
    validationControllerRef.current.abort();
  };

  const preparePatchRequest = () => {
    if (awaitingBuildClarification || !hasBuildPlan || !attachWorkspaceFiles || workspaceFiles.length === 0 || workspaceFiles.some((file) => file.truncated || file.sliced)) return;
    setIntentSetting('build');
    setProfileSetting('implementer');
    setPatchRequestArmed(true);
    if (status?.selectedModelIsQwen3 && enableThinking) {
      setEnableThinking(false);
      recordActivity('Qwen3 thinking turned off', 'Disabled <think> tokens for clean unified diff output.');
    }
    setPrompt('Create one standard unified Git diff that implements the accepted plan in the selected files. Change only existing selected files, preserve unrelated content, verify @@ hunk line counts carefully, and output only the diff without Markdown fences or commentary. Do not claim that the patch has been applied.');
    setError(null);
    recordActivity('Patch request prepared', 'A build plan exists and the user selected complete source files.');
  };

  const handleActivityScroll = () => {
    const element = activityScrollRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 36;
    followActivityRef.current = atBottom;
    setShowFollowActivity(!atBottom);
  };

  const jumpToLatestActivity = () => {
    followActivityRef.current = true;
    const element = activityScrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    setShowFollowActivity(false);
  };

  const handleChatScroll = () => {
    const element = chatScrollRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
    followLatestRef.current = atBottom;
    setShowJumpToLatest(!atBottom);
  };

  const jumpToLatest = () => {
    followLatestRef.current = true;
    const element = chatScrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    setShowJumpToLatest(false);
  };

  const applySlashTemplate = (templateText: string) => {
    setPrompt(templateText);
    setAutocompleteDismissed(true);
    setAutocompleteIndex(0);
    setShowCommandsCard(false);
    window.requestAnimationFrame(() => promptInputRef.current?.focus());
  };

  const runInferenceTurn = async (options: {
    promptText: string;
    clearInput: boolean;
    intentOverride?: JinkyIntent;
    profileOverride?: Exclude<JinkyProfile, 'auto'>;
    patchRequestedOverride?: boolean;
    excludeHistory?: boolean;
    forceThinkingOff?: boolean;
    responseLengthOverride?: JinkyResponseLength;
  }) => {
    const promptText = options.promptText.trim();
    if (!promptText) return;
    const voiceCommand = normalizeVoiceCommand(promptText);
    if (voiceCommand === 'stop_voice') {
      cancelVoiceOutput();
      abortRef.current?.abort();
      setVoiceMode(false);
      setUseMic(false);
      if (options.clearInput) setPrompt('');
      setNotice('Voice mode stopped.');
      recordActivity('Voice command: stop voice', promptText);
      return;
    }
    if (voiceCommand === 'clear_memory') {
      clearConversation();
      if (options.clearInput) setPrompt('');
      recordActivity('Voice command: clear memory', promptText);
      return;
    }
    const firstToken = promptText.split(/\s+/)[0]?.toLowerCase() ?? '';
    const isDirectHelp =
      firstToken === '/help-scrape' ||
      firstToken === '/?' ||
      ((firstToken === '/lhm' || firstToken === '/fps' || firstToken === '/forge') &&
        !/(?:^|\s)--ask(?:\s|$)/i.test(promptText));
    if ((!status?.ready && !isDirectHelp) || generating) return;
    cancelVoiceOutput();

    const detectedRoute = resolveIntent(intentSetting, promptText);
    const route = options.intentOverride
      ? { intent: options.intentOverride, reason: 'Requested for patch diff correction.' }
      : intentSetting === 'auto' && includeHistory && !options.excludeHistory && awaitingBuildClarification
        ? { intent: 'build' as const, reason: 'Continuing the pending build clarification.' }
        : detectedRoute;
    const attachedFiles = attachWorkspaceFiles ? workspaceFiles : [];
    const profile = options.profileOverride ?? resolveProfile(profileSetting, route.intent, promptText, attachedFiles.length > 0);
    const patchRequested = options.patchRequestedOverride ?? (
      patchRequestArmed &&
      route.intent === 'build' &&
      profile === 'implementer' &&
      attachedFiles.length > 0 &&
      attachedFiles.every((file) => !file.truncated && !file.sliced)
    );
    const webSearchEnabled = !options.patchRequestedOverride && Boolean(status?.tavilyConfigured) && (useWebSearch || route.intent === 'research');
    const attachedContentLength = attachedFiles.reduce((total, file) => total + file.content.length, 0);
    if (promptText.length + attachedContentLength > 20000) {
      setError('The prompt and selected file context exceed the 20,000 character request limit. Clear the file attachment or shorten the prompt.');
      return;
    }

    const userMessage: ChatMessage = { id: makeMessageId(), role: 'user', content: promptText };
    const assistantMessage: ChatMessage = { id: makeMessageId(), role: 'assistant', content: '', state: 'streaming' };
    const shouldIncludeHistory = includeHistory && !options.excludeHistory;
    const priorCap = historyLimit === 'all' ? 23 : Number(historyLimit);
    const priorMessages = shouldIncludeHistory
      ? messages
        .filter((message) => message.content.trim())
        .map((message) => ({
          role: message.role,
          content: stripVerboseHistoryForPayload(message.content),
        }))
        .filter((message) => message.content.length > 0)
        .slice(-priorCap)
      : [];
    const conversation = [...priorMessages, { role: 'user' as const, content: promptText }].slice(-24);
    let totalCharacters = conversation.reduce((total, message) => total + message.content.length, 0);
    const characterLimit = 20000 - attachedContentLength;
    while (conversation.length > 1 && totalCharacters > characterLimit) {
      const removed = conversation.shift();
      totalCharacters -= removed?.content.length ?? 0;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const requestStartedAt = performance.now();
    let firstTokenAt: number | null = null;
    let thinkStartedAt: number | null = null;
    let thinkEndedAt: number | null = null;
    let inInlineThink = false;
    let result = '';
    let reasoning = '';
    let recordedWebSearch: TurnActionSummary['webSearch'] | undefined;
    let recordedSlashCommand: TurnActionSummary['slashCommand'] | undefined;
    let recordedPatchCheck: TurnActionSummary['patchCheck'] | undefined;
    const filesReadSummary = attachedFiles.map((file) => ({
      path: file.path,
      detail: file.sliced && file.lineRange
        ? `lines ${file.lineRange.startLine}-${file.lineRange.endLine}${file.totalLines ? `/${file.totalLines}` : ''}`
        : `${file.sourceBytes.toLocaleString()} bytes`,
    }));
    const usageTotals: { promptTokens: number | null; completionTokens: number | null; totalTokens: number | null } = {
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
    };
    lastAssistantTurnIdRef.current = assistantMessage.id;
    setMessages((current) => [
      ...current.map((message) => !patchRequested && message.buildPlan ? { ...message, buildPlan: false } : message),
      userMessage,
      assistantMessage,
    ].slice(-MAX_SAVED_MESSAGES));
    if (options.clearInput) {
      setPrompt('');
      setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
    }
    setAutocompleteDismissed(false);
    setShowCommandsCard(false);
    setPatchRequestArmed(false);
    setPendingPatch(null);
    setMetrics(null);
    setError(null);
    setNotice(null);
    setGenerating(true);
    if (autoCollapseActivity) setActivityCollapsed(false);
    setLiveTimerTick(requestStartedAt);
    setActiveTurnLive({
      messageId: assistantMessage.id,
      startedAt: requestStartedAt,
      thinkStartedAt: null,
      thinkEndedAt: null,
      stepLabel: webSearchEnabled ? 'Searching web…' : isDirectHelp ? 'Running command…' : 'Connecting to local model…',
      intent: route.intent,
      profile,
      filesRead: filesReadSummary,
    });
    if (route.intent === 'build' || patchRequested) {
      setBuildChecklistCollapsed(false);
      setBuildChecklist([
        { id: 'route', label: 'Route & specialist role', status: 'done', detail: `${route.intent} · ${profile}` },
        {
          id: 'context',
          label: 'Attach source files',
          status: attachedFiles.length > 0 ? 'done' : 'skipped',
          detail: attachedFiles.length > 0 ? `${attachedFiles.length} file${attachedFiles.length === 1 ? '' : 's'}` : 'No files attached',
        },
        { id: 'generate', label: patchRequested ? 'Generate unified diff' : 'Generate plan / reply', status: 'active' },
        { id: 'diff', label: 'Check diff (git apply --check)', status: patchRequested ? 'pending' : 'skipped' },
        { id: 'apply', label: 'Apply approved patch', status: patchRequested ? 'pending' : 'skipped' },
        { id: 'validate', label: 'Validate lint / build', status: 'pending' },
      ]);
    } else {
      setBuildChecklist(null);
    }

    if (!isDirectHelp) {
      recordActivity('Turn started', `${route.intent} · ${profile}`);
    }
    if (!isDirectHelp && attachedFiles.length > 0) {
      recordActivity(
        `Attached ${attachedFiles.length} file${attachedFiles.length === 1 ? '' : 's'}`,
        filesReadSummary.map((f) => f.path).join(', '),
        'normal',
        {
          items: filesReadSummary.map((f) => ({ label: f.path, detail: f.detail })),
        },
      );
    }
    if (!isDirectHelp && webSearchEnabled) recordActivity('Tavily web search requested', 'Searching via server-side TAVILY_API_KEY.');
    if (!isDirectHelp && patchRequested) recordActivity('Patch mode enabled', 'Requesting a unified diff for complete selected files.');

    const voiceActiveForTurn = voiceModeRef.current && !patchRequested;

    try {
      const response = await fetch('/api/jinky/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversation,
          intent: route.intent,
          profile,
          patchRequested,
          responseLength: options.responseLengthOverride ?? responseLength,
          webSearch: webSearchEnabled,
          voiceMode: voiceActiveForTurn,
          enableThinking: Boolean(status?.selectedModelIsQwen3 && enableThinking && !options.forceThinkingOff),
          attachedFiles: attachedFiles.map((file) => ({
            path: file.path,
            sha256: file.sha256,
            ...(file.sliced && file.lineRange ? file.lineRange : {}),
          })),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data.error === 'string' ? data.error : 'Inference request failed with HTTP ' + response.status + '.');
      }
      if (!response.body) throw new Error('Jinky returned no response stream.');
      if (!isDirectHelp) {
        setActiveTurnLive((prev) => prev ? { ...prev, stepLabel: 'Waiting for first token…' } : prev);
      }

      const decoder = new TextDecoder();
      const reader = response.body.getReader();
      let buffer = '';
      const processEventLine = (line: string) => {
        if (!line.startsWith('data:')) return;
        const payloadText = line.slice(5).trim();
        if (!payloadText || payloadText === '[DONE]') return;
        const payload = JSON.parse(payloadText) as {
          error?: string;
          panelforge_scrape?: { command?: string; direct?: boolean; cached?: boolean; sourceUrl?: string; chars?: number; error?: string };
          panelforge_search?: { query?: string; results?: Array<{ title?: unknown; url?: unknown }> };
          choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          timings?: { prompt_n?: number; predicted_n?: number };
        };
        if (payload.error) throw new Error(payload.error);
        if (payload.panelforge_scrape) {
          const scrapeMeta = payload.panelforge_scrape;
          const cmdLabel = scrapeMeta.command || 'slash command';
          if (scrapeMeta.error) {
            recordedSlashCommand = { command: cmdLabel, detail: scrapeMeta.error };
            recordActivity(`Ran ${cmdLabel} (failed)`, scrapeMeta.error, 'error');
          } else if (scrapeMeta.direct) {
            recordedSlashCommand = { command: cmdLabel, detail: '0 LLM tokens used' };
            recordActivity(`Ran ${cmdLabel}`, '0 LLM tokens used', 'success');
          } else {
            const detail = `${scrapeMeta.cached ? '5m cache hit' : 'live fetch'}${typeof scrapeMeta.chars === 'number' ? ' · ' + scrapeMeta.chars.toLocaleString() + ' chars' : ''}`;
            recordedSlashCommand = { command: cmdLabel, detail };
            recordActivity(
              `Ran ${cmdLabel}`,
              detail,
              'success',
              scrapeMeta.sourceUrl ? { items: [{ label: scrapeMeta.sourceUrl, detail }] } : undefined,
            );
          }
          setActiveTurnLive((prev) => prev ? { ...prev, slashCommand: recordedSlashCommand, stepLabel: `Processed ${cmdLabel}…` } : prev);
          if (!scrapeMeta.direct && typeof scrapeMeta.sourceUrl === 'string' && isSafeHttpUrl(scrapeMeta.sourceUrl)) {
            setMessages((current) => current.map((message) =>
              message.id === assistantMessage.id
                ? { ...message, sources: [{ title: cmdLabel + ' source', url: scrapeMeta.sourceUrl! }] }
                : message,
            ));
          }
        }
        if (payload.panelforge_search && Array.isArray(payload.panelforge_search.results)) {
          const validSources: WebSource[] = payload.panelforge_search.results
            .filter((item): item is { title: string; url: string } =>
              Boolean(item) && typeof item.url === 'string' && isSafeHttpUrl(item.url),
            )
            .map((item) => ({
              title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : item.url,
              url: item.url,
            }));
          recordedWebSearch = {
            query: typeof payload.panelforge_search.query === 'string' ? payload.panelforge_search.query : undefined,
            count: validSources.length,
            sources: validSources,
          };
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, sources: validSources } : message,
          ));
          setActiveTurnLive((prev) => prev ? {
            ...prev,
            webSearch: { query: recordedWebSearch?.query, count: validSources.length },
            stepLabel: 'Reading search results…',
          } : prev);
          recordActivity(
            `Searched web (${validSources.length} source${validSources.length === 1 ? '' : 's'})`,
            recordedWebSearch.query ?? 'Tavily search completed',
            validSources.length > 0 ? 'success' : 'normal',
            validSources.length > 0 ? { items: validSources.map((src) => ({ label: src.title, detail: src.url })) } : undefined,
          );
        }
        const deltaReasoning = payload.choices?.[0]?.delta?.reasoning_content;
        if (typeof deltaReasoning === 'string' && deltaReasoning.length > 0) {
          const now = performance.now();
          if (firstTokenAt === null) firstTokenAt = now;
          if (thinkStartedAt === null) {
            thinkStartedAt = now;
            setActiveTurnLive((prev) => prev ? { ...prev, thinkStartedAt: now, stepLabel: 'Thinking…' } : prev);
          }
          reasoning += deltaReasoning;
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, reasoning } : message,
          ));
        }
        const content = payload.choices?.[0]?.delta?.content;
        if (typeof content === 'string' && content.length > 0) {
          const now = performance.now();
          if (firstTokenAt === null) firstTokenAt = now;
          result += content;
          if (voiceActiveForTurn && speechQueueRef.current) {
            const speakableChunk = thoughtFilterRef.current.feed(content);
            if (speakableChunk) {
              sentenceBufferRef.current += speakableChunk;
              const { sentences, remainder } = splitCompletedSentences(sentenceBufferRef.current);
              sentenceBufferRef.current = remainder;
              for (const sentence of sentences) {
                speechQueueRef.current.enqueue(sentence, getActiveVoiceOverrides());
              }
            }
          }
          if (/<think>|<\|channel>thought\b/i.test(result) && !/<\/think>|<channel\|>/i.test(result.slice(result.search(/<think>|<\|channel>thought\b/i)))) {
            if (!inInlineThink) {
              inInlineThink = true;
              if (thinkStartedAt === null) thinkStartedAt = now;
              setActiveTurnLive((prev) => prev ? { ...prev, thinkStartedAt: thinkStartedAt ?? now, stepLabel: 'Thinking…' } : prev);
            }
          } else {
            if (inInlineThink || (thinkStartedAt !== null && thinkEndedAt === null)) {
              inInlineThink = false;
              thinkEndedAt = now;
              setActiveTurnLive((prev) => prev ? { ...prev, thinkEndedAt: now, stepLabel: patchRequested ? 'Drafting unified diff…' : 'Streaming response…' } : prev);
            } else {
              setActiveTurnLive((prev) => prev && prev.stepLabel !== 'Streaming response…' && prev.stepLabel !== 'Drafting unified diff…'
                ? { ...prev, stepLabel: patchRequested ? 'Drafting unified diff…' : 'Streaming response…' }
                : prev);
            }
          }
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, content: result } : message,
          ));
        }
        if (typeof payload.usage?.prompt_tokens === 'number') usageTotals.promptTokens = payload.usage.prompt_tokens;
        else if (usageTotals.promptTokens === null && typeof payload.timings?.prompt_n === 'number') usageTotals.promptTokens = payload.timings.prompt_n;
        if (typeof payload.usage?.completion_tokens === 'number') usageTotals.completionTokens = payload.usage.completion_tokens;
        else if (usageTotals.completionTokens === null && typeof payload.timings?.predicted_n === 'number') usageTotals.completionTokens = payload.timings.predicted_n;
        if (typeof payload.usage?.total_tokens === 'number') usageTotals.totalTokens = payload.usage.total_tokens;
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) processEventLine(line);
        if (done) break;
      }
      if (buffer) processEventLine(buffer);

      if (voiceActiveForTurn && speechQueueRef.current && !controller.signal.aborted) {
        const trailingChunk = thoughtFilterRef.current.flush();
        const finalSpeakText = (sentenceBufferRef.current + trailingChunk).trim();
        sentenceBufferRef.current = '';
        if (finalSpeakText) {
          speechQueueRef.current.enqueue(finalSpeakText, getActiveVoiceOverrides());
        }
      }

      const completedAt = performance.now();
      const totalTimeMs = completedAt - requestStartedAt;
      const measuredThoughtMs = thinkStartedAt !== null ? Math.max(0, (thinkEndedAt ?? completedAt) - thinkStartedAt) : undefined;
      const decodeTimeSeconds = firstTokenAt === null ? 0 : (completedAt - firstTokenAt) / 1000;
      const tokensPerSecond = usageTotals.completionTokens !== null && decodeTimeSeconds > 0
        ? usageTotals.completionTokens / decodeTimeSeconds
        : null;
      const totalUsedTokens = usageTotals.totalTokens ?? (
        usageTotals.promptTokens !== null
          ? usageTotals.promptTokens + (usageTotals.completionTokens ?? 0)
          : null
      );
      setMetrics({
        promptTokens: usageTotals.promptTokens,
        completionTokens: usageTotals.completionTokens,
        totalTokens: totalUsedTokens,
        contextSize: status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? null,
        tokensPerSecond,
        timeToFirstTokenMs: firstTokenAt === null ? null : firstTokenAt - requestStartedAt,
        totalTimeMs,
      });
      const splitFinal = splitThinkTags(result, reasoning);
      const cleanResult = splitFinal.content;
      const cleanReasoning = splitFinal.reasoning;
      const generatedArtifact = extractPreviewArtifact(cleanResult);
      const isWorkspaceBuildPlan = route.intent === 'build' && !patchRequested && Boolean(cleanResult.trim()) && !cleanResult.trim().endsWith('?') && (!generatedArtifact || attachedFiles.length > 0);
      const proposedPatch = extractUnifiedDiffProposal(cleanResult);

      if (patchRequested && route.intent === 'build' && profile === 'implementer' && attachedFiles.length > 0 && attachedFiles.every((file) => !file.truncated && !file.sliced) && proposedPatch) {
        updateBuildChecklistStep('generate', 'done', 'Unified diff generated');
        updateBuildChecklistStep('diff', 'active', 'Running git apply --check…');
        setActiveTurnLive((prev) => prev ? { ...prev, stepLabel: 'Checking unified diff…' } : prev);
        const draft: PendingPatch = { files: attachedFiles.map((file) => ({ path: file.path, baseHash: file.sha256 })), patch: proposedPatch, state: 'checking' };
        setPendingPatch(draft);
        try {
          const previewResponse = await fetch('/api/jinky/workspace/preview-patch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: draft.files, patch: proposedPatch }),
          });
          const previewData = await readJsonResponse(previewResponse);
          if (!previewResponse.ok) throw new Error(typeof previewData.error === 'string' ? previewData.error : 'Patch review failed.');
          const changedFiles = Array.isArray(previewData.files) ? previewData.files as Array<{ path: string; baseHash: string }> : [];
          if (changedFiles.length === 0 || changedFiles.some((file) => typeof file.path !== 'string' || typeof file.baseHash !== 'string')) throw new Error('Patch review returned no valid changed-file list.');
          setPendingPatch({ ...draft, files: changedFiles, state: 'ready' });
          recordedPatchCheck = { ok: true, files: changedFiles.map((f) => f.path) };
          updateBuildChecklistStep('diff', 'done', `${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'} clean`);
          recordActivity('Checked diff cleanly', changedFiles.map((file) => file.path).join(', '), 'success', {
            items: changedFiles.map((file) => ({ label: file.path, detail: 'git apply --check passed', tone: 'success' })),
          });
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : 'Patch review failed.';
          setPendingPatch({ ...draft, state: 'error', error: message });
          recordedPatchCheck = { ok: false, files: draft.files.map((f) => f.path), error: message };
          updateBuildChecklistStep('diff', 'error', message);
          recordActivity('Checked diff failed', message, 'error');
        }
      } else if (route.intent === 'build' || patchRequested) {
        updateBuildChecklistStep('generate', 'done', patchRequested ? 'No diff output' : 'Response ready');
        if (patchRequested && !proposedPatch) {
          updateBuildChecklistStep('diff', 'skipped', 'No unified diff in reply');
          updateBuildChecklistStep('apply', 'skipped');
        }
      }

      const finalElapsedMs = performance.now() - requestStartedAt;
      const actionSummary: TurnActionSummary = {
        workedMs: finalElapsedMs,
        ...(measuredThoughtMs !== undefined && cleanReasoning ? { thoughtMs: measuredThoughtMs } : {}),
        intent: route.intent,
        profile,
        modelName: status?.loadedModelName ?? status?.modelName,
        ...(filesReadSummary.length > 0 ? { filesRead: filesReadSummary } : {}),
        ...(recordedWebSearch ? { webSearch: recordedWebSearch } : {}),
        ...(recordedSlashCommand ? { slashCommand: recordedSlashCommand } : {}),
        ...(recordedPatchCheck ? { patchCheck: recordedPatchCheck } : {}),
      };

      setMessages((current) => current.map((message) =>
        message.id === assistantMessage.id
          ? {
            ...message,
            content: cleanResult,
            ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
            state: undefined,
            buildPlan: isWorkspaceBuildPlan,
            awaitingBuildClarification: route.intent === 'build' && !patchRequested && cleanResult.trim().endsWith('?'),
            actionSummary,
          }
          : message,
      ));
      recordActivity(
        `Worked for ${(finalElapsedMs / 1000).toFixed(1)}s`,
        usageTotals.completionTokens === null
          ? 'Runtime token usage was not reported.'
          : usageTotals.completionTokens.toLocaleString() + ' output tokens reported.',
        'success',
      );
      if (generatedArtifact && autoPreview) {
        setPreviewMessageId(assistantMessage.id);
        recordActivity('Live app preview opened', generatedArtifact.kindLabel + ' · ' + generatedArtifact.characterCount.toLocaleString() + ' characters', 'success');
        if (previewLayout.dockMode === 'bottom') {
          window.requestAnimationFrame(() => previewWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        }
      }
      if (route.intent === 'build' && !patchRequested && cleanResult.trim() && (cleanResult.trim().endsWith('?') || !generatedArtifact || attachedFiles.length > 0)) {
        const asksClarification = cleanResult.trim().endsWith('?');
        recordActivity(asksClarification ? 'Build clarification requested' : 'Build planning response received', asksClarification ? 'Answer the clarification before requesting a patch.' : 'Review this response before requesting a patch.');
      }
      if (!cleanResult && !cleanReasoning) setNotice('The local server completed without visible text output.');
      else if (!cleanResult && cleanReasoning) setNotice('The model emitted only thinking output before finishing.');
      if (patchRequested && !proposedPatch) {
        setNotice('Jinky returned no unified diff. No project files were changed.');
        recordActivity('No patch draft returned', 'The response contained no unified diff; nothing was sent for patch review.');
      }
      if (autoCollapseActivity) setActivityCollapsed(true);
    } catch (cause) {
      cancelVoiceOutput();
      const failedAt = performance.now();
      const partialWorkedMs = failedAt - requestStartedAt;
      const partialThoughtMs = thinkStartedAt !== null ? Math.max(0, (thinkEndedAt ?? failedAt) - thinkStartedAt) : undefined;
      if (controller.signal.aborted) {
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? {
              ...message,
              state: result ? 'stopped' : 'interrupted',
              actionSummary: {
                workedMs: partialWorkedMs,
                ...(partialThoughtMs !== undefined ? { thoughtMs: partialThoughtMs } : {}),
                intent: route.intent,
                profile,
                ...(filesReadSummary.length > 0 ? { filesRead: filesReadSummary } : {}),
              },
            }
            : message,
        ));
        setNotice('Generation stopped.');
        updateBuildChecklistStep('generate', 'error', 'Stopped by user');
        recordActivity(`Stopped after ${(partialWorkedMs / 1000).toFixed(1)}s`, result ? 'Partial response retained.' : 'No response text arrived before stopping.');
      } else {
        const message = cause instanceof Error ? cause.message : 'Jinky generation failed.';
        setError(message);
        setMessages((current) => current.map((item) =>
          item.id === assistantMessage.id
            ? {
              ...item,
              state: 'failed',
              actionSummary: {
                workedMs: partialWorkedMs,
                ...(partialThoughtMs !== undefined ? { thoughtMs: partialThoughtMs } : {}),
                intent: route.intent,
                profile,
              },
            }
            : item,
        ));
        updateBuildChecklistStep('generate', 'error', message);
        recordActivity('Generation failed', message, 'error');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      setActiveTurnLive(null);
      void refreshStatus();
    }
  };

  runInferenceTurnRef.current = runInferenceTurn;

  const sendPrompt = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pendingPatch) {
      setError('Review or discard the current patch before starting another request.');
      return;
    }
    await runInferenceTurn({ promptText: prompt, clearInput: true });
  };

  const retryDiffFormatting = async () => {
    if (!pendingPatch || pendingPatch.state !== 'error' || generating || !status?.ready) return;
    if (!attachWorkspaceFiles || workspaceFiles.length === 0 || workspaceFiles.some((file) => file.truncated || file.sliced)) {
      setError('Attach complete, non-sliced source files before retrying diff formatting.');
      return;
    }
    const retryPrompt = [
      'Your previous unified Git diff failed `git apply --check`:',
      pendingPatch.error || 'Unified diff failed validation.',
      '',
      'Fix the formatting cleanly against the attached selected files and output ONLY one valid standard unified Git diff (starting directly with `diff --git a/... b/...`, `--- a/...`, `+++ b/...`, exact `@@ -start,count +start,count @@` line numbers/counts matching the attached files, no Markdown fences, no commentary).',
      '',
      'Previous failed diff:',
      pendingPatch.patch.slice(0, 6000),
    ].join('\n');
    recordActivity('Retrying unified diff formatting', 'Sent git apply error in a fresh single turn.');
    await runInferenceTurn({
      promptText: retryPrompt,
      clearInput: false,
      intentOverride: 'build',
      profileOverride: 'implementer',
      patchRequestedOverride: true,
      excludeHistory: true,
      forceThinkingOff: true,
      responseLengthOverride: 'auto',
    });
  };

  const applyReviewedPatch = async () => {
    if (!pendingPatch || pendingPatch.state !== 'ready') return;
    const changedPaths = pendingPatch.files.map((file) => file.path);
    const confirmed = window.confirm('Apply this reviewed patch to these files?\n\n' + changedPaths.join('\n') + '\n\nThis will modify the listed project files.');
    if (!confirmed) return;
    setPendingPatch({ ...pendingPatch, state: 'applying' });
    updateBuildChecklistStep('apply', 'active', `Applying to ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}…`);
    recordActivity('User approved patch', changedPaths.join(', '));
    try {
      const response = await fetch('/api/jinky/workspace/apply-patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: pendingPatch.files, patch: pendingPatch.patch, approved: true }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The reviewed patch could not be applied.');
      const updatedFiles = Array.isArray(data.files) ? data.files as WorkspaceFile[] : [];
      if (updatedFiles.length !== pendingPatch.files.length || updatedFiles.some((file) => typeof file.path !== 'string' || typeof file.content !== 'string' || typeof file.sourceBytes !== 'number' || typeof file.truncated !== 'boolean' || typeof file.sha256 !== 'string')) throw new Error('The server applied the patch but returned an incomplete updated-file list.');
      setWorkspaceFiles((current) => current.map((file) => updatedFiles.find((updated) => updated.path === file.path) ?? file));
      setPendingPatch(null);
      setNotice(typeof data.message === 'string' ? data.message : 'The reviewed patch was applied.');
      updateBuildChecklistStep('apply', 'done', `Edited ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}`);
      const targetMsgId = lastAssistantTurnIdRef.current;
      if (targetMsgId) {
        setMessages((current) => current.map((msg) => {
          if (msg.id !== targetMsgId || !msg.actionSummary) return msg;
          return {
            ...msg,
            actionSummary: {
              ...msg.actionSummary,
              filesEdited: changedPaths,
            },
          };
        }));
      }
      recordActivity(`Edited ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}`, changedPaths.join(', '), 'success', {
        items: changedPaths.map((p) => ({ label: p, detail: 'Patch applied cleanly', tone: 'success' })),
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The reviewed patch could not be applied.';
      setPendingPatch({ ...pendingPatch, state: 'error', error: message });
      setError(message);
      updateBuildChecklistStep('apply', 'error', message);
      recordActivity('Patch application failed', message, 'error');
    }
  };

  const statusLabel = !status
    ? statusError?.includes('Restart Jinkymark Studio') ? 'Restart Jinkymark Studio' : 'Checking service…'
    : !status.runtimeExists || !status.modelExists
      ? 'Required local files missing'
      : status.ready
        ? 'Ready'
        : status.lastError
          ? 'Startup error'
          : status.processRunning
            ? 'Loading model' + (status.startedAt !== null ? ' · ' + formatElapsed(Date.now() - status.startedAt) : '')
            : 'Stopped';
  const statusColor = status?.ready ? 'text-emerald-300' : status?.processRunning ? 'text-amber-300' : 'text-slate-400';

  const previewArtifactsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof extractPreviewArtifact>>();
    for (const message of messages) {
      if (message.role === 'assistant' && message.state !== 'streaming') {
        const artifact = extractPreviewArtifact(message.content);
        if (artifact) map.set(message.id, artifact);
      }
    }
    return map;
  }, [messages]);

  const latestPreviewableMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (previewArtifactsById.has(messages[i].id)) return messages[i].id;
    }
    return null;
  }, [messages, previewArtifactsById]);

  const activePreviewMessage = previewMessageId
    ? messages.find((message) => message.id === previewMessageId) ?? null
    : null;
  const activePreviewArtifact = activePreviewMessage ? (previewArtifactsById.get(activePreviewMessage.id) ?? null) : null;
  const previewOpen = Boolean(activePreviewMessage && activePreviewArtifact);
  const sideDocked = previewOpen && previewLayout.dockMode === 'right';

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#0A0C10] p-6">
      <div className={(sideDocked ? 'max-w-[1680px]' : 'max-w-6xl') + ' mx-auto space-y-5'}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300"><Bot className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100">Jinky · Local Assistant</h1>
              <p className="text-xs text-slate-400">Private local inference through the existing llama.cpp runtime.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceMode}
              aria-pressed={voiceMode}
              className={'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs whitespace-nowrap transition-colors ' + (voiceMode ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
            >
              {voiceMode ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{voiceSpeaking ? 'Speaking…' : voiceMode ? 'Voice Mode On' : 'Voice Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => setUseMic((current) => !current)}
              aria-pressed={useMic}
              title="Future-proof Whisper STT microphone input (CPU int8 base model)"
              className={'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs whitespace-nowrap transition-colors ' + (useMic ? 'border-amber-500/50 bg-amber-500/15 text-amber-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
            >
              {useMic ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>
                {micState === 'recording'
                  ? 'Mic: Recording'
                  : micState === 'transcribing'
                    ? 'Mic: Transcribing'
                    : micState === 'listening'
                      ? 'Mic: Listening'
                      : 'Mic Input'}
              </span>
            </button>
            {voiceSpeaking && (
              <button
                type="button"
                onClick={cancelVoiceOutput}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-200 hover:bg-red-500/20 whitespace-nowrap"
              >
                <Square className="h-3 w-3" /> Stop audio
              </button>
            )}
            <button onClick={clearConversation} disabled={messages.length === 0 && !generating && !voiceSpeaking} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 disabled:opacity-40 whitespace-nowrap">
              <Trash2 className="h-3.5 w-3.5" /> Clear conversation
            </button>
          </div>
        </header>

        <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">Service status</div>
              <div className={'mt-1 text-sm font-semibold ' + statusColor} role="status">{statusLabel}</div>
              {status?.ready && !status.managedByPanelForge && <div className="mt-1 text-[11px] text-slate-500">Connected to an existing local llama.cpp service.</div>}
              {status?.ready && status.loadedModelName && <div className="mt-1 text-[11px] text-slate-500">Server-reported model: {status.loadedModelName}</div>}
              {status?.lastError && <div className="mt-1 max-w-2xl text-[11px] text-red-300">{status.lastError}</div>}
              {status?.diagnostics && !status?.ready && <div className="mt-1 max-w-2xl text-[10px] text-slate-500 break-words">{status.diagnostics}</div>}
              {statusError && <div role="alert" className="mt-1 max-w-2xl text-[11px] text-amber-300">{statusError}</div>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => void refreshStatus()} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
              {!status?.processRunning ? (
                <button onClick={() => void controlService('start')} disabled={busyAction !== null || !status?.runtimeExists || !status?.modelExists || status?.ready} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                  <Play className="h-3.5 w-3.5" /> {busyAction === 'start' ? 'Starting…' : 'Start Jinky'}
                </button>
              ) : (
                <button onClick={() => void controlService('stop')} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                  <CircleStop className="h-3.5 w-3.5" /> {busyAction === 'stop' ? 'Stopping…' : 'Stop Jinky'}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-slate-500">
                  <span>Model file</span>
                  <InfoTooltip
                    label="Local GGUF Model Selector"
                    description="Discovers all .gguf models in your models folder. Stop Jinky before switching models so llama-server.exe loads cleanly into VRAM."
                  />
                </span>
                {status?.availableModels && status.availableModels.length > 0 && (
                  <span className="text-[10px] text-slate-400">{status.availableModels.length} GGUF found</span>
                )}
              </div>
              {status?.availableModels && status.availableModels.length > 0 && (
                <select
                  aria-label="Select local GGUF model"
                  value={status.modelPath}
                  onChange={(event) => void selectModel(event.target.value)}
                  disabled={busyAction !== null || status.processRunning || status.ready}
                  className="mt-1.5 w-full rounded-md border border-slate-700 bg-[#11151C] px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-60"
                >
                  {status.availableModels.map((model) => {
                    const sizeText = formatGigabytes(model.sizeBytes);
                    return (
                      <option key={model.path} value={model.path}>
                        {model.fileName}{sizeText ? ` (${sizeText})` : ''}
                      </option>
                    );
                  })}
                </select>
              )}
              <div className="mt-1.5 break-all text-xs text-slate-200">{status?.modelPath ?? 'Checking…'}</div>
              <ModelLicenseNotice models={[
                ...(status?.modelPath ? [{ name: status.modelPath, role: 'Selected local GGUF model' }] : []),
                ...(launchMmprojPath ? [{ name: launchMmprojPath, role: 'Selected vision projector (mmproj)' }] : []),
              ]} compact />
              {status && !status.modelExists && <div className="mt-1 text-[10px] text-red-300">Model file not found. No model was copied or downloaded.</div>}
              {status?.modelExists && (
                <div className="mt-1 text-[10px] text-emerald-400">
                  {status.processRunning || status.ready
                    ? 'Active in llama.cpp. Stop Jinky to switch to another GGUF model.'
                    : `Present locally (${formatGigabytes(status.modelSizeBytes) ?? 'size unknown'}); loaded only after Start Jinky.`}
                </div>
              )}
              {status?.modelsDir && (
                <div className="mt-1 break-all text-[10px] text-slate-500">
                  Models folder: {status.modelsDir} (click Refresh after adding a .gguf file)
                </div>
              )}
            </div>
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">llama.cpp server</div>
              <div className="mt-1 break-all text-xs text-slate-200">{status?.runtimePath ?? 'Checking…'}</div>
              <div className="mt-1 text-[10px] text-slate-500">Local API: {status?.apiUrl ?? 'checking'}</div>
              {status?.runtimeExists && <div className="mt-1 text-[10px] text-emerald-400">Runtime executable is present; startup errors report unavailable dependencies.</div>}
            </div>
          </div>

          <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-slate-400">
                <Radio
                  className={
                    'mt-0.5 h-4 w-4 shrink-0 ' +
                    (voiceStatus?.sidecarOnline
                      ? voiceStatus.ttsReady
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                      : 'text-slate-500')
                  }
                />
                <div>
                  <div className="text-slate-200 font-medium">
                    Local Voice Sidecar (CPU · 0 GB VRAM):{' '}
                    <span
                      className={
                        voiceStatus?.sidecarOnline
                          ? voiceStatus.ttsReady
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                          : 'text-slate-400'
                      }
                    >
                      {voiceStatus?.sidecarOnline
                        ? voiceStatus.ttsReady
                          ? `Ready (${voiceSettings.voice}, ${effectiveVoiceLang}, ${voiceSettings.speed.toFixed(2)}x)`
                          : !voiceStatus.modelExists || !voiceStatus.voicesExists
                            ? 'Setup required — models/voice files missing'
                            : 'Setup required — install Python voice packages'
                        : voiceStatus
                          ? 'Offline (starts automatically with Start Jinky)'
                          : 'Checking…'}
                    </span>
                  </div>
                  <div className={'mt-0.5 text-[10px] ' + (voiceStatus?.lastError ? 'text-amber-300' : 'text-slate-500')}>
                    {voiceStatus
                      ? `Kokoro ONNX: ${voiceStatus.modelExists && voiceStatus.voicesExists ? 'models/voice detected' : 'models/voice files missing'} · Whisper STT: ${voiceStatus.whisperModel} (${voiceStatus.whisperComputeType} CPU)${voiceStatus.pythonBin ? ` · Python: ${voiceStatus.pythonBin}` : ''}`
                      : 'Checking models/voice/kokoro-v1.0.onnx and voices-v1.0.bin…'}
                    {voiceStatus?.lastError ? ` · ${voiceStatus.lastError}` : ''}
                  </div>
                  {voiceCardFeedback && (
                    <div
                      role="status"
                      className={
                        'mt-1 text-[10px] ' +
                        (voiceCardFeedback.tone === 'error'
                          ? 'text-red-300'
                          : voiceCardFeedback.tone === 'success'
                            ? 'text-emerald-300'
                            : 'text-amber-200')
                      }
                    >
                      {voiceCardFeedback.text}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {voiceStatus && !voiceStatus.ttsReady && voiceStatus.modelExists && voiceStatus.voicesExists && (
                  <button
                    type="button"
                    onClick={() => void installVoicePackages()}
                    disabled={voiceInstalling || voiceBusy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
                  >
                    {voiceInstalling ? 'Installing Packages…' : 'Install Voice Packages'}
                  </button>
                )}
                {voiceStatus?.sidecarOnline && voiceStatus.ttsReady && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceCardFeedback({ tone: 'info', text: `Synthesizing test sample (${voiceSettings.voice}, ${voiceSettings.speed.toFixed(2)}x)…` });
                      speechQueueRef.current?.cancelAll();
                      speechQueueRef.current?.enqueue('Hello, Jinky local voice is ready on CPU.', getActiveVoiceOverrides());
                    }}
                    disabled={voiceBusy || voiceInstalling}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3" /> {voiceSpeaking ? 'Speaking…' : 'Test Voice'}
                  </button>
                )}
                {voiceSpeaking && (
                  <button
                    type="button"
                    onClick={cancelVoiceOutput}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20 whitespace-nowrap"
                  >
                    <Square className="h-3 w-3" /> Stop
                  </button>
                )}
                {!voiceStatus?.sidecarOnline ? (
                  <button
                    type="button"
                    onClick={() => void controlVoiceSidecar('start')}
                    disabled={voiceBusy || voiceInstalling || !voiceStatus?.scriptExists}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" /> {voiceBusy ? 'Starting…' : 'Start Voice Sidecar'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void controlVoiceSidecar('stop')}
                    disabled={voiceBusy || voiceInstalling}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CircleStop className="h-3 w-3" /> {voiceBusy ? 'Stopping…' : 'Stop Voice Sidecar'}
                  </button>
                )}
              </div>
            </div>

            <ModelLicenseNotice models={[
              { name: 'models/voice/kokoro-v1.0.onnx', role: 'Kokoro TTS model weights' },
              { name: 'models/voice/voices-v1.0.bin', role: 'Kokoro voice pack' },
              { name: voiceStatus?.whisperModel || 'Faster-Whisper STT model (exact revision not reported)', role: 'Whisper speech recognition model' },
              { name: voiceSettings.voice, role: 'Selected Kokoro voice preset' },
            ]} compact />
            <div className="border-t border-slate-800/80 pt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span>Voice ({availableVoiceOptions.length})</span>
                <select
                  aria-label="Kokoro voice preset"
                  value={voiceSettings.voice}
                  onChange={(e) => {
                    const nextVoice = e.target.value;
                    setVoiceSettings((prev) => ({ ...prev, voice: nextVoice }));
                  }}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-xs text-slate-100"
                >
                  {availableVoiceOptions.map((voiceId) => (
                    <option key={voiceId} value={voiceId}>
                      {formatKokoroVoiceLabel(voiceId)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span>Accent / Language</span>
                <select
                  aria-label="Kokoro speech language"
                  value={voiceSettings.lang}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setVoiceSettings((prev) => ({ ...prev, lang: nextLang }));
                  }}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="auto">Auto ({inferKokoroLangFromVoice(voiceSettings.voice)})</option>
                  <option value="en-gb">English (UK · en-gb)</option>
                  <option value="en-us">English (US · en-us)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr-fr">French (fr-fr)</option>
                  <option value="it">Italian (it)</option>
                  <option value="pt-br">Portuguese (pt-br)</option>
                  <option value="ja">Japanese (ja)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="cmn">Mandarin (cmn)</option>
                </select>
              </label>

              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span>Speed</span>
                  <span className="font-mono text-slate-200 tabular-nums">{voiceSettings.speed.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  aria-label="Speech speed"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={voiceSettings.speed}
                  onChange={(e) => {
                    const nextSpeed = Number(e.target.value);
                    if (Number.isFinite(nextSpeed)) {
                      setVoiceSettings((prev) => ({ ...prev, speed: Math.round(nextSpeed * 20) / 20 }));
                    }
                  }}
                  className="h-7 w-full accent-emerald-400 cursor-pointer"
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 text-[10px] text-slate-400 flex flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span>Volume</span>
                    <span className="font-mono text-slate-200 tabular-nums">{Math.round(voiceSettings.volume * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Speech volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={voiceSettings.volume}
                    onChange={(e) => {
                      const nextVolume = Number(e.target.value);
                      if (Number.isFinite(nextVolume)) {
                        setVoiceSettings((prev) => ({ ...prev, volume: Math.round(nextVolume * 20) / 20 }));
                      }
                    }}
                    className="h-7 w-full accent-emerald-400 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setVoiceSettings(DEFAULT_VOICE_UI_SETTINGS)}
                  disabled={
                    voiceSettings.voice === DEFAULT_VOICE_UI_SETTINGS.voice &&
                    voiceSettings.lang === DEFAULT_VOICE_UI_SETTINGS.lang &&
                    voiceSettings.speed === DEFAULT_VOICE_UI_SETTINGS.speed &&
                    voiceSettings.volume === DEFAULT_VOICE_UI_SETTINGS.volume
                  }
                  title="Reset voice, accent, speed (1.05x), and volume (100%) to defaults"
                  className="mb-0.5 rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] text-slate-400">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              Configured start profile: {status?.configuredGpuLayers ?? launchGpuLayers} GPU layers, {status?.configuredContextSize ?? launchCtxSize} context, {status?.configuredCpuThreads ?? launchCpuThreads} CPU threads{status?.flashAttnEnabled ? ', flash-attn=on' : ''}{status?.mmprojPath ? `, mmproj=${status.mmprojPath.split(/[\\/]/).pop()}` : ''}. These are launch settings, not measured performance. Starting loads {formatGigabytes(status?.modelSizeBytes) ? `the ${formatGigabytes(status?.modelSizeBytes)} model` : 'the selected model'} and uses system memory and GPU resources.
              {status?.selectedModelIsQwen3 ? ' Qwen3 model active: thinking is toggled below in the prompt bar.' : ''}
            </span>
          </div>

          <details className="rounded-md border border-slate-800 bg-[#0D1016]">
            <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-slate-200 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <span>Launch Profile &amp; Vision (<code>--mmproj</code>)</span>
                <InfoTooltip
                  label="llama-server.exe Launch Flags"
                  description="Tune context length, GPU offload layers, flash attention, and optional Gemma 4 / LLaVA mmproj vision projector GGUF before clicking Start Jinky (no manual .env edits required)."
                />
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                ctx {launchCtxSize} · ngl {launchGpuLayers} · {launchCpuThreads}T{launchFlashAttn ? ' · FA' : ''}{launchMmprojPath ? ' · mmproj' : ''}
              </span>
            </summary>
            <div className="border-t border-slate-800 p-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>Context Size</span>
                <select
                  value={launchCtxSize}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchCtxSize(Number(e.target.value) as 2048 | 4096 | 8192)}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-100 disabled:opacity-60"
                >
                  <option value={2048}>2048 tokens (VRAM safe)</option>
                  <option value={4096}>4096 tokens (Balanced)</option>
                  <option value={8192}>8192 tokens (Long ctx)</option>
                </select>
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>GPU Offload Layers ({launchGpuLayers})</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={launchGpuLayers}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchGpuLayers(Number(e.target.value))}
                  className="accent-red-500 mt-1"
                />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>CPU Threads ({launchCpuThreads})</span>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={launchCpuThreads}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchCpuThreads(Number(e.target.value))}
                  className="accent-red-500 mt-1"
                />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>Vision Projector (<code>--mmproj</code>)</span>
                <select
                  value={launchMmprojPath}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchMmprojPath(e.target.value)}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-100 disabled:opacity-60"
                >
                  <option value="">None (Text / Code only)</option>
                  {(status?.availableMmprojModels ?? []).map((mm) => (
                    <option key={mm.path} value={mm.path}>
                      {mm.fileName}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <label className="flex items-center gap-2 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={launchFlashAttn}
                    disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                    onChange={(e) => setLaunchFlashAttn(e.target.checked)}
                    className="accent-red-500"
                  />
                  <span>Flash Attention</span>
                </label>
                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onClick={() => {
                    const lower = (status?.modelName || '').toLowerCase();
                    const recLayers = /qwen\s*3\.5/i.test(lower)
                      ? 32
                      : /qwen\s*3[-_.\s]*8b|omni[-_.\s]*coder[-_.\s]*9b|gemma[-_.\s]*4/i.test(lower)
                        ? 36
                        : /gemma[-_.\s]*3[-_.\s]*12b/i.test(lower)
                          ? 26
                          : 28;
                    setLaunchCtxSize(4096);
                    setLaunchGpuLayers(recLayers);
                    setLaunchCpuThreads(6);
                    setLaunchFlashAttn(true);
                    setNotice(`Applied RTX 3070 Ti optimal launch profile (ctx=4096, ngl=${recLayers}, 6T, flash-attn=on).`);
                  }}
                  className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  RTX 3070 Ti Optimal
                </button>
              </div>
            </div>
          </details>
        </section>

        <div ref={splitContainerRef} className={sideDocked ? 'flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-0' : 'space-y-5'}>
          <div className={sideDocked ? 'min-w-0 flex-1 space-y-4 lg:pr-2' : 'space-y-5'}>
            <div className={sideDocked ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]'}>
              <section className="min-w-0 rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Conversation</h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  {includeHistory
                    ? 'Recent messages stay in this browser and are sent as context unless you toggle off history or clear them.'
                    : 'Fresh turn mode: prior messages stay visible here but are NOT sent to the model.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {generating && <span className="text-[10px] text-amber-300">Generating from the local model…</span>}
                {!activePreviewArtifact && latestPreviewableMessageId && (
                  <button
                    type="button"
                    onClick={() => {
                      const artifact = previewArtifactsById.get(latestPreviewableMessageId);
                      openPreviewForMessage(latestPreviewableMessageId, artifact?.kindLabel, artifact?.characterCount);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20"
                  >
                    <AppWindow className="h-3 w-3" /> Open app preview
                  </button>
                )}
                <button type="button" onClick={clearConversation} disabled={messages.length === 0 && !generating} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                  <Trash2 className="h-3 w-3" /> Clear conversation
                </button>
              </div>
            </div>

            <div ref={chatScrollRef} onScroll={handleChatScroll} className="relative h-[380px] overflow-y-auto rounded-md border border-slate-800 bg-[#0D1016] p-3">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">Start Jinky, then send a prompt to begin a conversation.</div>
              ) : (
                <div className="space-y-3">
                  {messages.map((message) => {
                    const parsed = message.role === 'assistant'
                      ? splitThinkTags(message.content, message.reasoning)
                      : { reasoning: '', content: message.content };
                    return (
                    <article key={message.id} className={'rounded-md border p-3 ' + (message.role === 'user' ? 'border-slate-700 bg-[#151A23]' : 'border-red-500/20 bg-red-500/[0.04]')}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className={'text-[10px] font-semibold uppercase tracking-wide ' + (message.role === 'user' ? 'text-slate-400' : 'text-red-300')}>{message.role === 'user' ? 'You' : 'Jinky'}</span>
                        <div className="flex items-center gap-2.5">
                          {message.state && <span className="text-[10px] text-amber-300">{message.state === 'streaming' ? 'Streaming…' : message.state === 'stopped' ? 'Stopped' : message.state === 'failed' ? 'Failed' : 'Interrupted'}</span>}
                          {previewArtifactsById.has(message.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                const artifact = previewArtifactsById.get(message.id);
                                openPreviewForMessage(message.id, artifact?.kindLabel, artifact?.characterCount);
                              }}
                              className={'inline-flex items-center gap-1 text-[10px] ' + (previewMessageId === message.id ? 'text-red-300 font-medium' : 'text-slate-400 hover:text-slate-200')}
                            >
                              <Eye className="h-3 w-3" /> {previewMessageId === message.id ? 'Previewing' : 'Preview app'}
                            </button>
                          )}
                          {parsed.content && message.state !== 'streaming' && (
                            <button type="button" onClick={() => void copyToClipboard('msg-' + message.id, parsed.content)} className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200">
                              {copiedId === 'msg-' + message.id ? <><Check className="h-3 w-3 text-emerald-300" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
                            </button>
                          )}
                          {message.state !== 'streaming' && (
                            <button type="button" onClick={() => removeMessage(message.id)} title="Remove this message from conversation history" className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-red-300">
                              <X className="h-3 w-3" /> Remove
                            </button>
                          )}
                        </div>
                      </div>
                      {message.role === 'assistant' && message.state === 'streaming' && activeTurnLive?.messageId === message.id && (() => {
                        const nowMs = Math.max(activeTurnLive.startedAt, liveTimerTick);
                        const workedSec = ((nowMs - activeTurnLive.startedAt) / 1000).toFixed(1);
                        const thoughtSec = activeTurnLive.thinkStartedAt !== null
                          ? (((activeTurnLive.thinkEndedAt ?? nowMs) - activeTurnLive.thinkStartedAt) / 1000).toFixed(1)
                          : null;
                        const turnStepsCollapsed = Boolean(liveTurnIdsCollapsed[message.id]);
                        return (
                          <div className="mb-2 border-b border-slate-800/80 pb-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
                                <Clock className="h-3 w-3 text-red-300" />
                                <span>Worked for {workedSec}s</span>
                                {thoughtSec !== null && (
                                  <>
                                    <span className="text-slate-600" aria-hidden="true">·</span>
                                    <span className="text-slate-400">Thought for {thoughtSec}s</span>
                                  </>
                                )}
                                <span className="text-slate-600" aria-hidden="true">·</span>
                                <span className="text-amber-300">{activeTurnLive.stepLabel}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setLiveTurnIdsCollapsed((prev) => ({ ...prev, [message.id]: !turnStepsCollapsed }))}
                                aria-expanded={!turnStepsCollapsed}
                                className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
                              >
                                {turnStepsCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                {turnStepsCollapsed ? 'Show turn summary' : 'Collapse live'}
                              </button>
                            </div>
                            {!turnStepsCollapsed && (activeTurnLive.filesRead.length > 0 || activeTurnLive.webSearch || activeTurnLive.slashCommand) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
                                <span>Role: {activeTurnLive.intent} / {activeTurnLive.profile}</span>
                                {activeTurnLive.filesRead.length > 0 && (
                                  <span>Read {activeTurnLive.filesRead.length} file{activeTurnLive.filesRead.length === 1 ? '' : 's'}</span>
                                )}
                                {activeTurnLive.webSearch && (
                                  <span className="text-emerald-300">Searched web ({activeTurnLive.webSearch.count} sources)</span>
                                )}
                                {activeTurnLive.slashCommand && (
                                  <span>Ran {activeTurnLive.slashCommand.command}</span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      {message.role === 'assistant' && message.state !== 'streaming' && message.actionSummary && (() => {
                        const summary = message.actionSummary;
                        const isOpen = Boolean(expandedTurnHistoryIds[message.id]);
                        const workedSec = (summary.workedMs / 1000).toFixed(1);
                        const thoughtSec = typeof summary.thoughtMs === 'number' ? (summary.thoughtMs / 1000).toFixed(1) : null;
                        const toggleOpen = () => setExpandedTurnHistoryIds((prev) => ({ ...prev, [message.id]: !isOpen }));
                        const hasActions = Boolean(
                          (summary.filesRead && summary.filesRead.length > 0) ||
                          summary.webSearch ||
                          summary.slashCommand ||
                          summary.patchCheck ||
                          (summary.filesEdited && summary.filesEdited.length > 0) ||
                          (summary.validationRuns && summary.validationRuns.length > 0),
                        );
                        return (
                          <div className="mb-2 border-b border-slate-800/80 pb-2 text-[10px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={toggleOpen}
                                aria-expanded={isOpen}
                                className="inline-flex flex-wrap items-center gap-1.5 text-left text-slate-300 hover:text-slate-100 tabular-nums"
                              >
                                {isOpen ? <ChevronDown className="h-3 w-3 text-slate-400" /> : <ChevronRight className="h-3 w-3 text-slate-400" />}
                                <span className="font-medium text-slate-200">{hasActions ? 'Action history' : 'Turn summary'}</span>
                                <span className="text-slate-600" aria-hidden="true">·</span>
                                <span className="text-slate-400">Worked for {workedSec}s</span>
                                {thoughtSec !== null && (
                                  <>
                                    <span className="text-slate-600" aria-hidden="true">·</span>
                                    <span className="text-slate-400">Thought for {thoughtSec}s</span>
                                  </>
                                )}
                              </button>
                              <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
                                {summary.filesRead && summary.filesRead.length > 0 && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-slate-400 hover:text-slate-200">
                                    Read {summary.filesRead.length} file{summary.filesRead.length === 1 ? '' : 's'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.webSearch && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-emerald-300 hover:text-emerald-200">
                                    Searched web ({summary.webSearch.count}) <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.slashCommand && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-slate-300 hover:text-white">
                                    Ran {summary.slashCommand.command} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.patchCheck && (
                                  <button type="button" onClick={toggleOpen} className={'inline-flex items-center gap-0.5 ' + (summary.patchCheck.ok ? 'text-emerald-300 hover:text-emerald-200' : 'text-red-300 hover:text-red-200')}>
                                    {summary.patchCheck.ok ? 'Checked diff (clean)' : 'Checked diff (failed)'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.filesEdited && summary.filesEdited.length > 0 && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-emerald-300 hover:text-emerald-200">
                                    Edited {summary.filesEdited.length} file{summary.filesEdited.length === 1 ? '' : 's'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.validationRuns && summary.validationRuns.map((run, idx) => (
                                  <button key={idx} type="button" onClick={toggleOpen} className={'inline-flex items-center gap-0.5 ' + (run.ok ? 'text-emerald-300 hover:text-emerald-200' : 'text-red-300 hover:text-red-200')}>
                                    {run.script === 'build' ? (run.ok ? 'Built' : 'Build failed') : (run.ok ? 'Linted' : 'Lint failed')} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                ))}
                              </div>
                            </div>
                            {isOpen && (
                              <div className="mt-2 space-y-1.5 border-t border-slate-800/60 pt-2 text-[10px] text-slate-400">
                                <div>Mode: {summary.intent} · Role: {summary.profile}{summary.modelName ? ` · Model: ${summary.modelName}` : ''}</div>
                                {summary.filesRead && summary.filesRead.length > 0 && (
                                  <div>
                                    <span className="text-slate-300">Files read:</span>{' '}
                                    {summary.filesRead.map((f) => `${f.path} (${f.detail})`).join(', ')}
                                  </div>
                                )}
                                {summary.webSearch && (
                                  <div>
                                    <span className="text-slate-300">Web search:</span>{' '}
                                    {summary.webSearch.query ? `"${summary.webSearch.query}" · ` : ''}{summary.webSearch.count} source{summary.webSearch.count === 1 ? '' : 's'}
                                  </div>
                                )}
                                {summary.slashCommand && (
                                  <div>
                                    <span className="text-slate-300">Slash command:</span> {summary.slashCommand.command} · {summary.slashCommand.detail}
                                  </div>
                                )}
                                {summary.patchCheck && (
                                  <div className={summary.patchCheck.ok ? 'text-emerald-300' : 'text-red-300'}>
                                    Diff check: {summary.patchCheck.ok ? `passed for ${summary.patchCheck.files.join(', ')}` : `failed — ${summary.patchCheck.error ?? 'git apply --check rejected patch'}`}
                                  </div>
                                )}
                                {summary.filesEdited && summary.filesEdited.length > 0 && (
                                  <div className="text-emerald-300">
                                    Edited files: {summary.filesEdited.join(', ')}
                                  </div>
                                )}
                                {summary.validationRuns && summary.validationRuns.map((run, idx) => (
                                  <div key={idx} className={run.ok ? 'text-emerald-300' : 'text-red-300'}>
                                    Validation (npm run {run.script}): {run.ok ? 'passed' : 'failed'} · exit {String(run.exitCode)} · {(run.durationMs / 1000).toFixed(1)}s
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      {parsed.reasoning && (
                        <details className="mb-2 rounded border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-[11px] text-slate-400">
                          <summary className="cursor-pointer text-[10px] text-slate-400 hover:text-slate-200">
                            Model thinking output ({parsed.reasoning.length.toLocaleString()} chars)
                          </summary>
                          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-slate-400">{parsed.reasoning}</pre>
                        </details>
                      )}
                      {parsed.content && <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-200">{parsed.content}</pre>}
                      {message.sources && message.sources.length > 0 && (
                        <div className="mt-2.5 border-t border-slate-800/80 pt-2">
                          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-emerald-300">
                            <Globe className="h-3 w-3" /> Tavily web search sources
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources.map((source, index) => (
                              <a
                                key={source.url + String(index)}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-full items-center gap-1 rounded border border-slate-700 bg-[#0D1016] px-2 py-0.5 text-[10px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200"
                              >
                                <span className="truncate max-w-[260px]">{source.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                      {!parsed.content && message.role === 'assistant' && message.state === 'streaming' && (
                        <div className="text-xs text-slate-500">{parsed.reasoning ? 'Thinking…' : 'Waiting for response text…'}</div>
                      )}
                    </article>
                    );
                  })}
                </div>
              )}
            </div>
            {showJumpToLatest && <button onClick={jumpToLatest} className="mt-2 text-[11px] text-red-300 hover:text-red-200">Jump to latest response</button>}

            <form onSubmit={sendPrompt} className="relative mt-3 space-y-2">
              {slashSuggestions.length > 0 && (
                <div role="listbox" aria-label="Slash commands" className="rounded-md border border-slate-700 bg-[#0D1016] p-1.5 shadow-lg">
                  <div className="mb-1 flex items-center justify-between px-2 text-[10px] text-slate-500">
                    <span>Slash commands · Tab or Enter to insert · Esc to dismiss</span>
                    <span>{slashSuggestions.length} match{slashSuggestions.length === 1 ? '' : 'es'}</span>
                  </div>
                  <div className="max-h-52 space-y-0.5 overflow-y-auto">
                    {slashSuggestions.map((item, index) => {
                      const active = index === Math.min(autocompleteIndex, slashSuggestions.length - 1);
                      return (
                        <button
                          key={item.command}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => applySlashTemplate(item.command === '/help-scrape' ? '/help-scrape' : `${item.command} `)}
                          className={'flex w-full items-start justify-between gap-3 rounded px-2 py-1.5 text-left text-xs transition-colors ' + (active ? 'bg-slate-800/90 text-slate-100' : 'text-slate-300 hover:bg-slate-800/50')}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-red-300">{item.syntax}</span>
                              <span className="text-[10px] text-slate-500">{item.category}</span>
                            </div>
                            <p className="truncate text-[11px] text-slate-400">{item.description}</p>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-slate-500">Insert</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {showCommandsCard && (
                <section aria-label="Slash-command reference" className="rounded-md border border-slate-700 bg-[#0D1016] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-200">Slash Commands</h3>
                      <p className="text-[10px] text-slate-500">Runs only on exact leading slash commands. Forces thinking off for fast output; type /help-scrape for 0-token cheat sheet.</p>
                    </div>
                    <button type="button" onClick={() => setShowCommandsCard(false)} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0">
                      <X className="h-3 w-3" /> Close
                    </button>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {groupedScrapeCommands.map((group) => (
                      <div key={group.category} className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-300">{group.label}</div>
                        <div className="space-y-1.5">
                          {group.items.map((item) => (
                            <div key={item.command} className="flex items-start justify-between gap-2 border-t border-slate-800/70 pt-1.5 first:border-t-0 first:pt-0">
                              <div className="min-w-0">
                                <div className="font-mono text-[11px] text-red-300">
                                  {item.syntax}
                                  {item.aliases?.length ? <span className="ml-1.5 text-[10px] text-slate-500">({item.aliases.join(', ')})</span> : null}
                                </div>
                                <div className="text-[10px] text-slate-400">{item.description}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => applySlashTemplate(item.example)}
                                className="shrink-0 whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                              >
                                Example
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <textarea
                ref={promptInputRef}
                value={prompt}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setPrompt(nextValue);
                  setAutocompleteDismissed(false);
                  setAutocompleteIndex(0);
                }}
                onKeyDown={(event) => {
                  if (slashSuggestions.length > 0) {
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setAutocompleteIndex((current) => (current + 1) % slashSuggestions.length);
                      return;
                    }
                    if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setAutocompleteIndex((current) => (current - 1 + slashSuggestions.length) % slashSuggestions.length);
                      return;
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setAutocompleteDismissed(true);
                      return;
                    }
                    if (event.key === 'Tab' || (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey)) {
                      const picked = slashSuggestions[Math.min(autocompleteIndex, slashSuggestions.length - 1)];
                      if (picked) {
                        event.preventDefault();
                        applySlashTemplate(picked.command === '/help-scrape' ? '/help-scrape' : `${picked.command} `);
                        return;
                      }
                    }
                  }
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && (status?.ready || isDirectHelpPrompt) && prompt.trim() && !generating && pendingPatch === null) {
                    event.preventDefault();
                    void sendPrompt(event);
                  }
                }}
                maxLength={20000}
                rows={3}
                placeholder="Ask Jinky a question, enter a prompt, or type / for scrape commands… (Ctrl+Enter to send)"
                className="w-full resize-y rounded-md border border-slate-800 bg-[#0D1016] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="jinky-intent" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Task mode</span>
                  <InfoTooltip
                    label="Task Mode Routing"
                    description="Auto route picks the lightest prompt policy automatically. Choose Research for live Tavily search or Build when planning/patching workspace files."
                  />
                </label>
                <select id="jinky-intent" value={intentSetting} onChange={(event) => setIntentSetting(event.target.value as IntentSetting)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Auto route</option>
                  <option value="question">Question</option>
                  <option value="explanation">Explanation</option>
                  <option value="research">Research</option>
                  <option value="plan">Plan only</option>
                  <option value="build">Build / edit plan</option>
                </select>
                <label htmlFor="jinky-profile" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Role</span>
                  <InfoTooltip
                    label="Specialist Role Profile"
                    description="Focuses single-model instructions—e.g. Verifier/reviewer traces code strictly without fake bugs; Implementer targets clean git unified diffs."
                  />
                </label>
                <select id="jinky-profile" value={profileSetting} onChange={(event) => setProfileSetting(event.target.value as JinkyProfile)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Automatic role</option>
                  <option value="analyst">Request analyst</option>
                  <option value="planner">Planner</option>
                  <option value="repository-explorer">Repository explorer</option>
                  <option value="frontend-specialist">Frontend specialist</option>
                  <option value="backend-sensor-specialist">Backend / sensor specialist</option>
                  <option value="implementer">Implementer</option>
                  <option value="verifier-reviewer">Verifier / reviewer</option>
                </select>
                <label htmlFor="jinky-reply-length" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Reply</span>
                  <InfoTooltip
                    label="Reply Length Cap"
                    description="Concise caps output around ~450 tokens to preserve KV cache and respond quickly on local 4K context models."
                  />
                </label>
                <select id="jinky-reply-length" value={responseLength} onChange={(event) => setResponseLength(event.target.value as JinkyResponseLength)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Auto length</option>
                  <option value="concise">Concise (cap 450 tok)</option>
                  <option value="detailed">Detailed</option>
                </select>
                {resolveIntent(intentSetting, prompt).intent === 'research' && (
                  status?.tavilyConfigured
                    ? <span className="text-[10px] text-emerald-300">Tavily web search is configured and will run for this Research request.</span>
                    : <span className="text-[10px] text-amber-300">Tavily web search is not configured (optional TAVILY_API_KEY in .env); Jinky can use only this conversation.</span>
                )}
                {(awaitingBuildClarification || resolveIntent(intentSetting, prompt).intent === 'build') && (
                  <span className="inline-flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{patchRequestArmed ? 'Patch request is ready to send.' : awaitingBuildClarification ? 'Answer Jinky’s clarification before requesting a patch.' : hasBuildPlan ? 'Build plan available. Select complete files, then prepare a patch request.' : 'Jinky will return a plan or clarification first. You can request a patch after reviewing that response.'}</span>
                    {patchRequestArmed && (
                      <button type="button" onClick={() => { setPatchRequestArmed(false); recordActivity('Patch mode cancelled'); }} className="inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800">
                        <X className="h-2.5 w-2.5" /> Cancel patch mode
                      </button>
                    )}
                  </span>
                )}
                {(() => {
                  const activeModelLabel = status?.loadedModelName ?? status?.modelName ?? '';
                  const coderModel = status?.availableModels?.find((model) => /coder/i.test(model.fileName));
                  const codingFlowActive = patchRequestArmed || resolveIntent(intentSetting, prompt).intent === 'build';
                  if (!coderModel || !activeModelLabel || /coder/i.test(activeModelLabel) || !codingFlowActive) return null;
                  return (
                    <span className="text-[10px] text-amber-300/90">
                      Tip: Non-coder model active; for unified diff patches consider switching to {coderModel.fileName}.
                    </span>
                  );
                })()}
              </div>
              {(() => {
                const activeCtx = status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? 4096;
                const charBudget = Math.round(activeCtx * 2.8);
                const cap = historyLimit === 'all' ? 23 : Number(historyLimit);
                const historyChars = includeHistory
                  ? messages
                    .filter((m) => m.content.trim())
                    .slice(-cap)
                    .reduce((total, m) => total + stripVerboseHistoryForPayload(m.content).length, 0)
                  : 0;
                const attachedChars = attachWorkspaceFiles
                  ? workspaceFiles.reduce((total, file) => total + file.content.length, 0)
                  : 0;
                const payloadChars = prompt.trim().length + historyChars + attachedChars;
                if (payloadChars < charBudget) return null;
                return (
                  <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                    Large request payload ({payloadChars.toLocaleString()} chars for {activeCtx.toLocaleString()}-token context). Consider lowering history, unchecking chat history, or slicing file line ranges.
                  </div>
                );
              })()}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[10px] text-slate-500">{prompt.length.toLocaleString()} / 20,000 characters</span>
                  <button
                    type="button"
                    onClick={() => setShowCommandsCard((current) => !current)}
                    aria-expanded={showCommandsCard}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showCommandsCard ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                  >
                    <HelpCircle className="h-3 w-3" /> Commands
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input type="checkbox" checked={includeHistory} onChange={(event) => setIncludeHistory(event.target.checked)} disabled={generating} />
                    Include chat history ({messages.filter((m) => m.content.trim()).length})
                  </label>
                  {includeHistory && (
                    <select
                      aria-label="History turn window"
                      value={historyLimit}
                      onChange={(event) => setHistoryLimit(event.target.value as HistoryLimit)}
                      disabled={generating}
                      className="rounded border border-slate-800 bg-[#0D1016] px-1.5 py-0.5 text-[10px] text-slate-300"
                    >
                      <option value="4">Last 4</option>
                      <option value="6">Last 6</option>
                      <option value="12">Last 12</option>
                      <option value="all">All (24 max)</option>
                    </select>
                  )}
                  {status?.tavilyConfigured && (
                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={useWebSearch || resolveIntent(intentSetting, prompt).intent === 'research'}
                        disabled={generating || resolveIntent(intentSetting, prompt).intent === 'research'}
                        onChange={(event) => setUseWebSearch(event.target.checked)}
                      />
                      <Globe className="h-3 w-3 text-emerald-300" />
                      <span>Web search (Tavily)</span>
                      <InfoTooltip
                        label="Live Tavily Web Search"
                        description="Fetches live web search snippets via server-side TAVILY_API_KEY in .env and cites sources in Jinky's response."
                      />
                    </label>
                  )}
                  {status?.selectedModelIsQwen3 && (
                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={enableThinking}
                        disabled={generating}
                        onChange={(event) => setEnableThinking(event.target.checked)}
                      />
                      <span>Qwen3 thinking (&lt;think&gt;)</span>
                      <InfoTooltip
                        label="Qwen3 Reasoning Toggle"
                        description="Uncheck for fast direct answers and clean unified diffs. Check for multi-step logic or math when speed is secondary."
                      />
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {voiceSpeaking && !generating && (
                    <button type="button" onClick={cancelVoiceOutput} className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-200 whitespace-nowrap shrink-0"><VolumeX className="h-3.5 w-3.5" /> Stop audio</button>
                  )}
                  {generating ? (
                    <button type="button" onClick={stopGeneration} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-200 whitespace-nowrap shrink-0"><Square className="h-3 w-3" /> Stop generation</button>
                  ) : (
                    <button type="submit" disabled={!prompt.trim() || (!status?.ready && !isDirectHelpPrompt) || pendingPatch !== null} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"><Send className="h-3.5 w-3.5" /> Send prompt</button>
                  )}
                </div>
              </div>
            </form>

            {pendingPatch && <section className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.04] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-amber-200">Review proposed patch · {pendingPatch.files.length} file{pendingPatch.files.length === 1 ? '' : 's'}</h3>
                  <p className="mt-1 break-all text-[10px] text-slate-400">{pendingPatch.files.map((file) => file.path).join(', ')}. This exact diff has not been written; Jinkymark Studio checked it against the unchanged source files.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void copyToClipboard('pending-patch', pendingPatch.patch)} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
                    {copiedId === 'pending-patch' ? <><Check className="h-3 w-3 text-emerald-300" /> Copied</> : <><Copy className="h-3 w-3" /> Copy diff</>}
                  </button>
                  <span className={'text-[10px] ' + (pendingPatch.state === 'ready' ? 'text-emerald-300' : pendingPatch.state === 'error' ? 'text-red-300' : 'text-amber-300')}>
                    {pendingPatch.state === 'checking' ? 'Checking diff…' : pendingPatch.state === 'ready' ? 'Ready for your approval' : pendingPatch.state === 'applying' ? 'Applying approved patch…' : 'Review failed'}
                  </span>
                </div>
              </div>
              {pendingPatch.error && <p role="alert" className="mt-2 text-[10px] text-red-300">{pendingPatch.error}</p>}
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-slate-800 bg-[#0D1016] p-2 font-mono text-[10px] leading-relaxed">
                {pendingPatch.patch.split(/\r?\n/).map((line, index) => {
                  const tone = line.startsWith('diff --git ') || line.startsWith('--- ') || line.startsWith('+++ ')
                    ? 'text-slate-100 font-semibold'
                    : line.startsWith('@@ ')
                      ? 'text-sky-300'
                      : line.startsWith('+')
                        ? 'text-emerald-300 bg-emerald-500/10'
                        : line.startsWith('-')
                          ? 'text-red-300 bg-red-500/10'
                          : 'text-slate-400';
                  return <div key={index} className={tone}>{line || ' '}</div>;
                })}
              </pre>
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                {pendingPatch.state === 'error' && (
                  <button
                    type="button"
                    onClick={() => void retryDiffFormatting()}
                    disabled={generating || !status?.ready}
                    className="rounded-md border border-amber-500/50 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
                  >
                    Ask Jinky to fix diff formatting
                  </button>
                )}
                <button onClick={() => { setPendingPatch(null); recordActivity('Patch draft discarded', pendingPatch.files.map((file) => file.path).join(', ')); }} disabled={pendingPatch.state === 'checking' || pendingPatch.state === 'applying'} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Discard draft</button>
                <button onClick={() => void applyReviewedPatch()} disabled={pendingPatch.state !== 'ready'} className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Apply reviewed patch</button>
              </div>
            </section>}

            <details className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <summary className="cursor-pointer text-[11px] font-medium text-slate-400">Recent prompts ({promptHistory.length})</summary>
              <div className="mt-2 space-y-1">
                {promptHistory.length === 0 ? <div className="text-[10px] text-slate-500">Prompts you send will appear here.</div> : promptHistory.map((item, index) => (
                  <button key={String(index) + item} onClick={() => setPrompt(item)} className="block w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-300 hover:bg-slate-800">{item}</button>
                ))}
                {promptHistory.length > 0 && <button onClick={() => { setPromptHistory([]); localStorage.removeItem(PROMPT_STORAGE_KEY); }} className="mt-1 text-[10px] text-red-300">Clear prompt history</button>}
              </div>
            </details>

            {error && <p role="alert" className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">{error}</p>}
            {notice && <p role="status" className="mt-3 rounded-md border border-slate-700 bg-[#0D1016] p-2.5 text-xs text-slate-300">{notice}</p>}

            {metrics && (() => {
              const ctxCeiling = metrics.contextSize ?? status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? null;
              const usedTotal = metrics.totalTokens ?? (metrics.promptTokens !== null ? metrics.promptTokens + (metrics.completionTokens ?? 0) : null);
              const ctxSummary = formatContextUsageDisplay(usedTotal, ctxCeiling);
              const metricCards: Array<{ label: string; value: string; badgeTone?: 'warn' | 'critical'; badgeText?: string }> = [
                { label: 'Prompt tokens', value: metrics.promptTokens === null ? 'Not reported' : metrics.promptTokens.toLocaleString() },
                { label: 'Output tokens', value: metrics.completionTokens === null ? 'Not reported' : metrics.completionTokens.toLocaleString() },
                { label: 'Output speed', value: metrics.tokensPerSecond === null ? 'Not reported' : metrics.tokensPerSecond.toFixed(2) + ' tokens/s' },
                { label: 'Time to first token', value: metrics.timeToFirstTokenMs === null ? 'Unavailable' : (metrics.timeToFirstTokenMs / 1000).toFixed(2) + ' s' },
                { label: 'Total request time', value: (metrics.totalTimeMs / 1000).toFixed(2) + ' s' },
                { label: 'API charge', value: '$0 · local inference' },
                {
                  label: 'Context used',
                  value: ctxSummary.text,
                  badgeTone: ctxSummary.tone === 'normal' ? undefined : ctxSummary.tone,
                  badgeText: ctxSummary.tone === 'critical' ? 'High pressure' : ctxSummary.tone === 'warn' ? 'Near limit' : undefined,
                },
              ];
              return (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {metricCards.map((card) => (
                    <div key={card.label} className="rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <div className="flex items-center justify-between gap-1 text-[9px] uppercase tracking-wide text-slate-500">
                        <span>{card.label}</span>
                        {card.badgeTone && card.badgeText && (
                          <span className={'rounded px-1 py-0.5 text-[8px] font-semibold uppercase ' + (card.badgeTone === 'critical' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300')}>
                            {card.badgeText}
                          </span>
                        )}
                      </div>
                      <div className={'mt-1 text-xs tabular-nums ' + (card.badgeTone === 'critical' ? 'text-red-200' : card.badgeTone === 'warn' ? 'text-amber-200' : 'text-slate-200')}>
                        {card.value}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity className="h-4 w-4 shrink-0 text-red-300" />
                  <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap">Live Action Feed</h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activity.length > 0 && !generating && (
                    <button
                      type="button"
                      onClick={() => { setActivity([]); setBuildChecklist(null); }}
                      className="text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActivityCollapsed((current) => !current)}
                    aria-expanded={!activityCollapsed}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {activityCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    {activityCollapsed ? 'Expand' : 'Collapse'}
                  </button>
                </div>
              </div>

              {(() => {
                if (activeTurnLive) {
                  const nowMs = Math.max(activeTurnLive.startedAt, liveTimerTick);
                  const workedSec = ((nowMs - activeTurnLive.startedAt) / 1000).toFixed(1);
                  const thoughtSec = activeTurnLive.thinkStartedAt !== null
                    ? (((activeTurnLive.thinkEndedAt ?? nowMs) - activeTurnLive.thinkStartedAt) / 1000).toFixed(1)
                    : null;
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-amber-300 tabular-nums">
                      <span>Worked for {workedSec}s</span>
                      {thoughtSec !== null && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400">Thought for {thoughtSec}s</span>
                        </>
                      )}
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="truncate">{activeTurnLive.stepLabel}</span>
                    </div>
                  );
                }
                const lastEntry = activity[activity.length - 1];
                return (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="truncate">{lastEntry ? lastEntry.title : 'Real session & turn events auto-scroll here.'}</span>
                    <label className="inline-flex items-center gap-1 text-[9px] text-slate-400 whitespace-nowrap shrink-0">
                      <input
                        type="checkbox"
                        checked={autoCollapseActivity}
                        onChange={(event) => setAutoCollapseActivity(event.target.checked)}
                      />
                      Auto-collapse
                    </label>
                  </div>
                );
              })()}

              {!activityCollapsed && (
                <>
                  {buildChecklist && buildChecklist.length > 0 && (
                    <div className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setBuildChecklistCollapsed((c) => !c)}
                          aria-expanded={!buildChecklistCollapsed}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-200 hover:text-white"
                        >
                          {buildChecklistCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          Build step checklist
                        </button>
                        <button type="button" onClick={() => setBuildChecklist(null)} className="text-[9px] text-slate-500 hover:text-slate-300">Dismiss</button>
                      </div>
                      {!buildChecklistCollapsed && (
                        <ul className="mt-1.5 space-y-1">
                          {buildChecklist.map((step) => (
                            <li key={step.id} className="flex items-center justify-between gap-2 text-[10px]">
                              <span className={
                                step.status === 'done'
                                  ? 'text-emerald-300'
                                  : step.status === 'active'
                                    ? 'text-amber-300'
                                    : step.status === 'error'
                                      ? 'text-red-300'
                                      : step.status === 'skipped'
                                        ? 'text-slate-600 line-through'
                                        : 'text-slate-400'
                              }>
                                {step.status === 'done' ? '✓ ' : step.status === 'active' ? '▸ ' : step.status === 'error' ? '✕ ' : '· '}
                                {step.label}
                              </span>
                              {step.detail && <span className="truncate text-[9px] text-slate-500">{step.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div
                    ref={activityScrollRef}
                    onScroll={handleActivityScroll}
                    className="mt-3 max-h-[300px] space-y-2 overflow-y-auto pr-1"
                  >
                    {activity.length === 0 ? (
                      <div className="text-[11px] text-slate-500">No activity recorded yet.</div>
                    ) : activity.map((entry) => {
                      const hasItems = Boolean(entry.items && entry.items.length > 0);
                      const isExpanded = Boolean(expandedActivityIds[entry.id]);
                      return (
                        <div key={entry.id} className="border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            {hasItems ? (
                              <button
                                type="button"
                                onClick={() => setExpandedActivityIds((prev) => ({ ...prev, [entry.id]: !isExpanded }))}
                                aria-expanded={isExpanded}
                                className={'inline-flex items-center gap-1 text-left text-[10px] font-medium hover:underline ' + (entry.tone === 'error' ? 'text-red-300' : entry.tone === 'success' ? 'text-emerald-300' : 'text-slate-300')}
                              >
                                {isExpanded ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
                                <span>{entry.title}</span>
                              </button>
                            ) : (
                              <span className={'text-[10px] font-medium ' + (entry.tone === 'error' ? 'text-red-300' : entry.tone === 'success' ? 'text-emerald-300' : 'text-slate-300')}>
                                {entry.title}
                              </span>
                            )}
                            <time className="shrink-0 text-[9px] tabular-nums text-slate-500">{entry.time}</time>
                          </div>
                          {entry.detail && !isExpanded && (
                            <div className="mt-0.5 break-words text-[10px] text-slate-500">{entry.detail}</div>
                          )}
                          {hasItems && isExpanded && entry.items && (
                            <ul className="mt-1 space-y-0.5 pl-3 text-[10px] text-slate-400">
                              {entry.items.map((item, idx) => (
                                <li key={idx} className="break-words">
                                  <span className={item.tone === 'error' ? 'text-red-300' : item.tone === 'success' ? 'text-emerald-300' : 'text-slate-300'}>
                                    {item.label}
                                  </span>
                                  {item.detail && <span className="text-slate-500"> · {item.detail}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {showFollowActivity && (
                    <button
                      type="button"
                      onClick={jumpToLatestActivity}
                      className="mt-2 text-[10px] text-red-300 hover:text-red-200"
                    >
                      Jump to latest event
                    </button>
                  )}
                </>
              )}
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Runtime details</h2>
              <dl className="mt-3 space-y-2 text-[10px]">
                <div><dt className="text-slate-500">Active model</dt><dd className="mt-0.5 break-all text-slate-300">{status?.loadedModelName ?? (status?.ready ? status.modelName : status?.processRunning ? 'Loading model…' : 'Not loaded')}</dd></div>
                <div><dt className="text-slate-500">Configured profile</dt><dd className="mt-0.5 text-slate-300">{status?.configuredGpuLayers ?? 28} GPU layers · {status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? 4096} context · {status?.configuredCpuThreads ?? 6} threads</dd></div>
                {(() => {
                  let text = 'Checking…';
                  let tone: 'normal' | 'warn' | 'critical' = 'normal';
                  if (status) {
                    const effectiveCtx = status.contextTelemetry?.runtimeContextSize ?? status.configuredContextSize ?? null;
                    if (!status.ready) {
                      text = 'Unavailable (Jinky stopped)';
                    } else if (status.contextTelemetry?.slotTokensUsed !== null && status.contextTelemetry?.slotTokensUsed !== undefined) {
                      const summary = formatContextUsageDisplay(status.contextTelemetry.slotTokensUsed, effectiveCtx, status.contextTelemetry.slotProcessing ? 'slot active' : 'live slot');
                      text = summary.text;
                      tone = summary.tone;
                    } else if (status.lastUsage) {
                      const lastTotal = status.lastUsage.totalTokens ?? (status.lastUsage.promptTokens !== null ? status.lastUsage.promptTokens + (status.lastUsage.completionTokens ?? 0) : null);
                      const summary = formatContextUsageDisplay(lastTotal, effectiveCtx, 'last turn');
                      text = summary.text;
                      tone = summary.tone;
                    } else if (status.contextTelemetry?.slotAvailable && effectiveCtx) {
                      text = `${effectiveCtx.toLocaleString()} n_ctx active (send a prompt to measure)`;
                    } else {
                      text = 'Unavailable (not reported by runtime)';
                    }
                  }
                  return (
                    <div>
                      <dt className="flex items-center justify-between gap-2 text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <span>Context usage</span>
                          <InfoTooltip
                            label="Live llama.cpp Slot Occupancy"
                            description="Measured from llama-server /slots + /props against active n_ctx. Amber (>80%) and Red (>92%) warn before prompt truncation."
                          />
                        </span>
                        {tone !== 'normal' && (
                          <span className={'rounded px-1.5 py-0.5 text-[8px] font-semibold uppercase ' + (tone === 'critical' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300')}>
                            {tone === 'critical' ? 'High pressure >92%' : 'Near limit >80%'}
                          </span>
                        )}
                      </dt>
                      <dd className={'mt-0.5 tabular-nums ' + (tone === 'critical' ? 'text-red-300' : tone === 'warn' ? 'text-amber-300' : 'text-slate-300')}>
                        {text}
                      </dd>
                    </div>
                  );
                })()}
                <div><dt className="text-slate-500">Server review rules</dt><dd className="mt-0.5 text-slate-300">{status ? (status.promptRulesVersion ?? 'Pre-v1.6.54 (restart Jinkymark Studio server)') : 'Checking…'}</dd></div>
                <div><dt className="text-slate-500">Web search (Tavily)</dt><dd className={'mt-0.5 ' + (status?.tavilyConfigured ? 'text-emerald-300' : 'text-slate-400')}>{status ? (status.tavilyConfigured ? 'Configured via .env (TAVILY_API_KEY)' : 'Not configured (add TAVILY_API_KEY to .env)') : 'Checking…'}</dd></div>
                <div>
                  <dt className="text-slate-500">Voice engine (CPU)</dt>
                  <dd className={'mt-0.5 ' + (voiceStatus?.sidecarOnline ? (voiceStatus.ttsReady ? 'text-emerald-300' : 'text-amber-300') : 'text-slate-400')}>
                    {voiceStatus
                      ? voiceStatus.sidecarOnline
                        ? voiceStatus.ttsReady
                          ? `${voiceSettings.voice} (${effectiveVoiceLang}, ${voiceSettings.speed.toFixed(2)}x) · 0 GB VRAM`
                          : 'Setup required (install Python packages)'
                        : 'Offline (starts with Start Jinky)'
                      : 'Checking…'}
                  </dd>
                </div>
                <div><dt className="text-slate-500">Local API</dt><dd className="mt-0.5 break-all text-slate-300">{status?.apiUrl ?? 'Checking…'}</dd></div>
              </dl>
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Project file context</h2>
              <p className="mt-1 text-[10px] text-slate-500">Workspace access stays inside the configured root. Secret files, binaries, and downloaded/runtime folders are excluded. Select up to five complete text files (12,000 characters total); their hashes are checked again before each request and patch.</p>
              <div className="mt-3 break-all text-[9px] text-slate-600">Root: {status?.workspacePath ?? 'Checking…'}</div>

              <div className="mt-3 flex gap-1.5">
                <input value={workspaceFolder} onChange={(event) => setWorkspaceFolder(event.target.value)} disabled={generating || pendingPatch !== null} aria-label="Workspace folder path" placeholder="Workspace folder" className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-200" />
                <button onClick={() => void browseWorkspace(workspaceFolder)} disabled={workspaceBusy || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Browse</button>
              </div>
              {workspaceFolder && <button onClick={() => { const parent = workspaceFolder.replace(/\\/g, '/').split('/').filter(Boolean).slice(0, -1).join('/'); void browseWorkspace(parent); }} disabled={workspaceBusy || generating || pendingPatch !== null} className="mt-1 text-[9px] text-slate-500">Go to parent folder</button>}

              <div className="mt-2 max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-slate-800 bg-[#0D1016] p-1.5">
                {workspaceEntries.length === 0 ? <div className="p-1 text-[10px] text-slate-600">{workspaceBusy ? 'Loading folder…' : 'No readable entries in this folder.'}</div> : workspaceEntries.map((entry) => (
                  <button key={entry.path} onClick={() => entry.type === 'directory' ? void browseWorkspace(entry.path) : void readWorkspaceFile(entry.path)} disabled={workspaceBusy || generating || pendingPatch !== null} className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                    <span className="truncate">{entry.type === 'directory' ? '▸ ' : '· '}{entry.name}</span>
                    <span className="shrink-0 text-[8px] uppercase text-slate-600">{entry.type}</span>
                  </button>
                ))}
              </div>

              <div className="mt-2 flex gap-1.5">
                <input value={workspaceFilePath} onChange={(event) => setWorkspaceFilePath(event.target.value)} disabled={generating || pendingPatch !== null} aria-label="Workspace file path" placeholder="Relative file path, e.g. src/App.tsx" className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-200" />
                <button onClick={() => void readWorkspaceFile(workspaceFilePath)} disabled={workspaceBusy || generating || pendingPatch !== null || !workspaceFilePath.trim()} className="rounded-md border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Read</button>
              </div>

              <div className="mt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowLineRangeOptions((current) => !current)}
                    aria-expanded={showLineRangeOptions}
                    className="text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    {showLineRangeOptions ? '▾ Hide line range (save context tokens)' : '▸ Optional line range slice (save tokens)'}
                  </button>
                  <InfoTooltip
                    label="Line-Range File Slicing"
                    description="Reads only the requested line span from large files to save 4K/8K context tokens during Q&A. Load the full file before drafting unified diff patches."
                  />
                </div>
                {showLineRangeOptions && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded border border-slate-800 bg-[#0D1016] p-2">
                    <input
                      type="number"
                      min={1}
                      value={rangeStartLine}
                      onChange={(event) => setRangeStartLine(event.target.value)}
                      disabled={generating || pendingPatch !== null}
                      aria-label="Start line"
                      placeholder="From line"
                      className="w-20 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[10px] text-slate-200"
                    />
                    <span className="text-[10px] text-slate-500">to</span>
                    <input
                      type="number"
                      min={1}
                      value={rangeEndLine}
                      onChange={(event) => setRangeEndLine(event.target.value)}
                      disabled={generating || pendingPatch !== null}
                      aria-label="End line"
                      placeholder="To line"
                      className="w-20 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[10px] text-slate-200"
                    />
                    {(rangeStartLine || rangeEndLine) && (
                      <button
                        type="button"
                        onClick={() => { setRangeStartLine(''); setRangeEndLine(''); }}
                        className="text-[10px] text-slate-400 hover:text-slate-200"
                      >
                        Reset
                      </button>
                    )}
                    <div className="w-full text-[9px] text-slate-500">Applies when clicking a file or Read. Sliced files save tokens for Q&amp;A; switch to full file for unified diff patches.</div>
                  </div>
                )}
              </div>

              {workspaceError && <p role="alert" className="mt-2 text-[10px] text-red-300">{workspaceError}</p>}
              {workspaceFiles.length > 0 && <>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input type="checkbox" checked={attachWorkspaceFiles} onChange={(event) => setAttachWorkspaceFiles(event.target.checked)} />
                    Attach {workspaceFiles.length} selected file{workspaceFiles.length === 1 ? '' : 's'} ({workspaceFiles.reduce((total, file) => total + file.content.length, 0).toLocaleString()} characters)
                  </label>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void refreshSelectedFiles()} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[10px] text-slate-400 hover:text-slate-200 disabled:opacity-40">Refresh</button>
                    <button type="button" onClick={() => { setWorkspaceFiles([]); recordActivity('Selected files cleared'); }} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[10px] text-red-300 hover:text-red-200 disabled:opacity-40">Clear</button>
                  </div>
                </div>
                <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                  {workspaceFiles.map((file) => <details key={file.path} className="rounded border border-slate-800 bg-[#0D1016] p-2">
                    <summary className="cursor-pointer break-all text-[10px] text-slate-300">
                      {file.path}
                      {file.sliced && file.lineRange ? ` · lines ${file.lineRange.startLine}-${file.lineRange.endLine}${file.totalLines ? `/${file.totalLines}` : ''}` : ''}
                      {file.truncated ? ' · truncated' : ''}
                    </summary>
                    <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-slate-400">{file.content}</pre>
                    {file.sliced && <p className="mt-1 text-[9px] text-sky-300">Line-range slice attached to save context tokens. Load the full file before drafting a patch.</p>}
                    {file.truncated && <p className="mt-1 text-[9px] text-amber-300">This preview contains only the first 12,000 characters; it cannot be a patch target.</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      {file.sliced && (
                        <button type="button" onClick={() => void readWorkspaceFile(file.path, null)} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[9px] text-sky-300 hover:text-sky-200 disabled:opacity-50">
                          Load full file
                        </button>
                      )}
                      <button onClick={() => { setWorkspaceFiles((current) => current.filter((item) => item.path !== file.path)); recordActivity('Project file removed', file.path); }} disabled={generating || pendingPatch !== null} className="text-[9px] text-red-300 disabled:opacity-50">Remove file</button>
                    </div>
                  </details>)}
                </div>
                <button onClick={preparePatchRequest} disabled={awaitingBuildClarification || !hasBuildPlan || workspaceFiles.some((file) => file.truncated || file.sliced) || !attachWorkspaceFiles || pendingPatch !== null || generating} className="mt-2 w-full rounded-md border border-amber-500/40 px-2 py-1.5 text-[10px] font-medium text-amber-200 disabled:opacity-40">Prepare patch for selected files</button>
                {!hasBuildPlan && <p className="mt-1 text-[9px] text-slate-500">A build plan or clarification must be returned before patch mode is enabled.</p>}
                {workspaceFiles.some((file) => file.truncated || file.sliced) && <p className="mt-1 text-[9px] text-slate-500">Patch drafting requires every selected file to be complete and non-sliced.</p>}
              </>}
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Project validation</h2>
              <p className="mt-1 text-[10px] text-slate-500">Only the existing lint and build commands are available. Jinky will not install dependencies or run arbitrary commands.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => void runValidation('lint')} disabled={validationScript !== null || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 disabled:opacity-50">Run lint</button>
                <button onClick={() => void runValidation('build')} disabled={validationScript !== null || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 disabled:opacity-50">Run build</button>
                {validationScript !== null && <>
                  <span className="self-center text-[10px] text-amber-300">Running npm run {validationScript}…</span>
                  <button onClick={cancelValidation} className="rounded-md border border-red-500/40 px-2.5 py-1.5 text-[10px] text-red-200">Cancel</button>
                </>}
              </div>
              {validationError && <p role="alert" className="mt-2 text-[10px] text-red-300">{validationError}</p>}
              {validationResult && <div className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className={validationResult.ok ? 'text-emerald-300' : 'text-red-300'}>{validationResult.ok ? 'Passed' : validationResult.timedOut ? 'Timed out' : 'Failed'} · {validationResult.command}</span>
                  <span className="text-slate-500">Exit {String(validationResult.exitCode)} · {formatElapsed(validationResult.durationMs)}{validationResult.signal ? ' · ' + validationResult.signal : ''}</span>
                </div>
                {validationResult.outputTruncated && <p className="mt-1 text-[9px] text-amber-300">Output exceeded the display limit; showing the last 200,000 characters.</p>}
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-slate-300">{validationResult.output || '(The command produced no output.)'}</pre>
              </div>}
            </section>
          </aside>
          </div>
          </div>

          {previewOpen && activePreviewMessage && activePreviewArtifact && (
            <>
              {sideDocked && (
                <div
                  onPointerDown={(event) => {
                    event.preventDefault();
                    setResizingWidth(true);
                  }}
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize live app preview width"
                  title="Drag to resize preview width"
                  className="hidden lg:flex w-3 shrink-0 cursor-col-resize items-center justify-center self-stretch rounded hover:bg-slate-800/70"
                >
                  <div className="h-16 w-1 rounded-full bg-slate-700" />
                </div>
              )}
              <div
                ref={previewWrapperRef}
                className={sideDocked ? 'w-full shrink-0 lg:sticky lg:top-4 lg:w-[var(--jinky-preview-width)]' : 'w-full'}
                style={sideDocked ? ({ '--jinky-preview-width': previewLayout.widthPct + '%' } as React.CSSProperties) : undefined}
              >
                <JinkyCodePreviewPanel
                  artifact={activePreviewArtifact}
                  previewId={activePreviewMessage.id}
                  autoPreview={autoPreview}
                  onAutoPreviewChange={setAutoPreview}
                  dockMode={previewLayout.dockMode}
                  onDockModeChange={(mode) => setPreviewLayout((current) => ({ ...current, dockMode: mode }))}
                  heightPx={previewLayout.heightPx}
                  onHeightChange={(height) => setPreviewLayout((current) => ({ ...current, heightPx: height }))}
                  isParentResizing={resizingWidth}
                  onClose={() => setPreviewMessageId(null)}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
};

```

## src/components/fonts/FontStudioWorkspace.tsx

```tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { ensureFontLoaded, getFreeFontDownloadUrl } from '../../data/freeFonts';
import { CustomFontRecord } from '../../types/panel';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity } from '../../utils/liveActivityLog';

interface FontStudioWorkspaceProps {
  fonts: CustomFontRecord[];
  onToggleFontActive: (id: string) => void;
  onUploadCustomFont: (font: CustomFontRecord) => Promise<void>;
  onDeleteUploadedFont: (id: string) => Promise<void>;
}

const FONT_CATEGORIES: Array<'All' | CustomFontRecord['category']> = [
  'All',
  'LCD & Sci-Fi',
  'Monospace Telemetry',
  'Condensed Display',
  'Uploaded',
];

export const FontStudioWorkspace: React.FC<FontStudioWorkspaceProps> = ({
  fonts,
  onToggleFontActive,
  onUploadCustomFont,
  onDeleteUploadedFont,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | CustomFontRecord['category']>('All');
  const [previewText, setPreviewText] = useState('CPU 64°C · 5.35 GHz · 144 FPS · +12.02V');
  const [previewSize, setPreviewSize] = useState(28);
  const [previewColor, setPreviewColor] = useState('#F87171');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredFonts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fonts.filter((f) => {
      if (category !== 'All' && f.category !== category) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
    });
  }, [fonts, category, search]);

  // Dynamically load visible font stylesheets so every card previews in its actual typeface
  const loadedBatchKeyRef = useRef<string>('');
  useEffect(() => {
    for (const f of filteredFonts) {
      ensureFontLoaded(f);
    }
    const key = `${category}|${filteredFonts.length}`;
    if (key !== loadedBatchKeyRef.current && filteredFonts.length > 0) {
      loadedBatchKeyRef.current = key;
      pushWorkspaceActivity({
        scope: 'fonts',
        source: 'Fonts',
        title: `Loaded ${filteredFonts.length} font preview stylesheets (${category})`,
      });
    }
  }, [filteredFonts, category]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(ttf|otf|woff|woff2)$/i.test(file.name)) {
      const err = 'Please upload a .ttf, .otf, .woff, or .woff2 font file.';
      setUploadError(err);
      pushWorkspaceActivity({ scope: 'fonts', source: 'Upload', tone: 'error', title: 'Invalid font file rejected', detail: `${file.name}: ${err}` });
      return;
    }
    setUploadError(null);
    pushWorkspaceActivity({ scope: 'fonts', source: 'Upload', title: `Reading custom font ${file.name}`, detail: `${(file.size / 1024).toFixed(1)} KB` });
    const reader = new FileReader();
    reader.onload = async () => {
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[_-]+/g, ' ');
      const familyName = `PF_${cleanName.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now().toString(36)}`;
      const record: CustomFontRecord = {
        id: `uploaded-${Date.now()}`,
        name: cleanName,
        family: familyName,
        category: 'Uploaded',
        source: 'upload',
        dataUrl: String(reader.result),
        activeInDesigner: true,
      };
      ensureFontLoaded(record);
      await onUploadCustomFont(record);
      pushWorkspaceActivity({ scope: 'fonts', source: 'IndexedDB', tone: 'success', title: `Installed custom font "${cleanName}"`, detail: 'Saved locally & enabled in Designer' });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* Studio Header & Live Preview Controls */}
      <div className="bg-[#11151C] border-b border-slate-800 px-6 py-4 space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Free Font Library & Uploader</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Preview open-source LCD, monospace, and condensed display fonts, activate them in the Designer, download free TTF packs, or upload your own .ttf/.otf/.woff2 files.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .TTF / .OTF / .WOFF2</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}

        {/* Live Preview Playground Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center bg-[#0D1016] border border-slate-800 rounded-lg p-3">
          <div className="lg:col-span-6">
            <label className="block text-[11px] text-slate-400 mb-1">Live Telemetry Preview Text</label>
            <input
              type="text"
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              className="w-full bg-[#11151C] border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            />
          </div>
          <div className="lg:col-span-3">
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Preview Size</span>
              <span className="font-mono">{previewSize}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={48}
              value={previewSize}
              onChange={(e) => setPreviewSize(Number(e.target.value))}
              className="w-full accent-red-500"
            />
          </div>
          <div className="lg:col-span-3 flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-[11px] text-slate-400 mb-1">LCD Text Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={previewColor}
                  onChange={(e) => setPreviewColor(e.target.value)}
                  className="w-9 h-7 bg-[#11151C] border border-slate-800 rounded cursor-pointer"
                />
                {['#F87171', '#F8FAFC', '#38BDF8', '#FBBF24', '#34D399'].map((swatch) => (
                  <button
                    key={swatch}
                    onClick={() => setPreviewColor(swatch)}
                    className="w-5 h-5 rounded-sm border border-slate-700"
                    style={{ backgroundColor: swatch }}
                    title={swatch}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-12 rounded-lg border border-slate-800 bg-[#07090D] overflow-hidden">
            <div className="px-4 py-2.5 flex items-center justify-between gap-4 overflow-hidden">
              <div
                className="truncate tabular-nums"
                style={{
                  fontFamily: `"${filteredFonts[0]?.family || 'Orbitron'}", sans-serif`,
                  fontSize: `${Math.min(34, previewSize)}px`,
                  color: previewColor,
                  lineHeight: 1.2,
                }}
              >
                {previewText || 'CPU 64°C · 144 FPS'}
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                Sample: {filteredFonts[0]?.name ?? 'Default'}
              </span>
            </div>
            <LiveActivityLogPanel
              scope="fonts"
              title="Font Preview & Loader Feed"
              variant="preview-dock"
              defaultCollapsed
              emptyText="Stylesheet loads, custom font installs, and Designer toggles appear here."
            />
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 flex-wrap">
            {FONT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  category === cat
                    ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search free fonts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#0A0C10] border border-slate-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
            />
          </div>
        </div>
      </div>

      {/* Font Cards Grid */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-6xl mx-auto">
          {filteredFonts.map((font) => {
            const downloadUrl = getFreeFontDownloadUrl(font);
            return (
              <div
                key={font.id}
                className={`bg-[#11151C] border rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors ${
                  font.activeInDesigner ? 'border-red-500/40' : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{font.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {font.category} · {font.source === 'upload' ? 'Local Font File' : 'Free Open Source (Google Fonts)'}
                    </div>
                    <div className="mt-2">
                      <ModelLicenseNotice models={[{ name: font.name, role: font.source === 'upload' ? 'Uploaded font file' : 'Google Fonts asset' }]} compact />
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {downloadUrl && (
                      <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={font.source === 'upload' ? `${font.name}.ttf` : undefined}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 transition-colors"
                        title="Download font files for free"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                    )}

                    <button
                      onClick={() => {
                        onToggleFontActive(font.id);
                        pushWorkspaceActivity({
                          scope: 'fonts',
                          source: 'Designer',
                          tone: font.activeInDesigner ? 'normal' : 'success',
                          title: `${font.activeInDesigner ? 'Removed from' : 'Activated in'} Designer: ${font.name}`,
                        });
                      }}
                      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        font.activeInDesigner
                          ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-600 hover:bg-red-500 text-white'
                      }`}
                    >
                      {font.activeInDesigner ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{font.activeInDesigner ? 'In Designer' : 'Add to Designer'}</span>
                    </button>

                    {font.source === 'upload' && (
                      <button
                        onClick={() => {
                          pushWorkspaceActivity({ scope: 'fonts', source: 'IndexedDB', tone: 'warn', title: `Deleted uploaded font "${font.name}"` });
                          return onDeleteUploadedFont(font.id);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-slate-800"
                        title="Remove uploaded font"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className="bg-[#07090D] border border-slate-800/80 rounded-lg px-4 py-3 overflow-hidden"
                  style={{
                    fontFamily: `"${font.family}", sans-serif`,
                    fontSize: `${previewSize}px`,
                    color: previewColor,
                    lineHeight: 1.25,
                  }}
                >
                  <div className="truncate tabular-nums">{previewText || '64°C · 144 FPS'}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

```

## src/data/featureCatalog.ts

```tsx
export type FeatureCatalogSection =
  | 'Workspaces'
  | 'Widgets & Bezels'
  | 'Sensor Categories'
  | 'Jinky Modes & Roles'
  | 'Slash Commands'
  | 'API Routes'
  | 'Scripts & Tools'
  | 'Troubleshooting';

export interface FeatureCatalogEntry {
  id: string;
  section: FeatureCatalogSection;
  name: string;
  whatItIs: string;
  whatItDoes: string;
  howToUseIt: string;
  example: string;
}

export const FEATURE_CATALOG_SECTIONS: readonly FeatureCatalogSection[] = [
  'Workspaces',
  'Widgets & Bezels',
  'Sensor Categories',
  'Jinky Modes & Roles',
  'Slash Commands',
  'API Routes',
  'Scripts & Tools',
  'Troubleshooting',
];

export const FEATURE_CATALOG_ENTRIES: FeatureCatalogEntry[] = [
  // Workspaces
  {
    id: 'ws-designer',
    section: 'Workspaces',
    name: 'Sensor Panel -> Designer',
    whatItIs: 'Drag-and-drop canvas editor inside the Sensor Panel tab for PC hardware sensor panels with Telemetry Pods & Full Workspace Backup.',
    whatItDoes: 'Lets you compose multi-widget dashboards sized for QHD/FHD monitors or secondary USB/HDMI LCD screens, drop 1-click grouped Telemetry Pods & panel themes, bind live sensors, configure units/thresholds, save templates to IndexedDB, and export/restore .panelforge-workspace.json bundles.',
    howToUseIt: 'Open Sensor Panel -> Designer, pick a template, theme preset, or resolution, drop widgets, Quick Adds, or Telemetry Pods from the left sidebar, and use Backup Workspace / Restore Workspace in Templates.',
    example: 'Pick 1920x480 8.8" Case Bar, drop a CPU Core Pod, and click Backup Workspace to save templates, packs, fonts, bridge mappings & alert rules.',
  },
  {
    id: 'ws-display',
    section: 'Workspaces',
    name: 'Display Window (Multi-Page Auto-Cycle)',
    whatItIs: 'Dedicated borderless popup window synced to Designer templates with hover Page Cycler HUD.',
    whatItDoes: 'Renders the active template independently in a separate window (with its own LHM/RTSS polling loops), pins via Windows SetWindowPos, applies live SensorThresholdRule alert rims, and lets you switch or auto-cycle pages every 10s–60s.',
    howToUseIt: 'Click "Open Display Window" in the top bar, hover the top-left corner for Prev/Next/Cycle/Interval controls (or press Left/Right arrow keys), and toggle Always on Top.',
    example: 'Enable 20s Cycle in Display Window to alternate between CPU/GPU Telemetry and Storage/Network pages on a case LCD.',
  },
  {
    id: 'ws-sensors',
    section: 'Workspaces',
    name: 'Sensor Panel -> Sensors & Live Threshold Alerts',
    whatItIs: 'Live tabular telemetry monitor inside the Sensor Panel tab with Warning/Critical Threshold Alert Rules and CSV exporter.',
    whatItDoes: 'Shows live current, min, max, average, unit, source provenance, and update timestamp for every sensor reported by LHM and RTSS/PresentMon, and highlights breached widgets with crisp alert rims.',
    howToUseIt: 'Open Sensor Panel -> Sensors, filter by category, switch network units (KB/s, Mbps, MB/s), or expand Live Threshold Alert Rules to set Warn Above/Below and Crit Above/Below bounds.',
    example: 'Set cpu.package_temp Warn >= 80°C and Crit >= 90°C so Designer & Display Window widgets flag hot runs automatically.',
  },
  {
    id: 'ws-gauges',
    section: 'Workspaces',
    name: 'Sensor Panel -> Gauge Studio (100-State Maker)',
    whatItIs: '100-state animated gauge pack browser, custom matrix generator, and image-sequence/sprite-sheet slicer inside Sensor Panel.',
    whatItDoes: 'Generates 100 SVG matrix variations (5 geometries x 5 indicators x 2 scales x 2 themes, defaulting to transparent backgrounds) or converts 101 custom PNG frames / sprite sheets into Designer gauges.',
    howToUseIt: 'Open Sensor Panel -> Gauge Studio, select any pack to test states 0–100, customize Matrix geometry/cluster mode/background, or import a PNG sprite sheet and click Use in Designer.',
    example: 'Choose 270° Arc + Gradient + Traffic-Light + Transparent canvas and click Save & Use in Designer.',
  },
  {
    id: 'ws-vector',
    section: 'Workspaces',
    name: 'Sensor Panel -> Vector & Textures + Jinkymark Render Studio',
    whatItIs: 'Three-tab panel asset creation suite inside Sensor Panel: Parametric Vector Bezels, Jinkymark Render Studio (SD WebUI Forge), and Procedural Raster Textures.',
    whatItDoes: 'Exports precision SVG/CSS/React/Vue/Python/DXF bezels, runs local SDXL/SD1.5 generation (txt2img, img2img inpainting, ControlNet image prompts, InsightFace ReActor) via SD WebUI Forge, and extracts transparent PNG decals with Cutout & Add Layer. The active Forge checkpoint, optional refiner and active LoRAs show licence status in the model controls; unknown files remain Unverified. Check each checkpoint, VAE, LoRA, ControlNet extension and asset licence in MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Sensor Panel -> Vector & Textures to adjust bezel notches/ticks and bake 101-state packs, or open Jinkymark Render Studio after launching Forge with --api and click Cutout & Add Layer (Tol) to place transparent sprites.',
    example: 'Ping http://127.0.0.1:7860 in Render Studio, generate an emblem, and click Cutout & Add Layer to place it cleanly without background box edges.',
  },
  {
    id: 'ws-image-studio',
    section: 'Workspaces',
    name: 'Image Studio (ComfyUI + Local Vision)',
    whatItIs: 'Top-level ComfyUI diffusion studio with 4-Tab Settings, 109 visual styles, Inpainting, 4-Slot References, Describe Image, Flat BG Remover, and VRAM History Graph.',
    whatItDoes: 'Runs SDXL checkpoints, FLUX UNET, and GGUF models tuned for RTX 3070 Ti (8 GB) with Quality/Speed/Extreme Speed/Lightning/Hyper-SD presets, 14 aspect ratios, Multi-LoRA stack, PyraCanny/CPDS/IP-Adapter/FaceSwap references, live WS previews + measured it/s, CUDA OOM guard, and Jinky Vision auto-prompting. The Model tab shows per-file licence status for the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE; unknown files remain Unverified and are not commercially cleared. Check MODEL_AND_ENGINE_LICENSES.md before use.',
    howToUseIt: 'Open Image Studio in the top bar, start ComfyUI, enter a prompt, pick a Checkpoint/UNET/GGUF model, optionally paint an Inpaint mask or stage References, and click Generate Image.',
    example: 'Describe an uploaded photo via Qwen2.5-VL/Qwen3.5/Gemma Vision, apply a Photoreal or Transparent Cutout profile, and run BG Remover to place a cutout layer in Designer.',
  },
  {
    id: 'ws-fonts',
    section: 'Workspaces',
    name: 'Sensor Panel -> Font Studio',
    whatItIs: 'Curated Google Fonts and custom TTF/OTF/WOFF2 font manager inside Sensor Panel.',
    whatItDoes: 'Loads telemetry display and monospace fonts into both the Designer and the popup Display Window. Each font card shows its licence status before activation; uploaded and catalogue fonts remain Unverified until their exact font-file/source terms are audited.',
    howToUseIt: 'Open Sensor Panel -> Font Studio, toggle fonts Active in Designer, or upload a local .ttf/.otf/.woff2 file stored in IndexedDB.',
    example: 'Activate Orbitron or Chakra Petch and select it in a Designer Sensor Value widget.',
  },
  {
    id: 'ws-bridge',
    section: 'Workspaces',
    name: 'Sensor Panel -> PC Bridge',
    whatItIs: 'Hardware telemetry and frame-rate source configuration screen inside Sensor Panel.',
    whatItDoes: 'Configures LibreHardwareMonitor HTTP relay/WebSocket polling, custom sensor label mappings (including gpu.vram_used & gpu.vram_free), and switches live FPS/frame-time capture between RTSS Shared Memory and PresentMon 2.6.1.',
    howToUseIt: 'Open Sensor Panel -> PC Bridge, ensure LHM Remote Web Server runs on port 8085 and RTSS runs in the tray; inspect mapped sensors or switch to PresentMon + select a process PID.',
    example: 'Keep LHM relay at /api/telemetry/librehardwaremonitor and select RTSS (auto foreground 3D app).',
  },
  {
    id: 'ws-jinky',
    section: 'Workspaces',
    name: 'Jinky Local AI Workspace',
    whatItIs: 'Local llama.cpp (GGUF) coding, Q&A, web research, and slash-scraper workspace running strictly on your PC.',
    whatItDoes: 'Manages llama-server.exe lifecycle with per-launch n_ctx/GPU layers/threads/--flash-attn/--mmproj vision projector selection, switches local GGUFs, tracks /slots context occupancy, runs unified diff previews/applies with SHA-256 verification, and executes Tavily/slash probes. Selected GGUF and vision projector licence warnings are shown near model settings; unknown artefacts remain Unverified. Check the exact GGUF model card and licence in MODEL_AND_ENGINE_LICENSES.md.',
    howToUseIt: 'Expand Launch Profile & Vision (--mmproj), select a GGUF model, click Start Jinky, choose Intent & Role, optionally attach workspace files or enable Web Search, and review diffs before Apply.',
    example: 'Select 8192 context + Flash Attention, start Jinky, attach src/App.tsx, run a Plan then Prepare patch.',
  },
  {
    id: 'ws-gifstory',
    section: 'Workspaces',
    name: 'GIF Story Maker (ComfyUI + FFmpeg)',
    whatItIs: 'AI storyboard, keyframe, Wan 2.1 I2V animation, RIFE interpolation, and FFmpeg GIF/MP4/APNG export studio.',
    whatItDoes: 'Generates keyframe stills, animates shots via ComfyUI Wan 2.1 I2V with measured it/s + ETA tracking, runs optional RIFE 2x/4x optical flow smoothing, splits scene cuts, and renders timeline panels to GIF/MP4/APNG with live Action Feed logs. The ComfyUI model settings modal displays licence status for selected still/video checkpoints, UNETs, LoRAs, CLIP encoders and VAEs; unknown files remain Unverified. Check every model, adapter, font and soundtrack licence in MODEL_AND_ENGINE_LICENSES.md and OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open GIF Story in the top navigation bar, start ComfyUI, enter prompts or script beats, track measured it/s in Monitor & Live Action Feed, and click Queue Render to export.',
    example: 'Generate a Final Frame I2V storyboard beat, inspect live it/s + ETA during Wan I2V sampling, and export a target-MB GIF or muxed MP4.',
  },
  {
    id: 'ws-debug-log',
    section: 'Workspaces',
    name: 'Unified Debug Log Bar',
    whatItIs: 'Bottom-docked diagnostics console pinned across all Jinkymark Studio views.',
    whatItDoes: 'Streams redacted backend ring-buffer events (500 entries + logs/panelforge-debug.log) and browser errors for LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky, GIF Story / ComfyUI, FFmpeg Export, Slash Scraper, and Workspace Patch.',
    howToUseIt: 'Click Expand to filter by subsystem/severity or search text; click Copy Errors Only for fast bug reports or Export Support Bundle for full redacted diagnostics.',
    example: 'Filter by Warn/Error or GIF Story / ComfyUI after a render issue, then click Copy Errors Only.',
  },

  {
    id: 'ws-music-studio',
    section: 'Workspaces',
    name: 'Music Studio (ACE-Step + AudioCraft + Demucs)',
    whatItIs: 'Local-first music creation workspace with ACE-Step singing and source-audio tasks, AudioCraft instrumentals, AudioGen sound effects (CPU-routed on the 8 GB profile), Demucs stem separation, persistent track library, and guided musical presets.',
    whatItDoes: 'Reads ACE-Step 1.5 health/model inventory without starting it and submits singing, cover, continuation and region-repaint tasks through its local release_task/query_result API; uses imported source audio for cover/complete/repaint, with cover strength and repaint time-range controls; discovers cached MusicGen/AudioGen weights; runs one AudioCraft or Demucs worker at a time; imports audio into project storage; reloads imported tracks, generated WAVs and stems from persistent local storage after reopening; makes stored outputs reusable as source audio; streams real worker logs and exposes generated WAV/stem outputs. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 tempo presets plus an Instrumental-only route to MusicGen. Basic keeps the common prompt and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature. Missing packages or weights never trigger downloads. The workspace shows licence status for the active ACE-Step, MusicGen or AudioGen model; exact artefacts not yet audited remain Unverified. Check ACE-Step, MusicGen/AudioGen and Demucs model/weight licences in MODEL_AND_ENGINE_LICENSES.md and source-audio rights in OUTPUT_AND_CONTENT_RIGHTS.md.',
    howToUseIt: 'Open Music Studio and refresh engine inventory. In Text to Song, choose a genre, mood, vocal style and tempo preset, or enable Instrumental only to bypass vocals and use MusicGen. Use Sound Effects or Stem Separator as appropriate. For Song Cover, Extend or Edit, import a source track in Track Library, select it in the chosen mode, set the cover strength or edit time range, enter a musical direction and start the ACE-Step task. AI Lyrics Generator uses the configured local Jinky model. Monitor the current job and Live Action Feed. ACE-Step must already be running; no models are started or downloaded automatically.',
    example: 'Import a WAV, select it in Song Cover and create a new arrangement with ACE-Step; or choose Edit and replace only the 30–45 second region. MusicGen Small instrumentals and cached Demucs stem separation remain available.'
  },
  // Widgets & Bezels
  {
    id: 'wg-gauges',
    section: 'Widgets & Bezels',
    name: 'Gauges (100-State, Radial, Multi-Ring HUD)',
    whatItIs: 'Circular and linear sensor dials bound to live hardware metrics.',
    whatItDoes: 'Maps min/max/warning/critical ranges to 101 discrete image states (custom_gauge), dynamic SVG sweeps (radial_gauge), or 3 nested concentric rings (multi_ring).',
    howToUseIt: 'Bind primary (and secondary/tertiary for Multi-Ring) sensors in the Inspector and choose transparent or colored backgrounds.',
    example: 'Multi-Ring HUD tracking GPU Load (outer), VRAM % (middle), and GPU Core Temp (inner).',
  },
  {
    id: 'wg-readouts',
    section: 'Widgets & Bezels',
    name: 'Readouts, Bars & Time (Sensor Value, Progress Bar, Date & Time, Drive SMART)',
    whatItIs: 'Numeric, bar, clock, and drive-health telemetry blocks.',
    whatItDoes: 'Displays live values with per-widget precision, unit conversions (°C/°F, MHz/GHz, KB/s/Mbps/MB/s, GB/MB), threshold warning tints, or local Windows date/time.',
    howToUseIt: 'Add from Add Widgets or Named Sensor Quick Adds and adjust decimals, unit conversion, and label overrides.',
    example: 'Use Named Quick Add "GPU VRAM Used" with GB/MB switcher.',
  },
  {
    id: 'wg-charts',
    section: 'Widgets & Bezels',
    name: 'History Graph & Bar Histogram',
    whatItIs: 'Time-series line/area/bar charts and column histograms.',
    whatItDoes: 'Plots timestamped history over selectable windows (15s–300s) in horizontal or vertical orientation with optional smoothing, grid ticks, warning/critical bands, and up to 2 comparison sensors.',
    howToUseIt: 'Place a History Graph, choose style (Line/Area/Bar), duration, and optional Compare Sensor #2/#3.',
    example: 'Plot GPU FPS over 60s with a comparison trace for GPU Package Power.',
  },
  {
    id: 'wg-frames',
    section: 'Widgets & Bezels',
    name: 'Structural Bezels, Frames & Trim (panel_box, label_plate, hardware_icon, image)',
    whatItIs: 'Procedural chassis plates, chamfered borders, neon rails, dial bezels, corner brackets, hex frames, riveted plates, angled header bars, and custom decals.',
    whatItDoes: 'Frames widget clusters with crisp metallic/carbon/LED accents and lets you replace preset images without losing coordinates or layering.',
    howToUseIt: 'Open Bezels, Frames & Trim in Add Widgets, place frames at low z-index behind gauges, and customize chamfer, fasteners, and rim thickness.',
    example: 'Place a Double-Rim LED Frame around CPU gauges with Transparent Center enabled.',
  },

  // Sensor Categories
  {
    id: 'sc-all',
    section: 'Sensor Categories',
    name: 'CPU, GPU, Memory, Cooling, Power, Storage & Network Categories',
    whatItIs: 'Ten structured telemetry groups normalizing LHM and frame-capture metrics.',
    whatItDoes: 'Separates built-in canonical IDs (e.g. cpu.package_temp, gpu.vram_used, gpu.fps, net.down_mbps) from dynamically discovered hardware-specific lhm.* IDs while hiding missing sensors as Unavailable.',
    howToUseIt: 'Browse in the Sensors page or Designer sensor dropdown; LHM must have Remote Web Server enabled on port 8085.',
    example: 'gpu.vram_used and gpu.vram_free map to LHM GPU Memory Used / Free (MB->GB conversion automatic).',
  },

  // Jinky Modes & Roles
  {
    id: 'jk-intents',
    section: 'Jinky Modes & Roles',
    name: 'Task Intents (Question · Explanation · Research · Plan · Build)',
    whatItIs: 'Deterministic prompt-routing modes governing system rules, search tools, and diff behavior.',
    whatItDoes: 'Keeps simple Q&A fast and lightweight, attaches live Tavily search results in Research mode, enforces plan-only output in Plan mode, and gates unified diff patching in Build mode.',
    howToUseIt: 'Pick the Intent matching your goal; Jinky remembers recent prompts and auto-adjusts token overhead.',
    example: 'Use Build + Plan first on attached files, then click Prepare patch to request a git unified diff.',
  },
  {
    id: 'jk-roles',
    section: 'Jinky Modes & Roles',
    name: 'Specialist Role Profiles (Analyst · Planner · Explorer · Frontend · Backend · Implementer · Verifier/Reviewer)',
    whatItIs: 'Focused system perspectives for a single loaded GGUF model.',
    whatItDoes: 'Shapes Jinky’s focus—from Verifier/Reviewer (strict execution trace + PF-007 symmetric bug verdict) to Implementer (clean unified diff generation).',
    howToUseIt: 'Leave on Analyst for general help, switch to Verifier/Reviewer to audit snippets without hallucinated bugs, or Implementer when preparing a patch.',
    example: 'Attach server.ts lines 1–120 with Verifier/Reviewer to trace edge cases.',
  },

  // Slash Commands
  {
    id: 'sl-deals',
    section: 'Slash Commands',
    name: '/deals · /sold · /compare (eBay UK & Shopping Comparison)',
    whatItIs: 'Isolated headless Edge/Chrome Playwright slash commands in scraper.ts.',
    whatItDoes: '/deals finds eBay UK ending-soonest landed GBP listings; /sold computes average/median/min/max GBP sold prices; /compare tabulates 2–3 product URLs via JSON-LD.',
    howToUseIt: 'Type / in Jinky prompt to open autocomplete and append search keywords or URLs.',
    example: '/deals rtx 3070 ti --max 350 --auction',
  },
  {
    id: 'sl-extract',
    section: 'Slash Commands',
    name: '/scrape · /table · /docs · /releases · /lhm · /fps · /forge · /help-scrape (/?)',
    whatItIs: 'SSRF-guarded page extraction, GitHub Releases Atom fetcher, and 0-token local telemetry/Forge slash probes.',
    whatItDoes: 'Extracts clean schema.org/body text (/scrape), Markdown tables (/table), technical docs (/docs), GitHub Atom releases (/releases), or directly queries live LHM (:8085), RTSS/PresentMon FPS, SD WebUI Forge (:7860), and the cheat sheet (/?) using 0 LLM tokens unless --ask is supplied.',
    howToUseIt: 'Type /lhm [filter], /fps, or /forge even while Jinky is stopped, or append --ask <question> for Jinky to analyze live telemetry.',
    example: '/lhm gpu --ask why are GPU clocks lower than usual?',
  },

  // API Routes
  {
    id: 'api-telemetry',
    section: 'API Routes',
    name: 'Telemetry & Display Routes (/api/health, /api/telemetry/*, /api/display/topmost)',
    whatItIs: 'Local Express endpoints feeding live hardware sensors and window pinning.',
    whatItDoes: 'Relays LHM port 8085 JSON with real OS CPU deltas, queries RTSSSharedMemoryV2, controls PresentMon processes, and pins Jinkymark Studio Display windows.',
    howToUseIt: 'Polled automatically by App.tsx and FullscreenDisplay.tsx (localhost-restricted for hardware/process actions).',
    example: 'GET http://127.0.0.1:3000/api/telemetry/fps/status',
  },
  {
    id: 'api-ai-debug',
    section: 'API Routes',
    name: 'Jinky, Image Studio, GIF Story, Forge & Debug Routes (/api/jinky/*, /api/image-studio/*, /api/gif-story/*, /api/local-sd/*, /api/debug/*)',
    whatItIs: 'Local backend endpoints for llama-server management, ComfyUI Image Studio workflows/VRAM/Vision describe, GIF Story orchestration, workspace patching, Forge txt2img/progress proxy, and redacted debug logs.',
    whatItDoes: 'Spawns/monitors llama-server.exe, runs ComfyUI Image Studio & GIF Story + FFmpeg renders with live SSE state & measured it/s, validates git patches with SHA-256 locks, proxies SD WebUI Forge generation/progress, and exports redacted support bundles.',
    howToUseIt: 'All Jinky, Image Studio, Workspace Patch, GIF Story local control, and Debug routes operate locally and never expose .env keys to the browser.',
    example: 'GET http://127.0.0.1:3000/api/debug/support-bundle?download=1',
  },

  // Scripts & Tools
  {
    id: 'sc-launchers',
    section: 'Scripts & Tools',
    name: 'Install-PanelForge.bat & Start-PanelForge.bat',
    whatItIs: 'Windows setup and startup launchers for Jinkymark Studio + SD WebUI Forge.',
    whatItDoes: 'Verifies Node/Git/Python, installs npm dependencies (checking every package.json entry), repairs Forge Python venv constraints (numpy==1.26.4, protobuf==4.25.3, scikit-image==0.22.0), launches Forge + Jinkymark Studio, and opens the browser once HTTP 200 is ready.',
    howToUseIt: 'Run Install-PanelForge.bat once on a new PC, then double-click Start-PanelForge.bat for daily launches.',
    example: 'Double-click C:\\PanelForge\\Start-PanelForge.bat.',
  },
  {
    id: 'sc-voice',
    section: 'Scripts & Tools',
    name: 'tools/jinky_voice_chat.py & tools/PresentMon/PresentMon-2.6.1-x64.exe',
    whatItIs: 'Optional offline CPU voice chat script for Jinky and portable PresentMon fallback binary.',
    whatItDoes: 'jinky_voice_chat.py connects faster-whisper (CPU int8) + kokoro-onnx (CPU) to llama-server.exe with USE_MIC toggle while reserving 100% VRAM for the GGUF; PresentMon acts as ETW FPS fallback. The Local Voice Sidecar displays licence warnings for the Kokoro ONNX model, voice pack, selected voice and Faster-Whisper model; exact current artefacts remain Unverified pending source/revision audit. Verify each asset in MODEL_AND_ENGINE_LICENSES.md before redistribution or commercial use.',
    howToUseIt: 'Follow pip setup instructions in tools/jinky_voice_chat.py header or DEPENDENCIES_AND_DOWNLOADS.md.',
    example: 'python tools\\jinky_voice_chat.py',
  },

  // Troubleshooting
  {
    id: 'licensing-rights',
    section: 'Troubleshooting',
    name: 'Licensing, Commercial-Use Warnings & Output Rights',
    whatItIs: 'Project-wide reference for PanelForge source/documentation licences and all third-party model, engine, font, binary and asset terms.',
    whatItDoes: 'PanelForge source code is MIT and original documentation is CC BY 4.0. Third-party models and assets keep separate licences. Non-commercial-only and unverified models must be clearly identified before download or activation. Generated outputs can have independent restrictions.',
    howToUseIt: 'Read LICENSE, LICENSES/DOCUMENTATION-LICENSE.md, MODEL_AND_ENGINE_LICENSES.md, THIRD_PARTY_NOTICES.md and OUTPUT_AND_CONTENT_RIGHTS.md before redistributing PanelForge, downloading a model or using generated media commercially. Unverified means commercial permission has not been established.',
    example: 'XTTS v2 is marked Non-commercial only under CPML; Bark is recorded as MIT-licensed. Always check the exact model revision and linked terms.'
  },
  {
    id: 'tr-lhm-rtss',
    section: 'Troubleshooting',
    name: 'LHM Unavailable / RTSS Shared Memory Inactive (0x0000DEAD)',
    whatItIs: 'Most common telemetry setup states on Windows.',
    whatItDoes: 'Explains why sensors show Unavailable when LHM HTTP server is stopped or why RTSS signature 0x0000DEAD occurs when another tool locks shared memory while RTSS is closed.',
    howToUseIt: 'In LHM: Options -> Remote Web Server -> Run (port 8085). For FPS: launch RivaTuner Statistics Server or MSI Afterburner and ensure Application detection level is Low/Medium.',
    example: 'Check Debug Log bar -> filter subsystem "LHM" or "RTSS/PresentMon FPS".',
  },
  {
    id: 'tr-jinky-search',
    section: 'Troubleshooting',
    name: 'Jinky Offline / Tavily HTTP 401 / Context Pressure Warnings',
    whatItIs: 'Common local LLM and web-search diagnostics.',
    whatItDoes: 'Guides fixing missing llama-server.exe paths, unquoted tvly-... keys in .env, Qwen3/Gemma 4 context fills on 4096-token slots, and git apply --check diff retries.',
    howToUseIt: 'Save .env (not .env.example) with TAVILY_API_KEY=tvly-..., use Last 6 chat history + line-range slices for long files, and click "Ask Jinky to fix diff formatting" on hunk mismatches.',
    example: 'Attach only lines 200–350 instead of a whole 2,800-line file when asking focused questions.',
  },
];

```

## MODEL_AND_ENGINE_LICENSES.md

```text
# Model and engine licence register

Updated: 2026-12-17 (v1.6.116 runtime warning implementation). This is a practical compliance register, not legal advice. A model's code package, model weights, tokenizer, VAE, LoRA, voice pack, dataset and generated output can have different terms. Assess the exact artefact and version actually downloaded or used.

## Status meanings

- **Commercial permitted** — the identified licence permits commercial use, subject to its conditions. This is not a blanket endorsement or a guarantee about output rights.
- **Non-commercial only** — the identified licence expressly limits use to non-commercial purposes. Do not use it for commercial work unless you obtain separate written permission or a different licence.
- **Restrictions apply** — additional obligations or limitations apply; read the linked terms before use.
- **Unverified — do not assume permission** — exact artefact/version or licence has not been verified. Do not redistribute it or rely on commercial permission until verified.

## Reviewed candidates and current integrations

| Feature / component | Code / model / artefact | Current status | Commercial-use assessment | Authoritative source / action |
|---|---|---|---|---|
| UnifiedAudioDeck candidate | Suno Bark software and model | Reviewed candidate; not integrated | **Commercial permitted under MIT**, subject to MIT notice and any separate terms for associated assets. Bark's practical generation and VRAM limits are documented in the roadmap. | [Official Bark repository](https://github.com/suno-ai/bark). Recheck the exact model release before acquisition. |
| UnifiedAudioDeck candidate | Coqui XTTS v2 model weights | Not integrated | **Non-commercial only under CPML**. The model licence restricts commercial use, including generated outputs as stated in the terms. Commercial use requires separate permission. | [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) · [CPML terms](https://coqui.ai/cpml.txt). |
| Jinky voice | Kokoro ONNX runtime, Kokoro model and voice pack | Existing local feature; exact artifact/licence/version audit pending | **Unverified** for the exact files currently configured. Do not infer the runtime package licence covers model weights or voice assets. | Verify the exact upstream repository, release, file hashes and notices before redistribution or commercial-use claims. |
| Jinky voice | Faster-Whisper package and Whisper model files | Existing local feature; exact artifact audit pending | **Unverified as a combined stack**. Package, CTranslate2 conversion and model artefacts must be assessed separately. | Verify exact package versions, model source and licence notices. |
| Music Studio | ACE-Step code, checkpoints and associated assets | Existing integration; exact release audit pending | **Unverified** until code, weights, vocoder and other downloaded assets are mapped to their own terms. | Record exact upstream URLs, revision IDs, hashes and licence files. |
| Music Studio | AudioCraft / MusicGen / AudioGen weights | Existing integration; exact checkpoint audit pending | **Unverified**. Do not assume the code licence grants commercial use of model weights or outputs. | Check the exact Meta model card and model-specific licence for each checkpoint. |
| Music Studio | Demucs package and pretrained separation weights | Existing integration; exact checkpoint audit pending | **Unverified** for the exact package and weights in use. | Check package licence and the selected pretrained model's terms separately. |
| Image Studio / GIF Story / Render Studio | ComfyUI, SD WebUI Forge, SD/SDXL/FLUX/Wan/LTX checkpoints, VAEs, LoRAs, ControlNet and extensions | Existing integrations; per-component audit pending | **Unverified per artefact**. Each checkpoint, adapter, extension and model family can have distinct restrictions. | Maintain a per-file model inventory with exact source, revision, hash and licence. Never infer from the UI or engine licence. |
| Jinky local LLM | Qwen/GGUF models and llama.cpp runtime | Existing integrations; exact model revision audit pending | **Unverified per model and quantisation source** until each model card and redistribution terms are checked. | Record upstream model card, revision, quantizer/source and licence. |
| Hardware telemetry | LibreHardwareMonitor, PresentMon, RTSS integrations | Existing integrations; component-level audit pending | **Unverified in this register**. This does not mean the projects are non-commercial; their exact versions and notices still need recording. | Add upstream repository, version, licence and attribution in the third-party audit. |

## Mandatory rules

1. Before offering a model for download, import, activation or generation, identify the exact model artefact and display its licence status.
2. A **Non-commercial only** model must show a persistent warning before activation and before any commercial-use workflow. Do not silently fall back to it.
3. An **Unverified** artefact must be labelled clearly and must not be presented as commercially cleared. Block automatic downloads/activation until the exact licence is verified or the user explicitly proceeds only where lawful and permitted; user acknowledgement cannot override a licence.
4. Separate software licence, weights licence, dataset/voice asset licence, output terms and redistribution rights.
5. Preserve attribution, notices, source links, version/revision, retrieval date and SHA-256 where available.
6. Re-check terms when the model revision, provider, download source or licence changes. Record the date checked.
7. Never promise that generated content is copyright-free, unique, cleared for a particular use, or safe from third-party claims.
8. Do not bundle or redistribute third-party model weights, voice packs, fonts, checkpoints or binaries unless their terms explicitly permit it.
9. A licence warning is informational; it does not grant permission or replace the original licence.
10. The project must keep local-first processing and explicit user control over voice samples and imported media.

## In-app warning requirements

The model picker, download/install flow, feature Help panel and generation confirmation must expose:
- licence name and SPDX identifier where one exists;
- status badge and plain-language commercial-use explanation;
- direct link to the authoritative licence and model card;
- exact model/version/revision being assessed;
- separate notes for model weights, code, assets and output terms;
- date last checked and a clear unverified warning.

The warning must be visible before download/activation, not only after generation. Keep the register and in-app metadata synchronised.


## Runtime status implementation — v1.6.116

PanelForge now has a conservative shared runtime lookup in `src/utils/modelLicensing.ts` and a reusable warning panel in `src/components/common/ModelLicenseNotice.tsx`.

- Image Studio's Model tab displays the selected checkpoint/UNET/GGUF, active LoRAs, CLIP encoders and VAE.
- GIF Story's ComfyUI model settings modal displays the selected still/video checkpoints or UNETs, LoRAs, CLIP encoders and VAEs.
- Music Studio displays the active AudioCraft MusicGen/AudioGen model or the ACE-Step model reported by its local inventory.
- The lookup recognises only the explicit Bark and XTTS v2 identifiers documented in the registry. Unknown filenames and variants default to **Unverified — do not assume permission**. A family name, filename fragment or engine name never establishes commercial permission.
- The current existing model files in these three workspaces remain Unverified because their exact revisions and hashes have not been audited. This UI is an early warning surface, not a completed per-file legal audit.

**Scope limitation:** v1.6.116 adds selection-time status display. It does not yet provide an exact local file-hash/revision resolver, download/import interception, a global commercial-use mode, or a mandatory generation acknowledgement gate. It does not claim that an unverified model is commercially permitted. These remain compliance follow-up work.

## Additional runtime warning coverage — v1.6.117

The shared warning panel now also covers:
- **Jinkymark Render Studio:** active SD WebUI Forge checkpoint, optional refiner and enabled LoRAs.
- **Jinky local inference:** selected GGUF model and optional vision projector (`mmproj`).
- **Jinky Voice Sidecar:** Kokoro ONNX model, Kokoro voice pack, selected voice preset and Faster-Whisper model.
- **Font Studio:** each catalogue or uploaded font card before activation.

These assets currently display **Unverified — do not assume permission** unless an exact identifier has an explicit reviewed entry. In particular, no Kokoro/Whisper/font/Forge checkpoint/LoRA/GGUF terms are being inferred from package names or general model families. Exact sources, versions, file hashes and separate asset/output terms remain to be audited.
```

## BUILD_ROADMAP.md

```text
# Jinkymark Studio Build Roadmap

Updated: 2026-12-17 03:50 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: NEXT STAGE — requirements and hardware review; implementation not yet approved**

The next development stage after the standalone Music Studio work is Phase 21. Review the existing repository, dependencies, voice-engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before implementation. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.
```

## PROJECT_ISSUES_AND_FIXES.md

```text
# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archives `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` and `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` are committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.

## LIC-002 — Extend runtime licence status to remaining active model and asset selectors

- **Observed gap:** The v1.6.116 shared warning covered Image Studio, GIF Story and Music Studio but not Render Studio, Jinky GGUF/vision, the Kokoro/Whisper voice sidecar or Font Studio.
- **Attempted fix (v1.6.117):** Reused the shared conservative warning panel in Render Studio's active checkpoint/refiner/LoRA controls, Jinky's selected GGUF/mmproj area, the Jinky voice settings card, and each Font Studio card before activation. Updated in-app Help and compliance documentation.
- **Status:** Implemented in GitHub source; no build or Windows runtime validation run. All newly covered third-party assets remain Unverified until exact versions, sources and hashes are audited.
```

## PHASE_DELIVERY_LOG.md

```text
# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).

## v1.6.117 — Extended Runtime Model & Asset Licence Warnings

### Intent
Extend the shared pre-use licence warning system to the remaining active model and asset selectors: Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio.

### Files in this batch
- `src/components/common/ModelLicenseNotice.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No build/lint/runtime tests run. All newly surfaced artefacts remain Unverified pending exact-source audit. Exact snapshots are in the versioned archive; the master archive append remains outstanding under `DOC-ARCH-001`.
```

## README.md

```text
# Jinkymark Studio — Telemetry, Jinky AI & GIF Story

A full-featured PC hardware telemetry monitor, Sensor Panel template designer, 100-state gauge studio, parametric vector bezel customiser, local SDXL render studio (**Jinkymark Render Studio**), **Jinky** local LLM workbench, and **GIF Story Maker** (`C:\PanelForge`).

---

## Key Capabilities

### 1. Live PC Hardware Telemetry & Local Bridge
- **CPU & GPU**: Core/package temperatures, hotspot/VRAM junction temps, clock speeds, utilization percentages, package power, and wattage.
- **Motherboard, Cooling & RAM**: VRM/chipset temps, DIMM usage & thermal telemetry, CPU cooler / case fan / AIO pump RPMs.
- **Power & Storage**: Core voltage, `+12V / +5V / +3.3V` PSU rails, NVMe/SSD temperatures, and SMART health indicators.
- **PC Bridge**: Uses the existing local LibreHardwareMonitor HTTP JSON server through Jinkymark Studio's same-PC relay (`127.0.0.1:8085`), avoiding browser cross-origin restrictions. Enable LibreHardwareMonitor → Options → Remote Web Server → Run. Live sensor views show only readings received from a connected source; missing or stale data is shown as unavailable. Custom HTTP/WebSocket sources remain configurable.

### 2. Visual SensorPanel Designer
- Multi-resolution canvas presets (`2560 × 1440 QHD`, `1920 × 1080 FHD`, `1920 × 480 Case Bar`, `1280 × 800`, `1024 × 600`, `800 × 480`).
- Built-in templates including **Crimson Carbon 1440p** and **Crimson Carbon Blank (Modular 1440p)** where every chassis plate, carbon strip, neon rail, dial bezel, chamber frame, label plate, and hardware icon is independently movable, resizable, and recolorable.
- Drag-and-drop widgets, resize handles, grid snapping, layer Z-order, lock/visibility controls, template JSON export/import, and borderless fullscreen display mode (`Launch Display`).

### 3. 100-State Gauge Studio & 100-Variation Matrix
- Upload numbered image sequences (`0..99` / `0..100` PNG, WebP, SVG) or slice grid sprite sheets (`10 × 10`, etc.) into 101-state gauges.
- **100-Variation Gauge Matrix (`5 × 5 × 2 × 2`)**: Combine 5 geometries (`Full Circle`, `270° Open Arc`, `180° Semi-Circle`, `Horizontal Bar`, `Vertical Pill`), 5 indicator styles (`Solid`, `Gradient`, `Needle`, `Dot Pin`, `Segmented 10/20/100`), 2 scale modes (`Minimal`, `Graduated`), and `Dark/Light` surfaces—plus Traffic-Light thresholds (`0–60` / `61–85` / `86–100`), Eco/Sport/Cyan cluster themes, skeuomorphic bezels, and target benchmark pins.

### 4. Vector & Textures Studio
- **Parametric Vector Bezels & Customiser**: Real-time sliders for outer radius, bevel thickness (`--ring-width`), radial tick marks (`0–100`), chamfered inner rings, CNC corner notches (`0/4/8/12`), metallic sheen, glow intensity (`--glow-intensity`), and CSS-variable theme states (`Dark`, `Light`, `Warning`, `Critical`). Exports **SVG**, **HTML+CSS Variables**, **React TSX**, **Vue SFC**, **Python (.py)** scripts, and **2D DXF** vector files, plus optional AI Bezel Spec prompts via Gemini (`gemini-4-hydrogen`).
- **Jinkymark Render Studio (SDXL & Forge Engine)**:
  - **Advanced Inpainting & Outpainting**: Interactive canvas mask painter (paint/erase/invert/reset/blur), denoising control, and directional `+25%` canvas outpaint expansion.
  - **Seamless Image Prompts**: 4 multi-slot reference inputs supporting IP-Adapter, PyraCanny, Depth, CPDS, or Img2Img weight & stop-at blending.
  - **Multi-Prompt Support**: Simultaneous `BREAK`-separated weighted prompt segments.
  - **Diverse Model Compatibility**: Live checkpoint switcher, LoRA stack with weights, and Refiner checkpoint support.
  - **Customizable Aspect Ratios**: Native SDXL 1MP presets (`1024×1024`, `1344×768`, `1408×640`, etc.) and custom pixel dimensions.
  - **Advanced Style Control**: Style preset chips plus live contrast, saturation, sharpness, CFG, sampler, and scheduler controls.
  - **Prompt Reweighting**: Built-in A1111 `(term:weight)` editor and token badge parser.
  - **High-Quality Face Swapping**: InsightFace / ReActor integration (`CodeFormer` / `GFPGAN` restoration).
  - **Hardware Performance Profiles**: Tuned presets including **RTX 3070 Ti 8GB · SDXL Lightning (6 steps)**.
- **Procedural Surface Textures**: Zero-download local canvas renderer for Brushed Titanium, 3K Carbon Fibre, Knurled Brass, Backlit Glass Pods, and Sci-Fi HUD overlays up to `2560 × 1440 PNG`.

### 5. Font Studio
- Browse, preview, toggle, download, or upload custom `.ttf`, `.otf`, `.woff`, `.woff2` fonts (with built-in LCD/7-segment and monospace telemetry presets).

### 6. Jinky Local Inference
- Open **Jinky** to check the local llama.cpp API, start or stop the service, and have a persistent local conversation with streamed responses.
- Task mode can route questions, explanations, local/web research, plan-only requests, and build/edit planning. Automatic routing uses visible deterministic phrase rules. Optional web search uses server-side **Tavily** only when `TAVILY_API_KEY` is configured in `.env` (restart Jinkymark Studio after editing `.env`; cited sources appear on the reply).
- When Jinky outputs a standalone single-file HTML, HTML/CSS/JS, or SVG app/page, the **Live App Preview** panel automatically opens alongside the conversation (with a sandboxed `<iframe sandbox="allow-scripts allow-forms">` isolated from Jinkymark Studio storage and local APIs), supports Preview/Source tabs, Reload, Copy HTML, Save `.html`, side or bottom docking, drag-resizable width and height, full-viewport Expand/Restore, and Close (`X`).
- Jinky role profiles can be selected automatically or explicitly (request analyst, planner, repository explorer, frontend, backend/sensor, implementer, verifier/reviewer). They are deterministic prompts for one model and do not grant broader workspace access or extra tools.
- Build requests targeting Jinkymark Studio workspace files first return a plan or clarification. After reviewing a plan, the user can explicitly prepare a patch request for selected files; clarification replies must be answered before patch mode is enabled.
- The project browser lets the user select up to five text files under the configured workspace (12,000 characters combined) and attach them to a prompt. It hides known credential locations and filenames, private-key/container formats, binaries, model weights, and downloaded/runtime folders; it cannot detect secrets embedded in otherwise ordinary source files. For complete selected files, Jinky can propose one unified diff affecting only existing selected files. Jinkymark Studio checks each changed path and source hash, previews whether the complete patch applies cleanly, and requires a separate confirmation listing all affected files before writing. File creation/deletion and arbitrary commands are unavailable.
- Default model and runtime paths reference the existing files under `C:\Gina_AI`; Jinkymark Studio does not copy or download the model/runtime. Optional `JINKY_LLAMA_SERVER_PATH`, `JINKY_MODEL_PATH`, `JINKY_PORT`, `JINKY_WORKSPACE_PATH`, and `TAVILY_API_KEY` values can be configured in `.env`.
- The service binds to `127.0.0.1:8080` by default. Its initial launch profile is 28 GPU layers, a 4096-token context, and six CPU threads; these are configured values, not measured performance. The model loads only when **Start Jinky** is selected.
- For a Jinkymark Studio-managed model process, Jinky shows elapsed loading time while the model is starting and records the measured process-to-ready duration when the health endpoint becomes ready.
- Jinky's validation panel can run only the existing `npm run lint` (`tsc --noEmit`) or `npm run build` (`vite build`) scripts after a confirmation. It reports captured output, exit status, and elapsed time, allows cancellation, checks that no pre/post hooks were added, and never installs dependencies or accepts a custom command. The build writes generated output to `dist/`.
- Prompt/output token counts and output speed appear only when llama.cpp reports token usage. Time to first output and total request time are measured in the browser; unavailable metrics are shown as unavailable. Conversation, preview layout, and recent prompts are stored in this browser's local storage.

---

## Windows Setup & Installation (`C:\PanelForge`)

Recommended for **RTX 3070 Ti (8 GB GDDR6X) + Ryzen 5 5600X**:

1. Place this project in `C:\PanelForge`.
2. Double-click **`Install-PanelForge.bat`**. It displays each source URL, download destination, and progress step while installing:
   - System runtime checks (`Node.js LTS`, `Git`, `Python 3.10`)
   - Jinkymark Studio npm dependencies (`node_modules`)
   - **PresentMon 2.6.1 x64** from its official release, with SHA-256 and Windows signature verification, into `tools\PresentMon\`
   - **SD WebUI Forge** cloned from `https://github.com/lllyasviel/stable-diffusion-webui-forge.git` into `forge-webui\`
   - **RealVisXL V4.0 Lightning** (`~6.46 GB`) downloaded from Hugging Face into `forge-webui\models\Stable-diffusion\`
   - Automatic `--api --cors-allow-origins=* --xformers --skip-python-version-check` configuration in `forge-webui\webui-user.bat`
   - Optional **ReActor (InsightFace)** extension clone into `forge-webui\extensions\sd-webui-reactor`
3. Answer `Y` when prompted at the end of the installer—or double-click **`Start-PanelForge.bat`** anytime to launch both SD WebUI Forge (`http://127.0.0.1:7860`) and Jinkymark Studio (`http://localhost:3000`).

---

### Music Studio (Phase 20 · Local Audio)
- **ACE-Step 1.5**: local health/model inventory checks plus asynchronous `/release_task` and `/query_result` jobs for singing (`text2music`), source-track cover (`cover`), continuation (`complete`) and selected-region regeneration (`repaint`). Cover/repaint use an imported source track; continuation passes the source as reference audio. Cover strength and repaint start/end times are configurable. Status checks remain read-only; jobs start only after an explicit user action. Configure `ACESTEP_API_URL` (default `http://127.0.0.1:8001`).
- **AudioCraft**: local MusicGen Small instrumental generation and AudioGen Medium sound effects when weights and Python packages are already installed. On the RTX 3070 Ti 8 GB profile, the 1.5B Medium models are routed to CPU by default to avoid VRAM overcommit; expect slower generation. AudioCraft documents a 16 GB GPU target for AudioGen Medium ([official AudioGen guide](https://github.com/facebookresearch/audiocraft/blob/main/docs/AUDIOGEN.md)).
- **Demucs**: vocals/instrumental stem separation when its checkpoint is already cached locally.
- **Persistent Track Library**: imported audio, generated WAVs and Demucs stems are rediscovered from the local Music Studio storage folder when the workspace reopens. Saved tracks can be selected again as sources for cover, continuation, repaint or stem separation.
- **Sequential GPU use**: only one heavy Music Studio worker runs at a time. Worker logs, job state, cancellation and WAV outputs are shown in the workspace.
- **Offline safety**: workers set Hugging Face/Transformers offline mode. The service can reuse the existing `C:\Gina_AI` Python environment and audio model folder as read-only fallbacks, without copying or modifying Gina files. Missing weights or packages are reported; no automatic downloads or dependency installations occur.
- **Basic & Expert workspaces**: Basic keeps the common prompt, presets and duration controls compact; Expert exposes engine/model selection, vocal detail, negative style, guidance and temperature.
- **Musical presets**: Text to Song provides 24 genre presets, 16 mood presets, 12 vocal-style presets and 8 BPM presets. The Instrumental-only toggle clears lyrics and routes the request to MusicGen rather than the ACE-Step singing path.
- **AI Lyrics Generator**: creates original lyrics through the currently configured local Jinky/llama-server model, using the active model and sampling profile. Jinky must already be running; no cloud model, API key or external lyric service is used. Generated lyrics can be edited and sent directly to ACE-Step singing.
- **Source-audio workflows**: Open **Song Cover**, **Extend**, or **Edit**, import a source track in Track Library, select it in the task panel, enter the desired musical direction, then start the job. Song Cover uses ACE-Step `cover` with adjustable source influence; Extend uses `complete` with the source as reference audio; Edit uses `repaint` with explicit start/end seconds. These tasks use the existing local ACE-Step API and its server-side file path access. ACE-Step does not expose cancellation in the current API contract. The task routes are implemented in source; Windows runtime confirmation remains pending.

---

## Development Order & Deferred Video Studio
- **Video Studio (Phase 19) is on standby and is the final implementation stage.** It will not be built until the other phases are implemented/reviewed and a separate hardware-limit discussion is completed. The design must account for the RTX 3070 Ti 8 GB + Ryzen 5 5600X baseline, realistic clip duration/resolution/FPS limits, segmented long-video workflows, VRAM/RAM peaks, CPU fallback, disk usage and OOM recovery. No Video Studio model/dependency downloads or implementation are authorised while it is on standby.
- **Next planned stage: Phase 21 Voice Audio Generation.** The existing Jinky Voice Mode already uses CPU-only Kokoro TTS and Faster-Whisper STT; the planned standalone UnifiedAudioDeck is not yet implemented. Bark's official MIT model is a short-segment candidate with small-model/offload options for 8 GB cards. XTTS v2 weights use CPML, which restricts model and output use to non-commercial purposes. Confirm licence compatibility before selecting XTTS. Voice engines must not be assumed to run concurrently on the 8 GB GPU; preserve local-only voice samples.

## Automatic AI Change Tracking
Every code change in this project is logged with version numbers, explanations, and exact code in **`PROJECT_CHANGELOG.md`** (enforced via **`AGENTS.md`**).


---

## Licensing, third-party components & usage rights

- **PanelForge application source:** MIT License — see [LICENSE](LICENSE).
- **Original project documentation and Help text:** Creative Commons Attribution 4.0 — see [documentation licence](LICENSES/DOCUMENTATION-LICENSE.md).
- **AI models, weights, voice packs, fonts, extensions and other third-party components:** each keeps its own terms. See the [model and engine licence register](MODEL_AND_ENGINE_LICENSES.md) and [third-party notices](THIRD_PARTY_NOTICES.md).
- **Generated media and user inputs:** see [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md).
- **Privacy and data handling:** see [Privacy and Data Handling](PRIVACY_AND_DATA_HANDLING.md).
- **Security reporting:** see [SECURITY.md](SECURITY.md).

A public repository or MIT-licensed application does not make every bundled, downloaded or connected model commercially usable. Check the exact model and asset licence before use. Unverified components are not commercially cleared. XTTS v2 is non-commercial only under CPML.


### Runtime model licence warnings

Image Studio, GIF Story's ComfyUI model settings, and Music Studio now display a licence status for the selected model artefacts before the user proceeds. Exact canonical Bark and XTTS v2 identifiers are recognised; unknown model files remain **Unverified — do not assume permission**. This first warning layer is not an exact hash/revision audit and does not yet intercept downloads/imports or gate generation. Check [MODEL_AND_ENGINE_LICENSES.md](MODEL_AND_ENGINE_LICENSES.md) for scope and outstanding audits.

### Extended runtime licence warnings (v1.6.117)

The same conservative status panel now also appears in Jinkymark Render Studio for the active checkpoint/refiner/LoRAs, in Jinky for the selected GGUF and optional vision projector, in the Jinky Voice Sidecar for Kokoro/Whisper model and voice assets, and on each Font Studio card before activation. These assets remain Unverified until their exact upstream sources, versions and hashes are checked. The UI does not itself grant commercial permission.
```

## PROJECT_FEATURE_CATALOG.md

```text
# Jinkymark Studio Master Feature & Command Catalog

Updated: 2026-12-16

Complete offline reference of every workspace, widget, bezel/frame element, hardware sensor category, Jinky task intent & specialist role, GIF Story Maker pipeline, slash command, backend API route, launcher script, and common troubleshooting playbook in **Jinkymark Studio** and **Jinkymark Render Studio**.  
*(Synced with `src/data/featureCatalog.ts` powering the in-app `? Help` drawer.)*

---

## 1. Workspaces & Core Views

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Music Studio** | Local-first music generation, sound effects, stem separation, source-audio transformation and track library | Connects read-only for ACE-Step health/inventory and uses local release_task/query_result tasks for singing (`text2music`), cover (`cover`), continuation (`complete`) and region replacement (`repaint`). Cover and repaint use an imported source via `src_audio_path`; continuation uses `reference_audio_path`. Cover strength and repaint start/end controls are exposed. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 BPM presets, plus an Instrumental-only toggle that routes to MusicGen. Basic keeps common controls compact; Expert exposes engine/model, vocal, negative-style, guidance and temperature controls. Discovers local MusicGen/AudioGen weights, routes 1.5B Medium models to CPU on the RTX 3070 Ti 8 GB profile, reuses Gina Python/model paths read-only when present, and runs one heavy local job at a time. Imported audio, generated WAVs and stems are rediscovered from local project storage when Music Studio reopens and can be selected again as source tracks. Offline mode prevents model downloads. | Import audio in Track Library. For Song Cover, Extend or Edit, select the imported source, set the relevant controls, describe the musical direction and start the ACE-Step task. Use Text to Song's genre/mood/vocal/tempo presets or enable Instrumental only to bypass singing; Sound Effects and Stem Separator remain available for the other workflows. Monitor the current job and Live Action Feed. | Create a cover from an imported WAV, continue a track using ACE-Step `complete`, or regenerate only a 30–45 second section with `repaint`. MusicGen Small instrumentals and cached Demucs separation remain available. |
| **Sensor Panel -> Designer** | Interactive drag-and-drop canvas editor (inside **Sensor Panel**) | Sizes dashboards for desktop monitors or USB/HDMI case LCDs, binds live hardware sensors, converts units/thresholds, layers frames/decals/Telemetry Pods, persists custom templates to IndexedDB, and exports/restores full `.panelforge-workspace.json` backups | Pick a template or theme/resolution preset, drop elements, Quick Adds, or 1-click **Telemetry Pods**, move/resize on canvas, and use **Backup Workspace** / **Restore Workspace** in **Templates** | Choose `1920x480` case bar, toggle `Snap 8px`, drop a `CPU Core Pod`, and back up the full workspace |
| **Display Window** | Dedicated popup telemetry monitor window | Renders the active Designer template cleanly without chrome using independent polling loops, hover-revealed **Page Cycler HUD** (`Prev`/`Next`/auto-cycle `10s–60s` + `ArrowLeft`/`ArrowRight`), and Windows `SetWindowPos` stay-on-top pinning | Click **Open Display Window** in the top bar, drag the popup onto a secondary monitor, hover top-left to switch or auto-cycle pages, and toggle Always on Top | Cycle between `CPU/GPU Monitor` and `Storage & Network` every `20s` on a `1280x400` chassis LCD |
| **Sensor Panel -> Sensors** | Live hardware sensor table, threshold alert editor & CSV exporter | Shows real-time Current, Min, Max, Average, unit, status, source provenance, and update timestamp for all built-in and dynamically discovered LHM/RTSS sensors, plus custom **Live Threshold Alert Rules** | Search or filter by category tab, expand **Live Threshold Alert Rules** to add warn/crit bounds (lighting crisp widget alert rims without opaque fills), switch network units (`KB/s`/`Mbps`/`MB/s`), or **Export CSV** | Add a `cpu.package_temp` rule with `Warn >= 80°C`, `Crit >= 90°C` |
| **Sensor Panel -> Gauge Studio** | 100-State Gauge Browser, Matrix Builder & Slicer | Generates 100 native SVG gauge packs (5 geometries × 5 indicators × 2 scales × 2 themes, transparent by default) or slices 101-frame image sequences & sprite sheets | Select any pack to scrub states `0–100`, configure the Matrix Builder, or drop ordered PNG frames / sprite sheets and click **Add to Active Panel** | Build a `270° Arc + Gradient + Traffic-Light + Transparent` pack |
| **Sensor Panel -> Vector & Textures** | Three-tab panel asset studio | Combines Parametric Vector Bezels (SVG/CSS/React/Vue/Python/DXF + 101-state export), **Jinkymark Render Studio** (SD WebUI Forge), and Procedural Raster Textures | Design notched/ticked bezels in **Vector Bezel**, render local SDXL backdrops or transparent PNG decals (**Cutout & Add Layer**) in **Jinkymark Render Studio**, or paint brushed metal/carbon plates | Bake a custom notched dial bezel into a 101-state gauge pack |
| **Jinkymark Render Studio** | Local SDXL / SD 1.5 Diffusion UI backed by **SD WebUI Forge** | Runs txt2img, interactive canvas Inpainting & Outpainting, multi-prompt `BREAK` blending, A1111 `(term:weight)` reweighting, 4-slot ControlNet/IP-Adapter Image Prompts, LoRA stacks, InsightFace ReActor swap, live measured `it/s` + ETA polling, and **Cutout & Add Layer** transparent background removal | Launch Forge with `--api`, click **Connect** (`http://127.0.0.1:7860`), select a profile (`RTX 3070 Ti 8GB · SDXL Lightning`), click **Generate**, then **Cutout & Add Layer** (`Tol`) or **Set Panel Background** | Render a `1024x1024` emblem and drop it transparently with `Cutout & Add Layer` |
| **Image Studio** | Top-level ComfyUI + Local Vision generation workspace | Combines 4-Tab Settings (`Setting`/`Style`/`Model`/`Advanced`), 5 Performance Presets, 14 Aspect Ratios, 109 curated visual styles across 11 categories, Checkpoint/UNET/GGUF lanes tuned for RTX 3070 Ti (8 GB), Multi-LoRA stack, 4-Slot References (`ImagePrompt`/`FaceSwap`/`PyraCanny`/`CPDS`), Vary & Upscale, Interactive Inpaint Canvas, Qwen/Gemma Vision **Describe Image**, Flat Background Remover, Clickable History Strip, Live VRAM History Graph, and Docked Live Action Feed | Open **Image Studio**, start ComfyUI, compose a prompt, adjust presets/styles/model lane, optionally paint an Inpaint mask or stage Reference slots, and click **Generate Image** | Describe an uploaded photo via local Vision GGUF, pick `Transparent Cutout` + `BG Remover`, and insert as a Designer layer |
| **GIF Story Maker** | ComfyUI + FFmpeg AI Storyboard & Animation Studio | Generates keyframe stills, animates shots with Wan 2.1 I2V + RIFE optical flow, measures real `it/s` + step ETA in the Monitor & Live Action Feed, and exports multi-panel GIF / MP4 / APNG timelines | Open **GIF Story**, start ComfyUI, compose prompts or **Script-to-Storyboard**, monitor live `it/s`, and click **Queue Render** | Animate a beat with **Final Frame I2V**, inspect live `s/it` + ETA, and export a target-MB GIF |
| **Sensor Panel -> Font Studio** | Curated Google Fonts & local font manager | Activates typography fonts across both Designer and Display Window, and stores uploaded `.ttf`/`.otf`/`.woff2` files in IndexedDB | Toggle **Active in Designer** on any catalog font or upload local font files | Enable `Chakra Petch` or `Orbitron` for digital sensor readouts |
| **Sensor Panel -> PC Bridge** | Hardware telemetry & FPS capture bridge settings | Configures LibreHardwareMonitor HTTP relay / WebSocket polling, tests JSON payloads safely, edits LHM label mappings (`gpu.vram_used`/`gpu.vram_free`), and switches live FPS capture between RTSS Shared Memory and PresentMon | Run LHM Remote Web Server on port `8085` and RTSS in the tray; check live mapped readings or switch to PresentMon + target PID | Keep `/api/telemetry/librehardwaremonitor` at `1000 ms` poll and RTSS auto-follow |
| **Jinky Local AI** | On-device `llama.cpp` (GGUF) workspace | Launches/monitors `llama-server.exe` with configurable **Launch Profile** (`n_ctx`, GPU layers `-ngl`, CPU threads, `--flash-attn`, and multimodal `--mmproj`), switches GGUF models, tracks `/slots` context occupancy, runs unified diff previews & SHA-256 verified patches, renders interactive HTML/SVG previews, and runs Tavily/slash tools | Expand **Launch Profile & Vision (`--mmproj`)**, select a local GGUF, click **Start Jinky**, pick Intent & Role, optionally attach files or line ranges, and review any diff before applying | Load `qwen2.5-coder-7b-instruct-q5_k_m.gguf` (`8192` ctx + Flash Attention), attach `src/App.tsx`, and run **Plan** |
| **Unified Debug Log Bar** | Pinned bottom diagnostics bar & drawer | Streams redacted backend ring-buffer logs (500 entries + `logs/panelforge-debug.log`) and browser errors for `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `GIF Story / ComfyUI`, `FFmpeg Export`, `Slash Scraper`, and `Workspace Patch` | Click **Expand** in the footer, filter by subsystem/severity or search, copy errors cleanly with **Copy Errors Only**, or download a redacted **Support Bundle** | Filter `GIF Story / ComfyUI` or `Error` after a render timeout and click **Copy Errors Only** |
| **Offline Help Drawer (`? Help`)** | Top-bar searchable offline reference drawer | Searches this entire catalog locally using 0 AI tokens and zero permanent canvas space | Click **? Help** in the top navigation bar or press `Esc` to close | Search `"RTSS"`, `"/deals"`, or `"Transparent"` |

---

## 2. Designer Widgets, Bezels, Frames & Trim

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **100-State Gauge (`custom_gauge`)** | Discrete 101-frame SVG/PNG/WebP gauge | Maps sensor range `[minVal, maxVal]` smoothly to frames `0..100` with optional numeric value overlay | Add **100-State Gauge**, pick a pack in Inspector, bind sensor, and toggle **Show Numeric Overlay** | Traffic-light 270° arc bound to `cpu.package_temp` |
| **Radial Gauge (`radial_gauge`)** | Dynamic SVG arc/needle gauge | Renders `180°`, `270°`, or `360°` arcs with Solid, Gradient, Tapered Needle, Floating Dot, or Segmented (`10/20/100` ticks) plus Traffic-Light zones and Target Pin | Add **Radial Gauge**, set Arc Sweep & Indicator, and optionally bind a secondary comparison sensor | `270°` Segmented GPU Temp gauge with `75%` target pin |
| **Multi-Ring HUD (`multi_ring`)** | Triple concentric SVG progress dial | Tracks up to 3 independent live sensors simultaneously (Outer, Middle, Inner rings) | Bind Primary, Middle Ring, and Inner Ring sensors in Inspector | Outer: GPU Load, Middle: VRAM %, Inner: GPU Core Temp |
| **Sensor Value (`sensor_value`)** | Numeric readout widget | Displays live sensor values with selectable decimal precision, Seven-Segment glow mode, and unit conversions (`°C/°F`, `MHz/GHz`, `KB/s/Mbps/MB/s`, `GB/MB`) | Place widget, bind sensor, and toggle **Seven-Segment Glow Style** or conversion units | `gpu.fps` rendered in bright 48px red Chakra Petch |
| **Date & Time (`datetime`)** | Local system clock & calendar block | Displays Windows host date, time, or both in `12h` or `24h` and `DMY/MDY/YMD/Local` formats | Place **Date & Time**, choose Display & formats | Top-bar `24h` time + short date stamp |
| **Progress Bar (`sensor_bar`)** | Linear fill bar meter | Fills horizontally proportionally to sensor min/max range using warn/critical threshold colors | Bind `ram.usage_pct` or `cpu.total_load` and configure min/max bounds | Memory load bar under CPU diagnostics |
| **History Graph (`sensor_graph`)** | Live timestamped Line/Area/Bar chart | Plots `15s`–`300s` windows horizontally or vertically with smoothing, grid divisions, threshold bands, and up to 2 normalized comparison traces | Select Chart Style, Orientation, History Window, and optional Second/Third comparison sensors | `60s` GPU FPS Area chart + GPU Power trace |
| **Bar Histogram (`sensor_histogram`)** | Column histogram spectrum widget | Renders vertical/column telemetry bars across sensor history | Bind CPU Load or Frame Time and size to fit sub-panels | Narrow CPU load histogram column |
| **Fan / Pump RPM (`fan_rotor`)** | Animated impeller & tachometer widget | Rotates smoothly in proportion to real live RPM readings; stops/marks unavailable when RPM is absent | Bind `fan.pump_rpm` or `fan.radiator_rpm` | AIO Pump tachometer inside cooling section |
| **Dot-Matrix Grid (`dot_matrix`)** | Segmented LED dot readout block | Displays live metric percentage as a crisp LED matrix array | Bind `cpu.total_load` or `gpu.load` | Retro amber/red LED matrix bar |
| **Drive SMART (`drive_block`)** | Storage capacity & temperature summary | Displays NVMe/SATA temperature and used capacity | Bind `drive.nvme1_temp` / `drive.nvme1_used` | Dual NVMe stack at bottom right |
| **Structural Frames (`panel_box`)** | Native procedural bezels, plates & trim | Draws transparent-center or textured frames (`chamfer`, `dial_bezel`, `chassis_plate`, `carbon_strip`, `neon_rail`, `divider_line`, `bezel`, `glass`, `rect`, plus Phase 14 brackets/hex/rivets/headers/LED double-rim) | Add from **Bezels, Frames & Trim**, lower `zIndex` behind gauges, and customize fasteners, chamfer, and rim thickness | Brushed chassis frame enclosing GPU + VRAM widgets |
| **Static Text, Label Plate, Icon & Image** | Annotations, section headers, SVG icons & decals | Renders custom text, chamfered header tags (`label_plate`), crisp vector PC icons (`hardware_icon`), and PNG/SVG decals/backgrounds with alpha background removal | Add from Designer sidebar; use **Replace / Swap Image** on any existing image/plate without moving coordinates | Swap a preset background plate while preserving widget alignment |

---

## 3. Sensor Categories & Built-in Normalization

| Category | Built-in Sensor IDs | Notes & Live Source |
| --- | --- | --- |
| **CPU** | `cpu.package_temp`, `cpu.ccd1_temp`, `cpu.total_load`, `cpu.package_power`, `cpu.core_clock`, `cpu.voltage` | Fed via LibreHardwareMonitor (`/api/telemetry/librehardwaremonitor`) + host OS CPU load delta |
| **GPU** | `gpu.core_temp`, `gpu.hotspot_temp`, `gpu.memory_temp`, `gpu.load`, `gpu.vram_used`, `gpu.vram_free`, `gpu.vram_pct`, `gpu.power`, `gpu.core_clock`, `gpu.mem_clock`, `gpu.voltage`, `gpu.fan_rpm`, `gpu.fps`, `gpu.frametime` | GPU sensors from LHM; `gpu.fps` and `gpu.frametime` exclusively from real RTSS Shared Memory or PresentMon ETW |
| **Motherboard** | `mobo.temp`, `mobo.vrm_temp`, `mobo.chipset_temp` | Fed via LHM SuperIO / Nuvoton / ITE motherboard sensor nodes |
| **System Memory** | `ram.usage_pct`, `ram.used_gb`, `ram.available_gb`, `ram.clock_mhz` | Fed via LHM Memory + Generic Host Memory |
| **DIMM** | `dimm.a2_temp`, `dimm.b2_temp` | Individual SPD DDR4/DDR5 DIMM temperature sensors when exposed by motherboard/LHM |
| **Cooling & Fans** | `coolant.temp`, `fan.pump_rpm`, `fan.radiator_rpm`, `fan.intake_rpm`, `fan.exhaust_rpm` | Maps LHM fan/pump tachometers; unsupported sensors remain explicitly `Unavailable` |
| **Power & Rails** | `psu.total_power`, `psu.rail_12v`, `psu.rail_5v`, `psu.rail_3v3` | Derived or motherboard-exposed voltage rails & power sensors |
| **Storage & SMART** | `drive.nvme1_temp`, `drive.nvme1_used`, `drive.nvme2_temp`, `drive.nvme2_used` | Reads NVMe/SATA temperatures and derives Used % from Available Space when reported by LHM |
| **Network** | `net.down_mbps`, `net.up_mbps` | Normalized from LHM stable raw `B/s` fields; convertible per-widget between `Mbps`, `MB/s`, and `KB/s` |
| **Dynamic (`lhm.*`)** | Auto-discovered hardware sensors | Every extra numerical LHM sensor node appears under its hardware category without guessing |

---

## 4. Jinky Task Modes & Specialist Role Profiles

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Auto Route** | Deterministic heuristic router | Inspects prompt keywords, `/` commands, and attached files to choose the leanest Task Mode automatically | Leave on **Auto route** for everyday prompts; override manually when forcing Research or Plan | `"Why did FPS drop?"` -> `Explanation` |
| **Question** | Lightweight Q&A intent | Answers direct coding or general questions with compact prompt framing and zero repository edit overhead | Select **Question** for fast explanations or snippets | `"What does RTSS 0x0000DEAD mean?"` |
| **Explanation** | Architectural & trace breakdown | Explains file behavior, bugs, or flows grounded strictly in visible files or conversation | Attach a file or line slice and choose **Explanation** | `"Trace lines 200-320 of server.ts"` |
| **Research** | Tavily web-grounded mode | Runs server-side Tavily search (when `TAVILY_API_KEY` is configured in `.env`), appends untrusted citations, and shows verified source links | Toggle **Web search (Tavily)** or pick **Research** for up-to-date facts | `"Latest Llama.cpp Gemma 4 release notes"` |
| **Plan Only** | Design & diff planning mode | Outputs a step-by-step technical plan without proposing or applying file edits | Pick **Plan** before requesting multi-file code changes | `"Plan how to add a new sensor category"` |
| **Build / Edit Plan** | Controlled patch & code mode | Clarifies ambiguity or proposes a plan first, then unlocks **Prepare patch for selected files**, git preflight, and user-confirmed patch apply | Select complete (non-sliced) workspace files, review Plan, click **Prepare patch**, inspect unified diff, then **Apply reviewed patch** | Modify `src/App.tsx` safely with SHA-256 lock verification |
| **Role Profiles (7)** | `Analyst`, `Planner`, `Explorer`, `Frontend`, `Backend/Sensor`, `Implementer`, `Verifier/Reviewer` | Focuses single-GGUF system rules—e.g. `Verifier/Reviewer` enforces `PF-007` exact execution traces and zero false-positive verdicts | Keep **Automatic role** or force **Verifier / reviewer** to audit a patch/snippet | Audit `fetchWithRetry` with **Verifier / reviewer** |

---

## 5. Jinky Slash Commands (`scraper.ts`)

| Command | Syntax | What it does | Output & Cost | Example |
| --- | --- | --- | --- | --- |
| **`/deals`** | `/deals <query> [--max GBP] [--min GBP] [--pages N] [--auction]` | Searches `ebay.co.uk` ending-soonest GBP listings (price + P&P) using isolated headless Edge/Chrome Playwright | Markdown table + top listing links; Jinky summarizes concisely | `/deals rtx 3070 ti --max 350` |
| **`/sold`** | `/sold <query> [--pages N]` | Scrapes eBay UK completed/sold listings and computes real average, median, min, and max GBP prices | Summary stats + sample sold Markdown table | `/sold ryzen 5 5600x` |
| **`/compare`** | `/compare <url1> <url2> [url3]` | Fetches 2–3 product URLs (SSRF-guarded) and compares title, brand, currency/price, and availability via JSON-LD | Side-by-side Markdown comparison table | `/compare https://... https://...` |
| **`/scrape`** | `/scrape <url>` | Extracts schema.org metadata, headings, and clean body text from any public `http(s)` webpage | Clean structured snippet (max ~5,500 chars) | `/scrape https://nodejs.org/en/about` |
| **`/table`** | `/table <url>` | Extracts structured HTML `<table>` elements into clean Markdown tables | Markdown tables (up to 4 tables, 30 rows each) | `/table https://en.wikipedia.org/...` |
| **`/docs`** | `/docs <url>` | Strips navbars/sidebars/footers to extract main `<article>` / `<main>` technical documentation & code blocks | Clean docs excerpt ready for Jinky | `/docs https://react.dev/reference/react/useMemo` |
| **`/releases`** | `/releases <owner/repo> [--limit N]` | Fetches real GitHub Releases Atom XML feed (`github.com/<owner>/<repo>/releases.atom`) | Latest tags, release dates, and summaries | `/releases ggml-org/llama.cpp --limit 5` |
| **`/lhm`** | `/lhm [filter] [--ask <question>]` | Queries live LibreHardwareMonitor (`:8085`) directly; `--ask` sends live sensor readings to Jinky | **0 LLM tokens** offline standalone; optional AI diagnostics with `--ask` | `/lhm gpu --ask why is hotspot high?` |
| **`/fps`** | `/fps [--ask <question>]` | Reads live RTSS Shared Memory / PresentMon FPS & frametime status directly without starting Jinky | **0 LLM tokens** offline standalone; optional AI commentary with `--ask` | `/fps` |
| **`/forge`** | `/forge [--ask <question>]` | Probes SD WebUI Forge (`:7860`) active checkpoint, sampler, VAE & live progress directly | **0 LLM tokens** offline standalone; optional AI help with `--ask` | `/forge` |
| **`/help-scrape` (`/?`)** | `/help-scrape` or `/?` | Prints the built-in Slash Command cheat sheet directly in Jinky Chat | **0 LLM tokens** — works even if `llama-server.exe` is stopped | `/?` |

---

## 6. Local Backend API Routes (`server.ts`)

| Route | Method | Protection | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns server status, Gemini key status (boolean only), and port health |
| `/api/telemetry/librehardwaremonitor` | `GET` | Local | Relays `http://127.0.0.1:8085/data.json` + host CPU delta load |
| `/api/telemetry/fps/status` | `GET` | Localhost | Returns current FPS provider (`rtss` / `presentmon`), live FPS, frame time, and hooked apps |
| `/api/telemetry/fps/provider` | `POST` | Localhost | Switches between `rtss` and `presentmon` or locks an RTSS target PID |
| `/api/telemetry/presentmon/*` | `GET`/`POST` | Localhost | Lists Windows processes and starts/stops `PresentMon-2.6.1-x64.exe` |
| `/api/display/topmost` | `POST` | Localhost | Pins/unpins the Jinkymark Studio Display popup window above fullscreen apps via Win32 API |
| `/api/local-sd/ping` · `set-model` · `generate` · `progress` | `POST` | Local | Connects to local SD WebUI Forge (`:7860`), switches checkpoints, proxies generation, and polls live step/ETA/`it/s` progress |
| `/api/image-studio/*` | `GET`/`POST` | Local / Localhost | Catalogs ComfyUI checkpoints/UNETs/GGUFs/CLIPs/VAEs/LoRAs, streams live SSE WS previews & `it/s`, executes workflows, purges VRAM, and runs local Vision `--mmproj` `/describe` |
| `/api/gif-story/*` | `GET`/`POST` | Local / Localhost | Orchestrates ComfyUI lifecycle, VRAM purge, FFmpeg scene split/mux/render queue, live SSE progress & measured `it/s`, and `Force Reset` recovery |
| `/api/gemini/bezel` | `POST` | Public | Calls server-side `@google/genai` (`GEMINI_API_KEY`) to propose parametric bezel specs |
| `/api/jinky/status` · `start` · `stop` · `select-model` · `chat` | `GET`/`POST` | Localhost | Manages `llama-server.exe`, discovers GGUFs, polls `/slots`, streams completions, runs Tavily/slash tools |
| `/api/jinky/workspace/*` · `patch/*` · `validate` | `POST` | Localhost | Browses workspace (secrets/binaries excluded), reads line slices, checks diffs (`git apply --check`), applies SHA-256 locked patches, and runs `npm run lint`/`build` |
| `/api/scrape-commands` · `/api/scrape` | `GET`/`POST` | Localhost | Lists registered slash commands and executes standalone `scraper.ts` lookups |
| `/api/debug/logs` · `client-error` · `clear` · `support-bundle` | `GET`/`POST` | Localhost | Manages the redacted 500-entry ring buffer, disk log (`logs/panelforge-debug.log`), and JSON bundle download |

---

## 7. Scripts & Companion Tools

| File | Purpose | Notes |
| --- | --- | --- |
| **`Install-PanelForge.bat`** | First-time Windows installer (`C:\PanelForge`) | Installs/verifies Node, Git, Python, `npm install`, SD WebUI Forge + pinned venv constraints (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`), and `RealVisXL_V4.0_Lightning.safetensors` |
| **`Start-PanelForge.bat`** | Daily Windows launcher | Verifies all `package.json` dependencies in `node_modules`, optionally starts SD WebUI Forge (`--api --medvram-sdxl --xformers`), launches Jinkymark Studio (`tsx server.ts`), and opens `http://127.0.0.1:3000` once HTTP 200 responds |
| **`tools/jinky_voice_chat.py`** | Optional offline CPU voice interface for Jinky | Connects `faster-whisper` (CPU `int8`) + `kokoro-onnx` (CPU) to Jinky's `llama-server.exe` with `USE_MIC` text/voice toggle so 100% of RTX 3070 Ti VRAM remains dedicated to the GGUF |
| **`tools/PresentMon/PresentMon-2.6.1-x64.exe`** | Portable ETW FPS fallback | Used only when `PresentMon (ETW)` is selected in PC Bridge |

---

## 8. Troubleshooting Playbook

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sensors show `Unavailable` | LHM Remote Web Server is off or stopped | Open LibreHardwareMonitor -> **Options -> Remote Web Server -> Run** on port `8085`, then verify PC Bridge is connected |
| RTSS shows `Inactive (0x0000DEAD)` | RTSS isn't running or another tool locks the dead map | Launch **RivaTuner Statistics Server** or **MSI Afterburner**, set **Application detection level** to `Low` or `Medium`, and click **Refresh RTSS** |
| PresentMon reports ETW access denied | Windows user lacks Performance Log Users permissions | Add your user via `lusrmgr.msc -> Performance Log Users`, re-login, or run `Start-PanelForge.bat` as Administrator |
| Tavily Web Search shows `HTTP 401` | `.env` missing or key quoted/malformed | Copy `.env.example` to `.env`, set `TAVILY_API_KEY=tvly-...` without quotes/spaces, and restart Jinkymark Studio |
| Jinky context hits `>92% High pressure` | Large attached files + long multi-turn history exceed `n_ctx` (`4096`) | Switch history cap to **Last 4** or uncheck history, or use **Optional line range slice** when reading huge files |
| Unified diff `git apply --check` fails | Line numbers or whitespace shifted in model diff | Click **Ask Jinky to fix diff formatting** and ensure complete (non-sliced) files are attached |


---

## Licensing & usage rights (project-wide Help reference)

| Feature area | What licence information applies | Where to check |
|---|---|---|
| Image Studio / Jinkymark Render Studio | Check each checkpoint, VAE, LoRA, ControlNet, extension and reference asset. Engine and model licences are separate. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| GIF Story Maker / future Video Studio | Check each image/video model, adapter, interpolation model, font, soundtrack and source clip. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) and [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md) |
| Music Studio | Check ACE-Step, MusicGen/AudioGen, Demucs weights, source audio, lyrics and samples separately. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Jinky voice / future UnifiedAudioDeck | Check TTS/STT software, model weights and voice packs independently. XTTS v2 is non-commercial only under CPML. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Jinky local LLM | Check the exact model card, revision, quantisation source and redistribution terms. | [Model and Engine Licence Register](MODEL_AND_ENGINE_LICENSES.md) |
| Sensor Panel / Font Studio | Check third-party telemetry tools, fonts and imported graphics. | [Third-party Notices](THIRD_PARTY_NOTICES.md) |
| All features | Generated output and imported media can have independent rights; local processing does not automatically grant commercial rights. | [Output and Content Rights](OUTPUT_AND_CONTENT_RIGHTS.md) |

**Warning rule:** Commercial status must be visible before a model is downloaded or activated. `Unverified` is not the same as commercially permitted. A user's acknowledgement cannot override the model's licence.


## Runtime model licence status (v1.6.116)

Image Studio's Model tab, GIF Story's ComfyUI model settings modal, and Music Studio show a shared licence warning for the active model artefacts. The lookup is exact-identifier-only and defaults all unknown model filenames to **Unverified — do not assume permission**. This is not an exact file-hash/revision audit, and it does not yet intercept downloads/imports or require a generation acknowledgement. See `MODEL_AND_ENGINE_LICENSES.md` for the remaining work.

## Extended runtime model and asset licence status (v1.6.117)

Jinkymark Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio now reuse the shared conservative licence warning component. Unknown model files, fonts, voice packs and projectors remain **Unverified — do not assume permission**. Exact source/revision/hash audits, download/import interception and generation acknowledgement are still outstanding.
```
