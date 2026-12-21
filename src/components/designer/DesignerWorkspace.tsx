import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  Check,
  Circle,
  Clock,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Fan,
  Gauge,
  Grid,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Square,
  Tag,
  Target,
  Trash2,
  Type,
  Unlock,
  Upload,
} from 'lucide-react';
import { SENSOR_DEFINITIONS, SENSOR_MAP } from '../../engine/telemetryEngine';
import {
  CustomFontRecord,
  CustomGaugePack,
  HardwareIconName,
  PanelBoxStyle,
  PanelTemplate,
  PanelWidget,
  WidgetFontFamily,
  WidgetType,
} from '../../types/panel';
import { SensorCategory, TelemetrySnapshot } from '../../types/telemetry';
import { HARDWARE_ICON_OPTIONS } from '../widgets/HardwareIcons';
import { WidgetRenderer } from '../widgets/WidgetRenderer';
import { removeUniformImageBackground } from '../../utils/backgroundRemoval';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

interface DesignerWorkspaceProps {
  templates: PanelTemplate[];
  activeTemplate: PanelTemplate;
  liveTemplate: PanelTemplate;
  onSelectTemplate: (id: string) => void;
  onSelectLiveTemplate: (id: string) => void;
  onUpdateTemplate: (template: PanelTemplate) => void;
  onSaveTemplate: (template: PanelTemplate) => Promise<void>;
  onCreateNewTemplate: () => void;
  onDuplicateTemplate: () => void;
  onDeleteTemplate: (id: string) => void;
  onImportTemplateJson: (template: PanelTemplate) => void;
  onExportWorkspace: () => void;
  onImportWorkspace: (rawText: string) => Promise<string>;
  telemetry: TelemetrySnapshot;
  gaugePacks: CustomGaugePack[];
  onOpenGaugeStudio: () => void;
  activeFonts: CustomFontRecord[];
  onOpenFontStudio: () => void;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

const RESOLUTION_PRESETS = [
  { label: '3840 × 1100 (14" Stretched Bar LCD)', w: 3840, h: 1100 },
  { label: '3440 × 1440 (21:9 UWQHD)', w: 3440, h: 1440 },
  { label: '2560 × 1440 (16:9 QHD)', w: 2560, h: 1440 },
  { label: '1920 × 1080 (16:9 FHD)', w: 1920, h: 1080 },
  { label: '1920 × 720 (Wide Case LCD)', w: 1920, h: 720 },
  { label: '1920 × 480 (8.8" Case Bar)', w: 1920, h: 480 },
  { label: '1280 × 800 (10" Case Screen)', w: 1280, h: 800 },
  { label: '1280 × 400 (Long Case Bar)', w: 1280, h: 400 },
  { label: '1024 × 600 (7" LCD Panel)', w: 1024, h: 600 },
  { label: '800 × 480 (5" Sensor LCD)', w: 800, h: 480 },
  { label: '480 × 1920 (Vertical Case Strip)', w: 480, h: 1920 },
  { label: '1440 × 2560 (Vertical 1440p)', w: 1440, h: 2560 },
];

const CATEGORIES: SensorCategory[] = [
  'CPU',
  'GPU',
  'Motherboard',
  'System Memory',
  'DIMM',
  'Cooling & Fans',
  'Power & Rails',
  'Storage & SMART',
  'Network',
  'Other',
];

interface SensorQuickPreset extends Partial<PanelWidget> {
  name: string;
  sensorId: string;
  type?: WidgetType;
  storageDriveIndex?: number;
  storageMetric?: string;
}
type QuickAddZone = 'left' | 'middle' | 'right';

function getStorageDeviceKey(sensor: (typeof SENSOR_DEFINITIONS)[number]): string {
  const instance = sensor.description.match(/\[instance (\d+)\]/i)?.[1];
  const derivedPath = sensor.description.match(/^Derived from Total Space minus Free Space for (.+?)(?: \[instance \d+\])?\.$/i)?.[1];
  const path = (derivedPath ?? sensor.description.replace(/^Live LibreHardwareMonitor reading from /i, '')).replace(/\s+\[instance \d+\]/i, '');
  const parts = path.split(/\s*\/\s*/).filter(Boolean);
  const sectionIndex = parts.findIndex((part) => /^(data|throughput|temperatures|levels|factors|load)$/i.test(part));
  const device = sectionIndex > 0 ? parts[sectionIndex - 1] : (parts[parts.length - 1] ?? sensor.id);
  return `${device.toLowerCase()}${instance && Number(instance) > 1 ? `#${instance}` : ''}`;
}

const makePreset = (name: string, sensorId: string, options: Partial<SensorQuickPreset> = {}): SensorQuickPreset => ({
  name, sensorId, showLabel: true, customLabel: name, fontSize: 26, decimals: 1, ...options,
});

const STORAGE_PRESETS = Array.from({ length: 4 }, (_, index) => {
  const drive = index + 1;
  const knownIds: Record<string, string> = drive === 1
    ? { Health: 'drive.nvme0_health', Temperature: 'drive.nvme0_temp', Used: 'drive.nvme0_used' }
    : drive === 2 ? { Health: 'drive.nvme1_health', Temperature: 'drive.nvme1_temp' } : {};
  return ['Health', 'Temperature', 'Used', 'Free', 'Read', 'Write'].map((metric) => {
    const presetName = `Drive ${drive} ${metric}`;
    const sensorId = knownIds[metric as keyof typeof knownIds] ?? '';
    const isTemperature = metric === 'Temperature';
    return makePreset(presetName, sensorId, {
      customLabel: presetName.toUpperCase(),
      storageDriveIndex: index,
      storageMetric: metric,
      ...(isTemperature ? { temperatureDisplayUnit: '°C' as const } : {}),
      ...(metric === 'Health' || metric === 'Used' ? { decimals: 0 } : {}),
    });
  });
}).flat();

const SENSOR_QUICK_ADD_GROUPS: Array<{ name: string; presets: SensorQuickPreset[] }> = [
  { name: 'LEFT · CPU & Cooling', presets: [
    makePreset('CPU Temperature (°C)', 'cpu.package_temp', { temperatureDisplayUnit: '°C', decimals: 0 }),
    makePreset('CPU Voltage (V)', 'cpu.vcore', { decimals: 3 }),
    makePreset('CPU Power (W)', 'cpu.package_power', { decimals: 0 }),
    makePreset('CPU Utilisation (%)', 'cpu.load_total', { decimals: 0 }),
    makePreset('CPU Clock (GHz)', 'cpu.core_clocks_avg', { clockDisplayUnit: 'GHz', decimals: 2 }),
    makePreset('AIO Coolant (°C)', 'coolant.temp', { temperatureDisplayUnit: '°C' }),
    makePreset('Pump Speed (RPM)', 'fan.pump_rpm', { decimals: 0 }),
    makePreset('Radiator Fan (RPM)', 'fan.cpu_rpm', { decimals: 0 }),
  ] },
  { name: 'MIDDLE · Date & Time', presets: [makePreset('Time / Date', 'cpu.package_temp', {
    type: 'datetime', clockDisplay: 'datetime', clockTimeFormat: '24h', showLabel: false, fontSize: 32,
  })] },
  { name: 'MIDDLE · Network', presets: [
    makePreset('Download (KB/s)', 'net.down_mbps', { networkDisplayUnit: 'KB/s', customUnit: 'KB/s' }),
    makePreset('Download (Mbps)', 'net.down_mbps', { networkDisplayUnit: 'Mbps', customUnit: 'Mbps' }),
    makePreset('Download (MB/s)', 'net.down_mbps', { networkDisplayUnit: 'MB/s', customUnit: 'MB/s' }),
    makePreset('Download Total (GB)', 'net.down_total_gb', { decimals: 1 }),
    makePreset('Upload (KB/s)', 'net.up_mbps', { networkDisplayUnit: 'KB/s', customUnit: 'KB/s' }),
    makePreset('Upload (Mbps)', 'net.up_mbps', { networkDisplayUnit: 'Mbps', customUnit: 'Mbps' }),
    makePreset('Upload (MB/s)', 'net.up_mbps', { networkDisplayUnit: 'MB/s', customUnit: 'MB/s' }),
    makePreset('Upload Total (GB)', 'net.up_total_gb', { decimals: 1 }),
  ] },
  { name: 'MIDDLE · FPS Telemetry', presets: [
    makePreset('FPS', 'gpu.fps', { decimals: 0 }), makePreset('Frame Time (ms)', 'gpu.frametime', { decimals: 2 }),
  ] },
  { name: 'MIDDLE · Storage · 4 Drives', presets: STORAGE_PRESETS },
  { name: 'MIDDLE · PSU', presets: [
    makePreset('PSU +12V (V)', 'psu.v12', { decimals: 3 }), makePreset('PSU +5V (V)', 'psu.v5', { decimals: 3 }),
    makePreset('PSU +3.3V (V)', 'psu.v33', { decimals: 3 }), makePreset('Total Power (W)', 'psu.total_system_power', { decimals: 0 }),
  ] },
  { name: 'MIDDLE · System Memory', presets: [
    makePreset('Memory Utilisation (%)', 'ram.used_pct', { decimals: 0 }),
    makePreset('Memory Used (GB)', 'ram.used_gb'), makePreset('Memory Free (GB)', 'ram.free_gb'),
  ] },
  { name: 'RIGHT · GPU', presets: [
    makePreset('GPU Temperature (°C)', 'gpu.core_temp', { temperatureDisplayUnit: '°C', decimals: 0 }),
    makePreset('GPU Voltage (V)', 'gpu.core_voltage', { decimals: 3 }), makePreset('GPU Power (W)', 'gpu.power', { decimals: 0 }),
    makePreset('GPU Load (%)', 'gpu.load', { decimals: 0 }),
    makePreset('GPU Clock (GHz)', 'gpu.core_clock', { clockDisplayUnit: 'GHz', decimals: 2 }),
    makePreset('VRAM Temperature (°C)', 'gpu.vram_temp', { temperatureDisplayUnit: '°C', decimals: 0 }),
    makePreset('VRAM Allocated (%)', 'gpu.vram_used_pct', { decimals: 0 }),
    makePreset('GPU Memory Used (GB)', 'gpu.vram_used', { customLabel: 'GPU MEMORY USED', vramDisplayUnit: 'GB', decimals: 2 }),
    makePreset('GPU Memory Used (MB)', 'gpu.vram_used', { customLabel: 'GPU MEMORY USED', vramDisplayUnit: 'MB', decimals: 0 }),
    makePreset('GPU Memory Free (GB)', 'gpu.vram_free', { customLabel: 'GPU MEMORY FREE', vramDisplayUnit: 'GB', decimals: 2 }),
    makePreset('GPU Memory Free (MB)', 'gpu.vram_free', { customLabel: 'GPU MEMORY FREE', vramDisplayUnit: 'MB', decimals: 0 }),
    makePreset('GPU Fan Speed (RPM)', 'gpu.fan_rpm', { decimals: 0 }),
  ] },
];

export const DesignerWorkspace: React.FC<DesignerWorkspaceProps> = ({
  templates,
  activeTemplate,
  liveTemplate,
  onSelectTemplate,
  onSelectLiveTemplate,
  onUpdateTemplate,
  onSaveTemplate,
  onCreateNewTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onImportTemplateJson,
  onExportWorkspace,
  onImportWorkspace,
  telemetry,
  gaugePacks,
  onOpenGaugeStudio,
  activeFonts,
  onOpenFontStudio,
}) => {
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(
    activeTemplate.widgets[0]?.id ?? null
  );
  const [leftTab, setLeftTab] = useState<'widgets' | 'layers' | 'templates'>('widgets');
  const [zoomMode, setZoomMode] = useState<'fit' | 0.5 | 0.75 | 1>('fit');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showGridOverlay, setShowGridOverlay] = useState(false);
  const [undoStacksByTemplateId, setUndoStacksByTemplateId] = useState<Record<string, PanelTemplate[]>>({});
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [workspaceImportNotice, setWorkspaceImportNotice] = useState<string | null>(null);
  const isEditingLiveProject = activeTemplate.id === liveTemplate.id;
  const undoStack = undoStacksByTemplateId[activeTemplate.id] ?? [];
  const [backgroundToolBusy, setBackgroundToolBusy] = useState(false);
  const [backgroundToolError, setBackgroundToolError] = useState<string | null>(null);
  const [backgroundTolerance, setBackgroundTolerance] = useState(42);
  const [newWidgetsTransparent, setNewWidgetsTransparent] = useState(true);
  const [showExtraNetworkSensors, setShowExtraNetworkSensors] = useState(false);
  const [autoCutoutOnUpload, setAutoCutoutOnUpload] = useState(false);
  const [uploadedAssets, setUploadedAssets] = useState<Array<{ id: string; name: string; kind: 'bezel' | 'frame' | 'decal'; dataUrl: string }>>(() => {
    try {
      const raw = localStorage.getItem('panelforge.uploadedDesignAssets.v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const uploadAssetKindRef = useRef<'bezel' | 'frame' | 'decal'>('bezel');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 900, height: 600 });
  const bgUploadRef = useRef<HTMLInputElement | null>(null);
  const widgetImgUploadRef = useRef<HTMLInputElement | null>(null);
  const customAssetUploadRef = useRef<HTMLInputElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const importWorkspaceRef = useRef<HTMLInputElement | null>(null);

  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    widgetId: string;
    handle?: ResizeHandle;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const gaugePacksMap = useMemo(
    () => Object.fromEntries(gaugePacks.map((g) => [g.id, g])),
    [gaugePacks]
  );

  // Measure center stage container for responsive Fit scaling
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({
        width: Math.max(320, rect.width - 48),
        height: Math.max(240, rect.height - 48),
      });
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset selected widget if template changed
  useEffect(() => {
    if (!activeTemplate.widgets.some((w) => w.id === selectedWidgetId)) {
      setSelectedWidgetId(activeTemplate.widgets[0]?.id ?? null);
    }
  }, [activeTemplate.id, activeTemplate.widgets, selectedWidgetId]);

  const scale = useMemo(() => {
    if (zoomMode !== 'fit') return zoomMode;
    const scaleX = stageSize.width / activeTemplate.width;
    const scaleY = stageSize.height / activeTemplate.height;
    return Math.min(1, Math.max(0.15, Math.min(scaleX, scaleY)));
  }, [zoomMode, stageSize, activeTemplate.width, activeTemplate.height]);

  const selectedWidget = useMemo(
    () => activeTemplate.widgets.find((w) => w.id === selectedWidgetId) ?? null,
    [activeTemplate.widgets, selectedWidgetId]
  );
  const allSensorDefinitions = useMemo(
    () => [...SENSOR_DEFINITIONS, ...telemetry.discoveredSensors],
    [telemetry.discoveredSensors]
  );
  const graphCompareSensors = useMemo(
    () => Array.from(new Map(allSensorDefinitions.map((sensor) => [sensor.id, sensor])).values()),
    [allSensorDefinitions]
  );

  const pushUndo = (current: PanelTemplate) => {
    setUndoStacksByTemplateId((prev) => ({
      ...prev,
      [current.id]: [...(prev[current.id] ?? []).slice(-19), current],
    }));
  };

  const commitTemplateUpdate = (next: PanelTemplate, recordUndo = true) => {
    if (recordUndo) {
      pushUndo(activeTemplate);
    }
    onUpdateTemplate({ ...next, updatedAt: Date.now() });
  };

  const handleUndo = () => {
    const stack = undoStacksByTemplateId[activeTemplate.id] ?? [];
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    setUndoStacksByTemplateId((prev) => ({
      ...prev,
      [activeTemplate.id]: stack.slice(0, -1),
    }));
    onUpdateTemplate(previous);
  };

  const handleSaveCurrentProject = async () => {
    try {
      await onSaveTemplate(activeTemplate);
      setSaveNotice('Saved');
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'success',
        title: `Saved project "${activeTemplate.name}"`,
        detail: isEditingLiveProject
          ? 'Updated Live Display project in IndexedDB.'
          : `Saved draft separately (Live Display stays on "${liveTemplate.name}").`,
        source: 'Projects',
      });
      setTimeout(() => setSaveNotice(null), 2500);
    } catch {
      setSaveNotice('Save failed');
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'error',
        title: `Could not save project "${activeTemplate.name}"`,
        source: 'Projects',
      });
      setTimeout(() => setSaveNotice(null), 3500);
    }
  };

  const handleSendToLive = (tpl: PanelTemplate) => {
    onSelectLiveTemplate(tpl.id);
    pushWorkspaceActivity({
      scope: 'designer',
      tone: 'success',
      title: `Live Display switched to "${tpl.name}"`,
      detail: `${tpl.width}×${tpl.height} · ${tpl.widgets.length} widgets`,
      source: 'Live Window',
    });
  };

  const updateSelectedWidget = (patch: Partial<PanelWidget>, recordUndo = false) => {
    if (!selectedWidget) return;
    commitTemplateUpdate(
      {
        ...activeTemplate,
        widgets: activeTemplate.widgets.map((w) =>
          w.id === selectedWidget.id ? { ...w, ...patch } : w
        ),
      },
      recordUndo
    );
  };

  const addWidget = (type: WidgetType, presetOverrides: Partial<PanelWidget> = {}) => {
    const cx = Math.round(activeTemplate.width / 2 - 140);
    const cy = Math.round(activeTemplate.height / 2 - 90);
    const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
    const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const defaultsByType: Record<WidgetType, Partial<PanelWidget>> = {
      custom_gauge: {
        name: '100-State Gauge',
        width: 260,
        height: 260,
        sensorId: 'cpu.package_temp',
        gaugePackId: gaugePacks[0]?.id ?? 'builtin-crimson-101',
        showValueOverlay: true,
        fontFamily: 'display',
        fontSize: 48,
      },
      radial_gauge: {
        name: 'Radial Arc Gauge',
        width: 240,
        height: 240,
        sensorId: 'gpu.core_temp',
        strokeWidth: 10,
        showTicks: true,
        showLabel: true,
        fontSize: 40,
      },
      multi_ring: {
        name: 'Nested Multi-Ring HUD',
        width: 250,
        height: 250,
        sensorId: 'gpu.load',
        secondarySensorId: 'gpu.vram_used_pct',
        tertiarySensorId: 'gpu.core_temp',
        showLabel: true,
        customLabel: 'GPU HUD',
        fontSize: 38,
      },
      sensor_value: {
        name: 'Sensor Readout',
        width: 260,
        height: 110,
        sensorId: 'cpu.core_clocks_avg',
        showLabel: true,
        fontSize: 38,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 10,
      },
      datetime: {
        name: 'Date & Time', width: 300, height: 90, sensorId: 'cpu.package_temp',
        clockDisplay: 'datetime', showLabel: false, fontSize: 30,
      },
      sensor_bar: {
        name: 'Sensor Progress Bar',
        width: 340,
        height: 100,
        sensorId: 'ram.used_pct',
        showLabel: true,
        fontSize: 28,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 10,
      },
      sensor_graph: {
        name: 'Live Telemetry Graph',
        width: 460,
        height: 220,
        sensorId: 'gpu.fps',
        showLabel: true,
        graphStyle: 'area',
        graphOrientation: 'horizontal',
        graphDurationSeconds: 60,
        graphSmoothing: 1,
        graphTickCount: 4,
        graphShowThresholdBands: false,
        graphShowAxisLabels: false,
        graphFillOpacity: 0.25,
        graphShowGrid: true,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 10,
      },
      sensor_histogram: {
        name: 'Bar History Histogram',
        width: 460,
        height: 200,
        sensorId: 'net.down_mbps',
        showLabel: true,
        customLabel: 'NETWORK HISTOGRAM',
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 10,
      },
      fan_rotor: {
        name: 'Animated Fan / Pump',
        width: 190,
        height: 220,
        sensorId: 'fan.cpu_rpm',
        showLabel: true,
        customLabel: 'RAD FAN',
        fontSize: 32,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 12,
      },
      dot_matrix: {
        name: 'Dot-Matrix Intensity Grid',
        width: 320,
        height: 190,
        sensorId: 'cpu.load_total',
        showLabel: true,
        customLabel: 'CORE MATRIX',
        fontSize: 32,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderRadius: 10,
      },
      panel_box: {
        name: 'Input Panel Box',
        width: 420,
        height: 240,
        zIndex: 2,
        sensorId: 'cpu.package_temp',
        boxStyle: 'chamfer',
        backgroundColor: '#190507',
        borderColor: '#EF4444',
        borderWidth: 2,
        borderGlowColor: '#EF4444',
        borderGlowSize: 10,
        borderRadius: 10,
      },
      label_plate: {
        name: 'Label Plate',
        width: 240,
        height: 40,
        zIndex: 15,
        sensorId: 'cpu.package_temp',
        staticText: 'CPU TELEMETRY',
        fontFamily: 'Chakra Petch',
        fontSize: 18,
        textColor: '#FCA5A5',
        backgroundColor: '#1D1E24',
        borderColor: '#EF4444',
        borderWidth: 1,
        borderGlowColor: '#EF4444',
        borderGlowSize: 6,
        borderRadius: 4,
      },
      hardware_icon: {
        name: 'Hardware Icon',
        width: 64,
        height: 64,
        zIndex: 14,
        sensorId: 'cpu.package_temp',
        iconName: 'cpu',
        accentColor: '#EF4444',
        borderGlowColor: '#EF4444',
        borderGlowSize: 6,
      },
      drive_block: {
        name: 'Drive SMART Health',
        width: 500,
        height: 86,
        sensorId: 'drive.nvme0_temp',
        customLabel: 'NVMe 0 · SYSTEM DRIVE',
        fontSize: 22,
        backgroundColor: '#111622',
        borderColor: '#1E293B',
        borderWidth: 1,
        borderRadius: 10,
      },
      text_label: {
        name: 'Text Label',
        width: 320,
        height: 64,
        sensorId: 'cpu.package_temp',
        staticText: 'SYSTEM TELEMETRY',
        fontFamily: 'display',
        fontSize: 28,
      },
      image: {
        name: 'Custom Decal / Image',
        width: 240,
        height: 180,
        sensorId: 'cpu.package_temp',
        imageFit: 'contain',
      },
    };

    const newWidget: PanelWidget = {
      id,
      type,
      name: defaultsByType[type].name ?? 'Widget',
      x: Math.max(0, cx),
      y: Math.max(0, cy),
      width: defaultsByType[type].width ?? 240,
      height: defaultsByType[type].height ?? 120,
      zIndex: maxZ + 1,
      visible: true,
      locked: false,
      sensorId: defaultsByType[type].sensorId ?? 'cpu.package_temp',
      showUnit: true,
      showLabel: defaultsByType[type].showLabel ?? false,
      fontFamily: defaultsByType[type].fontFamily ?? 'mono',
      fontSize: defaultsByType[type].fontSize ?? 34,
      fontWeight: '700',
      textAlign: 'center',
      textColor: '#F8FAFC',
      labelColor: '#94A3B8',
      accentColor: '#EF4444',
      warningColor: '#F59E0B',
      criticalColor: '#FF2D55',
      borderColor: defaultsByType[type].borderColor ?? 'transparent',
      borderRadius: defaultsByType[type].borderRadius ?? 8,
      opacity: 1,
      ...defaultsByType[type],
      ...presetOverrides,
      backgroundColor: presetOverrides.backgroundColor ?? (newWidgetsTransparent
        ? 'transparent'
        : defaultsByType[type].backgroundColor ?? 'transparent'),
    };

    commitTemplateUpdate({
      ...activeTemplate,
      widgets: [...activeTemplate.widgets, newWidget],
    });
    setSelectedWidgetId(id);
    pushWorkspaceActivity({
      scope: 'designer',
      tone: 'normal',
      title: `Added ${newWidget.name}`,
      detail: `${newWidget.width}×${newWidget.height} @ (${newWidget.x}, ${newWidget.y})`,
      source: 'Canvas',
    });
  };

  const addQuickSensorWidget = (preset: SensorQuickPreset, zone: QuickAddZone) => {
    const sideWidth = Math.min(550, Math.round(activeTemplate.width * 0.22));
    const bounds = zone === 'left'
      ? { x: 20, width: sideWidth }
      : zone === 'right'
        ? { x: activeTemplate.width - sideWidth - 20, width: sideWidth }
        : { x: 20 + sideWidth + 20, width: activeTemplate.width - 2 * (sideWidth + 20) };
    const width = Math.min(320, Math.max(220, bounds.width));
    const height = 100;
    const stepX = width + 12;
    const stepY = height + 16;
    const columns = Math.max(1, Math.floor((bounds.width + 12) / stepX));
    let slot = 0;
    let x = 20;
    let y = 80;
    while (slot < 500) {
      const candidateX = bounds.x + (slot % columns) * stepX;
      const candidateY = 80 + Math.floor(slot / columns) * stepY;
      const overlaps = activeTemplate.widgets.some((widget) =>
        candidateX < widget.x + widget.width && candidateX + width > widget.x &&
        candidateY < widget.y + widget.height && candidateY + height > widget.y
      );
      if (!overlaps) { x = candidateX; y = candidateY; break; }
      slot += 1;
    }
    const type = preset.type ?? 'sensor_value';
    const { type: _presetType, storageDriveIndex, storageMetric, ...widgetPreset } = preset;
    let sensorId = preset.sensorId;
    if (storageDriveIndex !== undefined && storageMetric) {
      const storageSensors = telemetry.discoveredSensors.filter((sensor) => sensor.category === 'Storage & SMART');
      const deviceKeys = Array.from(new Set(storageSensors.map(getStorageDeviceKey)));
      const driveKey = deviceKeys[storageDriveIndex];
      const metricPatterns: Record<string, RegExp> = {
        Health: /health|remaining life|wear level|available spare/i,
        Temperature: /temperature|\btemp\b/i,
        Used: /used space|capacity used/i,
        Free: /free space/i,
        Read: /read rate|read throughput/i,
        Write: /write rate|write throughput/i,
      };
      const pattern = metricPatterns[storageMetric];
      const detected = driveKey && pattern
        ? storageSensors.find((sensor) => getStorageDeviceKey(sensor) === driveKey && pattern.test(`${sensor.label} ${sensor.description}`))
        : undefined;
      if (detected) sensorId = detected.id;
      else if (!sensorId || telemetry.readings[sensorId]?.source !== 'live') sensorId = '';
    }
    addWidget(type, {
      ...widgetPreset,
      sensorId,
      x, y, width, height,
      showLabel: preset.showLabel ?? true,
      textAlign: 'left',
      backgroundColor: newWidgetsTransparent ? 'transparent' : 'rgba(17,22,34,0.92)',
      borderColor: newWidgetsTransparent ? 'transparent' : '#1E293B',
      borderWidth: newWidgetsTransparent ? 0 : 1,
      borderRadius: 8,
    });
  };

  const addPanelStructure = (
    boxStyle: PanelBoxStyle,
    label: string,
    width: number,
    height: number
  ) => {
    const cx = Math.max(0, Math.round(activeTemplate.width / 2 - width / 2));
    const cy = Math.max(0, Math.round(activeTemplate.height / 2 - height / 2));
    const id = `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const isStructuralBg = boxStyle === 'chassis_plate' || boxStyle === 'carbon_strip';
    const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);

    const widget: PanelWidget = {
      id,
      type: 'panel_box',
      name: label,
      x: cx,
      y: cy,
      width,
      height,
      zIndex: isStructuralBg ? 3 : maxZ + 1,
      visible: true,
      locked: false,
      sensorId: 'cpu.package_temp',
      showUnit: false,
      showLabel: false,
      fontFamily: 'display',
      fontSize: 18,
      fontWeight: '700',
      textAlign: 'center',
      textColor: '#F8FAFC',
      labelColor: '#94A3B8',
      accentColor: '#EF4444',
      warningColor: '#F59E0B',
      criticalColor: '#FF2D55',
      backgroundColor: newWidgetsTransparent
        ? 'transparent'
        : boxStyle === 'chassis_plate' || boxStyle === 'riveted_plate'
          ? '#17191F'
          : boxStyle === 'carbon_strip'
            ? '#0C0D11'
            : boxStyle === 'dial_bezel'
              ? '#220507'
              : boxStyle === 'neon_rail' || boxStyle === 'divider_line' || boxStyle === 'corner_brackets' || boxStyle === 'double_rim_led'
                ? 'transparent'
                : '#1B0406',
      borderColor:
        boxStyle === 'chassis_plate'
          ? '#2E333E'
          : boxStyle === 'riveted_plate'
            ? '#475569'
            : boxStyle === 'carbon_strip'
              ? '#1E222B'
              : boxStyle === 'divider_line'
                ? '#4B5260'
                : '#EF4444',
      borderWidth: boxStyle === 'neon_rail' || boxStyle === 'divider_line' ? 0 : 2,
      borderGlowColor: '#EF4444',
      borderGlowSize:
        boxStyle === 'neon_rail' ? 14 : boxStyle === 'double_rim_led' ? 10 : isStructuralBg || boxStyle === 'divider_line' ? 0 : 8,
      borderRadius: boxStyle === 'carbon_strip' ? 0 : 8,
      opacity: 1,
      boxStyle,
      frameChamferPx: boxStyle === 'hex_bezel' ? 26 : boxStyle === 'angled_header' ? 18 : 22,
      frameFasteners: boxStyle === 'riveted_plate' ? 'rivets' : boxStyle === 'chassis_plate' ? 'bolts' : 'none',
      frameShowAccentLine: true,
    };

    commitTemplateUpdate({
      ...activeTemplate,
      widgets: [...activeTemplate.widgets, widget],
    });
    setSelectedWidgetId(id);
  };

  const addTelemetryPod = (podId: 'cpu_cluster' | 'gpu_vram_cluster' | 'gpu_memory_cluster' | 'fps_cluster' | 'dual_net_cluster' | 'drive_rack') => {
    const baseZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
    const podW = podId === 'drive_rack' ? 544 : 520;
    const podH = podId === 'drive_rack' ? 392 : podId === 'dual_net_cluster' || podId === 'gpu_memory_cluster' ? 240 : 320;
    const ox = Math.max(16, Math.round((activeTemplate.width - podW) / 16) * 8);
    const oy = Math.max(16, Math.round((activeTemplate.height - podH) / 16) * 8);
    const cardBg = newWidgetsTransparent ? 'transparent' : 'rgba(13,18,28,0.88)';
    const cardBorder = newWidgetsTransparent ? 'transparent' : '#1E293B';
    const cardBorderW = newWidgetsTransparent ? 0 : 1;
    const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

    const mk = (partial: Partial<PanelWidget> & Pick<PanelWidget, 'name' | 'type' | 'x' | 'y' | 'width' | 'height' | 'sensorId'>, idx: number): PanelWidget => ({
      id: `pod-${podId}-${stamp}-${idx}`,
      zIndex: partial.type === 'panel_box' ? Math.max(2, baseZ) : baseZ + idx + 1,
      visible: true,
      locked: false,
      showUnit: true,
      showLabel: true,
      fontFamily: 'mono',
      fontSize: 28,
      fontWeight: '700',
      textAlign: 'left',
      textColor: '#F8FAFC',
      labelColor: '#94A3B8',
      accentColor: '#EF4444',
      warningColor: '#F59E0B',
      criticalColor: '#FF2D55',
      backgroundColor: cardBg,
      borderColor: cardBorder,
      borderWidth: cardBorderW,
      borderRadius: 8,
      opacity: 1,
      ...partial,
    });

    let widgetsToAdd: PanelWidget[] = [];
    if (podId === 'cpu_cluster') {
      widgetsToAdd = [
        mk({ name: 'CPU Cluster Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'cpu.package_temp', boxStyle: 'corner_brackets', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#EF4444', borderWidth: 2, borderGlowColor: '#EF4444', borderGlowSize: 8 }, 0),
        mk({ name: 'CPU Temp Gauge', type: 'radial_gauge', x: ox + 16, y: oy + 24, width: 224, height: 224, sensorId: 'cpu.package_temp', customLabel: 'CPU TEMP', textAlign: 'center', fontSize: 38, accentColor: '#EF4444' }, 1),
        mk({ name: 'CPU Utilization Bar', type: 'sensor_bar', x: ox + 256, y: oy + 24, width: 248, height: 88, sensorId: 'cpu.load_total', customLabel: 'CPU LOAD', accentColor: '#EF4444' }, 2),
        mk({ name: 'CPU Clock', type: 'sensor_value', x: ox + 256, y: oy + 128, width: 248, height: 80, sensorId: 'cpu.core_clocks_avg', customLabel: 'CPU CLOCK', accentColor: '#EF4444' }, 3),
        mk({ name: 'CPU Package Power', type: 'sensor_value', x: ox + 256, y: oy + 224, width: 248, height: 80, sensorId: 'cpu.package_power', customLabel: 'PACKAGE PWR', accentColor: '#EF4444' }, 4),
      ];
    } else if (podId === 'gpu_vram_cluster') {
      widgetsToAdd = [
        mk({ name: 'GPU + VRAM Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'gpu.core_temp', boxStyle: 'corner_brackets', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#06B6D4', borderWidth: 2, borderGlowColor: '#06B6D4', borderGlowSize: 8 }, 0),
        mk({ name: 'GPU Core Gauge', type: 'radial_gauge', x: ox + 16, y: oy + 24, width: 216, height: 216, sensorId: 'gpu.core_temp', customLabel: 'GPU TEMP', textAlign: 'center', fontSize: 38, accentColor: '#06B6D4' }, 1),
        mk({ name: 'GPU Load Bar', type: 'sensor_bar', x: ox + 248, y: oy + 24, width: 256, height: 88, sensorId: 'gpu.load', customLabel: 'GPU LOAD', accentColor: '#06B6D4' }, 2),
        mk({ name: 'GPU Memory Used (GB)', type: 'sensor_value', x: ox + 248, y: oy + 124, width: 124, height: 84, sensorId: 'gpu.vram_used', customLabel: 'GPU MEM USED', vramDisplayUnit: 'GB', decimals: 2, fontSize: 22, accentColor: '#06B6D4' }, 3),
        mk({ name: 'GPU Memory Free (GB)', type: 'sensor_value', x: ox + 380, y: oy + 124, width: 124, height: 84, sensorId: 'gpu.vram_free', customLabel: 'GPU MEM FREE', vramDisplayUnit: 'GB', decimals: 2, fontSize: 22, accentColor: '#06B6D4' }, 4),
        mk({ name: 'GPU Board Power', type: 'sensor_value', x: ox + 248, y: oy + 220, width: 256, height: 84, sensorId: 'gpu.power', customLabel: 'BOARD POWER', accentColor: '#06B6D4' }, 5),
      ];
    } else if (podId === 'gpu_memory_cluster') {
      widgetsToAdd = [
        mk({ name: 'GPU Memory Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'gpu.vram_used_pct', boxStyle: 'corner_brackets', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#06B6D4', borderWidth: 2, borderGlowColor: '#06B6D4', borderGlowSize: 8 }, 0),
        mk({ name: 'GPU Memory Allocated (%)', type: 'sensor_bar', x: ox + 16, y: oy + 20, width: 488, height: 88, sensorId: 'gpu.vram_used_pct', customLabel: 'GPU MEMORY ALLOCATED', decimals: 0, accentColor: '#06B6D4' }, 1),
        mk({ name: 'GPU Memory Used (GB)', type: 'sensor_value', x: ox + 16, y: oy + 120, width: 240, height: 96, sensorId: 'gpu.vram_used', customLabel: 'GPU MEMORY USED', vramDisplayUnit: 'GB', decimals: 2, fontSize: 26, accentColor: '#06B6D4' }, 2),
        mk({ name: 'GPU Memory Free (GB)', type: 'sensor_value', x: ox + 264, y: oy + 120, width: 240, height: 96, sensorId: 'gpu.vram_free', customLabel: 'GPU MEMORY FREE', vramDisplayUnit: 'GB', decimals: 2, fontSize: 26, accentColor: '#06B6D4' }, 3),
      ];
    } else if (podId === 'fps_cluster') {
      widgetsToAdd = [
        mk({ name: 'RTSS FPS Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'gpu.fps', boxStyle: 'chamfer', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#F59E0B', borderWidth: 2, borderGlowColor: '#F59E0B', borderGlowSize: 8 }, 0),
        mk({ name: 'Live FPS Trace', type: 'sensor_graph', x: ox + 16, y: oy + 16, width: 488, height: 192, sensorId: 'gpu.fps', customLabel: 'REALTIME FPS', accentColor: '#F59E0B', graphShowGrid: true, graphFillOpacity: 0.25 }, 1),
        mk({ name: 'Frame Rate Readout', type: 'sensor_value', x: ox + 16, y: oy + 220, width: 240, height: 84, sensorId: 'gpu.fps', customLabel: 'FPS', accentColor: '#F59E0B', decimals: 0 }, 2),
        mk({ name: 'Frame Time Readout', type: 'sensor_value', x: ox + 264, y: oy + 220, width: 240, height: 84, sensorId: 'gpu.frametime', customLabel: 'FRAME TIME', accentColor: '#F59E0B', decimals: 1 }, 3),
      ];
    } else if (podId === 'dual_net_cluster') {
      widgetsToAdd = [
        mk({ name: 'Dual Network Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'net.down_mbps', boxStyle: 'corner_brackets', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#F472B6', borderWidth: 2, borderGlowColor: '#F472B6', borderGlowSize: 8 }, 0),
        mk({ name: 'Download Rate', type: 'sensor_value', x: ox + 16, y: oy + 16, width: 240, height: 96, sensorId: 'net.down_mbps', customLabel: 'DOWNLOAD', accentColor: '#F472B6', networkDisplayUnit: 'Mbps', customUnit: 'Mbps', decimals: 1 }, 1),
        mk({ name: 'Upload Rate', type: 'sensor_value', x: ox + 264, y: oy + 16, width: 240, height: 96, sensorId: 'net.up_mbps', customLabel: 'UPLOAD', accentColor: '#F472B6', networkDisplayUnit: 'Mbps', customUnit: 'Mbps', decimals: 1 }, 2),
        mk({ name: 'Session Downloaded', type: 'sensor_value', x: ox + 16, y: oy + 124, width: 240, height: 96, sensorId: 'net.down_total_gb', customLabel: 'DATA DOWN', accentColor: '#F472B6', decimals: 1 }, 3),
        mk({ name: 'Session Uploaded', type: 'sensor_value', x: ox + 264, y: oy + 124, width: 240, height: 96, sensorId: 'net.up_total_gb', customLabel: 'DATA UP', accentColor: '#F472B6', decimals: 1 }, 4),
      ];
    } else {
      widgetsToAdd = [
        mk({ name: 'Storage Rack Frame', type: 'panel_box', x: ox, y: oy, width: podW, height: podH, sensorId: 'drive.nvme0_temp', boxStyle: 'corner_brackets', showUnit: false, showLabel: false, backgroundColor: 'transparent', borderColor: '#60A5FA', borderWidth: 2, borderGlowColor: '#60A5FA', borderGlowSize: 8 }, 0),
        mk({ name: 'NVMe 0 SMART', type: 'drive_block', x: ox + 16, y: oy + 16, width: 512, height: 80, sensorId: 'drive.nvme0_temp', customLabel: 'NVMe 0 · OS SYSTEM', accentColor: '#60A5FA', fontSize: 22 }, 1),
        mk({ name: 'NVMe 1 SMART', type: 'drive_block', x: ox + 16, y: oy + 108, width: 512, height: 80, sensorId: 'drive.nvme1_temp', customLabel: 'NVMe 1 · GAMES', accentColor: '#60A5FA', fontSize: 22 }, 2),
        mk({ name: 'NVMe 0 Health', type: 'drive_block', x: ox + 16, y: oy + 200, width: 512, height: 80, sensorId: 'drive.nvme0_health', customLabel: 'NVMe 0 · HEALTH %', accentColor: '#60A5FA', fontSize: 22 }, 3),
        mk({ name: 'SATA Archive SMART', type: 'drive_block', x: ox + 16, y: oy + 292, width: 512, height: 80, sensorId: 'drive.hdd0_temp', customLabel: 'SATA 0 · ARCHIVE', accentColor: '#60A5FA', fontSize: 22 }, 4),
      ];
    }

    commitTemplateUpdate({
      ...activeTemplate,
      widgets: [...activeTemplate.widgets, ...widgetsToAdd],
    });
    setSelectedWidgetId(widgetsToAdd[0].id);
  };

  const duplicateSelectedWidget = () => {
    if (!selectedWidget) return;
    const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
    const clone: PanelWidget = {
      ...selectedWidget,
      id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${selectedWidget.name} Copy`,
      x: Math.min(activeTemplate.width - selectedWidget.width, selectedWidget.x + 24),
      y: Math.min(activeTemplate.height - selectedWidget.height, selectedWidget.y + 24),
      zIndex: maxZ + 1,
    };
    commitTemplateUpdate({
      ...activeTemplate,
      widgets: [...activeTemplate.widgets, clone],
    });
    setSelectedWidgetId(clone.id);
  };

  const deleteWidgetById = (id: string) => {
    commitTemplateUpdate({
      ...activeTemplate,
      widgets: activeTemplate.widgets.filter((w) => w.id !== id),
    });
    if (selectedWidgetId === id) {
      setSelectedWidgetId(null);
    }
  };

  // Drag & resize pointer tracking
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;

      const dx = (e.clientX - drag.startClientX) / scale;
      const dy = (e.clientY - drag.startClientY) / scale;
      const snap = (val: number) => (snapToGrid ? Math.round(val / 8) * 8 : Math.round(val));

      onUpdateTemplate({
        ...activeTemplate,
        widgets: activeTemplate.widgets.map((w) => {
          if (w.id !== drag.widgetId) return w;
          if (drag.mode === 'move') {
            return {
              ...w,
              x: Math.max(0, Math.min(activeTemplate.width - w.width, snap(drag.origX + dx))),
              y: Math.max(0, Math.min(activeTemplate.height - w.height, snap(drag.origY + dy))),
            };
          }

          let nextX = drag.origX;
          let nextY = drag.origY;
          let nextW = drag.origW;
          let nextH = drag.origH;
          const minSize = 4;
          const h = drag.handle ?? 'se';

          if (h.includes('e')) nextW = Math.max(minSize, snap(drag.origW + dx));
          if (h.includes('s')) nextH = Math.max(minSize, snap(drag.origH + dy));
          if (h.includes('w')) {
            const candidateW = Math.max(minSize, snap(drag.origW - dx));
            nextX = drag.origX + (drag.origW - candidateW);
            nextW = candidateW;
          }
          if (h.includes('n')) {
            const candidateH = Math.max(minSize, snap(drag.origH - dy));
            nextY = drag.origY + (drag.origH - candidateH);
            nextH = candidateH;
          }

          return { ...w, x: nextX, y: nextY, width: nextW, height: nextH };
        }),
      });
    };

    const handlePointerUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeTemplate, onUpdateTemplate, scale, snapToGrid]);

  // Keyboard nudging & deletion inside canvas
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (!selectedWidget || selectedWidget.locked) return;

      const step = e.shiftKey ? 10 : 1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSelectedWidget({ x: Math.max(0, selectedWidget.x - step) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSelectedWidget({ x: Math.min(activeTemplate.width - selectedWidget.width, selectedWidget.x + step) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateSelectedWidget({ y: Math.max(0, selectedWidget.y - step) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateSelectedWidget({ y: Math.min(activeTemplate.height - selectedWidget.height, selectedWidget.y + step) });
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteWidgetById(selectedWidget.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleUploadBackground = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      commitTemplateUpdate({ ...activeTemplate, backgroundImageUrl: String(reader.result) });
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'success',
        title: `Applied canvas background "${file.name}"`,
        detail: `${Math.round(file.size / 1024)} KB`,
        source: 'Canvas',
      });
    };
    reader.onerror = () => {
      setBackgroundToolError('Could not load that image.');
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'error',
        title: 'Failed to read background image',
        detail: file.name,
        source: 'Canvas',
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const persistUploadedAssets = (next: Array<{ id: string; name: string; kind: 'bezel' | 'frame' | 'decal'; dataUrl: string }>) => {
    setUploadedAssets(next);
    try {
      localStorage.setItem('panelforge.uploadedDesignAssets.v1', JSON.stringify(next.slice(0, 24)));
    } catch {
      // Ignore quota errors if very large images are uploaded; session state still holds them.
    }
  };

  const placeUploadedAssetOnCanvas = (asset: { name: string; kind: 'bezel' | 'frame' | 'decal'; dataUrl: string }) => {
    const w = asset.kind === 'frame' ? 440 : asset.kind === 'bezel' ? 280 : 240;
    const h = asset.kind === 'frame' ? 240 : asset.kind === 'bezel' ? 280 : 180;
    addWidget('image', {
      name: asset.name,
      width: w,
      height: h,
      imageUrl: asset.dataUrl,
      imageFit: 'contain',
      backgroundColor: 'transparent',
      borderColor: 'transparent',
    });
  };

  const handleUploadCustomAsset = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kind = uploadAssetKindRef.current;
    const cleanName = file.name.replace(/\.[^.]+$/, '') || `Custom ${kind}`;
    setBackgroundToolError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      let dataUrl = String(reader.result);
      if (autoCutoutOnUpload) {
        setBackgroundToolBusy(true);
        setWorkspaceActiveRun('designer', {
          active: true,
          stepLabel: `Auto-cutout on "${cleanName}"`,
          startedAt: Date.now(),
          steps: [{ id: 'cutout', label: 'Remove uniform background', status: 'active' }],
        });
        try {
          dataUrl = await removeUniformImageBackground(dataUrl, backgroundTolerance);
          pushWorkspaceActivity({
            scope: 'designer',
            tone: 'success',
            title: `Auto-cutout finished for "${cleanName}"`,
            detail: `Tolerance ${backgroundTolerance}`,
            source: 'Cutout',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Auto cutout failed.';
          setBackgroundToolError(msg);
          pushWorkspaceActivity({
            scope: 'designer',
            tone: 'error',
            title: `Auto-cutout failed for "${cleanName}"`,
            detail: msg,
            source: 'Cutout',
          });
        } finally {
          setWorkspaceActiveRun('designer', { active: false, stepLabel: '', startedAt: null });
          setBackgroundToolBusy(false);
        }
      }
      const asset = {
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        kind,
        dataUrl,
      };
      persistUploadedAssets([asset, ...uploadedAssets]);
      placeUploadedAssetOnCanvas(asset);
    };
    reader.onerror = () => setBackgroundToolError('Could not load that image.');
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleUploadWidgetImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedWidget) return;
    const reader = new FileReader();
    reader.onload = async () => {
      let dataUrl = String(reader.result);
      if (autoCutoutOnUpload) {
        setBackgroundToolBusy(true);
        try {
          dataUrl = await removeUniformImageBackground(dataUrl, backgroundTolerance);
        } catch {
          // keep original if cutout fails
        } finally {
          setBackgroundToolBusy(false);
        }
      }
      updateSelectedWidget({ imageUrl: dataUrl }, true);
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'success',
        title: `Updated image for "${selectedWidget.name}"`,
        detail: file.name,
        source: 'Canvas',
      });
    };
    reader.onerror = () => setBackgroundToolError('Could not load that image.');
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveTemplateImageBackground = async () => {
    if (!activeTemplate.backgroundImageUrl) return;
    setBackgroundToolBusy(true);
    setBackgroundToolError(null);
    setWorkspaceActiveRun('designer', {
      active: true,
      stepLabel: 'Removing template background',
      startedAt: Date.now(),
      steps: [{ id: 'tpl-cutout', label: `Edge-fill tolerance ${backgroundTolerance}`, status: 'active' }],
    });
    try {
      const backgroundImageUrl = await removeUniformImageBackground(activeTemplate.backgroundImageUrl, backgroundTolerance);
      commitTemplateUpdate({ ...activeTemplate, backgroundImageUrl });
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'success',
        title: 'Removed background from template image',
        detail: `Tolerance ${backgroundTolerance}`,
        source: 'Cutout',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Background removal failed.';
      setBackgroundToolError(msg);
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'error',
        title: 'Template background cutout failed',
        detail: msg,
        source: 'Cutout',
      });
    } finally {
      setWorkspaceActiveRun('designer', { active: false, stepLabel: '', startedAt: null });
      setBackgroundToolBusy(false);
    }
  };

  const handleRemoveWidgetImageBackground = async () => {
    if (!selectedWidget?.imageUrl) return;
    setBackgroundToolBusy(true);
    setBackgroundToolError(null);
    setWorkspaceActiveRun('designer', {
      active: true,
      stepLabel: `Removing background from "${selectedWidget.name}"`,
      startedAt: Date.now(),
      steps: [{ id: 'widget-cutout', label: `Edge-fill tolerance ${backgroundTolerance}`, status: 'active' }],
    });
    try {
      const imageUrl = await removeUniformImageBackground(selectedWidget.imageUrl, backgroundTolerance);
      updateSelectedWidget({ imageUrl }, true);
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'success',
        title: `Removed background from "${selectedWidget.name}"`,
        detail: `Tolerance ${backgroundTolerance}`,
        source: 'Cutout',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Background removal failed.';
      setBackgroundToolError(msg);
      pushWorkspaceActivity({
        scope: 'designer',
        tone: 'error',
        title: 'Widget cutout failed',
        detail: msg,
        source: 'Cutout',
      });
    } finally {
      setWorkspaceActiveRun('designer', { active: false, stepLabel: '', startedAt: null });
      setBackgroundToolBusy(false);
    }
  };

  const handleExportTemplate = () => {
    const payload = JSON.stringify(activeTemplate, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTemplate.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.panelforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportNotice('Template exported');
    pushWorkspaceActivity({
      scope: 'designer',
      tone: 'success',
      title: `Exported template "${activeTemplate.name}"`,
      detail: `${activeTemplate.widgets.length} widgets · ${activeTemplate.width}×${activeTemplate.height}`,
      source: 'Export',
    });
    setTimeout(() => setExportNotice(null), 2200);
  };

  const handleImportTemplateFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PanelTemplate;
        if (parsed && Array.isArray(parsed.widgets) && parsed.width && parsed.height) {
          onImportTemplateJson({
            ...parsed,
            id: `tpl-${Date.now()}`,
            isBuiltIn: false,
            updatedAt: Date.now(),
          });
          pushWorkspaceActivity({
            scope: 'designer',
            tone: 'success',
            title: `Imported template "${parsed.name}"`,
            detail: `${parsed.widgets.length} widgets · ${parsed.width}×${parsed.height}`,
            source: 'Import',
          });
        }
      } catch {
        pushWorkspaceActivity({
          scope: 'designer',
          tone: 'error',
          title: 'Failed to import template JSON',
          detail: file.name,
          source: 'Import',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sortedLayers = useMemo(
    () => [...activeTemplate.widgets].sort((a, b) => b.zIndex - a.zIndex),
    [activeTemplate.widgets]
  );

  const selectedSensorDef = selectedWidget
    ? allSensorDefinitions.find((sensor) => sensor.id === selectedWidget.sensorId) ?? SENSOR_MAP[selectedWidget.sensorId]
    : undefined;
  const selectedSensorUnit = selectedSensorDef?.unit.replace(/\s/g, '').toLowerCase() ?? '';
  const selectedSupportsTemperature = ['°c', 'c', '°f', 'f'].includes(selectedSensorUnit);
  const selectedSupportsClockUnit = ['mhz', 'ghz'].includes(selectedSensorUnit);
  const selectedSupportsVramUnit = selectedWidget?.sensorId === 'gpu.vram_used' || selectedWidget?.sensorId === 'gpu.vram_free';
  const isBuiltInNetworkRate = selectedWidget?.sensorId === 'net.down_mbps' || selectedWidget?.sensorId === 'net.up_mbps';
  const extraNetworkSensors = telemetry.discoveredSensors.filter((sensor) => sensor.category === 'Network');
  const selectedSensorReading = selectedWidget ? telemetry.readings[selectedWidget.sensorId] : undefined;
  const selectedGaugePack =
    selectedWidget?.type === 'custom_gauge' && selectedWidget.gaugePackId
      ? gaugePacksMap[selectedWidget.gaugePackId]
      : undefined;

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden bg-[#0A0C10]">
      {/* LEFT SIDEBAR: Toolbox, Layers, Templates */}
      <aside className="w-[290px] shrink-0 bg-[#11151C] border-r border-slate-800/90 flex flex-col min-h-0">
        <div className="p-2 border-b border-slate-800 flex gap-1">
          {(['widgets', 'layers', 'templates'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setLeftTab(tab)}
              className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                leftTab === tab
                  ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {tab === 'widgets' ? 'Add Widgets' : tab === 'layers' ? `Layers (${activeTemplate.widgets.length})` : 'Templates'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {leftTab === 'widgets' && (
            <>
              <div>
                <label className="mb-3 flex cursor-pointer items-start gap-2 rounded-lg border border-slate-800 bg-[#0D1016] p-2.5">
                  <input
                    type="checkbox"
                    checked={newWidgetsTransparent}
                    onChange={(e) => setNewWidgetsTransparent(e.target.checked)}
                    className="mt-0.5 accent-red-500"
                  />
                  <span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-200">
                      <span>Transparent backgrounds</span>
                      <InfoTooltip
                        label="Transparent Default Layering"
                        description="Enabled by default so newly placed gauges, text readouts, graphs, and frames blend cleanly onto any wallpaper or chassis plate."
                      />
                    </span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">Apply to new widgets and frame elements</span>
                  </span>
                </label>
                <details open className="rounded-lg border border-slate-800 bg-[#0D1016]">
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-slate-200 flex items-center justify-between">
                    <span>Sensor &amp; Gauge Elements</span>
                    <span className="text-[10px] font-mono text-slate-500">13</span>
                  </summary>
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-800 p-2.5">
                    {[
                      { type: 'custom_gauge' as WidgetType, label: '100-State Gauge', icon: Gauge },
                      { type: 'radial_gauge' as WidgetType, label: 'Radial Gauge', icon: Activity },
                      { type: 'multi_ring' as WidgetType, label: 'Multi-Ring HUD', icon: Target },
                      { type: 'sensor_value' as WidgetType, label: 'Sensor Value', icon: Type },
                      { type: 'datetime' as WidgetType, label: 'Date & Time', icon: Clock },
                      { type: 'sensor_bar' as WidgetType, label: 'Progress Bar', icon: BarChart3 },
                      { type: 'sensor_graph' as WidgetType, label: 'History Graph', icon: Activity },
                      { type: 'sensor_histogram' as WidgetType, label: 'Bar Histogram', icon: BarChart3 },
                      { type: 'fan_rotor' as WidgetType, label: 'Fan / Pump RPM', icon: Fan },
                      { type: 'dot_matrix' as WidgetType, label: 'Dot-Matrix Grid', icon: Grid },
                      { type: 'drive_block' as WidgetType, label: 'Drive SMART', icon: HardDrive },
                      { type: 'text_label' as WidgetType, label: 'Static Text', icon: Type },
                      { type: 'image' as WidgetType, label: 'Image / Decal', icon: ImageIcon },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.type}
                          onClick={() => addWidget(item.type)}
                          className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                        >
                          <Icon className="w-4 h-4 text-red-400" />
                          <span className="text-xs font-medium text-slate-200 leading-tight">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>
                <details className="mt-2.5 rounded-lg border border-slate-800 bg-[#0D1016]">
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-slate-200">
                    Named Sensor Quick Adds ({SENSOR_QUICK_ADD_GROUPS.reduce((count, group) => count + group.presets.length, 0)})
                    <span className="mt-1 block text-[10px] font-normal text-slate-500">Click a preset to add it to the next open space in its left, middle, or right zone.</span>
                  </summary>
                  <div className="space-y-1 border-t border-slate-800 p-2">
                    {SENSOR_QUICK_ADD_GROUPS.map((group) => (
                      <details key={group.name} className="rounded border border-slate-800/80">
                        <summary className="cursor-pointer px-2.5 py-2 text-[11px] font-medium text-slate-300">{group.name} · {group.presets.length}</summary>
                        <div className="grid grid-cols-2 gap-1.5 p-2 pt-0">
                          {group.presets.map((preset) => (
                            <button
                              key={`${group.name}-${preset.name}`}
                              onClick={() => addQuickSensorWidget(preset, group.name.startsWith('LEFT') ? 'left' : group.name.startsWith('RIGHT') ? 'right' : 'middle')}
                              title={`Add ${preset.name}`}
                              className="min-h-9 rounded border border-slate-800 bg-[#161B24] px-2 py-1.5 text-left text-[10px] leading-tight text-slate-200 hover:border-red-500/50 hover:bg-[#1C2330]"
                            >
                              <Plus className="mr-1 inline h-3 w-3 text-red-400" />{preset.name}
                            </button>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </details>
                <details className="mt-2.5 rounded-lg border border-slate-800 bg-[#0D1016]">
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-slate-200 flex items-center justify-between">
                    <span>Telemetry Pods (Clusters)</span>
                    <span className="text-[10px] font-mono text-slate-500">6</span>
                  </summary>
                  <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800 p-2">
                    {(
                      [
                        { id: 'cpu_cluster', label: 'CPU Cluster' },
                        { id: 'gpu_vram_cluster', label: 'GPU + VRAM Cluster' },
                        { id: 'gpu_memory_cluster', label: 'GPU Memory Cluster' },
                        { id: 'fps_cluster', label: 'RTSS FPS Cluster' },
                        { id: 'dual_net_cluster', label: 'Dual Net Cluster' },
                        { id: 'drive_rack', label: '4-Drive Rack' },
                      ] as const
                    ).map((pod) => (
                      <button
                        key={pod.id}
                        type="button"
                        onClick={() => addTelemetryPod(pod.id)}
                        className="rounded border border-slate-800 bg-[#161B24] px-2 py-2 text-left text-[11px] font-medium text-slate-200 hover:border-red-500/50 hover:bg-[#1C2330]"
                      >
                        <Plus className="mr-1 inline h-3 w-3 text-red-400" />
                        {pod.label}
                      </button>
                    ))}
                  </div>
                </details>
              </div>

              <details open className="rounded-lg border border-slate-800 bg-[#0D1016]">
                <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-slate-200 flex items-center justify-between">
                  <span>Bezels, Frames &amp; Trim</span>
                  <span className="text-[10px] font-mono text-slate-500">13</span>
                </summary>
                <div className="grid grid-cols-2 gap-2 border-t border-slate-800 p-2.5">
                  <button
                    onClick={() => addPanelStructure('dial_bezel', 'Dial Bezel', 300, 300)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Circle className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Dial Bezel</span>
                  </button>
                  <button
                    onClick={() => addWidget('panel_box')}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Box className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Chamfer Box</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('corner_brackets', 'HUD Corner Brackets', 380, 220)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Box className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">HUD Brackets</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('hex_bezel', 'Octagonal Bezel', 280, 280)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Circle className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Hex Bezel</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('riveted_plate', 'Riveted Chassis Plate', 460, 260)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Square className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Riveted Plate</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('angled_header', 'Angled Header Trim', 420, 48)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Tag className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Angled Header</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('double_rim_led', 'Double-Rim LED Frame', 380, 240)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Square className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Double-Rim LED</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('chassis_plate', 'Brushed Chassis Plate', 560, 420)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Square className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Chassis Plate</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('carbon_strip', 'Carbon Fiber Trim', 80, 600)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Layers className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Carbon Trim</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('neon_rail', 'Neon Light Rail', 10, 420)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Minus className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Neon Light Rail</span>
                  </button>
                  <button
                    onClick={() => addPanelStructure('divider_line', 'Divider Bar', 420, 4)}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Minus className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Divider Bar</span>
                  </button>
                  <button
                    onClick={() => addWidget('label_plate')}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Tag className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Label Plate</span>
                  </button>
                  <button
                    onClick={() => addWidget('hardware_icon')}
                    className="flex flex-col items-start gap-1.5 p-2.5 rounded-lg bg-[#161B24] hover:bg-[#1C2330] border border-slate-800 hover:border-slate-700 text-left transition-colors"
                  >
                    <Cpu className="w-4 h-4 text-red-400" />
                    <span className="text-xs font-medium text-slate-200 leading-tight">Hardware Icon</span>
                  </button>
                </div>
              </details>

              <details className="rounded-lg border border-slate-800 bg-[#0D1016]">
                <summary className="cursor-pointer list-none px-3 py-2.5 text-xs font-semibold text-slate-200 flex items-center justify-between">
                  <span>Uploaded Assets</span>
                  <span className="text-[10px] font-mono text-slate-500">{uploadedAssets.length}</span>
                </summary>
                <div className="border-t border-slate-800 p-2.5 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { kind: 'bezel', label: '+ Bezel' },
                        { kind: 'frame', label: '+ Frame' },
                        { kind: 'decal', label: '+ Decal' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.kind}
                        type="button"
                        onClick={() => {
                          uploadAssetKindRef.current = btn.kind;
                          customAssetUploadRef.current?.click();
                        }}
                        className="py-1.5 px-1.5 rounded border border-slate-700 bg-[#161B24] hover:bg-[#1E2532] text-[11px] font-medium text-slate-200"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoCutoutOnUpload}
                      onChange={(e) => setAutoCutoutOnUpload(e.target.checked)}
                      className="accent-red-500"
                    />
                    <span>Auto edge alpha cutout on upload</span>
                  </label>
                  <input
                    ref={customAssetUploadRef}
                    type="file"
                    accept="image/*,.svg"
                    onChange={handleUploadCustomAsset}
                    className="hidden"
                  />
                  {uploadedAssets.length === 0 ? (
                    <p className="text-[10px] text-slate-500">
                      Upload custom PNG, WebP, or SVG bezels, frames, or decals to place or reuse across panels.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                      {uploadedAssets.map((asset) => (
                        <div
                          key={asset.id}
                          className="flex items-center gap-2 rounded border border-slate-800 bg-[#161B24] p-1.5"
                        >
                          <img
                            src={asset.dataUrl}
                            alt={asset.name}
                            className="w-8 h-8 rounded object-contain bg-[#07090D] border border-slate-800 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] text-slate-200 truncate">{asset.name}</div>
                            <div className="text-[9px] uppercase text-slate-500">{asset.kind}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => placeUploadedAssetOnCanvas(asset)}
                            className="px-1.5 py-1 rounded bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-[10px] text-red-200"
                            title="Add to canvas"
                          >
                            Place
                          </button>
                          <button
                            type="button"
                            onClick={() => persistUploadedAssets(uploadedAssets.filter((a) => a.id !== asset.id))}
                            className="p-1 text-slate-500 hover:text-red-400"
                            title="Remove saved asset"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>

              <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Panel Canvas</span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {activeTemplate.width}×{activeTemplate.height}
                  </span>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Resolution Preset</label>
                  <select
                    value={`${activeTemplate.width}x${activeTemplate.height}`}
                    onChange={(e) => {
                      const [w, h] = e.target.value.split('x').map(Number);
                      if (w && h) {
                        commitTemplateUpdate({ ...activeTemplate, width: w, height: h });
                      }
                    }}
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-red-500"
                  >
                    {RESOLUTION_PRESETS.map((p) => (
                      <option key={p.label} value={`${p.w}x${p.h}`}>
                        {p.label}
                      </option>
                    ))}
                    {!RESOLUTION_PRESETS.some((p) => p.w === activeTemplate.width && p.h === activeTemplate.height) && (
                      <option value={`${activeTemplate.width}x${activeTemplate.height}`}>
                        Custom ({activeTemplate.width}×{activeTemplate.height})
                      </option>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Panel Background Plate</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => bgUploadRef.current?.click()}
                      className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Image</span>
                    </button>
                    <button
                      onClick={() => commitTemplateUpdate({ ...activeTemplate, backgroundColor: 'transparent', backgroundImageUrl: undefined })}
                      className="flex-1 py-1.5 px-2 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200"
                      title="Make the template canvas fully transparent"
                    >
                      Transparent
                    </button>
                    {activeTemplate.backgroundImageUrl && (
                      <button
                        onClick={() => commitTemplateUpdate({ ...activeTemplate, backgroundImageUrl: undefined })}
                        className="py-1.5 px-2.5 rounded-md bg-[#161B24] hover:bg-red-950/50 border border-slate-700 text-xs text-slate-300"
                        title="Remove background image"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {activeTemplate.backgroundImageUrl && (
                    <div className="space-y-1.5 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <span>Flat background tolerance</span>
                          <InfoTooltip
                            label="Edge Background Cutout"
                            description="Flood-fills matching corner pixels to transparent alpha. Raise tolerance (1-120) if soft gradients remain around a bezel edge."
                          />
                        </span>
                        <span className="font-mono text-[11px] text-slate-300">{backgroundTolerance}</span>
                      </div>
                      <input type="range" min={1} max={120} value={backgroundTolerance} onChange={(e) => setBackgroundTolerance(Number(e.target.value))} className="w-full accent-red-500" />
                      <button onClick={handleRemoveTemplateImageBackground} disabled={backgroundToolBusy} className="w-full rounded border border-slate-700 bg-[#161B24] px-2 py-1.5 text-xs text-slate-200 disabled:opacity-50">
                        {backgroundToolBusy ? 'Removing background…' : 'Remove image background'}
                      </button>
                    </div>
                  )}
                  {backgroundToolError && <p className="text-[11px] text-red-300">{backgroundToolError}</p>}
                  <input
                    ref={bgUploadRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadBackground}
                    className="hidden"
                  />
                </div>
              </div>
            </>
          )}

          {leftTab === 'layers' && (
            <div className="space-y-1.5">
              {sortedLayers.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No widgets on canvas. Switch to Add Widgets to place gauges.
                </p>
              ) : (
                sortedLayers.map((w) => {
                  const isSelected = w.id === selectedWidgetId;
                  return (
                    <div
                      key={w.id}
                      onClick={() => setSelectedWidgetId(w.id)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-red-600/15 border-red-500/50 text-slate-100'
                          : 'bg-[#161B24] border-slate-800/80 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{w.name}</div>
                        <div className="text-[11px] font-mono text-slate-400 truncate">
                          {w.type === 'text_label'
                            ? 'Text Label'
                            : w.type === 'label_plate'
                              ? `Label Plate · ${w.staticText || w.name}`
                              : w.type === 'panel_box'
                                ? `Frame · ${w.boxStyle ?? 'chamfer'}`
                                : w.type === 'hardware_icon'
                                  ? `Icon · ${w.iconName ?? 'cpu'}`
                                  : w.type === 'image'
                                    ? 'Image / Decal'
                                    : SENSOR_MAP[w.sensorId]?.shortLabel ?? w.sensorId}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            commitTemplateUpdate({
                              ...activeTemplate,
                              widgets: activeTemplate.widgets.map((item) =>
                                item.id === w.id ? { ...item, visible: !item.visible } : item
                              ),
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-slate-200"
                          title={w.visible ? 'Hide widget' : 'Show widget'}
                        >
                          {w.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            commitTemplateUpdate({
                              ...activeTemplate,
                              widgets: activeTemplate.widgets.map((item) =>
                                item.id === w.id ? { ...item, locked: !item.locked } : item
                              ),
                            });
                          }}
                          className="p-1 text-slate-400 hover:text-slate-200"
                          title={w.locked ? 'Unlock' : 'Lock position'}
                        >
                          {w.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteWidgetById(w.id);
                          }}
                          className="p-1 text-slate-400 hover:text-red-400"
                          title="Delete widget"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {leftTab === 'templates' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
                    <Radio className="w-3 h-3" />
                    <span>Live Window Pinned</span>
                  </span>
                  {!isEditingLiveProject && (
                    <button
                      type="button"
                      onClick={() => onSelectTemplate(liveTemplate.id)}
                      className="px-2 py-0.5 rounded border border-emerald-500/40 bg-emerald-950/50 hover:bg-emerald-900/50 text-[10px] font-medium text-emerald-200 whitespace-nowrap"
                    >
                      Edit Live
                    </button>
                  )}
                </div>
                <div className="text-xs font-medium text-slate-100 truncate" title={liveTemplate.name}>
                  {liveTemplate.name}
                </div>
                <p className="text-[10px] text-slate-400">
                  New, cloned, or selected projects open in Designer only and never disturb the live window until you click Send to Live.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={onCreateNewTemplate}
                  title="Create a new blank Designer project without disturbing the Live Display Window"
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={onDuplicateTemplate}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 transition-colors"
                  title="Duplicate current project as a separate draft (does not affect Live Window)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Clone</span>
                </button>
                <button
                  type="button"
                  onClick={() => { void handleSaveCurrentProject(); }}
                  className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs text-slate-200 transition-colors"
                  title="Save the current Designer project to local browser storage (IndexedDB)"
                >
                  {saveNotice === 'Saved' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{saveNotice ?? 'Save'}</span>
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={handleExportTemplate}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-800 text-xs text-slate-300"
                >
                  {exportNotice ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{exportNotice ?? 'Export JSON'}</span>
                </button>
                <button
                  onClick={() => importJsonRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#161B24] hover:bg-[#1E2532] border border-slate-800 text-xs text-slate-300"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import JSON</span>
                </button>
                <input
                  ref={importJsonRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportTemplateFile}
                  className="hidden"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onExportWorkspace}
                  title="Download full backup of all user Templates, Gauge Packs, Custom Fonts, Bridge Mappings & Alert Rules (.panelforge-workspace.json)"
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#0D1016] hover:bg-[#1E2532] border border-slate-800 text-[11px] text-slate-300"
                >
                  <Download className="w-3 h-3" />
                  <span>Backup Workspace</span>
                </button>
                <button
                  type="button"
                  onClick={() => importWorkspaceRef.current?.click()}
                  title="Restore a previously exported .panelforge-workspace.json backup"
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#0D1016] hover:bg-[#1E2532] border border-slate-800 text-[11px] text-slate-300"
                >
                  <Upload className="w-3 h-3" />
                  <span>Restore Workspace</span>
                </button>
                <input
                  ref={importWorkspaceRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      onImportWorkspace(String(reader.result || ''))
                        .then((msg) => {
                          setWorkspaceImportNotice(msg);
                          setTimeout(() => setWorkspaceImportNotice(null), 4000);
                        })
                        .catch((err) => {
                          setWorkspaceImportNotice(err instanceof Error ? err.message : 'Workspace restore failed.');
                          setTimeout(() => setWorkspaceImportNotice(null), 5000);
                        });
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
              {workspaceImportNotice && (
                <div className="text-[11px] text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded px-2.5 py-1.5">
                  {workspaceImportNotice}
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-800">
                {templates.map((tpl) => {
                  const isActive = tpl.id === activeTemplate.id;
                  const isLive = tpl.id === liveTemplate.id;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => onSelectTemplate(tpl.id)}
                      className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-red-600/15 border-red-500/50'
                          : isLive
                            ? 'bg-emerald-950/20 border-emerald-500/40 hover:border-emerald-400/60'
                            : 'bg-[#161B24] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-100 truncate">{tpl.name}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {isLive && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[9px] font-mono font-semibold text-emerald-300">
                              LIVE
                            </span>
                          )}
                          {isActive && (
                            <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-[9px] font-mono font-semibold text-red-200">
                              EDITING
                            </span>
                          )}
                          {!tpl.isBuiltIn && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteTemplate(tpl.id);
                              }}
                              className="text-slate-400 hover:text-red-400 p-0.5"
                              title="Delete project"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-400">
                          {tpl.width}×{tpl.height} · {tpl.widgets.length} widgets
                        </span>
                        {!isLive && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendToLive(tpl);
                            }}
                            title={`Display "${tpl.name}" in the Live Display Window`}
                            className="px-1.5 py-0.5 rounded border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-900/50 text-[10px] font-medium text-emerald-300 whitespace-nowrap"
                          >
                            Send to Live
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* CENTER STAGE: Toolbar + Scaled Interactive Canvas */}
      <section className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Workspace Toolbar */}
        <div className="h-11 shrink-0 bg-[#0E1218] border-b border-slate-800 px-4 flex items-center justify-between gap-3 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium whitespace-nowrap ${
              isEditingLiveProject
                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                : 'border-amber-500/35 bg-amber-950/25 text-amber-200'
            }`}
              title={
                isEditingLiveProject
                  ? 'Edits update the Live Display Window in real time.'
                  : `Editing separate project "${activeTemplate.name}". Live Display Window stays pinned to "${liveTemplate.name}".`
              }
            >
              <Radio className="w-3 h-3 shrink-0" />
              <span className="max-w-[180px] truncate">
                {isEditingLiveProject ? `LIVE: ${activeTemplate.name}` : `DRAFT: ${activeTemplate.name}`}
              </span>
            </span>
            {!isEditingLiveProject && (
              <>
                <button
                  type="button"
                  onClick={() => handleSendToLive(activeTemplate)}
                  title={`Replace Live Display Window ("${liveTemplate.name}") with "${activeTemplate.name}"`}
                  className="px-2 py-1 rounded border border-emerald-500/40 bg-emerald-950/40 hover:bg-emerald-900/50 text-[11px] font-medium text-emerald-300 whitespace-nowrap"
                >
                  Send to Live
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTemplate(liveTemplate.id)}
                  title={`Switch Designer back to the currently Live project ("${liveTemplate.name}")`}
                  className="px-2 py-1 rounded border border-slate-700 bg-[#161B24] hover:bg-slate-800 text-[11px] text-slate-300 whitespace-nowrap"
                >
                  Edit Live
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => { void handleSaveCurrentProject(); }}
              title="Save current project to local browser storage (IndexedDB)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-[#161B24] hover:bg-slate-800 text-[11px] text-slate-200 whitespace-nowrap"
            >
              {saveNotice === 'Saved' ? <Check className="w-3 h-3 text-emerald-400" /> : <Save className="w-3 h-3" />}
              <span>{saveNotice ?? 'Save'}</span>
            </button>
            <InfoTooltip
              label="Independent Designer & Live Window"
              description="Create, clone, switch, edit, and save multiple projects in Designer without disturbing the Live Display Window. Click Send to Live when you want the Live Window to switch to a draft, or click Edit Live to modify the currently live project directly."
            />
            <span className="h-4 w-px bg-slate-800 mx-0.5" />
            <span className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap ${telemetry.bridgeConnected ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300' : 'border-amber-500/30 bg-amber-950/30 text-amber-300'}`}>
              {telemetry.bridgeConnected ? `${telemetry.liveSensorIds.length} sensors live` : 'No sensor source'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSnapToGrid((v) => !v)}
              title="Snap drag and resize steps to 8px increments"
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                snapToGrid
                  ? 'bg-slate-800 border-slate-600 text-slate-100'
                  : 'bg-[#161B24] border-slate-800 text-slate-400'
              }`}
            >
              Snap 8px
            </button>
            <InfoTooltip
              label="Canvas Alignment Snap"
              description="Locks drag & resize coordinates to an invisible 8px grid so neighboring widgets align cleanly."
            />
            <button
              onClick={() => setShowGridOverlay((v) => !v)}
              className={`p-1.5 rounded border transition-colors ${
                showGridOverlay
                  ? 'bg-slate-800 border-slate-600 text-slate-100'
                  : 'bg-[#161B24] border-slate-800 text-slate-400'
              }`}
              title="Toggle alignment grid"
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-800 bg-[#161B24] text-slate-300 disabled:opacity-40 hover:border-slate-700 whitespace-nowrap"
              title="Undo last edit (Ctrl+Z)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <select
              value={String(zoomMode)}
              onChange={(e) => {
                const v = e.target.value;
                setZoomMode(v === 'fit' ? 'fit' : (Number(v) as 0.5 | 0.75 | 1));
              }}
              className="bg-[#161B24] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-200"
            >
              <option value="fit">Fit ({Math.round(scale * 100)}%)</option>
              <option value="0.5">50%</option>
              <option value="0.75">75%</option>
              <option value="1">100%</option>
            </select>
          </div>
        </div>

        {/* Canvas Viewport */}
        <div
          ref={stageRef}
          onClick={() => setSelectedWidgetId(null)}
          className="flex-1 overflow-auto flex items-center justify-center p-6 bg-[#07090D]"
        >
          <div
            style={{
              width: `${Math.round(activeTemplate.width * scale)}px`,
              height: `${Math.round(activeTemplate.height * scale)}px`,
            }}
            className="relative shadow-2xl ring-1 ring-slate-800 shrink-0"
          >
            <div
              style={{
                width: `${activeTemplate.width}px`,
                height: `${activeTemplate.height}px`,
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                backgroundColor: activeTemplate.backgroundColor,
                backgroundImage: activeTemplate.backgroundColor === 'transparent'
                  ? 'linear-gradient(45deg, #151922 25%, transparent 25%), linear-gradient(-45deg, #151922 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #151922 75%), linear-gradient(-45deg, transparent 75%, #151922 75%)'
                  : undefined,
                backgroundSize: activeTemplate.backgroundColor === 'transparent' ? '24px 24px' : undefined,
                backgroundPosition: activeTemplate.backgroundColor === 'transparent' ? '0 0, 0 12px, 12px -12px, -12px 0' : undefined,
              }}
              className="relative overflow-hidden"
            >
              {activeTemplate.backgroundImageUrl && (
                <img
                  src={activeTemplate.backgroundImageUrl}
                  alt={activeTemplate.name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full pointer-events-none select-none"
                  style={{
                    objectFit: activeTemplate.backgroundFit,
                    filter: activeTemplate.backgroundHueDeg
                      ? `hue-rotate(${activeTemplate.backgroundHueDeg}deg)`
                      : undefined,
                  }}
                />
              )}

              {showGridOverlay && (
                <div
                  className="absolute inset-0 pointer-events-none opacity-25"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.16) 1px, transparent 1px)',
                    backgroundSize: '64px 64px',
                  }}
                />
              )}

              {activeTemplate.widgets
                .slice()
                .sort((a, b) => a.zIndex - b.zIndex)
                .map((widget) => {
                  const isSelected = widget.id === selectedWidgetId;
                  return (
                    <div
                      key={widget.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedWidgetId(widget.id);
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedWidgetId(widget.id);
                        if (widget.locked) return;
                        pushUndo(activeTemplate);
                        dragStateRef.current = {
                          mode: 'move',
                          widgetId: widget.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origX: widget.x,
                          origY: widget.y,
                          origW: widget.width,
                          origH: widget.height,
                        };
                      }}
                      style={{
                        position: 'absolute',
                        left: `${widget.x}px`,
                        top: `${widget.y}px`,
                        width: `${widget.width}px`,
                        height: `${widget.height}px`,
                        zIndex: widget.zIndex,
                        cursor: widget.locked ? 'default' : 'move',
                      }}
                      className={`group ${
                        isSelected
                          ? 'ring-2 ring-red-500 ring-offset-0'
                          : 'hover:ring-1 hover:ring-slate-400/60'
                      }`}
                    >
                      <WidgetRenderer
                        widget={widget}
                        telemetry={telemetry}
                        gaugePacksMap={gaugePacksMap}
                      />

                      {isSelected && !widget.locked && (
                        <>
                          {(['nw', 'ne', 'sw', 'se'] as ResizeHandle[]).map((handle) => {
                            const posClass =
                              handle === 'nw'
                                ? '-top-2 -left-2 cursor-nwse-resize'
                                : handle === 'ne'
                                  ? '-top-2 -right-2 cursor-nesw-resize'
                                  : handle === 'sw'
                                    ? '-bottom-2 -left-2 cursor-nesw-resize'
                                    : '-bottom-2 -right-2 cursor-nwse-resize';
                            return (
                              <div
                                key={handle}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  pushUndo(activeTemplate);
                                  dragStateRef.current = {
                                    mode: 'resize',
                                    widgetId: widget.id,
                                    handle,
                                    startClientX: e.clientX,
                                    startClientY: e.clientY,
                                    origX: widget.x,
                                    origY: widget.y,
                                    origW: widget.width,
                                    origH: widget.height,
                                  };
                                }}
                                style={{
                                  width: `${Math.max(12, Math.round(12 / scale))}px`,
                                  height: `${Math.max(12, Math.round(12 / scale))}px`,
                                }}
                                className={`absolute bg-white border-2 border-red-600 rounded-sm ${posClass}`}
                              />
                            );
                          })}
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        <LiveActivityLogPanel
          scope="designer"
          title="Canvas Preview & Action Feed"
          variant="preview-dock"
          defaultCollapsed
        />
      </section>

      {/* RIGHT INSPECTOR: Selected Widget or Canvas Properties */}
      <aside className="w-[320px] shrink-0 bg-[#11151C] border-l border-slate-800/90 flex flex-col min-h-0">
        <div className="h-11 px-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-xs font-semibold text-slate-200 truncate">
            {selectedWidget ? selectedWidget.name : 'Template Properties'}
          </span>
          {selectedWidget && (
            <div className="flex items-center gap-1">
              <button
                onClick={duplicateSelectedWidget}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800"
                title="Duplicate widget"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => deleteWidgetById(selectedWidget.id)}
                className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-slate-800"
                title="Delete widget"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {selectedWidget ? (
            <>
              {/* Name & Sensor Binding */}
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Widget Name</label>
                  <input
                    type="text"
                    value={selectedWidget.name}
                    onChange={(e) => updateSelectedWidget({ name: e.target.value })}
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
                  />
                </div>

                {selectedWidget.type === 'datetime' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Display</label>
                      <select value={selectedWidget.clockDisplay ?? 'datetime'} onChange={(e) => updateSelectedWidget({ clockDisplay: e.target.value as PanelWidget['clockDisplay'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100">
                        <option value="time">Time</option><option value="date">Date</option><option value="datetime">Date &amp; Time</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Time format</label>
                      <select value={selectedWidget.clockTimeFormat ?? '24h'} onChange={(e) => updateSelectedWidget({ clockTimeFormat: e.target.value as PanelWidget['clockTimeFormat'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100">
                        <option value="12h">12 hour</option><option value="24h">24 hour</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs text-slate-400 mb-1">Date format</label>
                      <select value={selectedWidget.clockDateFormat ?? 'locale'} onChange={(e) => updateSelectedWidget({ clockDateFormat: e.target.value as PanelWidget['clockDateFormat'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100">
                        <option value="locale">Local style (e.g. 10 Dec 2026)</option><option value="dmy">Day / Month / Year</option><option value="mdy">Month / Day / Year</option><option value="ymd">Year - Month - Day</option>
                      </select>
                    </div>
                  </div>
                )}

                {selectedWidget.type !== 'text_label' &&
                  selectedWidget.type !== 'datetime' &&
                  selectedWidget.type !== 'image' &&
                  selectedWidget.type !== 'panel_box' &&
                  selectedWidget.type !== 'label_plate' &&
                  selectedWidget.type !== 'hardware_icon' && (
                  <div className="space-y-2">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Bound PC Sensor</label>
                      <select
                        value={selectedWidget.sensorId}
                        onChange={(e) => {
                          const sensorId = e.target.value;
                          const isNetworkRate = sensorId === 'net.down_mbps' || sensorId === 'net.up_mbps';
                          updateSelectedWidget({
                            sensorId,
                            secondarySensorId: selectedWidget.secondarySensorId === sensorId ? undefined : selectedWidget.secondarySensorId,
                            tertiarySensorId: selectedWidget.tertiarySensorId === sensorId ? undefined : selectedWidget.tertiarySensorId,
                            customUnit: undefined,
                            networkDisplayUnit: isNetworkRate ? selectedWidget.networkDisplayUnit ?? 'Mbps' : undefined,
                            temperatureDisplayUnit: undefined,
                            clockDisplayUnit: undefined,
                          }, true);
                        }}
                        className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-red-500"
                      >
                        {!selectedWidget.sensorId && <option value="">Choose a sensor…</option>}
                        {CATEGORIES.map((cat) => (
                          <optgroup key={cat} label={cat === 'Network' ? 'Network rates (choose units below)' : cat}>
                            {(cat === 'Network' ? SENSOR_DEFINITIONS.filter((s) => s.category === 'Network') : allSensorDefinitions.filter((s) => s.category === cat)).map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.label} ({s.unit})
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        {(showExtraNetworkSensors || extraNetworkSensors.some((sensor) => sensor.id === selectedWidget.sensorId)) && extraNetworkSensors.length > 0 && (
                          <optgroup label="Other LibreHardwareMonitor network readings">
                            {extraNetworkSensors.map((sensor) => <option key={sensor.id} value={sensor.id}>{sensor.label} ({sensor.unit || 'no unit'})</option>)}
                          </optgroup>
                        )}
                      </select>
                      {extraNetworkSensors.length > 0 && (
                        <label className="mt-1.5 flex items-center gap-2 text-[10px] text-slate-500">
                          <input type="checkbox" checked={showExtraNetworkSensors} onChange={(e) => setShowExtraNetworkSensors(e.target.checked)} className="accent-red-500" />
                          Show extra detected network sensors
                        </label>
                      )}
                      {isBuiltInNetworkRate && (
                        <div className="mt-2 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                          <label className="block text-xs text-slate-400 mb-1">Display network rate as</label>
                          <select
                            value={selectedWidget.networkDisplayUnit ?? 'Mbps'}
                            onChange={(e) => {
                              const unit = e.target.value as NonNullable<PanelWidget['networkDisplayUnit']>;
                              updateSelectedWidget({ networkDisplayUnit: unit, customUnit: unit, decimals: 1 });
                            }}
                            className="w-full bg-[#11151C] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                          >
                            <option value="KB/s">Kilobytes per second (KB/s)</option>
                            <option value="Mbps">Megabits per second (Mbps)</option>
                            <option value="MB/s">Megabytes per second (MB/s)</option>
                          </select>
                          <p className="mt-1 text-[10px] text-slate-500">The same live reading is converted to your chosen display unit.</p>
                        </div>
                      )}
                      {selectedSupportsTemperature && (
                        <div className="mt-2">
                          <label className="block text-xs text-slate-400 mb-1">Temperature unit</label>
                          <select value={selectedWidget.temperatureDisplayUnit ?? (selectedSensorUnit.includes('f') ? '°F' : '°C')} onChange={(e) => updateSelectedWidget({ temperatureDisplayUnit: e.target.value as PanelWidget['temperatureDisplayUnit'], customUnit: undefined })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100">
                            <option value="°C">Celsius (°C)</option><option value="°F">Fahrenheit (°F)</option>
                          </select>
                        </div>
                      )}
                      {selectedSupportsClockUnit && (
                        <div className="mt-2">
                          <label className="block text-xs text-slate-400 mb-1">Clock unit</label>
                          <select value={selectedWidget.clockDisplayUnit ?? (selectedSensorUnit === 'mhz' ? 'MHz' : 'GHz')} onChange={(e) => updateSelectedWidget({ clockDisplayUnit: e.target.value as PanelWidget['clockDisplayUnit'], customUnit: undefined, decimals: e.target.value === 'GHz' ? 2 : 0 })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100">
                            <option value="MHz">Megahertz (MHz)</option><option value="GHz">Gigahertz (GHz)</option>
                          </select>
                        </div>
                      )}
                      {selectedSupportsVramUnit && (
                        <div className="mt-2">
                          <label className="block text-xs text-slate-400 mb-1">VRAM display unit</label>
                          <select
                            value={selectedWidget.vramDisplayUnit ?? 'GB'}
                            onChange={(e) => {
                              const unit = e.target.value as 'GB' | 'MB';
                              updateSelectedWidget({
                                vramDisplayUnit: unit,
                                customUnit: undefined,
                                decimals: unit === 'MB' ? 0 : 2,
                              });
                            }}
                            className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                          >
                            <option value="GB">Gigabytes (GB)</option>
                            <option value="MB">Megabytes (MB)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {(selectedWidget.type === 'multi_ring' || selectedWidget.type === 'radial_gauge') && (
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">
                          {selectedWidget.type === 'multi_ring' ? 'Middle Ring Sensor' : 'Secondary Comparison Needle'}
                        </label>
                        <select
                          value={selectedWidget.secondarySensorId ?? ''}
                          onChange={(e) =>
                            updateSelectedWidget({ secondarySensorId: e.target.value || undefined }, true)
                          }
                          className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          <option value="">None</option>
                          {allSensorDefinitions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label} ({s.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedWidget.type === 'multi_ring' && (
                      <div>
                        <label className="block text-xs text-slate-400 mb-1">Inner Ring Sensor</label>
                        <select
                          value={selectedWidget.tertiarySensorId ?? ''}
                          onChange={(e) =>
                            updateSelectedWidget({ tertiarySensorId: e.target.value || undefined }, true)
                          }
                          className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          <option value="">None</option>
                          {allSensorDefinitions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label} ({s.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedWidget.type === 'sensor_value' && (
                      <div className="flex items-center justify-between pt-1">
                        <label className="text-xs text-slate-400">Seven-Segment Glow Style</label>
                        <input
                          type="checkbox"
                          checked={selectedWidget.digitalStyle === 'seven-segment'}
                          onChange={(e) =>
                            updateSelectedWidget({
                              digitalStyle: e.target.checked ? 'seven-segment' : 'standard',
                            })
                          }
                          className="accent-red-500"
                        />
                      </div>
                    )}
                  </div>
                )}

                {selectedWidget.type === 'sensor_graph' && (
                  <div className="pt-3 border-t border-slate-800 space-y-2.5">
                    <span className="text-xs font-semibold text-slate-300 block">Graph Display</span>
                    <div className="space-y-2 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <span className="text-[11px] font-medium text-slate-300">Compare live sensors</span>
                      {[['secondarySensorId', 'Second sensor'], ['tertiarySensorId', 'Third sensor']].map(([field, label]) => {
                        const current = selectedWidget[field as 'secondarySensorId' | 'tertiarySensorId'] ?? '';
                        const other = selectedWidget[field === 'secondarySensorId' ? 'tertiarySensorId' : 'secondarySensorId'];
                        return (
                          <label key={field} className="block text-[10px] text-slate-400">
                            {label}
                            <select
                              value={current}
                              onChange={(e) => updateSelectedWidget({ [field]: e.target.value || undefined }, true)}
                              className="mt-1 w-full bg-[#11151C] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                            >
                              <option value="">None</option>
                              {graphCompareSensors.filter((sensor) => sensor.id !== selectedWidget.sensorId && sensor.id !== other).map((sensor) => (
                                <option key={sensor.id} value={sensor.id}>{sensor.shortLabel} ({sensor.unit || 'no unit'})</option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                      <p className="text-[10px] text-slate-500">Comparison traces use each sensor’s own range so different units can share one graph. Missing sources are marked unavailable.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Chart style</label>
                        <select value={selectedWidget.graphStyle ?? 'area'} onChange={(e) => updateSelectedWidget({ graphStyle: e.target.value as PanelWidget['graphStyle'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
                          <option value="line">Line</option><option value="area">Area</option><option value="bar">Bars</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Orientation</label>
                        <select value={selectedWidget.graphOrientation ?? 'horizontal'} onChange={(e) => updateSelectedWidget({ graphOrientation: e.target.value as PanelWidget['graphOrientation'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
                          <option value="horizontal">Time left to right</option><option value="vertical">Time bottom to top</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">History window</label>
                        <select value={selectedWidget.graphDurationSeconds ?? 60} onChange={(e) => updateSelectedWidget({ graphDurationSeconds: Number(e.target.value) as PanelWidget['graphDurationSeconds'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
                          <option value={15}>15 seconds</option><option value={30}>30 seconds</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={300}>5 minutes</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">Grid divisions</label>
                        <select value={selectedWidget.graphTickCount ?? 4} onChange={(e) => updateSelectedWidget({ graphTickCount: Number(e.target.value) as PanelWidget['graphTickCount'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
                          <option value={2}>2</option><option value={4}>4</option><option value={6}>6</option><option value={8}>8</option>
                        </select>
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] text-slate-400 mb-1">Visual smoothing</label>
                        <select value={selectedWidget.graphSmoothing ?? 1} onChange={(e) => updateSelectedWidget({ graphSmoothing: Number(e.target.value) as PanelWidget['graphSmoothing'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2 py-1.5 text-xs text-slate-100">
                          <option value={1}>Off</option><option value={3}>3 samples</option><option value={5}>5 samples</option><option value={10}>10 samples</option>
                        </select>
                        <p className="text-[10px] text-slate-500 mt-1">Smoothing affects the drawn trace only; the live sensor value stays unchanged.</p>
                      </div>
                    </div>
                    <label className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Show grid</span>
                      <input type="checkbox" checked={selectedWidget.graphShowGrid ?? true} onChange={(e) => updateSelectedWidget({ graphShowGrid: e.target.checked })} className="accent-red-500" />
                    </label>
                    <label className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Show time labels</span>
                      <input type="checkbox" checked={selectedWidget.graphShowAxisLabels ?? false} onChange={(e) => updateSelectedWidget({ graphShowAxisLabels: e.target.checked })} className="accent-red-500" />
                    </label>
                    <label className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Show sensor warning bands</span>
                      <input type="checkbox" checked={selectedWidget.graphShowThresholdBands ?? false} onChange={(e) => updateSelectedWidget({ graphShowThresholdBands: e.target.checked })} className="accent-red-500" />
                    </label>
                    {selectedWidget.graphStyle === 'area' && (
                      <label className="block text-[11px] text-slate-400">
                        Area opacity · {Math.round((selectedWidget.graphFillOpacity ?? 0.25) * 100)}%
                        <input type="range" min={0} max={1} step={0.05} value={selectedWidget.graphFillOpacity ?? 0.25} onChange={(e) => updateSelectedWidget({ graphFillOpacity: Number(e.target.value) })} className="w-full accent-red-500 mt-1" />
                      </label>
                    )}
                  </div>
                )}

                {/* Live reading status; no synthetic sensor values are injected. */}
                {selectedSensorDef &&
                  selectedWidget.type !== 'datetime' &&
                  selectedWidget.type !== 'text_label' &&
                  selectedWidget.type !== 'image' &&
                  selectedWidget.type !== 'panel_box' &&
                  selectedWidget.type !== 'label_plate' &&
                  selectedWidget.type !== 'hardware_icon' && (
                  <div className="p-2.5 rounded-lg bg-[#161B24] border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300">Live sensor reading</span>
                      <span className={`text-xs font-mono tabular-nums ${selectedSensorReading ? 'text-emerald-300' : 'text-slate-500'}`}>
                        {selectedSensorReading ? `${selectedSensorReading.value.toFixed(selectedSensorDef.decimals)} ${selectedSensorDef.unit}` : 'Unavailable'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {selectedSensorReading ? `Source: ${selectedSensorReading.source} · updated ${new Date(selectedSensorReading.updatedAt).toLocaleTimeString()}` : 'Connect a live sensor source to preview this widget. No sample value is substituted.'}
                    </p>
                    {selectedGaugePack && selectedSensorReading && (
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                        <span>{selectedGaugePack.frameCount} states</span>
                        <span>
                          Frame{' '}
                          {(() => {
                            const mn = selectedWidget.minVal ?? selectedSensorDef.min;
                            const mx = selectedWidget.maxVal ?? selectedSensorDef.max;
                            const v = selectedSensorReading?.value ?? mn;
                            const pct = mx > mn ? Math.max(0, Math.min(1, (v - mn) / (mx - mn))) : 0;
                            return Math.round(pct * (selectedGaugePack.frameCount - 1));
                          })()}
                          /{selectedGaugePack.frameCount - 1}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 100-State Gauge Pack Selector */}
              {selectedWidget.type === 'custom_gauge' && (
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-300">100-State Gauge Pack</label>
                    <button
                      onClick={onOpenGaugeStudio}
                      className="text-xs text-red-400 hover:text-red-300 font-medium"
                    >
                      + Upload Pack
                    </button>
                  </div>
                  <select
                    value={selectedWidget.gaugePackId ?? ''}
                    onChange={(e) => updateSelectedWidget({ gaugePackId: e.target.value }, true)}
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {gaugePacks.map((pack) => (
                      <option key={pack.id} value={pack.id}>
                        {pack.name} ({pack.frameCount} states)
                      </option>
                    ))}
                  </select>
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-400">Show Numeric Overlay</label>
                    <input
                      type="checkbox"
                      checked={selectedWidget.showValueOverlay ?? true}
                      onChange={(e) => updateSelectedWidget({ showValueOverlay: e.target.checked })}
                      className="accent-red-500"
                    />
                  </div>
                </div>

              )}

              {/* Radial Arc & Threshold Configuration */}
              {selectedWidget.type === 'radial_gauge' && (
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <span className="text-xs font-semibold text-slate-300 block">
                    Radial Arc & Thresholds
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">Arc Sweep</label>
                      <select
                        value={`${selectedWidget.startAngle ?? 135}:${selectedWidget.endAngle ?? 405}`}
                        onChange={(e) => {
                          const [s, en] = e.target.value.split(':').map(Number);
                          updateSelectedWidget({ startAngle: s, endAngle: en }, true);
                        }}
                        className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="-90:269">360° Full Circle</option>
                        <option value="135:405">270° Open Arc</option>
                        <option value="180:360">180° Semi-Circle</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">Indicator</label>
                      <select
                        value={selectedWidget.gaugeIndicator ?? 'solid'}
                        onChange={(e) =>
                          updateSelectedWidget(
                            {
                              gaugeIndicator: e.target.value as
                                | 'solid'
                                | 'gradient'
                                | 'needle'
                                | 'dot'
                                | 'segmented',
                            },
                            true
                          )
                        }
                        className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="solid">Solid Fill</option>
                        <option value="gradient">Continuous Gradient</option>
                        <option value="needle">Tapered Needle</option>
                        <option value="dot">Floating Dot Pin</option>
                        <option value="segmented">Segmented Ticks</option>
                      </select>
                    </div>
                  </div>

                  {(selectedWidget.gaugeIndicator ?? 'solid') === 'segmented' && (
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-0.5">
                        Segment Tick Density
                      </label>
                      <select
                        value={selectedWidget.segmentCount ?? 20}
                        onChange={(e) =>
                          updateSelectedWidget(
                            { segmentCount: Number(e.target.value) as 10 | 20 | 100 },
                            true
                          )
                        }
                        className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                      >
                        <option value={10}>10 Discrete Ticks</option>
                        <option value={20}>20 Precision Ticks</option>
                        <option value={100}>100 Fine Ticks</option>
                      </select>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1 text-xs text-slate-400">
                      <span>Traffic-Light (0–60 / 61–85 / 86–100)</span>
                      <InfoTooltip
                        label="Dynamic Traffic-Light Arc"
                        description="Automatically shifts arc color green -> amber -> red as sensor values cross 61% and 86% of calibrated min/max range."
                      />
                    </label>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedWidget.useTrafficLight)}
                      onChange={(e) =>
                        updateSelectedWidget({ useTrafficLight: e.target.checked })
                      }
                      className="accent-red-500"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs text-slate-400">Show 0–100 Scale Labels</label>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedWidget.showScaleLabels)}
                      onChange={(e) =>
                        updateSelectedWidget({ showScaleLabels: e.target.checked })
                      }
                      className="accent-red-500"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs text-slate-400">Target Pin (%)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={
                          selectedWidget.targetMarkerPct !== null &&
                          selectedWidget.targetMarkerPct !== undefined
                        }
                        onChange={(e) =>
                          updateSelectedWidget({
                            targetMarkerPct: e.target.checked ? 75 : null,
                          })
                        }
                        className="accent-red-500"
                      />
                      {selectedWidget.targetMarkerPct !== null &&
                        selectedWidget.targetMarkerPct !== undefined && (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={selectedWidget.targetMarkerPct}
                            onChange={(e) =>
                              updateSelectedWidget({
                                targetMarkerPct: Math.max(0, Math.min(100, Number(e.target.value))),
                              })
                            }
                            className="w-14 bg-[#0D1016] border border-slate-800 rounded px-1.5 py-0.5 text-xs font-mono text-slate-100"
                          />
                        )}
                    </div>
                  </div>
                </div>
              )}

              {/* Image upload & 1-click swap for image widget */}
              {selectedWidget.type === 'image' && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">Image / Bezel Layer</span>
                    <select
                      value={selectedWidget.imageFit ?? 'contain'}
                      onChange={(e) =>
                        updateSelectedWidget({ imageFit: e.target.value as PanelWidget['imageFit'] })
                      }
                      className="bg-[#0D1016] border border-slate-800 rounded px-2 py-0.5 text-[11px] text-slate-200"
                    >
                      <option value="contain">Contain</option>
                      <option value="cover">Cover</option>
                      <option value="fill">Stretch</option>
                    </select>
                  </div>
                  <button
                    onClick={() => widgetImgUploadRef.current?.click()}
                    className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-md bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-xs font-medium text-red-100"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{selectedWidget.imageUrl ? 'Replace / Swap Image (Keep Layout)' : 'Upload Image / Decal'}</span>
                  </button>
                  {uploadedAssets.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const found = uploadedAssets.find((a) => a.id === e.target.value);
                        if (found) updateSelectedWidget({ imageUrl: found.dataUrl }, true);
                      }}
                      className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      <option value="">Swap from Uploaded Assets ({uploadedAssets.length})…</option>
                      {uploadedAssets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.kind})
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedWidget.imageUrl && (
                    <>
                      <button onClick={handleRemoveWidgetImageBackground} disabled={backgroundToolBusy} className="w-full rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                        {backgroundToolBusy ? 'Removing background…' : 'Cutout flat background to alpha'}
                      </button>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span>Tolerance</span>
                        <input type="range" min={1} max={120} value={backgroundTolerance} onChange={(e) => setBackgroundTolerance(Number(e.target.value))} className="flex-1 accent-red-500" />
                        <span className="font-mono">{backgroundTolerance}</span>
                      </div>
                    </>
                  )}
                  {backgroundToolError && <p className="text-[11px] text-red-300">{backgroundToolError}</p>}
                  <input
                    ref={widgetImgUploadRef}
                    type="file"
                    accept="image/*,.svg"
                    onChange={handleUploadWidgetImage}
                    className="hidden"
                  />
                </div>
              )}

              {/* Panel Box Style & Context Trim Inspector */}
              {selectedWidget.type === 'panel_box' && (
                <div className="pt-3 border-t border-slate-800 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-300">Panel Frame Style</label>
                  <select
                    value={selectedWidget.boxStyle ?? 'chamfer'}
                    onChange={(e) =>
                      updateSelectedWidget({ boxStyle: e.target.value as PanelBoxStyle }, true)
                    }
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    <option value="chamfer">Chamfered Tech Frame</option>
                    <option value="corner_brackets">HUD Corner Brackets</option>
                    <option value="hex_bezel">Octagonal / Hex Bezel</option>
                    <option value="riveted_plate">Riveted Chassis Plate</option>
                    <option value="angled_header">Angled Header Trim Bar</option>
                    <option value="double_rim_led">Double-Rim LED Frame</option>
                    <option value="dial_bezel">Circular 3D Dial Bezel</option>
                    <option value="chassis_plate">Brushed Metal Chassis Plate</option>
                    <option value="carbon_strip">Carbon Fiber Trim Strip</option>
                    <option value="neon_rail">Glowing Neon Light Rail</option>
                    <option value="divider_line">Metallic / Glowing Divider Bar</option>
                    <option value="bezel">Recessed Metallic Bezel</option>
                    <option value="glass">Tinted Glass Panel</option>
                    <option value="rect">Clean Solid Box</option>
                  </select>

                  <details open className="rounded-md border border-slate-800 bg-[#0D1016] p-2 space-y-2">
                    <summary className="cursor-pointer text-[11px] font-semibold text-slate-300">
                      Trim &amp; Fasteners
                    </summary>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                        <span>Chamfer / Arm</span>
                        <span className="font-mono">{selectedWidget.frameChamferPx ?? 22}px</span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={48}
                        value={selectedWidget.frameChamferPx ?? 22}
                        onChange={(e) =>
                          updateSelectedWidget({ frameChamferPx: Number(e.target.value) })
                        }
                        className="w-full accent-red-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-0.5">Fasteners</label>
                        <select
                          value={
                            selectedWidget.frameFasteners ??
                            (selectedWidget.boxStyle === 'riveted_plate'
                              ? 'rivets'
                              : selectedWidget.boxStyle === 'chassis_plate'
                                ? 'bolts'
                                : 'none')
                          }
                          onChange={(e) =>
                            updateSelectedWidget({
                              frameFasteners: e.target.value as 'none' | 'bolts' | 'rivets',
                            })
                          }
                          className="w-full bg-[#11151C] border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                        >
                          <option value="none">None</option>
                          <option value="bolts">Hex Bolts</option>
                          <option value="rivets">Domed Rivets</option>
                        </select>
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedWidget({
                              backgroundColor:
                                selectedWidget.backgroundColor === 'transparent'
                                  ? '#111622'
                                  : 'transparent',
                            })
                          }
                          className="w-full py-1 px-2 rounded border border-slate-700 bg-[#11151C] text-[11px] text-slate-200 hover:border-slate-500"
                        >
                          {selectedWidget.backgroundColor === 'transparent'
                            ? 'Transparent Interior'
                            : 'Make Transparent'}
                        </button>
                      </div>
                    </div>
                    <label className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Accent trim highlight</span>
                      <input
                        type="checkbox"
                        checked={selectedWidget.frameShowAccentLine ?? true}
                        onChange={(e) =>
                          updateSelectedWidget({ frameShowAccentLine: e.target.checked })
                        }
                        className="accent-red-500"
                      />
                    </label>
                  </details>
                </div>
              )}

              {/* Hardware Icon Picker */}
              {selectedWidget.type === 'hardware_icon' && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">Hardware Icon Glyph</label>
                  <select
                    value={selectedWidget.iconName ?? 'cpu'}
                    onChange={(e) =>
                      updateSelectedWidget({ iconName: e.target.value as HardwareIconName }, true)
                    }
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                  >
                    {HARDWARE_ICON_OPTIONS.map((ic) => (
                      <option key={ic.id} value={ic.id}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Static Text or Label Plate Text */}
              {(selectedWidget.type === 'text_label' || selectedWidget.type === 'label_plate') && (
                <div className="pt-3 border-t border-slate-800">
                  <label className="block text-xs text-slate-400 mb-1">
                    {selectedWidget.type === 'label_plate' ? 'Plate Header Text' : 'Display Text'}
                  </label>
                  <input
                    type="text"
                    value={selectedWidget.staticText ?? ''}
                    onChange={(e) => updateSelectedWidget({ staticText: e.target.value })}
                    className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </div>
              )}

              {/* Geometry */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <span className="text-xs font-semibold text-slate-300 block">Position & Dimensions</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { label: 'X (px)', key: 'x' },
                      { label: 'Y (px)', key: 'y' },
                      { label: 'Width', key: 'width' },
                      { label: 'Height', key: 'height' },
                    ] as const
                  ).map((f) => (
                    <div key={f.key}>
                      <label className="block text-[11px] text-slate-400 mb-0.5">{f.label}</label>
                      <input
                        type="number"
                        value={selectedWidget[f.key]}
                        onChange={(e) =>
                          updateSelectedWidget({ [f.key]: Math.max(0, Number(e.target.value)) })
                        }
                        className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono tabular-nums text-slate-100"
                      />
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {[
                    {
                      label: 'Center H',
                      apply: () => ({ x: Math.max(0, Math.round((activeTemplate.width - selectedWidget.width) / 2)) }),
                    },
                    {
                      label: 'Center V',
                      apply: () => ({ y: Math.max(0, Math.round((activeTemplate.height - selectedWidget.height) / 2)) }),
                    },
                    { label: 'Align L', apply: () => ({ x: 16 }) },
                    { label: 'Align T', apply: () => ({ y: 16 }) },
                    {
                      label: 'Snap 8px',
                      apply: () => ({
                        x: Math.round(selectedWidget.x / 8) * 8,
                        y: Math.round(selectedWidget.y / 8) * 8,
                        width: Math.max(8, Math.round(selectedWidget.width / 8) * 8),
                        height: Math.max(8, Math.round(selectedWidget.height / 8) * 8),
                      }),
                    },
                    {
                      label: 'Fill W',
                      apply: () => ({ x: 16, width: Math.max(64, activeTemplate.width - 32) }),
                    },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => updateSelectedWidget(btn.apply(), true)}
                      className="py-1 px-1.5 rounded border border-slate-800 bg-[#161B24] hover:border-slate-600 text-[10px] font-medium text-slate-300"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => updateSelectedWidget({ zIndex: selectedWidget.zIndex + 1 })}
                    className="flex-1 flex items-center justify-center gap-1 py-1 px-2 text-xs bg-[#161B24] border border-slate-800 rounded hover:border-slate-700 text-slate-300"
                  >
                    <Layers className="w-3 h-3" />
                    <span>Bring Forward</span>
                  </button>
                  <button
                    onClick={() => updateSelectedWidget({ zIndex: Math.max(1, selectedWidget.zIndex - 1) })}
                    className="flex-1 flex items-center justify-center gap-1 py-1 px-2 text-xs bg-[#161B24] border border-slate-800 rounded hover:border-slate-700 text-slate-300"
                  >
                    <span>Send Back</span>
                  </button>
                </div>
              </div>

              {/* Range Calibration */}
              {selectedSensorDef &&
                selectedWidget.type !== 'text_label' &&
                selectedWidget.type !== 'image' &&
                selectedWidget.type !== 'panel_box' &&
                selectedWidget.type !== 'label_plate' &&
                selectedWidget.type !== 'hardware_icon' && (
                  <div className="pt-3 border-t border-slate-800 space-y-2">
                    <span className="text-xs font-semibold text-slate-300 block">Scale & Label</span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-0.5">Min ({selectedSensorDef.unit || 'sensor units'})</label>
                        <input
                          type="number"
                          value={selectedWidget.minVal ?? selectedSensorDef.min}
                          onChange={(e) => updateSelectedWidget({ minVal: Number(e.target.value) })}
                          className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-400 mb-0.5">Max ({selectedSensorDef.unit || 'sensor units'})</label>
                        <input
                          type="number"
                          value={selectedWidget.maxVal ?? selectedSensorDef.max}
                          onChange={(e) => updateSelectedWidget({ maxVal: Number(e.target.value) })}
                          className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-slate-400">Show Label</label>
                      <input
                        type="checkbox"
                        checked={selectedWidget.showLabel}
                        onChange={(e) => updateSelectedWidget({ showLabel: e.target.checked })}
                        className="accent-red-500"
                      />
                    </div>
                    {selectedWidget.showLabel && (
                      <input
                        type="text"
                        placeholder={selectedSensorDef.shortLabel}
                        value={selectedWidget.customLabel ?? ''}
                        onChange={(e) => updateSelectedWidget({ customLabel: e.target.value })}
                        className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                      />
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <label className="flex items-center gap-2 text-[11px] text-slate-400">
                        <input type="checkbox" checked={selectedWidget.showUnit} onChange={(e) => updateSelectedWidget({ showUnit: e.target.checked })} className="accent-red-500" />Show unit
                      </label>
                      <label className="text-[11px] text-slate-400">Decimals
                        <input type="number" min={0} max={4} value={selectedWidget.decimals ?? selectedSensorDef.decimals} onChange={(e) => updateSelectedWidget({ decimals: Math.max(0, Math.min(4, Number(e.target.value))) })} className="mt-1 w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100" />
                      </label>
                      <label className="col-span-2 text-[11px] text-slate-400">Custom unit label (optional)
                        <input type="text" value={selectedWidget.customUnit ?? ''} onChange={(e) => updateSelectedWidget({ customUnit: e.target.value })} placeholder={selectedSensorDef.unit} className="mt-1 w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100" />
                      </label>
                    </div>
                  </div>
                )}

              {/* Background, Border & Border Glow */}
              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <span className="text-xs font-semibold text-slate-300 block">Background & Border Glow</span>
                <label className="block text-[11px] text-slate-400">Element opacity · {Math.round(selectedWidget.opacity * 100)}%
                  <input type="range" min={0} max={1} step={0.01} value={selectedWidget.opacity} onChange={(e) => updateSelectedWidget({ opacity: Number(e.target.value) })} className="mt-1 w-full accent-red-500" />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] text-slate-400">Background</label>
                      <button
                        onClick={() => updateSelectedWidget({ backgroundColor: 'transparent' })}
                        className={`text-[10px] underline ${selectedWidget.backgroundColor === 'transparent' ? 'text-emerald-300' : 'text-slate-400 hover:text-slate-200'}`}
                        aria-pressed={selectedWidget.backgroundColor === 'transparent'}
                      >
                        Transparent
                      </button>
                    </div>
                    <input
                      type="color"
                      value={
                        selectedWidget.backgroundColor === 'transparent'
                          ? '#111622'
                          : selectedWidget.backgroundColor
                      }
                      onChange={(e) => updateSelectedWidget({ backgroundColor: e.target.value })}
                      className="w-full h-7 bg-[#0D1016] border border-slate-800 rounded cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[11px] text-slate-400">Border Color</label>
                      <button
                        onClick={() => updateSelectedWidget({ borderColor: 'transparent', borderWidth: 0 })}
                        className="text-[10px] text-slate-400 hover:text-slate-200 underline"
                      >
                        None
                      </button>
                    </div>
                    <input
                      type="color"
                      value={
                        selectedWidget.borderColor === 'transparent'
                          ? '#EF4444'
                          : selectedWidget.borderColor
                      }
                      onChange={(e) =>
                        updateSelectedWidget({
                          borderColor: e.target.value,
                          borderWidth: selectedWidget.borderWidth || 1,
                        })
                      }
                      className="w-full h-7 bg-[#0D1016] border border-slate-800 rounded cursor-pointer"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Glow Color</label>
                    <input
                      type="color"
                      value={selectedWidget.borderGlowColor || selectedWidget.accentColor}
                      onChange={(e) => updateSelectedWidget({ borderGlowColor: e.target.value })}
                      className="w-full h-7 bg-[#0D1016] border border-slate-800 rounded cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Glow (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={32}
                      value={selectedWidget.borderGlowSize ?? 0}
                      onChange={(e) => updateSelectedWidget({ borderGlowSize: Number(e.target.value) })}
                      className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Border (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={8}
                      value={selectedWidget.borderWidth ?? (selectedWidget.borderColor !== 'transparent' ? 1 : 0)}
                      onChange={(e) => updateSelectedWidget({ borderWidth: Number(e.target.value) })}
                      className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Typography & Colors */}
              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Typography & Palette</span>
                  <button
                    onClick={onOpenFontStudio}
                    className="text-[11px] text-red-400 hover:text-red-300 font-medium"
                  >
                    + Browse Free Fonts
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Font</label>
                    <select
                      value={selectedWidget.fontFamily}
                      onChange={(e) =>
                        updateSelectedWidget({ fontFamily: e.target.value as WidgetFontFamily })
                      }
                      className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="mono">JetBrains Mono</option>
                      <option value="display">Chakra Petch</option>
                      <option value="sans">Plus Jakarta Sans</option>
                      {activeFonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Size (px)</label>
                    <input
                      type="number"
                      min={10}
                      max={160}
                      value={selectedWidget.fontSize}
                      onChange={(e) => updateSelectedWidget({ fontSize: Number(e.target.value) })}
                      className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Font weight</label>
                    <select value={selectedWidget.fontWeight} onChange={(e) => updateSelectedWidget({ fontWeight: e.target.value as PanelWidget['fontWeight'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100">
                      <option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-0.5">Text alignment</label>
                    <select value={selectedWidget.textAlign} onChange={(e) => updateSelectedWidget({ textAlign: e.target.value as PanelWidget['textAlign'] })} className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100">
                      <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { label: 'Text', key: 'textColor' },
                      { label: 'Accent', key: 'accentColor' },
                      { label: 'Critical', key: 'criticalColor' },
                    ] as const
                  ).map((c) => (
                    <div key={c.key}>
                      <label className="block text-[11px] text-slate-400 mb-0.5">{c.label}</label>
                      <input
                        type="color"
                        value={selectedWidget[c.key]}
                        onChange={(e) => updateSelectedWidget({ [c.key]: e.target.value })}
                        className="w-full h-7 bg-[#0D1016] border border-slate-800 rounded cursor-pointer"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Template Name</label>
                <input
                  type="text"
                  value={activeTemplate.name}
                  onChange={(e) =>
                    commitTemplateUpdate({ ...activeTemplate, name: e.target.value })
                  }
                  className="w-full bg-[#0D1016] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Width (px)</label>
                  <input
                    type="number"
                    value={activeTemplate.width}
                    onChange={(e) =>
                      commitTemplateUpdate({
                        ...activeTemplate,
                        width: Math.max(320, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Height (px)</label>
                  <input
                    type="number"
                    value={activeTemplate.height}
                    onChange={(e) =>
                      commitTemplateUpdate({
                        ...activeTemplate,
                        height: Math.max(200, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#0D1016] border border-slate-800 rounded px-2 py-1 text-xs font-mono text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Canvas Background Base Color</label>
                <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeTemplate.backgroundColor === 'transparent' ? '#0A0B0E' : activeTemplate.backgroundColor}
                  onChange={(e) =>
                    commitTemplateUpdate({ ...activeTemplate, backgroundColor: e.target.value })
                  }
                  className="flex-1 h-8 bg-[#0D1016] border border-slate-800 rounded cursor-pointer"
                />
                <button onClick={() => commitTemplateUpdate({ ...activeTemplate, backgroundColor: 'transparent', backgroundImageUrl: undefined })} className="px-2 py-1.5 rounded border border-slate-700 text-[11px] text-slate-300">Transparent</button>
                </div>
              </div>

              {activeTemplate.backgroundImageUrl && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => bgUploadRef.current?.click()}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-xs font-medium text-red-100"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Replace Plate Image (Keep Widgets)</span>
                  </button>
                  <div className="flex justify-between text-xs text-slate-400 mb-1">
                    <span>Background Plate Hue Shift</span>
                    <span className="font-mono">{activeTemplate.backgroundHueDeg ?? 0}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={activeTemplate.backgroundHueDeg ?? 0}
                    onChange={(e) =>
                      commitTemplateUpdate({
                        ...activeTemplate,
                        backgroundHueDeg: Number(e.target.value),
                      })
                    }
                    className="w-full accent-red-500"
                  />
                </div>
              )}

              {/* Global Template Recolorizer */}
              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <span className="text-xs font-semibold text-slate-300 block">
                  Global Theme & Glow Recolor
                </span>
                <p className="text-[11px] text-slate-400">
                  Recolor all gauge accents, border glows, and panel box tints together—or click any individual widget to customize it separately.
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    { name: 'Crimson Carbon', accent: '#EF4444', boxBg: '#190507', text: '#FCA5A5', hue: 0 },
                    { name: 'Cyan Reactor', accent: '#06B6D4', boxBg: '#04161D', text: '#67E8F9', hue: 190 },
                    { name: 'Amber Telemetry', accent: '#F59E0B', boxBg: '#1A1104', text: '#FDE68A', hue: 38 },
                    { name: 'Stealth Mono', accent: '#94A3B8', boxBg: '#0F172A', text: '#F1F5F9', hue: 0 },
                    { name: 'Violet Neon', accent: '#A855F7', boxBg: '#150721', text: '#E9D5FF', hue: 270 },
                  ].map((theme) => (
                    <button
                      key={theme.name}
                      type="button"
                      onClick={() => {
                        commitTemplateUpdate({
                          ...activeTemplate,
                          backgroundHueDeg: theme.hue,
                          widgets: activeTemplate.widgets.map((w) => {
                            const isMetalOrCarbon =
                              w.type === 'panel_box' &&
                              (w.boxStyle === 'chassis_plate' ||
                                w.boxStyle === 'carbon_strip' ||
                                w.boxStyle === 'bezel' ||
                                w.boxStyle === 'riveted_plate');
                            const isTransparentBg = !w.backgroundColor || w.backgroundColor === 'transparent';
                            return {
                              ...w,
                              accentColor: theme.accent,
                              borderGlowColor:
                                w.borderGlowSize && w.borderGlowSize > 0
                                  ? theme.accent
                                  : w.borderGlowColor,
                              borderColor: isMetalOrCarbon
                                ? w.borderColor
                                : w.borderColor && w.borderColor !== 'transparent'
                                  ? theme.accent
                                  : w.borderColor,
                              backgroundColor: isTransparentBg || isMetalOrCarbon
                                ? w.backgroundColor
                                : theme.boxBg,
                              textColor:
                                w.type === 'label_plate' ? theme.text : w.textColor,
                            };
                          }),
                        });
                      }}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded border border-slate-800 bg-[#0D1016] hover:border-slate-600 text-xs text-slate-200 transition-colors"
                      title={`Apply ${theme.name} across template (preserves transparent interiors)`}
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-sm border border-white/20" style={{ backgroundColor: theme.accent }} />
                        <span>{theme.name}</span>
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">Apply</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
