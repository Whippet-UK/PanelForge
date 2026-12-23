# Wireframe Voice Avatar: integration notes

This archive is self-contained. Nothing in it touches the PanelForge repo root, `docs/`, or any existing file.
Extract it so the folders merge into PanelForge:

```
src/components/WireframeVoiceAvatar.tsx
src/components/wireframe-avatar/{types,storage,audioEngine,audioTap,mesh,renderer}.ts
```

No new npm packages. It uses `react` and `lucide-react` (both already in `package.json`).

## 1. Portrait image

Put your glowing cyan wireframe portrait at `public/assets/wireframe-avatar.png`
(portrait orientation, roughly 3:4, 768x1024 or larger). The archive does not include an image.
Until the file exists the avatar shows a small placeholder wireframe and a "not found" hint,
and you can test with Settings > Swap portrait.

## 2. Mount it (3 lines)

In `src/components/jinky/JinkyServiceWorkspace.tsx`:

```tsx
// with the other imports at the top
import WireframeVoiceAvatar from '../WireframeVoiceAvatar';

// anywhere in the JSX where the avatar should live (e.g. above the chat column)
<WireframeVoiceAvatar isThinking={generating} autoTapSpeechAudio />
```

`generating` is the existing `useState(false)` at line ~491 that is true while the LLM is streaming.

### Why `autoTapSpeechAudio`

`JinkySpeechQueue` (in `src/utils/jinkyVoice.ts`) plays every sentence with
`new Audio(blobUrl)` and keeps the element private, so there is no element to pass as a prop.
`autoTapSpeechAudio` wraps the global `Audio` constructor once. It only reports elements whose
`src` starts with `blob:` (the synthesized sentences) and leaves every other `Audio` alone.
The avatar then taps each sentence element through one shared `AudioContext`:
element -> destination (still audible) and element -> analyser (lip-sync).

If you would rather not wrap `Audio`, drop the prop and instead pass the element yourself, e.g. after
`this.activeAudio = audio;` in `playBlob`, publish it to React state and pass
`<WireframeVoiceAvatar audioElement={thatElement} />`.

## 3. Props

| Prop | Type | Purpose |
|---|---|---|
| `audioElement` | `HTMLAudioElement \| null` | Tap one element (safe to re-render; each element is wrapped once) |
| `audioNode` | `AudioNode \| null` | Analyse a node from your own graph (not re-routed) |
| `mediaStream` | `MediaStream \| null` | Mic or loopback stream (never played back) |
| `isThinking` | `boolean` | Scan wave while waiting on LLM/TTS |
| `autoTapSpeechAudio` | `boolean` | See above |
| `imageSrc` | `string` | Default `/assets/wireframe-avatar.png` |
| `defaultMode` | `'docked' \| 'floating'` | First-run mode (choice is remembered) |

## 4. Using it

The toolbar fades out after about 3 seconds and returns on pointer movement.

- Speaker icon: Test Voice (short speech-band tone, quiet).
- Mic icon: mic/loopback input, analysed only. For loopback pick the device in the browser permission prompt or system default.
- Crosshair: Calibrate Mesh. Drag the centre dot to move, the edge dot to resize. Pink = mouth, green = left eye, amber = right eye.
- Gear: sensitivity, jaw travel, glow, vignette, screen blend, Swap portrait, Reset defaults.
- Arrows: Docked panel or Floating HUD (drag the floating panel by its body).

`localStorage` keys: `panelforge.wireframeAvatar.settings.v1`, `.image.v1` (portrait downscaled to 1024 px), `.mode.v1`.

## 5. Checks run

- `tsc --noEmit` with PanelForge's compiler options (TypeScript 7.1, `react-jsx`, bundler resolution): no errors.
- The same check with `strict`, `noUnusedLocals`, `noImplicitReturns` added: no errors.
- Warp maths checked numerically: displacement is exactly 0 at every patch edge, so the nose, cheeks and eyes stay anchored.

Not done: I did not run this in a browser, so animation feel, mouth/eye default positions on your real portrait, and
live TTS lip-sync are untested. Expect to nudge the anchors with Calibrate Mesh.

## 6. Repo records

PanelForge's `AGENTS.md` requires a changelog entry, code archive and dependency ledger entry for any change to the repo.
The mount edit above is a repo change, so whichever agent applies it should record it there (no new dependencies).
