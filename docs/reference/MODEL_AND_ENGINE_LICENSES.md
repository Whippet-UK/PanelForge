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

## Interactive Licensing Register — v1.6.253

Following explicit user approval on 2026-12-19, PanelForge now includes a local-only **Licensing Register** tab inside **System Hub** (`src/components/systemHub/LicenseRegisterPanel.tsx`, `server/services/license-register-services.ts`) persisted atomically to `license-register.v1.json` (overridable via `PANELFORGE_LICENSE_REGISTER_DIR`).

- Seeded with the 10 baseline records from the table above (1 MIT candidate, 1 CPML non-commercial-only candidate, 8 `unverified` stacks).
- Enforces `http(s)` URL validation, 64-hex SHA-256 validation, explicit licence name + source URL requirements before marking any entry `commercial-permitted`, and deletion protection (`409`) for baseline entries.
- Exports a dated JSON snapshot (`/api/license-register/export`) with the non-legal-advice disclaimer.
- Does not grant legal permission, override upstream licences, or alter immutable media files.

## Live warning banner synchronisation — v1.6.254

- `src/utils/modelLicensing.ts` now fixes the fallback documentation URL to `docs/reference/MODEL_AND_ENGINE_LICENSES.md` and accepts live Licensing Register entries for **exact canonical key** matching only (normalizing slashes, extensions such as `.gguf`/`.safetensors`/`.onnx`, and casing). Unknown or sibling filenames never inherit a family-level licence.
- Entries marked `commercial-permitted` are defensively downgraded to `unverified` in the warning banner if they lack both an explicit licence name and an `http(s)` source URL.
- `src/utils/useLicenseRegisterEntries.ts` loads `/api/license-register` once per page session, shares the cached entries across `ModelLicenseNotice` banners, and refreshes immediately whenever `LicenseRegisterPanel` saves or removes an entry.

## Deferred Licensing Review — Pass 1 (`v1.6.340`, 2026-12-20)

- **Zero-dependency npm SBOM audit script (`scripts/audit-licenses.mjs`, `npm run audit:licenses`):** scanned all `25` direct dependencies (`16` production, `9` dev) and `316` installed packages in the Linux container. Updated `docs/reference/THIRD_PARTY_NOTICES.md` with exact versions, SPDX licences, tarball `LICENSE` file checks, upstream repositories, and manual-review flags (`@img/sharp-libvips-linux-x64` **`LGPL-3.0-or-later`** + bundled native libs, `lightningcss` **`MPL-2.0`**, `caniuse-lite` **`CC-BY-4.0`**, `exif-parser` undeclared in `package.json` / verified `MIT` in `LICENSE.md`, `pako` `(MIT AND Zlib)`, and `screenshot-desktop` missing top-level `LICENSE` file).
- **Voice Generator live licence banner (`src/components/voiceGenerator/VoiceGeneratorWorkspace.tsx`):** replaced the static pending-review sentence with the shared live `<ModelLicenseNotice />` synced to the Licensing Register, showing active `suno/bark` (MIT) and/or `coqui/xtts-v2` (**CPML non-commercial only**, auto-expanded) plus an `Unverified` consent reminder whenever a cloned voice reference is uploaded.
- **Unresolved items still requiring Windows-host inspection (commercial clearance NOT claimed):**
  - The 8 baseline `Unverified` stacks in `license-register.v1.json` (Kokoro ONNX + voices, Faster-Whisper + weights, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs, ComfyUI/Forge checkpoints/VAEs/LoRAs, Jinky GGUF models + `llama.cpp`, and LibreHardwareMonitor/PresentMon/RTSS) still need exact local file paths, upstream URLs, release revisions, SHA-256 digests, and per-file licence checks on the Windows host.
  - Windows-specific optional npm native packages (e.g. `@img/sharp-libvips-win32-x64`, `lightningcss-win32-x64-msvc`) and Python venv packages (`pip freeze` in `DEPENDENCIES_AND_DOWNLOADS.md`) require running license checks on Windows.
  - External Google Fonts runtime links (`index.html`, `src/data/freeFonts.ts`) and any user-bundled media assets must have their exact upstream licences confirmed before redistribution.

## Deferred Licensing Review — Pass 2 (`v1.6.341`, 2026-12-20)

- **Read-only local model & binary SHA-256 helper (`scripts/audit-local-models.mjs`, `npm run audit:models`):** zero-dependency CLI that scans explicit local folders (`models/`, `tools/`, `forge-webui/models/`, or user-passed `--dir <path>`) for `.gguf`, `.safetensors`, `.ckpt`, `.onnx`, `.bin`, `.pt`, `.pth`, `.exe`, and `.dll` files, streaming SHA-256 digests + byte sizes + `canonicalModelKey`-aligned keys without modifying files, downloading models, or scanning `C:\Gina_AI` unless explicitly requested. All discovered artefacts default to `unverified`.
- **Unified AudioDeck live licence banner (`src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`):** added the shared live `<ModelLicenseNotice />` to each local voice engine card on the **Engines & Resources** tab so Licensing Register entries sync immediately while keeping the per-engine `licenseWarning` text visible.
- **Hosted Windows CI parity (`.github/workflows/panelforge-validation.yml`, `package.json`):** wired `npm run audit:licenses` plus all `12` previously unreferenced TypeScript test suites (bringing `85/85` `tests/*.test.ts` files into `package.json` and CI) so every recent Phase 23, licensing, Audio/GIF/Blender/Visual Styles test runs on hosted Windows CI.