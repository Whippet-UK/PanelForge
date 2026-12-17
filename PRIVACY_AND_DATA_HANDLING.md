# Privacy and data handling

Updated: 2026-12-17.

PanelForge is designed primarily for local desktop use, but local-first does not mean every operation is necessarily offline. The exact feature, provider configuration and user action determine where data goes.

## Data categories to consider

- Local hardware telemetry and process information used by Sensor Panel, PC Bridge and FPS capture.
- Prompts, scripts, lyrics, images, audio, video, documents and other user-imported content.
- Voice recordings, reference samples and generated speech.
- Local model files, caches, generated assets, exports and project metadata.
- API credentials configured by the user for optional remote providers.

## User-facing requirements

1. Each feature must state whether processing is local, remote or mixed before the user submits content.
2. Remote API requests must identify the provider and the categories of content sent. Never describe a remote request as local/offline.
3. Keep API keys out of browser-visible code, logs, exports and support bundles. Redact secrets by default.
4. Do not upload voice samples, images, audio or documents to a third party without an explicit user action and a clear destination notice.
5. Explain where imported files, generated output, caches and voice samples are stored, and provide user-controlled deletion/export where supported.
6. Do not silently enable telemetry, analytics, model downloads or background uploads.
7. Log only what is needed for diagnostics; redact credentials, personal data and content payloads.
8. Keep local service endpoints bound to loopback unless a feature explicitly requires otherwise and the user is informed.
9. Document retention and deletion behaviour for every remote provider before enabling it.

This is the project's documentation baseline, not a claim that every current feature has already been audited or that every storage path has a deletion UI. Feature-level implementation and validation must be tracked in the roadmap.
