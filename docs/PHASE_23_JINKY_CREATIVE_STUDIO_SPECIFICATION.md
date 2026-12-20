undefined
- **Tool-specific intent routing follow-up:** Explicit SD WebUI Forge / Render Studio image requests now suppress the generic ComfyUI Image Studio suggestion, avoiding two competing GPU tools for one named target. A request for a GIF Maker still panel maps to the bounded `generate-panel` operation; general GIF creation/animation is not routed to this still-only executor.

- **Routing regression correction:** The generic image-creation rule uses operation `generate` (not only `image`). Explicit Render Studio intent now excludes both generic operations, ensuring one named Render Studio task is selected rather than also suggesting ComfyUI Image Studio. Windows CI is rerunning the routing and adapter suites.
