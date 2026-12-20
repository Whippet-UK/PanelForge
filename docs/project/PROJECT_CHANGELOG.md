undefined

## v1.6.293 — Keep explicit Render Studio and GIF Maker routes tool-specific (2026-12-20)
- Fixed an intent-routing overlap: an explicitly named Render Studio image request also matched the generic Image Studio image rule. The planner now suppresses the generic Image Studio capability for explicit Render Studio/Forge generation requests.
- Added a GIF Maker still-panel route to the bounded `gif-story:generate-panel` operation. Full GIF animation/export requests are not routed to the still-only operation.
- Added capability-routing regression tests for both cases.
- Windows Actions run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the new explicit Render Studio routing test because both Render Studio and Image Studio were selected. Fresh CI pending; the Render Studio adapter-specific test was not reached.
- No dependencies, models, downloads, Python environments or Gina_AI changes. Local acceptance remains at the final project-wide test stage.
