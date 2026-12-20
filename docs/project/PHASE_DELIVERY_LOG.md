undefined

## GitHub main delivery — v1.6.293 (2026-12-20) — Tool-specific Render Studio and GIF Maker intent routing
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`.
- Added an explicit Render Studio/Forge route that excludes the generic Image Studio suggestion, plus a GIF Maker still-panel route to the registered bounded executor.
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the Render Studio routing assertion because both Image Studio and Render Studio were selected. The planner filter and new GIF Maker route are corrected; fresh CI pending.


## GitHub main delivery — v1.6.294 (2026-12-20) — Render Studio planner overlap correction
- **Updated:** `server/services/jinky-creative-capabilities.ts`.
- Explicit Render Studio/Forge generation requests now suppress both generic Image Studio `image` and `generate` routes. This corrects the exact overlap found by Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628), which passed TypeScript but failed one route assertion because both studios were selected.
- Hosted rerun pending. No dependency/model/Gina_AI changes.
