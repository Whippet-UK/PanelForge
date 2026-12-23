# Third-party notices and attribution

Updated: 2026-12-20 (`v1.6.343` — Windows Host Licensing Audit Reconciliation, Pass 3).

PanelForge uses and can interoperate with software, models, model weights, fonts, media codecs, hardware telemetry tools and other third-party components. Those components remain governed by their own licences and terms. The PanelForge MIT licence does not relicense them.

## Project-owned material

- Application source code: MIT; see [`LICENSE`](../../LICENSE).
- Original project documentation and Help prose: CC BY 4.0; see [`LICENSES/DOCUMENTATION-LICENSE.md`](../../LICENSES/DOCUMENTATION-LICENSE.md).
- Third-party and user-supplied assets: retain their original rights and notices; no blanket permission is granted.

## Direct npm dependencies (`package.json`) — verified in-container

Audited with the zero-dependency script `npm run audit:licenses` (`scripts/audit-licenses.mjs`) against the installed Linux container `node_modules/` tree on `2026-12-20` (`25` direct dependencies, `316` total installed packages). This metadata inventory is **not legal advice**; verify full upstream licence texts before redistribution.

### Production dependencies (16)

| Package | Installed version | Declared licence | `LICENSE` file in tarball | Upstream repository |
|---|---:|---|---|---|
| `@google/genai` | `3.12.0` | `Apache-2.0` | `LICENSE` | https://github.com/googleapis/js-genai |
| `@nut-tree-fork/nut-js` | `4.2.6` | `Apache-2.0` | `LICENSE` | https://github.com/nut-tree/nut.js |
| `@tailwindcss/vite` | `4.3.5` | `MIT` | `LICENSE` | https://github.com/tailwindlabs/tailwindcss |
| `@types/screenshot-desktop` | `1.15.0` | `MIT` | `LICENSE` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@vitejs/plugin-react` | `6.3.1` | `MIT` | `LICENSE` | https://github.com/vitejs/vite-plugin-react |
| `dotenv` | `17.4.2` | `BSD-2-Clause` | `LICENSE` | https://github.com/motdotla/dotenv |
| `express` | `4.22.3` | `MIT` | `LICENSE` | https://github.com/expressjs/express |
| `lucide-react` | `0.546.0` | `ISC` | `LICENSE` | https://github.com/lucide-icons/lucide |
| `motion` | `12.43.0` | `MIT` | `LICENSE.md` | https://github.com/motiondivision/motion |
| `playwright-core` | `1.66.1` | `Apache-2.0` | `LICENSE` | https://github.com/microsoft/playwright |
| `react` | `19.3.1` | `MIT` | `LICENSE` | https://github.com/react/react |
| `react-dom` | `19.3.1` | `MIT` | `LICENSE` | https://github.com/react/react |
| `screenshot-desktop` | `1.15.8` | `MIT` | **Missing in npm tarball** | https://github.com/bencevans/screenshot-desktop |
| `sharp` | `0.35.6` | `Apache-2.0` | `LICENSE` | https://github.com/lovell/sharp |
| `uiohook-napi` | `1.5.5` | `MIT` | `LICENSE` | https://github.com/SnosMe/uiohook-napi |
| `vite` | `8.4.4` | `MIT` | `LICENSE.md` | https://github.com/vitejs/vite |

### Development dependencies (9)

| Package | Installed version | Declared licence | `LICENSE` file in tarball | Upstream repository |
|---|---:|---|---|---|
| `@types/express` | `4.17.25` | `MIT` | `LICENSE` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/node` | `22.20.8` | `MIT` | `LICENSE` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/react` | `19.3.4` | `MIT` | `LICENSE` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/react-dom` | `19.3.0` | `MIT` | `LICENSE` | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `autoprefixer` | `10.7.1` | `MIT` | `LICENSE` | https://github.com/postcss/autoprefixer |
| `esbuild` | `0.28.2` | `MIT` | `LICENSE.md` | https://github.com/evanw/esbuild |
| `tailwindcss` | `4.3.5` | `MIT` | `LICENSE` | https://github.com/tailwindlabs/tailwindcss |
| `tsx` | `4.23.16` | `MIT` | `LICENSE` | https://github.com/privatenumber/tsx |
| `typescript` | `7.1.2` | `Apache-2.0` | `LICENSE` | https://github.com/microsoft/TypeScript |

## Transitive npm licence audit (`316` installed packages in Linux container)

Distribution reported by `node scripts/audit-licenses.mjs`:

- `MIT`: **254** (includes `dom-walk@0.1.2`, which uses a legacy `licenses` array pointing to MIT with a `LICENCE` file present)
- `Apache-2.0`: **22**
- `BSD-3-Clause`: **15**
- `ISC`: **13**
- `BSD-2-Clause`: **2**
- `BlueOak-1.0.0`: **2**
- `MPL-2.0`: **2**
- `0BSD`: **2**
- `LGPL-3.0-or-later`: **1**
- `CC-BY-4.0`: **1**
- `UNDECLARED` in `package.json`: **1** (manually inspected — MIT in `LICENSE.md`)
- `(MIT AND Zlib)`: **1**

### Packages flagged for manual review or redistribution obligations

| Package | Licence | Finding / obligation |
|---|---|---|
| `@img/sharp-libvips-linux-x64@1.3.5` *(Windows bundles libvips inside `@img/sharp-win32-x64@0.35.6`)* | `LGPL-3.0-or-later` | Prebuilt `libvips` binary dependency pulled by `sharp@0.35.6`. No top-level `LICENSE` file on Linux; `README.md` enumerates bundled libraries including **LGPLv3** (`fribidi`, `glib`, `libexif`, `libheif`, `librsvg`, `libvips`, `pango`, `proxy-libintl`), **MPL-1.1** (`cairo`), **BSD-2-Clause + AOM Patent License 1.0** (`aom`), plus MIT/BSD/zlib libraries. Preserve dynamic linking and notices if PanelForge binaries/packages are ever redistributed. |
| `lightningcss@1.33.0`, `lightningcss-linux-x64-gnu@1.33.0` | `MPL-2.0` | Transitive CSS compiler via `@tailwindcss/vite` / `vite`. File-level weak copyleft; include MPL-2.0 notice and source link for any modified MPL-covered files if redistributed. |
| `caniuse-lite@1.0.30001835` | `CC-BY-4.0` | Attribution required if browser compatibility data is redistributed. |
| `exif-parser@0.1.12` | `UNDECLARED` (`MIT` in `LICENSE.md`) | `package.json` omits `license`, but bundled `LICENSE.md` explicitly grants the MIT License (Copyright 2010 Bruno Windels, Daniel Leinich). |
| `pako@1.0.11` | `(MIT AND Zlib)` | Dual-notice permissive compression library; preserve both notices when bundling. |
| `screenshot-desktop@1.15.8` | `MIT` (no `LICENSE` file) | Declares `"MIT"` in `package.json` without a separate `LICENSE` file in the npm tarball; fetch and retain the upstream licence notice if redistributing. |

## Windows host npm audit (`2026-12-21T03:55:17.457Z` — `317` installed packages)

Captured directly on `C:\PanelForge` via `node scripts\audit-licenses.mjs` (`public/assets/aistudio/license-audit-windows_aa719d2e.txt`, `25` direct dependencies, `317` total installed packages).

- Distribution: `MIT: 256`, `Apache-2.0: 21`, `BSD-3-Clause: 15`, `ISC: 13`, `BSD-2-Clause: 2`, `BlueOak-1.0.0: 2`, `MPL-2.0: 2`, `0BSD: 2`, `Apache-2.0 AND LGPL-3.0-or-later: 1`, `CC-BY-4.0: 1`, `UNDECLARED: 1`, `(MIT AND Zlib): 1`.
- Flagged on Windows (`5`):
  - **`@img/sharp-win32-x64@0.35.6`** — **`Apache-2.0 AND LGPL-3.0-or-later`** (`file: LICENSE`). Windows bundles `libvips` directly inside `@img/sharp-win32-x64` rather than a separate `@img/sharp-libvips-*` package.
  - **`lightningcss@1.33.0`** & **`lightningcss-win32-x64-msvc@1.33.0`** — **`MPL-2.0`** (`file: LICENSE`).
  - **`exif-parser@0.1.12`** — `UNDECLARED` in `package.json` (`MIT` in `LICENSE.md`).
  - **`pako@1.0.11`** — `(MIT AND Zlib)` (`file: LICENSE`).
- Direct package warnings: `screenshot-desktop@1.15.8` (`MIT`, missing tarball `LICENSE` file) and `caniuse-lite` (`CC-BY-4.0`).
- Minor lockfile version differences vs Linux container (Windows lockfile versions): `@google/genai@3.8.0`, `playwright-core@1.66.0`, `vite@8.4.2`, `@types/node@22.20.7`, `@types/react@19.3.3`, `tsx@4.23.15`, `typescript@7.0.2`.

## Verified Windows engine & Forge Python environment highlights (`2026-12-20`)

Reconciled against user-supplied `public/assets/aistudio/forge-pip-freeze_abfa4b60.txt` (`194` packages in `forge-webui\venv`) and `public/assets/aistudio/model-audit-windows_0cafcf6e.txt`:

| Component | Source / version | Licence | Key obligation / commercial note |
|---|---|---|---|
| **SD WebUI Forge** | `lllyasviel/stable-diffusion-webui-forge` | **`AGPL-3.0`** | **Strong network copyleft.** Local/commercial use permitted, **but** modifying and offering as a network service requires disclosing the complete modified source code under AGPL-3.0. |
| **LibreHardwareMonitor** | `LibreHardwareMonitor/LibreHardwareMonitor` | **`MPL-2.0`** | File-level weak copyleft; retain licence notices and share modifications to MPL-covered files if redistributed. |
| **Intel PresentMon Console** | `tools/PresentMon/PresentMon-2.6.1-x64.exe` (`v2.6.1`, SHA-256 verified) | **`MIT`** | Commercial permitted; preserve copyright and MIT notice if redistributed. |
| **InsightFace package & `inswapper_128.onnx`** | `insightface==0.7.3` + `forge-webui/models/insightface/inswapper_128.onnx` | Code **`MIT`** / Weights **Non-commercial research only** | **Critical restriction:** pretrained InsightFace model weights (including `inswapper_128.onnx`) are **non-commercial research only**. Commercial use requires a separate licence from `contact@insightface.ai`. |
| **RealVisXL V4.0 Lightning** | `SG161222/RealVisXL_V4.0_Lightning` (`RealVisXL_V4.0_Lightning.safetensors`) | **`openrail++`** | CreativeML Open RAIL++-M derivative. Commercial image generation permitted subject to acceptable-use/safety clauses; redistributed derivatives must carry OpenRAIL++ terms. |
| **Kokoro-82M & `kokoro-onnx`** | `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin` | Weights **`Apache-2.0`** / Wrapper **`MIT`** | Commercial permitted with notices (`hexgrad/Kokoro-82M` Apache-2.0; `thewh1teagle/kokoro-onnx` MIT). Full 64-hex local SHA-256 archival via `--json` optional. |
| **Depth-Anything v1** | `depth_anything` wheel (`2024.1.22.0`, Forge venv) | **`CC-BY-NC-4.0`** | **Non-commercial only** for v1 weights/models. |
| **Depth-Anything v2** | `depth_anything_v2` wheel (`2024.7.1.0`, Forge venv) | **Split:** Small **`Apache-2.0`** / Base, Large, Giant **`CC-BY-NC-4.0`** | Confirm exact checkpoint size before any commercial workflow. |
| **TAESD preview decoders** | `forge-webui/models/VAE-approx/model.pt`, `vaeapprox-sdxl.pt` (`0.20 MiB` each) | Upstream `madebyollin/taesd` is **`MIT`** | **Checksum match pending** for the exact local `.pt` files; remain `unverified` in runtime lookups until confirmed. |

> **Full Forge Python venv (`194` packages):** Only the highest-risk / copyleft / weight-restricted packages above have been reconciled upstream so far; run a full `pip-licenses` pass if preparing a commercial binary redistribution. External `C:\Gina_AI\models`, `llama-server.exe`, `RTSS`, `ffmpeg`, and standalone `gif-story-maker/` manifests have not yet been audited.

## Declared standalone sub-project manifests (not installed in root `node_modules`)

- **`gif-story-maker/frontend/package.json`:** `lucide-react`, `react`, `react-dom`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `tailwindcss`, `typescript`, `vite` (separate standalone frontend manifest; not audited separately in this pass).
- **`gif-story-maker/backend/requirements.txt`:** `fastapi`, `uvicorn[standard]`, `python-multipart`, `pillow`, `pydantic`, `python-dotenv`, `httpx` (Python PyPI packages; declared only in container).
- **Host Windows Python environments:** `forge-webui\venv` (`194` packages) captured in `public/assets/aistudio/forge-pip-freeze_abfa4b60.txt` (key restrictions reconciled above). Optional Voice Sidecar (`kokoro-onnx`/`faster-whisper`/`numpy`) full installed `pip freeze` has not yet been uploaded separately.

## External runtime font links & bundled assets

- **`index.html` Google Fonts stylesheet links:** loads `Chakra Petch`, `JetBrains Mono`, and `Plus Jakarta Sans` from `https://fonts.googleapis.com` at runtime (not vendored inside the repo). `src/data/freeFonts.ts` also dynamically requests user-selected Google Fonts. Verify each font's exact upstream licence (e.g., SIL Open Font License where applicable) before bundling or redistributing font files.
- **Bundled reference/preview images (`public/assets/aistudio/`):** local UI/design reference images. Retain original provenance and verify redistribution rights before publishing any third-party artwork.

## AI models and engines

See [`MODEL_AND_ENGINE_LICENSES.md`](MODEL_AND_ENGINE_LICENSES.md) for the feature-by-feature model and engine register. That register distinguishes the code licence from the model weights and generated-output terms. Items marked Unverified have not been commercially cleared.

## Required attribution practice

When a third-party component is bundled or redistributed:
1. include its required copyright and licence notices;
2. retain source attribution and any modification notices;
3. include the complete licence text where required or permitted;
4. link to the authoritative upstream source and record the exact version;
5. check redistribution, patent, trademark, data, model and output restrictions separately.

This file is a living notice index. It must be updated whenever a dependency, model, font, binary, extension, dataset or other third-party asset is added, removed or upgraded.

## External engines, media tools & non-commercial weight notices — `v1.6.371` (`2026-12-21`)

Cross-referenced with `src/data/referenceLicenseCatalog.ts` (surfaced inside System Hub → **License Register** → **Engine & Model Family Reference Guide**) and [`MODEL_AND_ENGINE_LICENSES.md`](MODEL_AND_ENGINE_LICENSES.md). This matrix is informational only — **not legal advice** — and does not mark any local checkpoint commercially cleared without per-file revision/SHA-256 verification.

| Component | Studio | Upstream Source | Licence / SPDX | Commercial & Non-Commercial Notice |
|---|---|---|---|---|
| **ACE-Step 1.5** | `music-studio` | https://github.com/ace-step/ACE-Step | `Apache-2.0` (verify exact checkpoint card) | Upstream repo declares Apache-2.0. Verify individual DiT, vocoder, and LM checkpoint cards and preserve notices. |
| **AudioCraft / MusicGen / AudioGen** | `music-studio` | https://github.com/facebookresearch/audiocraft | `MIT` (code) / **`CC-BY-NC-4.0`** (weights) | **Non-commercial weight warning:** code is MIT, while pretrained Meta MusicGen/AudioGen weights are typically `CC-BY-NC-4.0`. Do not assume commercial output rights. |
| **Demucs (Stem Separation)** | `music-studio` | https://github.com/facebookresearch/demucs | `MIT` (check pretrained checkpoint) | Preserve MIT notice. Verify pretrained model card; separating stems never grants rights to copyrighted source audio. |
| **Suno Bark** | `voice-generator` | https://github.com/suno-ai/bark | `MIT` | Software and released Bark checkpoints are MIT-licensed. Recheck downloaded revision; MIT does not indemnify third-party voice/likeness claims. |
| **Coqui XTTS v2** | `voice-generator` | https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt | **`CPML`** (non-commercial) | **Strictly non-commercial** under Coqui Public Model License without a separate written licence. Voice cloning also requires speaker consent. |
| **Kokoro-82M & `kokoro-onnx`** | `unified-audio-deck` | https://github.com/hexgrad/kokoro | `Apache-2.0` (weights/voices) / `MIT` (runtime) | Commercial use permitted with preserved Apache-2.0 & MIT notices; verify local SHA-256 digests via `npm run audit:models`. |
| **Faster-Whisper (STT)** | `jinky` | https://github.com/SYSTRAN/faster-whisper | `MIT` (verify CTranslate2 conversion) | Retain SYSTRAN/faster-whisper and OpenAI Whisper MIT notices; verify converted checkpoint source and revision. |
| **ComfyUI** | `image-studio` | https://github.com/comfyanonymous/ComfyUI | **`GPL-3.0-only`** | Engine is GPL-3.0. Custom nodes, checkpoints, VAEs, and LoRAs carry separate licences; redistributing modified ComfyUI code triggers GPL-3.0 source-disclosure duties. |
| **SD WebUI Forge** | `render-studio` | https://github.com/lllyasviel/stable-diffusion-webui-forge | **`AGPL-3.0-only`** | Strong network copyleft. Modifying and serving Forge over a network triggers AGPL-3.0 source-disclosure obligations. Check every loaded checkpoint independently. |
| **Wan 2.1 / Wan 2.2 / Wan VACE** | `video-studio` | https://github.com/Wan-Video/Wan2.1 | `Apache-2.0` (verify quantizer & GGUF repo) | Upstream Wan 2.1 / 2.2 weights are Apache-2.0; confirm exact GGUF quantizer, UMT5 encoder, and VAE repos and preserve Apache-2.0 NOTICE. |
| **`inswapper_128.onnx` (InsightFace)** | `render-studio` | https://github.com/deepinsight/insightface | `MIT` (code) / **Non-commercial research only** (weights) | **Strictly non-commercial.** Commercial use requires written licensing from `contact@insightface.ai`; face swaps also require consent. |
| **Blender** | `jinky` | https://www.blender.org/about/license/ | **`GPL-2.0-or-later`** | Retain GPL notices if redistributing Blender itself. Rendered images, videos, and 3D assets you create are not GPL-encumbered; add-ons/HDRIs carry separate terms. |
| **`llama.cpp` & Local GGUF Models** | `jinky` | https://github.com/ggerganov/llama.cpp | `MIT` (`llama.cpp`) / Varies per GGUF | Runtime is MIT; every downloaded GGUF and `mmproj` projector file has distinct Hugging Face model-card terms that must be checked individually. |
| **FFmpeg / FFprobe** | `stream-inject` | https://ffmpeg.org/legal.html | **`LGPL-2.1+` / `GPL-2.0+` / `GPL-3.0`** (build-dependent) | Exact obligations depend on `--enable-gpl` / `libx264` / `libx265` / `--enable-nonfree` flags. Outputs are not GPL-encumbered; record exact build source before bundling `ffmpeg.exe`. |
| **Practical-RIFE (Frame Interpolation)** | `gif-story` | https://github.com/hzwer/Practical-RIFE | `MIT` (code; verify checkpoint weights) | Retain upstream MIT notice and verify exact downloaded `flownet` version and any bundled PyTorch/ncnn weights. |
| **LibreHardwareMonitor** | `sensors` | https://github.com/LibreHardwareMonitor/LibreHardwareMonitor | **`MPL-2.0`** | Weak file-level copyleft; preserve MPL-2.0 notices and source link if redistributing. Unmodified external HTTP relay use is permitted. |
| **Intel PresentMon 2.6.1 & RTSS** | `sensors` | https://github.com/GameTechDev/PresentMon | `MIT` (PresentMon) / **Proprietary freeware** (RTSS) | PresentMon 2.6.1 x64 is MIT (Authenticode verified). RivaTuner Statistics Server (RTSS) is proprietary external user-installed software — do not bundle. |

