# Third-party notices and attribution

Updated: 2026-12-20 (`v1.6.340` — Deferred Licensing Review Pass 1).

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
| `@img/sharp-libvips-linux-x64@1.3.5` *(Windows installs `@img/sharp-libvips-win32-x64`)* | `LGPL-3.0-or-later` | Prebuilt `libvips` binary dependency pulled by `sharp@0.35.6`. No top-level `LICENSE` file; `README.md` enumerates bundled libraries including **LGPLv3** (`fribidi`, `glib`, `libexif`, `libheif`, `librsvg`, `libvips`, `pango`, `proxy-libintl`), **MPL-1.1** (`cairo`), **BSD-2-Clause + AOM Patent License 1.0** (`aom`), plus MIT/BSD/zlib libraries. Preserve dynamic linking and notices if PanelForge binaries/packages are ever redistributed. |
| `lightningcss@1.33.0`, `lightningcss-linux-x64-gnu@1.33.0` | `MPL-2.0` | Transitive CSS compiler via `@tailwindcss/vite` / `vite`. File-level weak copyleft; include MPL-2.0 notice and source link for any modified MPL-covered files if redistributed. |
| `caniuse-lite@1.0.30001835` | `CC-BY-4.0` | Attribution required if browser compatibility data is redistributed. |
| `exif-parser@0.1.12` | `UNDECLARED` (`MIT` in `LICENSE.md`) | `package.json` omits `license`, but bundled `LICENSE.md` explicitly grants the MIT License (Copyright 2010 Bruno Windels, Daniel Leinich). |
| `pako@1.0.11` | `(MIT AND Zlib)` | Dual-notice permissive compression library; preserve both notices when bundling. |
| `screenshot-desktop@1.15.8` | `MIT` (no `LICENSE` file) | Declares `"MIT"` in `package.json` without a separate `LICENSE` file in the npm tarball; fetch and retain the upstream licence notice if redistributing. |

> **Platform scope note:** Running `npm run audit:licenses` on Windows will additionally inspect Windows-specific optional native binaries (e.g., `@img/sharp-win32-x64`, `@img/sharp-libvips-win32-x64`, `lightningcss-win32-x64-msvc`, `@esbuild/win32-x64`). Verify those exact packages during final Windows acceptance.

## Declared standalone sub-project manifests (not installed in root `node_modules`)

- **`gif-story-maker/frontend/package.json`:** `lucide-react`, `react`, `react-dom`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `@types/react`, `@types/react-dom`, `tailwindcss`, `typescript`, `vite` (separate standalone frontend manifest; not audited separately in this pass).
- **`gif-story-maker/backend/requirements.txt`:** `fastapi`, `uvicorn[standard]`, `python-multipart`, `pillow`, `pydantic`, `python-dotenv`, `httpx` (Python PyPI packages; declared only in container).
- **Host Windows Python environments** (SD WebUI Forge venv, optional Voice Sidecar `kokoro-onnx`/`faster-whisper`/`numpy`): full installed `pip freeze` is captured in `docs/project/DEPENDENCIES_AND_DOWNLOADS.md`, but per-package Python licence verification requires running on the Windows host.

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
