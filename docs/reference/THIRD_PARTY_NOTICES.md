# Third-party notices and attribution

Updated: 2026-12-17.

PanelForge uses and can interoperate with software, models, model weights, fonts, media codecs, hardware telemetry tools and other third-party components. Those components remain governed by their own licences and terms. The PanelForge MIT licence does not relicense them.

## Project-owned material

- Application source code: MIT; see [`LICENSE`](../../LICENSE).
- Original project documentation and Help prose: CC BY 4.0; see [`LICENSES/DOCUMENTATION-LICENSE.md`](../../LICENSES/DOCUMENTATION-LICENSE.md).
- Third-party and user-supplied assets: retain their original rights and notices; no blanket permission is granted.

## Known direct npm dependencies

The following are declared in `package.json`. Their individual licences and the full transitive dependency tree have **not yet been independently audited in this release**. This list is an inventory, not a claim that every package is MIT-compatible.

Production dependencies:
- `@google/genai`
- `@tailwindcss/vite`
- `@vitejs/plugin-react`
- `dotenv`
- `express`
- `lucide-react`
- `motion`
- `playwright-core`
- `react`
- `react-dom`
- `vite`

Development dependencies:
- `@types/node`
- `@types/react`
- `@types/react-dom`
- `autoprefixer`
- `esbuild`
- `tailwindcss`
- `tsx`
- `typescript`
- `@types/express`

A complete release audit should produce a machine-readable Software Bill of Materials (SBOM), resolve all transitive packages, collect exact licence texts and copyright notices, and flag incompatible, missing or custom terms. Do not add an SBOM generator dependency or install anything without an approved build task.

## AI models and engines

See [`MODEL_AND_ENGINE_LICENSES.md`](MODEL_AND_ENGINE_LICENSES.md) for the feature-by-feature model and engine register. That register distinguishes the code licence from the model weights and generated-output terms. Items marked Unverified have not been commercially cleared.

## Required attribution practice

When a third-party component is bundled or redistributed:
1. include its required copyright and licence notices;
2. retain source attribution and any modification notices;
3. include the complete licence text where required or permitted;
4. link to the authoritative upstream source and record the exact version;
5. check redistribution, patent, trademark, data, model and output restrictions separately.

This file is a living notice index. It must be updated whenever a dependency, model, font, binary, extension, dataset or other third-party asset is added, removed or upgraded.
