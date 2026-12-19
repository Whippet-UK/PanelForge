/**
 * Optional zero-edit hook for PanelForge's TTS player.
 *
 * `JinkySpeechQueue` plays each sentence with `new Audio(blobUrl)` and keeps that
 * element private, so there is nothing to pass as the `audioElement` prop.
 * `installSpeechAudioTap()` wraps the global `Audio` constructor (once, idempotent)
 * and announces every blob-URL element when it starts playing. The wrapper returns
 * a genuine HTMLAudioElement, so the app's own code behaves identically.
 */

type Listener = (element: HTMLAudioElement) => void;

const listeners = new Set<Listener>();
let installed = false;

export function installSpeechAudioTap(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const NativeAudio = window.Audio;
  const Wrapped = function (src?: string): HTMLAudioElement {
    const element = src === undefined ? new NativeAudio() : new NativeAudio(src);
    element.addEventListener(
      'play',
      () => {
        // Only synthesized speech (object URLs). Leaves every other Audio use alone.
        if (!element.src.startsWith('blob:')) return;
        listeners.forEach((listener) => listener(element));
      },
      { once: true },
    );
    return element;
  } as unknown as typeof Audio;
  Wrapped.prototype = NativeAudio.prototype;
  window.Audio = Wrapped;
}

export function subscribeSpeechAudio(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
