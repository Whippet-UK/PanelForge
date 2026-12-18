# PanelForge source code layout

This is the current source-path authority. Historical code archives preserve the paths used at the time and must not be treated as current import guidance.

## Repository root

- `server.ts` — Express application entry point and API/server orchestration. Keep at the repository root because the package scripts start it directly.
- `vite.config.ts` — Vite build configuration. Keep at the root so Vite's default config discovery remains stable.
- `package.json`, `package-lock.json`, `tsconfig.json`, and workflow/configuration files remain in their established locations.

No server service implementation modules should be added directly to the root.

## Server-side TypeScript

All server-only service modules live in `server/services/`:

- AudioDeck: `audiodeck-*` and `unified-audio-deck-services.ts`.
- Shared creative assets and studio backends: `creative-asset-services.ts`, `gif-story-services.ts`, `image-studio-services.ts`, `music-studio-services.ts`.
- Jinky: `jinky-*`.
- Research/scraping: `github-research-services.ts`, `scraper.ts`.

Service-to-service imports use sibling relative paths such as `./jinky-project-services.ts`. Imports of shared client types under `src/types/` use `../../src/types/...`.

The root server imports services from `./server/services/<module>.ts`.

## Frontend and shared types

- React components and UI logic remain under `src/components/` and the rest of `src/`.
- Shared browser/server contracts remain under `src/types/`.
- When a component imports a server-side pure capability/planning module, use the path `../../../server/services/<module>.ts` from `src/components/jinky/`. Do not recreate duplicate frontend copies of those contracts.

## Tests

Automated Node/TypeScript tests remain under `tests/`. Imports of server service modules use `../server/services/<module>.ts`. Package scripts continue to target the existing test filenames.

## Dependency and build rules

- No npm package was added, removed or upgraded for this reorganisation or the approval gate.
- `package.json` scripts continue to use `tsx server.ts`, `node server.ts`, `tsc --noEmit`, and the existing test paths.
- `tsconfig.json` path aliases remain rooted at the repository root; no alias rewrite is needed.
- Keep `server.ts` and `vite.config.ts` at root unless their launch/build contracts are deliberately changed and verified across CI.
- After moving a module, search/update imports in server code, React components, tests, configuration, documentation and workflows; run TypeScript validation, relevant tests and the production build on supported CI platforms.

## Protected boundaries

This is a source-only organisation. It does not authorise moving runtime folders, local model files, `.gguf` weights, FFmpeg, ComfyUI/SD WebUI Forge, `C:\Gina_AI`, or any external project assets.
