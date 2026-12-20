undefined
- **Intent routing:** Explicit requests to generate an image in Render Studio now suppress the generic Image Studio suggestion, while still-panel requests phrased for GIF Maker route to the bounded `gif-story:generate-panel` operation. Generic image-generation requests continue to route to Image Studio.

- **Route overlap correction:** Explicit Render Studio prompts suppress both generic Image Studio `image` and `generate` operations, so a named Forge request cannot fan out to two competing GPU studios. GIF Maker still-panel prompts route to the single bounded still-panel capability; full animation remains separately labelled partial.
