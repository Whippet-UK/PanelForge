import type { CuaScreenCaptureProvider } from './cua-screen-capture.ts';
import type { CuaAccessibilityProvider } from './cua-accessibility.ts';
import type { CuaVisionProvider } from './cua-vision-provider.ts';
import type { CuaInputProvider } from './cua-input-executor.ts';

export interface CuaProviders {
  capture: CuaScreenCaptureProvider;
  accessibility: CuaAccessibilityProvider;
  vision: CuaVisionProvider;
  input: CuaInputProvider;
}
let activeProviders: CuaProviders | null = null;

export function registerCuaProviders(providers: CuaProviders): () => void {
  if (activeProviders) throw new Error('A CUA provider set is already registered.');
  activeProviders = providers;
  return () => { if (activeProviders === providers) activeProviders = null; };
}
export function getCuaProviders(): CuaProviders | null { return activeProviders; }
export function getCuaProviderStatus() {
  return {
    screenCapture: Boolean(activeProviders?.capture),
    accessibility: Boolean(activeProviders?.accessibility),
    vision: Boolean(activeProviders?.vision),
    input: Boolean(activeProviders?.input),
    ready: Boolean(activeProviders),
    execution: activeProviders ? 'provider-set-registered' : 'deferred-native-adapter-required',
  };
}
