# Model and engine licence register

Updated: 2026-12-17. This is a practical compliance register, not legal advice. A model's code package, model weights, tokenizer, VAE, LoRA, voice pack, dataset and generated output can have different terms. Assess the exact artefact and version actually downloaded or used.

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
