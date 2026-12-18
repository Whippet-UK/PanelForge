# Phase 23 — Native CUA dependency review

**Review date:** 2026-12-18  
**Decision:** Candidates reviewed; no native package installed and no lockfile changed. The native CUA provider remains deferred pending explicit dependency approval and runtime compatibility confirmation.

## Proposed Windows provider set

| Package | Pinned candidate | Licence / platform notes | Intended role | Risks / controls |
|---|---|---|---|---|
| `@screen-capture/node` | `1.1.0` | MIT; zero declared runtime dependencies; native Windows Graphics Capture path; requires Node 20.17+ or 22.13+ | Redacted multi-monitor/window capture, frame encoding and crop support | Native binary and Node runtime compatibility; verify Windows build and frame ownership; capture must redact locally before vision. |
| `robotjs` | `0.9.1` | MIT; Node-API prebuilt Windows x64/arm64 binaries; two dependencies; current 0.x release remains pre-1.0 | Mouse/keyboard input and absolute coordinate actions | Native input is high impact; fixed allowlisted adapter only, no model-controlled key strings beyond CUA schema; pin and audit transitive dependencies. |
| `uiohook-napi` | `1.5.5` | MIT; Node-API native global input hooks; one dependency | Emergency-stop hotkey and user mouse/keyboard interruption detection | Global hook privacy risk. Start only during an explicitly active CUA session; record only movement/key event type and timestamp; never capture typed key content or clipboard data. |
| `@crowecawcaw/xa11y` | `0.15.4` | MIT; Node 18+; prebuilt Windows x64/arm64 native binaries; upstream describes the project as early-stage/alpha | Best-effort Windows UI Automation accessibility tree, focused-control and element-bound discovery | Relatively young project and single-maintainer risk; treat accessibility as advisory, re-resolve elements, keep coordinate/vision fallback and strict safety gate. |

## Integration rules

1. Keep these dependencies optional behind the CUA provider registry. If a module is missing or fails to initialize, CUA remains unavailable; do not silently fall back to an unguarded input method.
2. Use `@screen-capture/node` as the only screen-capture path. Redact password/credential/payment regions on-device before producing any frame for a vision model. Cap encoded frames at 4 MB and retain only the latest three.
3. Use `xa11y` for accessibility discovery and focused-control identification. Never send sensitive accessible values to the model; redact names and exclude sensitive nodes.
4. Use `robotjs` only after the CUA action schema and safety gate accept the action. Keep the fixed action allowlist; do not expose a generic scripting or shell interface.
5. Use `uiohook-napi` only while CUA is active. Emergency stop and user mouse movement must interrupt the current action before the next action is dispatched.
6. Do not capture or persist raw screenshots, typed keys, clipboard contents, passwords, tokens or hidden chain-of-thought. Audit concise summaries, outcomes, screen hashes and click coordinates only.
7. Pin exact versions, update the package lock in the same change, inspect transitive dependencies and native binary provenance, run the dependency/security audit and verify Windows x64 packaging before registering providers.

## Sources checked

- `@screen-capture/node`: https://www.npmjs.com/package/@screen-capture/node and https://screen-capture.dev/
- `robotjs`: https://www.npmjs.com/package/robotjs and https://github.com/octalmage/robotjs
- `uiohook-napi`: https://www.npmjs.com/package/uiohook-napi and https://github.com/SnosMe/uiohook-napi
- `@crowecawcaw/xa11y`: https://www.npmjs.com/package/@crowecawcaw/xa11y and https://github.com/xa11y/xa11y

The package metadata and project documentation were reviewed for version, declared licence, supported platform/runtime and maintenance signals. This is a source-level selection review, not a substitute for a lockfile audit, binary inspection or Windows acceptance.

**Approval gate:** Add the four exact versions above to dependencies and install them only after explicit approval of this dependency set. Until then, the provider registry must remain empty and the CUA capability must remain deferred.
