export type WidgetType =
  | 'custom_gauge'
  | 'radial_gauge'
  | 'multi_ring'
  | 'sensor_value'
  | 'datetime'
  | 'sensor_bar'
  | 'sensor_graph'
  | 'sensor_histogram'
  | 'fan_rotor'
  | 'dot_matrix'
  | 'panel_box'
  | 'label_plate'
  | 'hardware_icon'
  | 'text_label'
  | 'image'
  | 'drive_block';

export type WidgetFontFamily = string;

export type HardwareIconName =
  | 'cpu'
  | 'cpu-cores'
  | 'gpu'
  | 'droplet'
  | 'fan'
  | 'bolt-wave'
  | 'ram'
  | 'nvme'
  | 'network'
  | 'database'
  | 'gamepad'
  | 'media-drive'
  | 'stopwatch'
  | 'thermometer'
  | 'mobo'
  | 'gauge'
  | 'power';

export type PanelBoxStyle =
  | 'rect'
  | 'chamfer'
  | 'glass'
  | 'bezel'
  | 'chassis_plate'
  | 'carbon_strip'
  | 'neon_rail'
  | 'dial_bezel'
  | 'divider_line'
  | 'corner_brackets'
  | 'hex_bezel'
  | 'riveted_plate'
  | 'angled_header'
  | 'double_rim_led';

export type GaugePackCategory =
  | 'Analog & Needle'
  | 'Circular HUD'
  | 'Linear & Bars'
  | 'Matrix & Indicators'
  | 'Custom';

export interface CustomGaugePack {
  id: string;
  name: string;
  description: string;
  category?: GaugePackCategory;
  frameCount: number;
  /** Ordered array of frame URLs (data URLs or SVG data URIs) from state 0 to frameCount - 1 */
  frames: string[];
  sourceType: 'builtin' | 'multi-file' | 'sprite-sheet' | 'matrix';
  createdAt: number;
}

export type MatrixGeometry = 'full-circle' | 'arc-270' | 'semi-180' | 'hbar' | 'vpill';
export type MatrixIndicator = 'solid' | 'gradient' | 'needle' | 'dot' | 'segmented';
export type MatrixScale = 'minimal' | 'graduated';
export type MatrixTheme = 'dark' | 'light';
export type MatrixClusterMode = 'traffic-light' | 'eco' | 'sport' | 'hud-cyan';

export interface GaugeMatrixConfig {
  geometry: MatrixGeometry;
  indicator: MatrixIndicator;
  scale: MatrixScale;
  theme: MatrixTheme;
  clusterMode?: MatrixClusterMode;
  segmentCount?: 10 | 20 | 100;
  skeuomorphicBezel?: boolean;
  targetMarkerPct?: number | null;
  /** Preserve original theme plate behavior, force an opaque canvas, or preserve alpha. */
  backgroundMode?: 'style' | 'opaque' | 'transparent';
}

export interface CustomFontRecord {
  id: string;
  name: string;
  family: string;
  category: 'LCD & Sci-Fi' | 'Monospace Telemetry' | 'Condensed Display' | 'Uploaded';
  source: 'google' | 'upload';
  googleFamilyParam?: string;
  dataUrl?: string;
  activeInDesigner: boolean;
}

export interface PanelWidget {
  id: string;
  type: WidgetType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  visible: boolean;
  locked: boolean;

  /** Sensor binding */
  sensorId: string;
  secondarySensorId?: string;
  tertiarySensorId?: string;
  minVal?: number;
  maxVal?: number;
  decimals?: number;
  showUnit: boolean;
  customUnit?: string;
  networkDisplayUnit?: 'KB/s' | 'Mbps' | 'MB/s';
  valueScale?: number;
  clockDisplay?: 'time' | 'date' | 'datetime';
  clockTimeFormat?: '12h' | '24h';
  clockDateFormat?: 'locale' | 'dmy' | 'mdy' | 'ymd';
  clockDisplayUnit?: 'MHz' | 'GHz';
  temperatureDisplayUnit?: '°C' | '°F';
  vramDisplayUnit?: 'GB' | 'MB';
  showLabel: boolean;
  customLabel?: string;

  /** Visual styling */
  fontFamily: WidgetFontFamily;
  fontSize: number;
  fontWeight: '500' | '600' | '700';
  textAlign: 'left' | 'center' | 'right';
  textColor: string;
  labelColor: string;
  accentColor: string;
  warningColor: string;
  criticalColor: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth?: number;
  borderGlowColor?: string;
  borderGlowSize?: number;
  borderRadius: number;
  opacity: number;
  digitalStyle?: 'standard' | 'seven-segment';

  /** Input panel box / label plate / hardware icon */
  boxStyle?: PanelBoxStyle;
  iconName?: HardwareIconName;
  frameChamferPx?: number;
  frameFasteners?: 'none' | 'bolts' | 'rivets';
  frameShowAccentLine?: boolean;

  /** Custom 100-state gauge settings */
  gaugePackId?: string;
  showValueOverlay?: boolean;
  overlayOffsetY?: number;

  /** Radial gauge settings */
  startAngle?: number;
  endAngle?: number;
  strokeWidth?: number;
  showTicks?: boolean;
  showScaleLabels?: boolean;
  gaugeIndicator?: MatrixIndicator;
  segmentCount?: 10 | 20 | 100;
  useTrafficLight?: boolean;
  targetMarkerPct?: number | null;

  /** Bar settings */
  barOrientation?: 'horizontal' | 'vertical';
  barSegments?: number;

  /** Graph settings */
  graphStyle?: 'line' | 'area' | 'bar';
  graphOrientation?: 'horizontal' | 'vertical';
  graphDurationSeconds?: 15 | 30 | 60 | 120 | 300;
  graphSmoothing?: 1 | 3 | 5 | 10;
  graphTickCount?: 2 | 4 | 6 | 8;
  graphShowThresholdBands?: boolean;
  graphShowAxisLabels?: boolean;
  graphFillOpacity?: number;
  graphShowGrid?: boolean;

  /** Static text or image */
  staticText?: string;
  imageUrl?: string;
  imageFit?: 'contain' | 'cover' | 'fill';
}

export interface PanelTemplate {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  backgroundColor: string;
  backgroundImageUrl?: string;
  backgroundFit: 'cover' | 'contain' | 'fill';
  /** Optional CSS hue-rotate (deg) for recoloring raster plates */
  backgroundHueDeg?: number;
  widgets: PanelWidget[];
  updatedAt: number;
  isBuiltIn?: boolean;
}
