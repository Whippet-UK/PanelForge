undefined

## GitHub main delivery — v1.6.293 (2026-12-20) — Tool-specific Render Studio and GIF Maker intent routing
- **Updated:** `server/services/jinky-creative-capabilities.ts`, `tests/jinky-creative-capabilities.test.ts`.
- Added an explicit Render Studio/Forge route that excludes the generic Image Studio suggestion, plus a GIF Maker still-panel route to the registered bounded executor.
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the Render Studio routing assertion because both Image Studio and Render Studio were selected. The planner filter and new GIF Maker route are corrected; fresh CI pending.
