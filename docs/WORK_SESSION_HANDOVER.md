undefined

## 42. Jinky tool-specific creative routing correction — v1.6.293 (2026-12-20)
- **CI evidence:** Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript, then failed one creative-capability routing assertion. The explicit Render Studio rule selected the intended Render Studio capability, but the generic image rule also selected Image Studio, creating two competing GPU routes.
- **Correction:** Added a request-level exclusion so explicitly named Render Studio/Forge image generation returns only the Render Studio capability. Added a separate GIF Maker still-panel intent rule that maps to the bounded `gif-story:generate-panel` operation; general GIF animation is deliberately not mapped to a still-only operation. Added regression coverage for both route distinctions.
- **Next action:** Rerun hosted Windows CI, confirm both route tests and the Render Studio adapter suite, then continue the tool-selector/operation audit. No local testing, dependency/model download, Python environment change or Gina_AI modification.
