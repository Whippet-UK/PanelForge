undefined

## v1.6.293 — Keep explicit Render Studio and GIF Maker routes tool-specific (2026-12-20)
- Fixed an intent-routing overlap: an explicitly named Render Studio image request also matched the generic Image Studio image rule. The planner now suppresses the generic Image Studio capability for explicit Render Studio/Forge generation requests.
- Added a GIF Maker still-panel route to the bounded `gif-story:generate-panel` operation. Full GIF animation/export requests are not routed to the still-only operation.
- Added capability-routing regression tests for both cases.
- Windows Actions run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but failed the new explicit Render Studio routing test because both Render Studio and Image Studio were selected. Fresh CI pending; the Render Studio adapter-specific test was not reached.
- No dependencies, models, downloads, Python environments or Gina_AI changes. Local acceptance remains at the final project-wide test stage.


## v1.6.294 — Exclude generic Image Studio generation for explicit Render Studio requests (2026-12-20)
- Windows run [50624165628](https://github.com/Whippet-UK/PanelForge/actions/runs/50624165628) passed TypeScript but exposed a route-planner overlap: the generic create-image rule maps to `generate`, so excluding only `image` still allowed Image Studio to appear alongside explicit Render Studio.
- The planner now excludes both `image` and `generate` generic operations when a request explicitly names Render Studio / SD WebUI Forge. The dedicated `render-image` operation remains the only selected generation capability for that request.
- The GIF Maker still-panel operation remains explicitly separate from full GIF animation/export. Hosted rerun pending; no production generation payload or dependency changes.
