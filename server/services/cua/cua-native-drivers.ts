import { randomUUID } from 'node:crypto';
import type { CuaValidatedAction } from './cua-action-schema.ts';
import type { CuaMonitorDescriptor, CuaResolvedPoint } from './cua-coordinate-normalizer.ts';
import type { CuaInputExecutor } from './cua-input-executor.ts';
import type { CuaRedactionRegion } from './cua-redaction.ts';
import { computeFrameSha256, type CuaFrameSnapshot } from './cua-screen-analysis.ts';
import type { CuaScreenCaptureAdapter } from './cua-screen-capture.ts';

export interface CuaPackageProbeResult {
  name: string;
  version: string;
  license: string;
  purpose: string;
  installed: boolean;
  loadable: boolean;
  reason: string | null;
}

export interface CuaNativeEnvironmentProbe {
  platform: string;
  hasGuiDisplay: boolean;
  packages: CuaPackageProbeResult[];
}

export function hasDesktopDisplay(): boolean {
  if (process.platform === 'win32' || process.platform === 'darwin') {
    return true;
  }
  return Boolean(process.env.DISPLAY?.trim() || process.env.WAYLAND_DISPLAY?.trim());
}

const APPROVED_PACKAGES: ReadonlyArray<{ name: string; version: string; license: string; purpose: string }> = [
  { name: 'sharp', version: '0.35.6', license: 'Apache-2.0', purpose: 'Frame compression, resizing & opaque black redaction masks' },
  { name: 'screenshot-desktop', version: '1.15.8', license: 'MIT', purpose: 'Multi-monitor desktop screen capture' },
  { name: '@nut-tree-fork/nut-js', version: '4.2.6', license: 'Apache-2.0', purpose: 'OS mouse & keyboard input (replaces removed @nut-tree/nut-js)' },
  { name: 'uiohook-napi', version: '1.5.5', license: 'MIT', purpose: 'Global emergency-stop hotkey & pointer-movement interrupt' },
];

let cachedProbe: { at: number; value: CuaNativeEnvironmentProbe } | null = null;
const PROBE_CACHE_MS = 15_000;

/**
 * Lazily checks whether each approved CUA package is installed and loadable on the current host.
 * Never throws, never initializes a display, and never moves the pointer or captures a frame.
 */
export async function probeCuaNativePackages(forceRefresh = false): Promise<CuaNativeEnvironmentProbe> {
  if (!forceRefresh && cachedProbe && Date.now() - cachedProbe.at < PROBE_CACHE_MS) {
    return cachedProbe.value;
  }
  const gui = hasDesktopDisplay();
  const packages: CuaPackageProbeResult[] = [];
  for (const spec of APPROVED_PACKAGES) {
    try {
      await import(spec.name);
      packages.push({
        ...spec,
        installed: true,
        loadable: true,
        reason: null,
      });
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Unable to load module.';
      const concise = raw.split('\n')[0].slice(0, 180);
      const missingX11 = /libXtst\.so\.6/i.test(concise);
      packages.push({
        ...spec,
        installed: !/ERR_MODULE_NOT_FOUND|Cannot find module/i.test(concise),
        loadable: false,
        reason: missingX11
          ? 'Installed; requires a desktop GUI library (Windows runtime or Linux X11 libXtst.so.6).'
          : concise,
      });
    }
  }
  const value: CuaNativeEnvironmentProbe = {
    platform: process.platform,
    hasGuiDisplay: gui,
    packages,
  };
  cachedProbe = { at: Date.now(), value };
  return value;
}

/**
 * Composites opaque black redaction boxes over sensitive regions before a frame can leave the device.
 */
export async function applyRedactionRegionsWithSharp(
  imageBytes: Buffer,
  width: number,
  height: number,
  regions: readonly CuaRedactionRegion[],
): Promise<Buffer> {
  if (!regions.length) return imageBytes;
  const sharpMod = await import('sharp');
  const sharp = sharpMod.default;
  const overlays = regions
    .map(region => {
      const left = Math.max(0, Math.min(width - 1, Math.floor(region.x * width)));
      const top = Math.max(0, Math.min(height - 1, Math.floor(region.y * height)));
      const w = Math.max(1, Math.min(width - left, Math.ceil(region.width * width)));
      const h = Math.max(1, Math.min(height - top, Math.ceil(region.height * height)));
      return {
        input: {
          create: {
            width: w,
            height: h,
            channels: 4 as const,
            background: { r: 0, g: 0, b: 0, alpha: 1 },
          },
        },
        left,
        top,
      };
    });
  return sharp(imageBytes).composite(overlays).webp({ quality: 75 }).toBuffer();
}

/**
 * Real screen-capture adapter backed by `screenshot-desktop` + `sharp`.
 * Truthfully reports `available: false` on headless hosts without a GUI display.
 */
export function createNativeScreenCaptureAdapter(
  probe: CuaNativeEnvironmentProbe,
): CuaScreenCaptureAdapter {
  const sharpPkg = probe.packages.find(p => p.name === 'sharp');
  const capPkg = probe.packages.find(p => p.name === 'screenshot-desktop');
  const ready = Boolean(probe.hasGuiDisplay && sharpPkg?.loadable && capPkg?.loadable);
  const reason = ready
    ? null
    : !probe.hasGuiDisplay
      ? `Packages installed, but no GUI desktop display is active on this ${probe.platform} host. Run on Windows to capture screens.`
      : sharpPkg?.reason || capPkg?.reason || 'Screen capture dependencies could not be loaded.';

  return {
    available: ready,
    providerName: ready ? 'screenshot-desktop+sharp' : 'unavailable',
    unavailableReason: reason,
    async listMonitors(): Promise<CuaMonitorDescriptor[]> {
      if (!ready) return [];
      const screenshotMod = await import('screenshot-desktop');
      const screenshot = screenshotMod.default as unknown as {
        listDisplays?: () => Promise<Array<{ id?: string | number; name?: string; width?: number; height?: number; left?: number; top?: number; dpiScale?: number }>>;
      };
      if (typeof screenshot.listDisplays !== 'function') {
        return [{ id: 'primary', originX: 0, originY: 0, logicalWidth: 1920, logicalHeight: 1080, scaleFactor: 1, primary: true }];
      }
      const displays = await screenshot.listDisplays();
      return displays.map((d, index) => ({
        id: String(d.id ?? (index === 0 ? 'primary' : `display-${index}`)),
        originX: Number.isFinite(d.left) ? Number(d.left) : 0,
        originY: Number.isFinite(d.top) ? Number(d.top) : 0,
        logicalWidth: Number.isFinite(d.width) && Number(d.width) > 0 ? Number(d.width) : 1920,
        logicalHeight: Number.isFinite(d.height) && Number(d.height) > 0 ? Number(d.height) : 1080,
        scaleFactor: Number.isFinite(d.dpiScale) && Number(d.dpiScale) > 0 ? Number(d.dpiScale) : 1,
        primary: index === 0,
      }));
    },
    async captureFrame(monitorId: string): Promise<CuaFrameSnapshot> {
      if (!ready) throw new Error(reason || 'Screen capture unavailable.');
      const screenshotMod = await import('screenshot-desktop');
      const sharpMod = await import('sharp');
      const screenshot = screenshotMod.default as unknown as (opts?: { screen?: string; format?: string }) => Promise<Buffer>;
      const rawPng = await screenshot({
        screen: monitorId === 'primary' ? undefined : monitorId,
        format: 'png',
      });
      const sharp = sharpMod.default;
      const meta = await sharp(rawPng).metadata();
      const width = meta.width || 1920;
      const height = meta.height || 1080;
      const webp = await sharp(rawPng)
        .resize({ width: Math.min(1280, width), withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer();
      return {
        frameId: randomUUID(),
        monitorId,
        capturedAt: new Date().toISOString(),
        width,
        height,
        mimeType: 'image/webp',
        bytes: webp,
        sha256: computeFrameSha256(webp),
        activeWindowTitle: null,
      };
    },
    async getPointerPosition() {
      if (!ready) return null;
      try {
        const nut = await import('@nut-tree-fork/nut-js');
        const pos = await nut.mouse.getPosition();
        return { logicalX: pos.x, logicalY: pos.y };
      } catch {
        return null;
      }
    },
  };
}

/**
 * Real OS input executor backed by `@nut-tree-fork/nut-js`.
 * Strictly obeys the validated 9-action allowlist and fails closed when no GUI display/lib is available.
 */
export function createNativeInputExecutor(probe: CuaNativeEnvironmentProbe): CuaInputExecutor {
  const nutPkg = probe.packages.find(p => p.name === '@nut-tree-fork/nut-js');
  const ready = Boolean(probe.hasGuiDisplay && nutPkg?.loadable);
  const reason = ready
    ? null
    : !probe.hasGuiDisplay
      ? `Installed (@nut-tree-fork/nut-js), but no GUI desktop display is active on this ${probe.platform} host. Run on Windows for live control.`
      : nutPkg?.reason || '@nut-tree-fork/nut-js could not be loaded on this host.';

  return {
    available: ready,
    dryRun: false,
    providerName: ready ? '@nut-tree-fork/nut-js' : 'unavailable',
    unavailableReason: reason,
    async execute(action: CuaValidatedAction, resolvedPoint: CuaResolvedPoint | null) {
      if (!ready) throw new Error(reason || 'OS input executor unavailable.');
      const nut = await import('@nut-tree-fork/nut-js');
      const { mouse, keyboard, Button, Key, Point } = nut;

      const moveIfPoint = async () => {
        if (!resolvedPoint) throw new Error(`Action "${action.type}" requires a resolved target point.`);
        await mouse.setPosition(new Point(resolvedPoint.logicalX, resolvedPoint.logicalY));
      };

      const keyMap: Record<string, (typeof Key)[keyof typeof Key]> = {
        Enter: Key.Return,
        Escape: Key.Escape,
        Tab: Key.Tab,
        Backspace: Key.Backspace,
        Delete: Key.Delete,
        ArrowUp: Key.Up,
        ArrowDown: Key.Down,
        ArrowLeft: Key.Left,
        ArrowRight: Key.Right,
        Home: Key.Home,
        End: Key.End,
        PageUp: Key.PageUp,
        PageDown: Key.PageDown,
        Space: Key.Space,
      };

      switch (action.type) {
        case 'click':
          await moveIfPoint();
          await mouse.click(Button.LEFT);
          return { executed: true, dryRun: false, detail: `Clicked left button at (${resolvedPoint!.logicalX}, ${resolvedPoint!.logicalY}).` };
        case 'double_click':
          await moveIfPoint();
          await mouse.doubleClick(Button.LEFT);
          return { executed: true, dryRun: false, detail: `Double-clicked at (${resolvedPoint!.logicalX}, ${resolvedPoint!.logicalY}).` };
        case 'right_click':
          await moveIfPoint();
          await mouse.click(Button.RIGHT);
          return { executed: true, dryRun: false, detail: `Right-clicked at (${resolvedPoint!.logicalX}, ${resolvedPoint!.logicalY}).` };
        case 'type':
          await keyboard.type(action.text);
          return { executed: true, dryRun: false, detail: `Typed ${action.text.length} character(s).` };
        case 'press_key': {
          const modMap: Record<string, (typeof Key)[keyof typeof Key]> = {
            Ctrl: Key.LeftControl,
            Control: Key.LeftControl,
            Alt: Key.LeftAlt,
            Shift: Key.LeftShift,
            Meta: Key.LeftSuper,
            Win: Key.LeftSuper,
            Cmd: Key.LeftSuper,
            Super: Key.LeftSuper,
          };
          const resolvedKeys: Array<(typeof Key)[keyof typeof Key]> = action.keys.map(name => {
            const mapped = keyMap[name] ?? modMap[name] ?? (Key as unknown as Record<string, (typeof Key)[keyof typeof Key]>)[name.toUpperCase()];
            if (mapped === undefined) throw new Error(`Unsupported key "${name}".`);
            return mapped;
          });
          await keyboard.pressKey(...resolvedKeys);
          await keyboard.releaseKey(...resolvedKeys);
          return { executed: true, dryRun: false, detail: `Pressed ${action.keys.join('+')}.` };
        }
        case 'scroll':
          if (resolvedPoint) await mouse.setPosition(new Point(resolvedPoint.logicalX, resolvedPoint.logicalY));
          if (action.deltaY > 0) await mouse.scrollDown(Math.min(1000, Math.abs(action.deltaY)));
          else if (action.deltaY < 0) await mouse.scrollUp(Math.min(1000, Math.abs(action.deltaY)));
          return { executed: true, dryRun: false, detail: `Scrolled (${action.deltaX}, ${action.deltaY}).` };
        case 'wait':
        case 'done':
        case 'fail':
          return { executed: false, dryRun: false, detail: `No OS input required for "${action.type}".` };
      }
    },
  };
}

export interface CuaInterruptHandle {
  active: boolean;
  reason: string | null;
  stop(): void;
}

/**
 * Starts a global `uiohook-napi` listener that triggers `onAbort` on Ctrl+Shift+Escape.
 * Gracefully degrades to inactive when running headless or without X11/Windows GUI libs.
 */
export async function startNativeEmergencyStopHook(
  probe: CuaNativeEnvironmentProbe,
  onAbort: (reason: string) => void,
): Promise<CuaInterruptHandle> {
  const hookPkg = probe.packages.find(p => p.name === 'uiohook-napi');
  if (!probe.hasGuiDisplay || !hookPkg?.loadable) {
    return {
      active: false,
      reason: !probe.hasGuiDisplay
        ? 'No GUI display active; use the in-app Emergency Stop button.'
        : hookPkg?.reason || 'uiohook-napi unavailable.',
      stop() {},
    };
  }
  try {
    const mod = await import('uiohook-napi');
    const { uIOhook, UiohookKey } = mod;
    const handler = (event: { ctrlKey?: boolean; shiftKey?: boolean; keycode?: number }) => {
      if (event.ctrlKey && event.shiftKey && event.keycode === UiohookKey.Escape) {
        onAbort('Global emergency stop hotkey (Ctrl+Shift+Escape) pressed.');
      }
    };
    uIOhook.on('keydown', handler);
    uIOhook.start();
    return {
      active: true,
      reason: null,
      stop() {
        uIOhook.off('keydown', handler);
        try { uIOhook.stop(); } catch { /* already stopped */ }
      },
    };
  } catch (error) {
    return {
      active: false,
      reason: error instanceof Error ? error.message.slice(0, 160) : 'Unable to start global hotkey hook.',
      stop() {},
    };
  }
}
