# PanelForge dependency and download inventory

> Generated: 2026-12-10 05:04:55 UTC. This records the current local install and the historical evidence available in ``install-log.txt`` and ``Install-PanelForge.bat``. It does not invent download timestamps when the installer did not record them.

## Install record

- Installer log timestamp: ``09/12/2026 11:55:06.43`` (the log uses day/month/year; local timezone is not recorded).
- Installer log confirms Node.js, Git, and Python were found; ``npm install`` succeeded; the SD WebUI Forge folder was reported ready; the RealVisXL checkpoint was verified; the Forge API configuration files were written; final verification passed.
- Existing log does not record the exact Node.js, Git, npm, or system Python versions, nor the full pip download transcript.
- No external dependency or model was downloaded for the current sensor, transparency, or template changes. The background remover uses browser Canvas APIs.

## Current runtime snapshot

- Node.js: ``v26.14.0``
- npm: ``11.21.3``
- Git: ``git version 2.56.1.windows.2``
- Forge virtual environment Python: ``3.12.10``
- Forge Python executable last-write time: ``2026-12-09 11:05:05`` (filesystem local time).
- ``node_modules`` and ``forge-webui\venv`` are present.

## Downloads and repositories documented by the installer

| Item | Source | Destination / state | Recorded time |
|---|---|---|---|
| Node.js LTS (only if missing) | https://nodejs.org/ via winget package ``OpenJS.NodeJS.LTS`` | System install; installer log says runtime found | Not recorded |
| Git for Windows (only if missing) | https://git-scm.com/download/win via winget package ``Git.Git`` | System install; installer log says runtime found | Not recorded |
| Python 3.10 (only if missing) | https://www.python.org/downloads/ via winget package ``Python.Python.3.10`` | System install; installer log says Python found | Not recorded |
| PanelForge npm packages | https://registry.npmjs.org/ from ``package.json`` / ``package-lock.json`` | ``node_modules``; install succeeded per log | 09/12/2026 11:55 local log time |
| SD WebUI Forge | https://github.com/lllyasviel/stable-diffusion-webui-forge.git | Existing ``forge-webui`` folder; installer says already up to date/ready; local checkout has no Git remote metadata | 09/12/2026 11:55 local log time |
| RealVisXL V4.0 Lightning checkpoint | https://huggingface.co/SG161222/RealVisXL_V4.0_Lightning/resolve/main/RealVisXL_V4.0_Lightning.safetensors | ``forge-webui\models\Stable-diffusion\RealVisXL_V4.0_Lightning.safetensors``; present, 6939220250 bytes (6.46 GiB) | File timestamp 09/12/2026 10:51 local; installer verified at 11:55 |
| OpenAI CLIP source package | https://github.com/openai/CLIP/archive/d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip | Installed in the Forge venv as ``clip`` (pip freeze confirms URL + SHA-256) | Installer script contains install command; install time not logged |
| InsightFace / ReActor extension (optional) | https://codeberg.org/Gourieff/sd-webui-reactor.git | Install prompt is optional; actual presence not confirmed by install-log.txt | Not recorded |
| LibreHardwareMonitor binaries | Source URL is not recorded locally | Existing ``LibreHardwareMonitor\LibreHardwareMonitor.exe`` and DLLs are present | Executable timestamp 2026-02-14 11:16 local |

## PanelForge npm dependency lock

Direct production dependencies (declared ranges):

- ``@google/genai`` — declared ``^3.8.0``
- ``@tailwindcss/vite`` — declared ``^4.3.3``
- ``@vitejs/plugin-react`` — declared ``^6.1.1``
- ``dotenv`` — declared ``^17.2.3``
- ``express`` — declared ``^4.21.2``
- ``lucide-react`` — declared ``^0.546.0``
- ``motion`` — declared ``^12.23.24``
- ``playwright-core`` — declared ``^1.66.0``
- ``react`` — declared ``^19.0.1``
- ``react-dom`` — declared ``^19.0.1``
- ``vite`` — declared ``^8.3.0``

Direct development dependencies (declared ranges):

- ``@types/node`` — declared ``^22.14.0``
- ``@types/react`` — declared ``^19.3.0``
- ``@types/react-dom`` — declared ``^19.3.0``
- ``autoprefixer`` — declared ``^10.4.21``
- ``esbuild`` — declared ``^0.28.0``
- ``tailwindcss`` — declared ``^4.3.3``
- ``tsx`` — declared ``^4.21.0``
- ``typescript`` — declared ``^7.0.2``
- ``@types/express`` — declared ``^4.17.21``

Every locked npm package and its recorded registry URL:

- `@esbuild/aix-ppc64` — `0.28.2` — https://registry.npmjs.org/@esbuild/aix-ppc64/-/aix-ppc64-0.28.2.tgz
- `@esbuild/android-arm` — `0.28.2` — https://registry.npmjs.org/@esbuild/android-arm/-/android-arm-0.28.2.tgz
- `@esbuild/android-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/android-arm64/-/android-arm64-0.28.2.tgz
- `@esbuild/android-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/android-x64/-/android-x64-0.28.2.tgz
- `@esbuild/darwin-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/darwin-arm64/-/darwin-arm64-0.28.2.tgz
- `@esbuild/darwin-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/darwin-x64/-/darwin-x64-0.28.2.tgz
- `@esbuild/freebsd-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/freebsd-arm64/-/freebsd-arm64-0.28.2.tgz
- `@esbuild/freebsd-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/freebsd-x64/-/freebsd-x64-0.28.2.tgz
- `@esbuild/linux-arm` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-arm/-/linux-arm-0.28.2.tgz
- `@esbuild/linux-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-arm64/-/linux-arm64-0.28.2.tgz
- `@esbuild/linux-ia32` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-ia32/-/linux-ia32-0.28.2.tgz
- `@esbuild/linux-loong64` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-loong64/-/linux-loong64-0.28.2.tgz
- `@esbuild/linux-mips64el` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-mips64el/-/linux-mips64el-0.28.2.tgz
- `@esbuild/linux-ppc64` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-ppc64/-/linux-ppc64-0.28.2.tgz
- `@esbuild/linux-riscv64` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-riscv64/-/linux-riscv64-0.28.2.tgz
- `@esbuild/linux-s390x` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-s390x/-/linux-s390x-0.28.2.tgz
- `@esbuild/linux-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/linux-x64/-/linux-x64-0.28.2.tgz
- `@esbuild/netbsd-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/netbsd-arm64/-/netbsd-arm64-0.28.2.tgz
- `@esbuild/netbsd-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/netbsd-x64/-/netbsd-x64-0.28.2.tgz
- `@esbuild/openbsd-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/openbsd-arm64/-/openbsd-arm64-0.28.2.tgz
- `@esbuild/openbsd-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/openbsd-x64/-/openbsd-x64-0.28.2.tgz
- `@esbuild/openharmony-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/openharmony-arm64/-/openharmony-arm64-0.28.2.tgz
- `@esbuild/sunos-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/sunos-x64/-/sunos-x64-0.28.2.tgz
- `@esbuild/win32-arm64` — `0.28.2` — https://registry.npmjs.org/@esbuild/win32-arm64/-/win32-arm64-0.28.2.tgz
- `@esbuild/win32-ia32` — `0.28.2` — https://registry.npmjs.org/@esbuild/win32-ia32/-/win32-ia32-0.28.2.tgz
- `@esbuild/win32-x64` — `0.28.2` — https://registry.npmjs.org/@esbuild/win32-x64/-/win32-x64-0.28.2.tgz
- `@google/genai` — `3.8.0` — https://registry.npmjs.org/@google/genai/-/genai-3.8.0.tgz
- `@jridgewell/gen-mapping` — `0.3.13` — https://registry.npmjs.org/@jridgewell/gen-mapping/-/gen-mapping-0.3.13.tgz
- `@jridgewell/remapping` — `2.3.5` — https://registry.npmjs.org/@jridgewell/remapping/-/remapping-2.3.5.tgz
- `@jridgewell/resolve-uri` — `3.1.3` — https://registry.npmjs.org/@jridgewell/resolve-uri/-/resolve-uri-3.1.3.tgz
- `@jridgewell/sourcemap-codec` — `1.6.0` — https://registry.npmjs.org/@jridgewell/sourcemap-codec/-/sourcemap-codec-1.6.0.tgz
- `@jridgewell/trace-mapping` — `0.3.31` — https://registry.npmjs.org/@jridgewell/trace-mapping/-/trace-mapping-0.3.31.tgz
- `@oxc-project/types` — `0.161.0` — https://registry.npmjs.org/@oxc-project/types/-/types-0.161.0.tgz
- `@protobufjs/aspromise` — `1.1.2` — https://registry.npmjs.org/@protobufjs/aspromise/-/aspromise-1.1.2.tgz
- `@protobufjs/base64` — `1.1.2` — https://registry.npmjs.org/@protobufjs/base64/-/base64-1.1.2.tgz
- `@protobufjs/codegen` — `2.0.5` — https://registry.npmjs.org/@protobufjs/codegen/-/codegen-2.0.5.tgz
- `@protobufjs/eventemitter` — `1.1.1` — https://registry.npmjs.org/@protobufjs/eventemitter/-/eventemitter-1.1.1.tgz
- `@protobufjs/fetch` — `1.1.1` — https://registry.npmjs.org/@protobufjs/fetch/-/fetch-1.1.1.tgz
- `@protobufjs/float` — `1.0.2` — https://registry.npmjs.org/@protobufjs/float/-/float-1.0.2.tgz
- `@protobufjs/path` — `1.1.2` — https://registry.npmjs.org/@protobufjs/path/-/path-1.1.2.tgz
- `@protobufjs/pool` — `1.1.0` — https://registry.npmjs.org/@protobufjs/pool/-/pool-1.1.0.tgz
- `@protobufjs/utf8` — `1.1.2` — https://registry.npmjs.org/@protobufjs/utf8/-/utf8-1.1.2.tgz
- `@rolldown/binding-android-arm-eabi` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-android-arm-eabi/-/binding-android-arm-eabi-1.4.0.tgz
- `@rolldown/binding-android-arm64` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-android-arm64/-/binding-android-arm64-1.4.0.tgz
- `@rolldown/binding-darwin-arm64` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-darwin-arm64/-/binding-darwin-arm64-1.4.0.tgz
- `@rolldown/binding-darwin-x64` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-darwin-x64/-/binding-darwin-x64-1.4.0.tgz
- `@rolldown/binding-freebsd-x64` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-freebsd-x64/-/binding-freebsd-x64-1.4.0.tgz
- `@rolldown/binding-linux-arm-gnueabihf` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-arm-gnueabihf/-/binding-linux-arm-gnueabihf-1.4.0.tgz
- `@rolldown/binding-linux-arm64-gnu` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-arm64-gnu/-/binding-linux-arm64-gnu-1.4.0.tgz
- `@rolldown/binding-linux-arm64-musl` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-arm64-musl/-/binding-linux-arm64-musl-1.4.0.tgz
- `@rolldown/binding-linux-ppc64-gnu` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-ppc64-gnu/-/binding-linux-ppc64-gnu-1.4.0.tgz
- `@rolldown/binding-linux-s390x-gnu` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-s390x-gnu/-/binding-linux-s390x-gnu-1.4.0.tgz
- `@rolldown/binding-linux-x64-gnu` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-x64-gnu/-/binding-linux-x64-gnu-1.4.0.tgz
- `@rolldown/binding-linux-x64-musl` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-linux-x64-musl/-/binding-linux-x64-musl-1.4.0.tgz
- `@rolldown/binding-openharmony-arm64` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-openharmony-arm64/-/binding-openharmony-arm64-1.4.0.tgz
- `@rolldown/binding-wasm32-wasi` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-wasm32-wasi/-/binding-wasm32-wasi-1.4.0.tgz
- `@rolldown/binding-win32-arm64-msvc` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-win32-arm64-msvc/-/binding-win32-arm64-msvc-1.4.0.tgz
- `@rolldown/binding-win32-x64-msvc` — `1.4.0` — https://registry.npmjs.org/@rolldown/binding-win32-x64-msvc/-/binding-win32-x64-msvc-1.4.0.tgz
- `@rolldown/pluginutils` — `1.1.2` — https://registry.npmjs.org/@rolldown/pluginutils/-/pluginutils-1.1.2.tgz
- `@tailwindcss/node` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/node/-/node-4.3.5.tgz
- `@tailwindcss/oxide` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide/-/oxide-4.3.5.tgz
- `@tailwindcss/oxide-android-arm64` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-android-arm64/-/oxide-android-arm64-4.3.5.tgz
- `@tailwindcss/oxide-darwin-arm64` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-darwin-arm64/-/oxide-darwin-arm64-4.3.5.tgz
- `@tailwindcss/oxide-darwin-x64` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-darwin-x64/-/oxide-darwin-x64-4.3.5.tgz
- `@tailwindcss/oxide-freebsd-x64` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-freebsd-x64/-/oxide-freebsd-x64-4.3.5.tgz
- `@tailwindcss/oxide-linux-arm-gnueabihf` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-linux-arm-gnueabihf/-/oxide-linux-arm-gnueabihf-4.3.5.tgz
- `@tailwindcss/oxide-linux-arm64-gnu` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-linux-arm64-gnu/-/oxide-linux-arm64-gnu-4.3.5.tgz
- `@tailwindcss/oxide-linux-arm64-musl` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-linux-arm64-musl/-/oxide-linux-arm64-musl-4.3.5.tgz
- `@tailwindcss/oxide-linux-x64-gnu` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-gnu/-/oxide-linux-x64-gnu-4.3.5.tgz
- `@tailwindcss/oxide-linux-x64-musl` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-linux-x64-musl/-/oxide-linux-x64-musl-4.3.5.tgz
- `@tailwindcss/oxide-wasm32-wasi` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-wasm32-wasi/-/oxide-wasm32-wasi-4.3.5.tgz
- `@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/core` — `1.11.3` — URL omitted from package-lock.json
- `@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/runtime` — `1.11.3` — URL omitted from package-lock.json
- `@tailwindcss/oxide-wasm32-wasi/node_modules/@emnapi/wasi-threads` — `1.2.3` — URL omitted from package-lock.json
- `@tailwindcss/oxide-wasm32-wasi/node_modules/@napi-rs/wasm-runtime` — `1.2.2` — URL omitted from package-lock.json
- `@tailwindcss/oxide-wasm32-wasi/node_modules/@tybys/wasm-util` — `0.10.3` — URL omitted from package-lock.json
- `@tailwindcss/oxide-wasm32-wasi/node_modules/tslib` — `2.8.1` — URL omitted from package-lock.json
- `@tailwindcss/oxide-win32-arm64-msvc` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-win32-arm64-msvc/-/oxide-win32-arm64-msvc-4.3.5.tgz
- `@tailwindcss/oxide-win32-x64-msvc` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/oxide-win32-x64-msvc/-/oxide-win32-x64-msvc-4.3.5.tgz
- `@tailwindcss/vite` — `4.3.5` — https://registry.npmjs.org/@tailwindcss/vite/-/vite-4.3.5.tgz
- `@types/body-parser` — `2.2.0` — https://registry.npmjs.org/@types/body-parser/-/body-parser-2.2.0.tgz
- `@types/connect` — `3.4.38` — https://registry.npmjs.org/@types/connect/-/connect-3.4.38.tgz
- `@types/express` — `4.17.25` — https://registry.npmjs.org/@types/express/-/express-4.17.25.tgz
- `@types/express-serve-static-core` — `4.19.9` — https://registry.npmjs.org/@types/express-serve-static-core/-/express-serve-static-core-4.19.9.tgz
- `@types/http-errors` — `2.0.5` — https://registry.npmjs.org/@types/http-errors/-/http-errors-2.0.5.tgz
- `@types/mime` — `1.3.5` — https://registry.npmjs.org/@types/mime/-/mime-1.3.5.tgz
- `@types/node` — `22.20.7` — https://registry.npmjs.org/@types/node/-/node-22.20.7.tgz
- `@types/qs` — `6.15.1` — https://registry.npmjs.org/@types/qs/-/qs-6.15.1.tgz
- `@types/range-parser` — `1.2.7` — https://registry.npmjs.org/@types/range-parser/-/range-parser-1.2.7.tgz
- `@types/react` — `19.3.3` — https://registry.npmjs.org/@types/react/-/react-19.3.3.tgz
- `@types/react-dom` — `19.3.0` — https://registry.npmjs.org/@types/react-dom/-/react-dom-19.3.0.tgz
- `@types/retry` — `0.12.0` — https://registry.npmjs.org/@types/retry/-/retry-0.12.0.tgz
- `@types/send` — `1.2.1` — https://registry.npmjs.org/@types/send/-/send-1.2.1.tgz
- `@types/serve-static` — `1.15.10` — https://registry.npmjs.org/@types/serve-static/-/serve-static-1.15.10.tgz
- `@types/serve-static/node_modules/@types/send` — `0.17.6` — https://registry.npmjs.org/@types/send/-/send-0.17.6.tgz
- `@typescript/typescript-aix-ppc64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-aix-ppc64/-/typescript-aix-ppc64-7.0.2.tgz
- `@typescript/typescript-darwin-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-darwin-arm64/-/typescript-darwin-arm64-7.0.2.tgz
- `@typescript/typescript-darwin-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-darwin-x64/-/typescript-darwin-x64-7.0.2.tgz
- `@typescript/typescript-freebsd-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-freebsd-arm64/-/typescript-freebsd-arm64-7.0.2.tgz
- `@typescript/typescript-freebsd-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-freebsd-x64/-/typescript-freebsd-x64-7.0.2.tgz
- `@typescript/typescript-linux-arm` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-arm/-/typescript-linux-arm-7.0.2.tgz
- `@typescript/typescript-linux-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-arm64/-/typescript-linux-arm64-7.0.2.tgz
- `@typescript/typescript-linux-loong64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-loong64/-/typescript-linux-loong64-7.0.2.tgz
- `@typescript/typescript-linux-mips64el` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-mips64el/-/typescript-linux-mips64el-7.0.2.tgz
- `@typescript/typescript-linux-ppc64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-ppc64/-/typescript-linux-ppc64-7.0.2.tgz
- `@typescript/typescript-linux-riscv64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-riscv64/-/typescript-linux-riscv64-7.0.2.tgz
- `@typescript/typescript-linux-s390x` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-s390x/-/typescript-linux-s390x-7.0.2.tgz
- `@typescript/typescript-linux-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-linux-x64/-/typescript-linux-x64-7.0.2.tgz
- `@typescript/typescript-netbsd-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-netbsd-arm64/-/typescript-netbsd-arm64-7.0.2.tgz
- `@typescript/typescript-netbsd-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-netbsd-x64/-/typescript-netbsd-x64-7.0.2.tgz
- `@typescript/typescript-openbsd-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-openbsd-arm64/-/typescript-openbsd-arm64-7.0.2.tgz
- `@typescript/typescript-openbsd-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-openbsd-x64/-/typescript-openbsd-x64-7.0.2.tgz
- `@typescript/typescript-sunos-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-sunos-x64/-/typescript-sunos-x64-7.0.2.tgz
- `@typescript/typescript-win32-arm64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-win32-arm64/-/typescript-win32-arm64-7.0.2.tgz
- `@typescript/typescript-win32-x64` — `7.0.2` — https://registry.npmjs.org/@typescript/typescript-win32-x64/-/typescript-win32-x64-7.0.2.tgz
- `@vitejs/plugin-react` — `6.3.1` — https://registry.npmjs.org/@vitejs/plugin-react/-/plugin-react-6.3.1.tgz
- `accepts` — `1.3.9` — https://registry.npmjs.org/accepts/-/accepts-1.3.9.tgz
- `agent-base` — `7.1.4` — https://registry.npmjs.org/agent-base/-/agent-base-7.1.4.tgz
- `array-flatten` — `1.1.1` — https://registry.npmjs.org/array-flatten/-/array-flatten-1.1.1.tgz
- `autoprefixer` — `10.7.1` — https://registry.npmjs.org/autoprefixer/-/autoprefixer-10.7.1.tgz
- `base64-js` — `1.5.1` — https://registry.npmjs.org/base64-js/-/base64-js-1.5.1.tgz
- `baseline-browser-mapping` — `2.11.43` — https://registry.npmjs.org/baseline-browser-mapping/-/baseline-browser-mapping-2.11.43.tgz
- `bignumber.js` — `9.3.1` — https://registry.npmjs.org/bignumber.js/-/bignumber.js-9.3.1.tgz
- `body-parser` — `1.20.9` — https://registry.npmjs.org/body-parser/-/body-parser-1.20.9.tgz
- `browserslist` — `4.29.6` — https://registry.npmjs.org/browserslist/-/browserslist-4.29.6.tgz
- `buffer-equal-constant-time` — `1.0.1` — https://registry.npmjs.org/buffer-equal-constant-time/-/buffer-equal-constant-time-1.0.1.tgz
- `bytes` — `3.1.2` — https://registry.npmjs.org/bytes/-/bytes-3.1.2.tgz
- `call-bind-apply-helpers` — `1.0.2` — https://registry.npmjs.org/call-bind-apply-helpers/-/call-bind-apply-helpers-1.0.2.tgz
- `call-bound` — `1.0.4` — https://registry.npmjs.org/call-bound/-/call-bound-1.0.4.tgz
- `caniuse-lite` — `1.0.30001832` — https://registry.npmjs.org/caniuse-lite/-/caniuse-lite-1.0.30001832.tgz
- `content-disposition` — `0.5.4` — https://registry.npmjs.org/content-disposition/-/content-disposition-0.5.4.tgz
- `content-type` — `1.0.5` — https://registry.npmjs.org/content-type/-/content-type-1.0.5.tgz
- `cookie` — `0.7.2` — https://registry.npmjs.org/cookie/-/cookie-0.7.2.tgz
- `cookie-signature` — `1.0.7` — https://registry.npmjs.org/cookie-signature/-/cookie-signature-1.0.7.tgz
- `csstype` — `3.2.4` — https://registry.npmjs.org/csstype/-/csstype-3.2.4.tgz
- `data-uri-to-buffer` — `4.0.1` — https://registry.npmjs.org/data-uri-to-buffer/-/data-uri-to-buffer-4.0.1.tgz
- `debug` — `2.6.9` — https://registry.npmjs.org/debug/-/debug-2.6.9.tgz
- `depd` — `2.0.0` — https://registry.npmjs.org/depd/-/depd-2.0.0.tgz
- `destroy` — `1.2.0` — https://registry.npmjs.org/destroy/-/destroy-1.2.0.tgz
- `detect-libc` — `2.1.2` — https://registry.npmjs.org/detect-libc/-/detect-libc-2.1.2.tgz
- `dotenv` — `17.4.2` — https://registry.npmjs.org/dotenv/-/dotenv-17.4.2.tgz
- `dunder-proto` — `1.0.1` — https://registry.npmjs.org/dunder-proto/-/dunder-proto-1.0.1.tgz
- `ecdsa-sig-formatter` — `1.0.11` — https://registry.npmjs.org/ecdsa-sig-formatter/-/ecdsa-sig-formatter-1.0.11.tgz
- `ee-first` — `1.1.1` — https://registry.npmjs.org/ee-first/-/ee-first-1.1.1.tgz
- `electron-to-chromium` — `1.5.504` — https://registry.npmjs.org/electron-to-chromium/-/electron-to-chromium-1.5.504.tgz
- `encodeurl` — `2.0.3` — https://registry.npmjs.org/encodeurl/-/encodeurl-2.0.3.tgz
- `enhanced-resolve` — `5.27.2` — https://registry.npmjs.org/enhanced-resolve/-/enhanced-resolve-5.27.2.tgz
- `es-define-property` — `1.0.1` — https://registry.npmjs.org/es-define-property/-/es-define-property-1.0.1.tgz
- `es-errors` — `1.3.0` — https://registry.npmjs.org/es-errors/-/es-errors-1.3.0.tgz
- `es-object-atoms` — `1.1.2` — https://registry.npmjs.org/es-object-atoms/-/es-object-atoms-1.1.2.tgz
- `esbuild` — `0.28.2` — https://registry.npmjs.org/esbuild/-/esbuild-0.28.2.tgz
- `escalade` — `3.2.0` — https://registry.npmjs.org/escalade/-/escalade-3.2.0.tgz
- `escape-html` — `1.0.3` — https://registry.npmjs.org/escape-html/-/escape-html-1.0.3.tgz
- `etag` — `1.8.1` — https://registry.npmjs.org/etag/-/etag-1.8.1.tgz
- `express` — `4.22.3` — https://registry.npmjs.org/express/-/express-4.22.3.tgz
- `extend` — `3.0.2` — https://registry.npmjs.org/extend/-/extend-3.0.2.tgz
- `fdir` — `6.5.0` — https://registry.npmjs.org/fdir/-/fdir-6.5.0.tgz
- `fetch-blob` — `3.2.0` — https://registry.npmjs.org/fetch-blob/-/fetch-blob-3.2.0.tgz
- `finalhandler` — `1.3.2` — https://registry.npmjs.org/finalhandler/-/finalhandler-1.3.2.tgz
- `formdata-polyfill` — `4.0.10` — https://registry.npmjs.org/formdata-polyfill/-/formdata-polyfill-4.0.10.tgz
- `forwarded` — `0.2.0` — https://registry.npmjs.org/forwarded/-/forwarded-0.2.0.tgz
- `fraction.js` — `5.3.4` — https://registry.npmjs.org/fraction.js/-/fraction.js-5.3.4.tgz
- `framer-motion` — `12.43.0` — https://registry.npmjs.org/framer-motion/-/framer-motion-12.43.0.tgz
- `fresh` — `0.5.2` — https://registry.npmjs.org/fresh/-/fresh-0.5.2.tgz
- `fsevents` — `2.3.3` — https://registry.npmjs.org/fsevents/-/fsevents-2.3.3.tgz
- `function-bind` — `1.1.2` — https://registry.npmjs.org/function-bind/-/function-bind-1.1.2.tgz
- `gaxios` — `7.3.1` — https://registry.npmjs.org/gaxios/-/gaxios-7.3.1.tgz
- `gcp-metadata` — `8.1.2` — https://registry.npmjs.org/gcp-metadata/-/gcp-metadata-8.1.2.tgz
- `get-intrinsic` — `1.3.0` — https://registry.npmjs.org/get-intrinsic/-/get-intrinsic-1.3.0.tgz
- `get-proto` — `1.0.1` — https://registry.npmjs.org/get-proto/-/get-proto-1.0.1.tgz
- `google-auth-library` — `10.9.1` — https://registry.npmjs.org/google-auth-library/-/google-auth-library-10.9.1.tgz
- `google-logging-utils` — `1.1.3` — https://registry.npmjs.org/google-logging-utils/-/google-logging-utils-1.1.3.tgz
- `gopd` — `1.2.0` — https://registry.npmjs.org/gopd/-/gopd-1.2.0.tgz
- `graceful-fs` — `4.2.12` — https://registry.npmjs.org/graceful-fs/-/graceful-fs-4.2.12.tgz
- `has-symbols` — `1.1.0` — https://registry.npmjs.org/has-symbols/-/has-symbols-1.1.0.tgz
- `hasown` — `2.0.4` — https://registry.npmjs.org/hasown/-/hasown-2.0.4.tgz
- `http-errors` — `2.0.1` — https://registry.npmjs.org/http-errors/-/http-errors-2.0.1.tgz
- `https-proxy-agent` — `7.0.6` — https://registry.npmjs.org/https-proxy-agent/-/https-proxy-agent-7.0.6.tgz
- `https-proxy-agent/node_modules/debug` — `4.4.3` — https://registry.npmjs.org/debug/-/debug-4.4.3.tgz
- `https-proxy-agent/node_modules/ms` — `2.1.3` — https://registry.npmjs.org/ms/-/ms-2.1.3.tgz
- `iconv-lite` — `0.4.24` — https://registry.npmjs.org/iconv-lite/-/iconv-lite-0.4.24.tgz
- `inherits` — `2.0.4` — https://registry.npmjs.org/inherits/-/inherits-2.0.4.tgz
- `ipaddr.js` — `1.9.1` — https://registry.npmjs.org/ipaddr.js/-/ipaddr.js-1.9.1.tgz
- `jiti` — `2.7.0` — https://registry.npmjs.org/jiti/-/jiti-2.7.0.tgz
- `json-bigint` — `1.0.0` — https://registry.npmjs.org/json-bigint/-/json-bigint-1.0.0.tgz
- `jwa` — `2.0.1` — https://registry.npmjs.org/jwa/-/jwa-2.0.1.tgz
- `jws` — `4.0.1` — https://registry.npmjs.org/jws/-/jws-4.0.1.tgz
- `lightningcss` — `1.33.0` — https://registry.npmjs.org/lightningcss/-/lightningcss-1.33.0.tgz
- `lightningcss-android-arm64` — `1.33.0` — https://registry.npmjs.org/lightningcss-android-arm64/-/lightningcss-android-arm64-1.33.0.tgz
- `lightningcss-darwin-arm64` — `1.33.0` — https://registry.npmjs.org/lightningcss-darwin-arm64/-/lightningcss-darwin-arm64-1.33.0.tgz
- `lightningcss-darwin-x64` — `1.33.0` — https://registry.npmjs.org/lightningcss-darwin-x64/-/lightningcss-darwin-x64-1.33.0.tgz
- `lightningcss-freebsd-x64` — `1.33.0` — https://registry.npmjs.org/lightningcss-freebsd-x64/-/lightningcss-freebsd-x64-1.33.0.tgz
- `lightningcss-linux-arm-gnueabihf` — `1.33.0` — https://registry.npmjs.org/lightningcss-linux-arm-gnueabihf/-/lightningcss-linux-arm-gnueabihf-1.33.0.tgz
- `lightningcss-linux-arm64-gnu` — `1.33.0` — https://registry.npmjs.org/lightningcss-linux-arm64-gnu/-/lightningcss-linux-arm64-gnu-1.33.0.tgz
- `lightningcss-linux-arm64-musl` — `1.33.0` — https://registry.npmjs.org/lightningcss-linux-arm64-musl/-/lightningcss-linux-arm64-musl-1.33.0.tgz
- `lightningcss-linux-x64-gnu` — `1.33.0` — https://registry.npmjs.org/lightningcss-linux-x64-gnu/-/lightningcss-linux-x64-gnu-1.33.0.tgz
- `lightningcss-linux-x64-musl` — `1.33.0` — https://registry.npmjs.org/lightningcss-linux-x64-musl/-/lightningcss-linux-x64-musl-1.33.0.tgz
- `lightningcss-win32-arm64-msvc` — `1.33.0` — https://registry.npmjs.org/lightningcss-win32-arm64-msvc/-/lightningcss-win32-arm64-msvc-1.33.0.tgz
- `lightningcss-win32-x64-msvc` — `1.33.0` — https://registry.npmjs.org/lightningcss-win32-x64-msvc/-/lightningcss-win32-x64-msvc-1.33.0.tgz
- `long` — `5.3.2` — https://registry.npmjs.org/long/-/long-5.3.2.tgz
- `lucide-react` — `0.546.0` — https://registry.npmjs.org/lucide-react/-/lucide-react-0.546.0.tgz
- `magic-string` — `1.4.5` — https://registry.npmjs.org/magic-string/-/magic-string-1.4.5.tgz
- `math-intrinsics` — `1.1.0` — https://registry.npmjs.org/math-intrinsics/-/math-intrinsics-1.1.0.tgz
- `media-typer` — `0.3.0` — https://registry.npmjs.org/media-typer/-/media-typer-0.3.0.tgz
- `merge-descriptors` — `1.0.3` — https://registry.npmjs.org/merge-descriptors/-/merge-descriptors-1.0.3.tgz
- `methods` — `1.1.2` — https://registry.npmjs.org/methods/-/methods-1.1.2.tgz
- `mime` — `1.6.0` — https://registry.npmjs.org/mime/-/mime-1.6.0.tgz
- `mime-db` — `1.52.0` — https://registry.npmjs.org/mime-db/-/mime-db-1.52.0.tgz
- `mime-types` — `2.1.35` — https://registry.npmjs.org/mime-types/-/mime-types-2.1.35.tgz
- `motion` — `12.43.0` — https://registry.npmjs.org/motion/-/motion-12.43.0.tgz
- `motion-dom` — `12.43.0` — https://registry.npmjs.org/motion-dom/-/motion-dom-12.43.0.tgz
- `motion-utils` — `12.39.0` — https://registry.npmjs.org/motion-utils/-/motion-utils-12.39.0.tgz
- `ms` — `2.0.0` — https://registry.npmjs.org/ms/-/ms-2.0.0.tgz
- `nanoid` — `3.3.20` — https://registry.npmjs.org/nanoid/-/nanoid-3.3.20.tgz
- `napi-windows-process-start-time` — `0.1.0` — https://registry.npmjs.org/napi-windows-process-start-time/-/napi-windows-process-start-time-0.1.0.tgz
- `negotiator` — `0.6.5` — https://registry.npmjs.org/negotiator/-/negotiator-0.6.5.tgz
- `node-domexception` — `1.0.0` — https://registry.npmjs.org/node-domexception/-/node-domexception-1.0.0.tgz
- `node-fetch` — `3.3.2` — https://registry.npmjs.org/node-fetch/-/node-fetch-3.3.2.tgz
- `node-releases` — `2.0.67` — https://registry.npmjs.org/node-releases/-/node-releases-2.0.67.tgz
- `object-inspect` — `1.14.0` — https://registry.npmjs.org/object-inspect/-/object-inspect-1.14.0.tgz
- `on-finished` — `2.4.2` — https://registry.npmjs.org/on-finished/-/on-finished-2.4.2.tgz
- `p-retry` — `4.6.2` — https://registry.npmjs.org/p-retry/-/p-retry-4.6.2.tgz
- `parseurl` — `1.3.3` — https://registry.npmjs.org/parseurl/-/parseurl-1.3.3.tgz
- `path-to-regexp` — `0.1.13` — https://registry.npmjs.org/path-to-regexp/-/path-to-regexp-0.1.13.tgz
- `picocolors` — `1.1.1` — https://registry.npmjs.org/picocolors/-/picocolors-1.1.1.tgz
- `picomatch` — `4.0.7` — https://registry.npmjs.org/picomatch/-/picomatch-4.0.7.tgz
- `playwright-core` — `1.66.0` — https://registry.npmjs.org/playwright-core/-/playwright-core-1.66.0.tgz
- `postcss` — `8.5.34` — https://registry.npmjs.org/postcss/-/postcss-8.5.34.tgz
- `postcss-value-parser` — `4.2.0` — https://registry.npmjs.org/postcss-value-parser/-/postcss-value-parser-4.2.0.tgz
- `protobufjs` — `7.6.6` — https://registry.npmjs.org/protobufjs/-/protobufjs-7.6.6.tgz
- `proxy-addr` — `2.0.8` — https://registry.npmjs.org/proxy-addr/-/proxy-addr-2.0.8.tgz
- `qs` — `6.16.2` — https://registry.npmjs.org/qs/-/qs-6.16.2.tgz
- `range-parser` — `1.2.1` — https://registry.npmjs.org/range-parser/-/range-parser-1.2.1.tgz
- `raw-body` — `2.5.3` — https://registry.npmjs.org/raw-body/-/raw-body-2.5.3.tgz
- `react` — `19.3.1` — https://registry.npmjs.org/react/-/react-19.3.1.tgz
- `react-dom` — `19.3.1` — https://registry.npmjs.org/react-dom/-/react-dom-19.3.1.tgz
- `retry` — `0.13.1` — https://registry.npmjs.org/retry/-/retry-0.13.1.tgz
- `rolldown` — `1.4.0` — https://registry.npmjs.org/rolldown/-/rolldown-1.4.0.tgz
- `safe-buffer` — `5.2.1` — https://registry.npmjs.org/safe-buffer/-/safe-buffer-5.2.1.tgz
- `safer-buffer` — `2.1.2` — https://registry.npmjs.org/safer-buffer/-/safer-buffer-2.1.2.tgz
- `scheduler` — `0.28.0` — https://registry.npmjs.org/scheduler/-/scheduler-0.28.0.tgz
- `send` — `0.19.2` — https://registry.npmjs.org/send/-/send-0.19.2.tgz
- `send/node_modules/ms` — `2.1.3` — https://registry.npmjs.org/ms/-/ms-2.1.3.tgz
- `serve-static` — `1.16.3` — https://registry.npmjs.org/serve-static/-/serve-static-1.16.3.tgz
- `setprototypeof` — `1.2.0` — https://registry.npmjs.org/setprototypeof/-/setprototypeof-1.2.0.tgz
- `side-channel` — `1.1.1` — https://registry.npmjs.org/side-channel/-/side-channel-1.1.1.tgz
- `side-channel-list` — `1.0.1` — https://registry.npmjs.org/side-channel-list/-/side-channel-list-1.0.1.tgz
- `side-channel-map` — `1.0.1` — https://registry.npmjs.org/side-channel-map/-/side-channel-map-1.0.1.tgz
- `side-channel-weakmap` — `1.0.2` — https://registry.npmjs.org/side-channel-weakmap/-/side-channel-weakmap-1.0.2.tgz
- `source-map-js` — `1.3.0` — https://registry.npmjs.org/source-map-js/-/source-map-js-1.3.0.tgz
- `statuses` — `2.0.2` — https://registry.npmjs.org/statuses/-/statuses-2.0.2.tgz
- `tailwindcss` — `4.3.5` — https://registry.npmjs.org/tailwindcss/-/tailwindcss-4.3.5.tgz
- `tapable` — `2.3.6` — https://registry.npmjs.org/tapable/-/tapable-2.3.6.tgz
- `tinyglobby` — `0.2.17` — https://registry.npmjs.org/tinyglobby/-/tinyglobby-0.2.17.tgz
- `toidentifier` — `1.0.1` — https://registry.npmjs.org/toidentifier/-/toidentifier-1.0.1.tgz
- `tslib` — `2.9.1` — https://registry.npmjs.org/tslib/-/tslib-2.9.1.tgz
- `tsx` — `4.23.15` — https://registry.npmjs.org/tsx/-/tsx-4.23.15.tgz
- `type-is` — `1.6.18` — https://registry.npmjs.org/type-is/-/type-is-1.6.18.tgz
- `typescript` — `7.0.2` — https://registry.npmjs.org/typescript/-/typescript-7.0.2.tgz
- `undici-types` — `6.21.0` — https://registry.npmjs.org/undici-types/-/undici-types-6.21.0.tgz
- `unpipe` — `1.0.0` — https://registry.npmjs.org/unpipe/-/unpipe-1.0.0.tgz
- `update-browserslist-db` — `1.4.0` — https://registry.npmjs.org/update-browserslist-db/-/update-browserslist-db-1.4.0.tgz
- `utils-merge` — `1.0.1` — https://registry.npmjs.org/utils-merge/-/utils-merge-1.0.1.tgz
- `vary` — `1.1.2` — https://registry.npmjs.org/vary/-/vary-1.1.2.tgz
- `vite` — `8.4.2` — https://registry.npmjs.org/vite/-/vite-8.4.2.tgz
- `web-streams-polyfill` — `3.3.3` — https://registry.npmjs.org/web-streams-polyfill/-/web-streams-polyfill-3.3.3.tgz
- `ws` — `8.23.1` — https://registry.npmjs.org/ws/-/ws-8.23.1.tgz

## SD WebUI Forge Python dependencies

Pinned requirements declared by ``forge-webui\requirements_versions.txt`` (the full environment is also captured by the installed package snapshot below):

- ``setuptools==69.5.1  # temp fix for compatibility with some old packages``
- ``GitPython==3.1.32``
- ``Pillow==9.5.0``
- ``accelerate==0.31.0``
- ``blendmodes==2022``
- ``clean-fid==0.1.35``
- ``diskcache==5.6.3``
- ``einops==0.4.1``
- ``facexlib==0.3.0``
- ``fastapi==0.104.1``
- ``gradio==4.40.0``
- ``httpcore==0.15``
- ``inflection==0.5.1``
- ``jsonmerge==1.8.0``
- ``kornia==0.6.7``
- ``lark==1.1.2``
- ``numpy==1.26.4``
- ``omegaconf==2.2.3``
- ``open-clip-torch==2.24.0``
- ``piexif==1.1.3``
- ``protobuf==4.25.3``
- ``psutil==5.9.5``
- ``pytorch_lightning==1.9.4``
- ``resize-right==0.0.2``
- ``safetensors==0.4.2``
- ``scikit-image==0.22.0``
- ``spandrel==0.3.4``
- ``spandrel-extra-arches==0.1.1``
- ``tomesd==0.1.3``
- ``torch``
- ``torchdiffeq==0.2.3``
- ``torchsde==0.2.6``
- ``transformers==4.46.1``
- ``httpx==0.24.1``
- ``pillow-avif-plugin==1.4.3``
- ``diffusers==0.31.0``
- ``gradio_rangeslider==0.0.6``
- ``gradio_imageslider==0.0.20``
- ``loadimg==0.1.2``
- ``tqdm==4.66.1``
- ``peft==0.13.2``
- ``pydantic==2.8.2``
- ``huggingface-hub==0.26.2``

Additional extension requirement files present in the checkout:

### `forge-webui\extensions-builtin\forge_space_idm_vton\requirements.txt`
- ``basicsr``
- ``fvcore``
- ``cloudpickle``
- ``omegaconf``
- ``pycocotools``
- ``config==0.5.1``
- ``av``
### `forge-webui\extensions-builtin\sd_forge_controlnet\requirements.txt`
- ``fvcore``
- ``mediapipe``
- ``onnxruntime``
- ``opencv-python>=4.8.0``
- ``svglib``
### `forge-webui\extensions-builtin\forge_legacy_preprocessors\requirements.txt`
- ``fvcore``
- ``mediapipe``
- ``onnxruntime``
- ``opencv-python>=4.8.0``
- ``svglib``
### `forge-webui\extensions-builtin\forge_preprocessor_normalbae\annotator\normalbae\models\submodules\efficientnet_repo\requirements.txt`
- ``torch>=1.2.0``
- ``torchvision>=0.4.0``

### Installed Forge virtual-environment package snapshot (``pip freeze``)

- ``absl-py==2.5.1``
- ``accelerate==0.31.0``
- ``aenum==3.1.17``
- ``aiofiles==23.2.1``
- ``aiohappyeyeballs==2.7.1``
- ``aiohttp==3.14.5``
- ``aiosignal==1.4.0``
- ``albumentations==1.4.3``
- ``annotated-doc==0.0.7``
- ``annotated-types==0.8.0``
- ``antlr4-python3-runtime==4.9.3``
- ``anyio==3.7.1``
- ``attrs==26.1.0``
- ``bitsandbytes==0.45.3``
- ``blendmodes==2022``
- ``certifi==2026.11.20``
- ``cffi==2.1.1``
- ``charset-normalizer==3.5.3``
- ``clean-fid==0.1.35``
- ``click==8.5.1``
- ``clip @ https://github.com/openai/CLIP/archive/d50d76daa670286dd6cacf3bcd80b5e4823fc8e1.zip#sha256=b5842c25da441d6c581b53a5c60e0c2127ebafe0f746f8e15561a006c6c3be6a``
- ``cloudpickle==3.1.3``
- ``colorama==0.4.6``
- ``coloredlogs==15.0.1``
- ``colorlog==6.12.0``
- ``contourpy==1.3.3``
- ``cssselect2==0.10.1``
- ``cycler==0.12.1``
- ``Cython==3.3.2``
- ``deprecation==2.1.0``
- ``depth_anything @ https://github.com/huchenlei/Depth-Anything/releases/download/v1.0.0/depth_anything-2024.1.22.0-py2.py3-none-any.whl#sha256=26c1d38b8c3c306b4a2197d725a4b989ff65f7ebcf4fb5a96a1b6db7fbd56780``
- ``depth_anything_v2 @ https://github.com/MackinationsAi/UDAV2-ControlNet/releases/download/v1.0.0/depth_anything_v2-2024.7.1.0-py2.py3-none-any.whl#sha256=6848128867d1f7c7519d88df0f88bfab89100dc5225259c4d7cb90325c308c9f``
- ``diffusers==0.31.0``
- ``diskcache==5.6.3``
- ``easydict==1.15``
- ``einops==0.4.1``
- ``embreex==4.4.0.post1``
- ``facexlib==0.3.0``
- ``fastapi==0.104.1``
- ``ffmpy==1.0.0``
- ``filelock==4.4.1``
- ``filterpy==2.0.0``
- ``flatbuffers==25.12.19``
- ``fonttools==4.69.1``
- ``frozenlist==1.8.0``
- ``fsspec==2026.9.0``
- ``ftfy==6.3.1``
- ``fvcore==0.1.5.post20221221``
- ``gitdb==4.0.12``
- ``GitPython==3.1.32``
- ``gradio==4.40.0``
- ``gradio_client==1.2.0``
- ``gradio_imageslider==0.0.20``
- ``gradio_rangeslider==0.0.6``
- ``h11==0.12.0``
- ``handrefinerportable @ https://github.com/huchenlei/HandRefinerPortable/releases/download/v1.0.1/handrefinerportable-2024.2.12.0-py2.py3-none-any.whl#sha256=1e6c702905919f4c49bcb2db7b20d334e8458a7555cd57630600584ec38ca6a9``
- ``hf-xet==1.8.2``
- ``httpcore==0.15.0``
- ``httpcore2==2.18.1``
- ``httpx==0.24.1``
- ``httpx2==2.18.1``
- ``huggingface-hub==0.26.2``
- ``humanfriendly==10.1``
- ``idna==3.21``
- ``ImageIO==2.38.2``
- ``importlib_metadata==10.2.0``
- ``importlib_resources==6.5.2``
- ``inflection==0.5.1``
- ``insightface==0.7.3``
- ``intel-openmp==2021.4.0``
- ``iopath==0.1.9``
- ``Jinja2==3.1.6``
- ``joblib==1.6.0``
- ``jsonmerge==1.8.0``
- ``jsonschema==4.26.0``
- ``jsonschema-specifications==2025.9.1``
- ``kiwisolver==1.5.1``
- ``kornia==0.6.7``
- ``lark==1.1.2``
- ``lazy-importer==0.1.0``
- ``lazy-loader==0.6``
- ``lightning-utilities==0.15.3``
- ``llvmlite==0.50.0``
- ``loadimg==0.1.2``
- ``lxml==6.2.1``
- ``manifold3d==4.0.0``
- ``mapbox_earcut==2.1.0``
- ``markdown-it-py==4.3.0``
- ``MarkupSafe==2.1.5``
- ``matplotlib==3.11.2``
- ``mdurl==0.1.2``
- ``mediapipe==1.3.0``
- ``mkl==2021.4.0``
- ``ml_dtypes==0.5.4``
- ``mpmath==1.3.0``
- ``multidict==7.2.1``
- ``narwhals==2.31.0``
- ``networkx==3.7``
- ``numba==0.68.1``
- ``numpy==1.26.4``
- ``omegaconf==2.2.3``
- ``onnx==1.16.1``
- ``onnxruntime-gpu==1.17.1``
- ``open-clip-torch==2.24.0``
- ``opencv-contrib-python==4.11.0.86``
- ``opencv-python==4.11.0.86``
- ``opencv-python-headless==4.11.0.86``
- ``orjson==3.13.0``
- ``packaging==26.4``
- ``pandas==2.3.3``
- ``peft==0.13.2``
- ``piexif==1.1.3``
- ``Pillow==9.5.0``
- ``pillow-avif-plugin==1.4.3``
- ``portalocker==4.4.2``
- ``prettytable==3.19.0``
- ``propcache==0.5.4``
- ``protobuf==4.25.3``
- ``psutil==5.9.5``
- ``pycollada==0.9.3``
- ``pycparser==3.12``
- ``pydantic==2.8.2``
- ``pydantic_core==2.20.1``
- ``pydub==0.25.1``
- ``Pygments==2.21.0``
- ``pyparsing==3.3.3``
- ``pyreadline3==3.5.6``
- ``python-dateutil==4.0.0``
- ``python-multipart==0.0.34``
- ``pytorch-lightning==1.9.4``
- ``pytz==2026.6``
- ``PyYAML==6.0.4``
- ``referencing==0.37.0``
- ``regex==2026.12.8``
- ``reportlab==5.1.3``
- ``requests==2.34.2``
- ``resize-right==0.0.2``
- ``rich==15.0.0``
- ``rpds-py==2026.9.1``
- ``rtree==1.4.1``
- ``ruff==0.17.6``
- ``safetensors==0.4.2``
- ``scikit-image==0.22.0``
- ``scikit-learn==1.9.1``
- ``scipy==1.16.3``
- ``semantic-version==2.10.0``
- ``sentencepiece==0.2.3``
- ``setuptools==69.5.1``
- ``shapely==2.2.0``
- ``shellingham==1.5.4``
- ``smmap==5.0.3``
- ``sniffio==1.3.1``
- ``sounddevice==0.5.6``
- ``spandrel==0.3.4``
- ``spandrel_extra_arches==0.1.1``
- ``starlette==0.27.0``
- ``svg.path==7.1``
- ``svglib==2.5.0``
- ``sympy==1.14.0``
- ``tabulate==0.10.0``
- ``tbb==2021.13.1``
- ``termcolor==3.4.0``
- ``threadpoolctl==3.8.0``
- ``tifffile==2026.3.3``
- ``timm==1.0.32``
- ``tinycss2==1.5.1``
- ``tokenizers==0.20.3``
- ``tomesd==0.1.3``
- ``tomlkit==0.12.0``
- ``torch==2.3.1+cu121``
- ``torchdiffeq==0.2.3``
- ``torchmetrics==1.9.0``
- ``torchsde==0.2.6``
- ``torchvision==0.18.1+cu121``
- ``tqdm==4.66.1``
- ``trampoline==0.1.2``
- ``transformers==4.46.1``
- ``trimesh==5.2.3``
- ``truststore==0.10.5``
- ``typer==0.29.3``
- ``typing_extensions==4.16.0``
- ``tzdata==2026.6``
- ``urllib3==2.8.0``
- ``uvicorn==0.56.0``
- ``vhacdx==0.1.1``
- ``wcwidth==0.9.6``
- ``webencodings==0.6.1``
- ``websockets==12.0``
- ``wheel==0.48.0``
- ``xformers==0.0.27``
- ``xxhash==4.1.0``
- ``yacs==0.1.8``
- ``yarl==1.25.1``
- ``zipp==4.1.2``

## Installer modifications and constraints

- ``forge-webui\pip-constraints.txt`` is written by the installer: ``setuptools<81``, ``numpy>=1.26.4,<2``, and ``protobuf>=3.20.2,<5``.
- The installer patches the Forge requirements to ``numpy==1.26.4``, ``protobuf==4.25.3``, ``scikit-image==0.22.0``, and ``open-clip-torch==2.24.0`` where upstream pins differ.
- The installer can repair/reinstall ``numpy==1.26.4``, ``protobuf==4.25.3``, ``open-clip-torch==2.24.0``, CLIP from the pinned GitHub archive, ``scikit-image==0.22.0``, ``setuptools<81``, and ``wheel``.
- Forge first launch creates/updates its virtual environment and installs packages pinned by ``requirements_versions.txt`` plus the configured CUDA/xformers stack. The historical download transcript is not available in the checked-in installer log.

## Dependency changes in v1.6.12

- Added no package dependency for the DIMM/System Memory label split or separate display window; these use existing project dependencies and browser APIs.
- No npm, pip, model, or extension download was initiated for this update.

## Future inventory updates

When a later change adds, removes, upgrades, or downloads a dependency, append a dated record here with its name/version, reason, source URL or registry, install destination, and verified status. Keep previous records so the file remains a cumulative history. The repository rule for this is in `AGENTS.md`.

## Phase 2 dependency download (2026-12-13 02:55 Europe/London)

- **PresentMon Console 2.6.1 x64** — official release asset: https://github.com/GameTechDev/PresentMon/releases/download/v2.6.1/PresentMon-2.6.1-x64.exe. Purpose: capture real per-process Windows frame presentation events for FPS and frame time.
- Destination: `C:\PanelForge\tools\PresentMon\PresentMon-2.6.1-x64.exe`; downloaded 2026-12-13 02:48 Europe/London; size 980,320 bytes.
- SHA-256: `809C339627136CB618B1C702A330045614D90BED42A9A4C74F0D817D8142845A`. Windows Authenticode signature status: Valid (verified locally).
- Integration: portable executable launched by the PanelForge local server; CSV is streamed over stdout (do not combine `--output_stdout` with `--no_csv`, which PresentMon rejects); no MSI/service install, npm, pip, or model dependency.
- State: downloaded and signature verified. CLI help confirmed. Runtime capture reaches PresentMon but Windows ETW returned access denied in the current session; account must be Administrator or a member of Performance Log Users. No actual FPS/frame-time reading has yet been verified.

## Phase 2 reproducible setup update (2026-12-13 05:34 Europe/London)

- **PresentMon Console 2.6.1 x64** remains the approved capture tool; this installer update does not add or upgrade a dependency.
- Reason: The public source repository excludes downloaded executables, so a fresh clone needs a reproducible way to obtain the approved FPS capture tool.
- Source: https://github.com/GameTechDev/PresentMon/releases/download/v2.6.1/PresentMon-2.6.1-x64.exe
- Destination: `<PanelForge root>\tools\PresentMon\PresentMon-2.6.1-x64.exe`.
- The installer downloads only if the file is missing or fails integrity validation, then checks the previously recorded SHA-256 and a valid Windows Authenticode signature. It also checks that the executable exists during final setup verification.
- State: The local copy was already present (980,320 bytes), its SHA-256 matched the recorded value, and its Authenticode signature was Valid. This update did not download or install the binary.

## Phase 4/5 optional secondary local GGUF model (2026-12-14 07:50 UTC)

- **Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf** — Hugging Face GGUF quantization (`mradermacher/Huihui-Qwen3-8B-abliterated-v2-i1-GGUF`, derived from `huihui-ai/Huihui-Qwen3-8B-abliterated-v2`).
- Reason: User-selected secondary local LLM for non-coding / general tasks alongside `qwen2.5-coder-7b-instruct-q5_k_m.gguf`.
- Expected destination: `C:\Gina_AI\models\llm\Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf` (or configured `JINKY_MODELS_DIR`).
- State: User reported downloading the `.gguf` file on Windows; PanelForge did not initiate any download, and local file presence/runtime behavior has not yet been verified on disk (`v1.6.70` adds automatic `.gguf` discovery, model switching, and Qwen3 thinking/stream handling). No npm dependency changed.

## Phase 4/5 optional secondary local GGUF model — Gemma 4 E4B (2026-12-14 08:55 UTC)

- **Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf** — Hugging Face GGUF quantization (`HauhauCS/Gemma-4-E4B-Uncensored-HauhauCS-Aggressive`, derived from Google `Gemma 4 E4B`).
- Reason: User-selected additional local LLM for general tasks (`v1.6.72` excludes companion `mmproj-*.gguf` vision projector files from the chat model selector and collapses Gemma 4 `<|channel>thought...<channel|>` reasoning tags). Note: Gemma 4 E4B is a multimodal text/vision/audio **understanding** LLM (text output only, not an image-generation diffusion model; image generation in PanelForge is handled by **PanelForge Render Studio** / **SD WebUI Forge**).
- Expected destination: `C:\Gina_AI\models\llm\Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf` (or configured `JINKY_MODELS_DIR`).
- State: User reported downloading the `.gguf` file on Windows; PanelForge did not initiate any download, and local file presence/runtime compatibility with the installed `llama-server.exe` build has not yet been verified on disk. No npm dependency changed.

## Phase 5/6 slash-command scraper dependency (2026-12-14 11:20 UTC)

- **`C:\Gina_AI` pre-install check:** Inspected `CROSS_PROJECT_TRANSFER_LEDGER.md` (and verified container mounts); `C:\Gina_AI` carries React, Express, Lucide, Motion, Vite, `axios`, `cors`, `d3`, `jszip`, `multer`, `react-dropzone`, `recharts`, `sharp`, and `ws` — no `playwright`, `playwright-core`, `puppeteer`, or `cheerio` package was present for reuse. `C:\Gina_AI` remained untouched in place.
- **`playwright-core` (`^1.66.0` declared in `package.json`, `1.66.0` installed):** Registry https://registry.npmjs.org/ (`https://registry.npmjs.org/playwright-core/-/playwright-core-1.66.0.tgz`).
- Reason: Power Jinky's isolated slash-command web scraper (`scraper.ts`) without downloading a duplicate Chromium browser binary; points directly at the host's existing local Windows Edge (`msedge.exe`) or Chrome (`chrome.exe`) installation.
- Destination: `node_modules/playwright-core` and `package.json`.
- State: **Installed and verified (`node_modules/playwright-core/package.json` reports `1.66.0`)** with zero bundled browser downloads. Live Windows browser launch against `msedge.exe` / `chrome.exe` remains pending Windows runtime validation.

## Phase 17 optional offline Python voice chat dependencies (2026-12-14 22:35 UTC)

- **`faster-whisper` (latest PyPI declared), `kokoro-onnx` (latest PyPI declared), `sounddevice` (latest PyPI declared), `numpy` (latest PyPI declared):** Source: https://pypi.org/
  - Reason: Power the standalone `tools/jinky_voice_chat.py` script using CPU `int8` Whisper STT and CPU Kokoro ONNX TTS without touching the 8 GB GPU VRAM budget reserved for `C:\Gina_AI\tools\llama.cpp\llama-server.exe` (`http://127.0.0.1:8080`).
  - State: **Declared in setup instructions only — not installed into PanelForge (`package.json` and `forge-webui\venv` were not modified).**
- **Kokoro ONNX v1.0 voice weights & embeddings (`kokoro-v1.0.onnx`, `voices-v1.0.bin`):** Source: `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx` and `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin`
  - Destination when downloaded by user: `C:\PanelForge\tools\kokoro-v1.0.onnx` and `C:\PanelForge\tools\voices-v1.0.bin` (or current working directory).
  - State: **Declared only — not downloaded by PanelForge.**
- **Local LLM & optional Whisper `base` CPU cache:** `tools/jinky_voice_chat.py` reuses the user's existing `llama-server.exe` (`C:\Gina_AI\tools\llama.cpp\llama-server.exe`) and already-present local GGUFs (`Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, `qwen2.5-coder-7b-instruct-q5_k_m.gguf`); no new LLM download is added, and Whisper `base` CPU caching is user-triggered only if `USE_MIC = True`.

## Phase 18 GIF Story Maker environment audit & declared standalone manifests (2026-12-15 03:05 UTC)

- **System audit findings (no new downloads or venvs created in preview container):**
  - Python: `/usr/bin/python3` (`Python 3.11.2`, built-in `sqlite3 3.40.1`); `pip`, `venv`, `fastapi`, `uvicorn`, and `Pillow` are absent in the preview container.
  - FFmpeg / FFprobe: `/usr/bin/ffmpeg` and `/usr/bin/ffprobe` (`ffmpeg 4.4.2`, GPL build with `libwebp`, `libx264`, `libvpx`, `palettegen`, `paletteuse`, `gif`, `apng`) already present and linked via `gif-story-maker/.env`.
  - Node.js: `/usr/local/bin/node` (`v22.24.0`), `npm`, and root `node_modules` (`react`, `lucide-react`, `@tailwindcss/vite`, `vite`) already present.
  - Local AI caches: Absent inside the container (`COMFYUI_URL=http://127.0.0.1:8188` configured for local host).
- **Declared standalone backend manifest (`gif-story-maker/backend/requirements.txt`):**
  - `fastapi>=0.115.0,<1.0.0`, `uvicorn[standard]>=0.30.0,<1.0.0`, `python-multipart>=0.0.9`, `pillow>=10.4.0`, `pydantic>=2.8.0`, `python-dotenv>=1.0.1`, `httpx>=0.27.0` (PyPI: https://pypi.org/).
  - State: **Declared in `gif-story-maker/backend/requirements.txt` only — not installed in preview container**; live preview runs via stdlib `gif-story-maker/backend/bridge_cli.py` + `sqlite3` + `/usr/bin/ffmpeg`.
- **Declared standalone frontend manifest (`gif-story-maker/frontend/package.json`):**
  - `react` (`^19.0.1`), `react-dom` (`^19.0.1`), `lucide-react` (`^0.546.0`), `@tailwindcss/vite` (`^4.3.3`), `@vitejs/plugin-react` (`^6.1.1`), `tailwindcss` (`^4.3.3`), `typescript` (`^5.8.3`), `vite` (`^8.3.0`), `@types/react` (`^19.0.1`), `@types/react-dom` (`^19.0.1`) (npm registry: https://registry.npmjs.org/).
  - State: **Declared in `gif-story-maker/frontend/package.json` only — no packages installed into root `package.json` or `gif-story-maker/frontend/node_modules`.**

## Phase 19 Jinky Local Voice Sidecar (Kokoro TTS + Whisper STT, CPU-only) (`v1.6.88` — 2026-12-16 05:50 UTC)

- **`kokoro-onnx` (latest PyPI declared), `faster-whisper` (latest PyPI declared), `numpy` (latest PyPI declared):**
  - Source: `https://pypi.org/` (installed via `python -m pip install --upgrade kokoro-onnx faster-whisper numpy` in `Install-PanelForge.bat` section `[5b/7]`).
  - Destination: Host Windows Python environment (`%PYTHON_BIN%` / system `python`). `package.json` and `forge-webui\venv` were not modified.
  - Reason: Run Kokoro ONNX (`bf_emma`, `en-gb`, speed `1.05`) TTS and future-proof `faster-whisper` (`base`, `int8`) STT inside `tools/jinky_voice_sidecar.py` pinned strictly to CPU (`ONNXRUNTIME_EXECUTION_PROVIDERS=CPUExecutionProvider`, `ORT_DISABLE_ALL_GPU=1`, `CUDA_VISIBLE_DEVICES=""`) so 0 GB of the RTX 3070 Ti 8 GB VRAM budget is used.
  - State: **Declared in `Install-PanelForge.bat` only — NOT installed in the Linux preview container** (`python3` in container has stdlib only; Windows pip installation and live audio synthesis/recognition remain pending host runtime verification).
- **Pre-downloaded Kokoro ONNX v1.0 voice weights & embeddings (`models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`):**
  - Destination: `C:\PanelForge\models\voice\kokoro-v1.0.onnx` and `C:\PanelForge\models\voice\voices-v1.0.bin` (configurable via `KOKORO_MODEL_PATH` and `KOKORO_VOICES_PATH` in `.env` / `.env.example`; `models/` added to `.gitignore`).
  - Reason: Point `tools/jinky_voice_sidecar.py` directly at user-provided local voice assets without adding any auto-download script.
  - State: **Pre-downloaded by user on Windows host; absent inside this Linux preview container.**
- **No npm dependency changed:** `package.json` and `node_modules` are unchanged.


## Phase 23 §22.5 Computer-Use Agent (CUA) approved native packages (`v1.6.235` — 2026-12-19)

User explicitly approved installing the CUA packages. Pre-install npm registry review found the original `@nut-tree/nut-js` package returns **HTTP 404 Not Found** on `registry.npmjs.org`, so the maintained Apache-2.0 fork `@nut-tree-fork/nut-js` was installed instead.

- **`sharp` (`0.35.6`, `Apache-2.0`):** Registry `https://registry.npmjs.org/`. Destination: `package.json` and `node_modules/sharp`. Reason: Frame resizing/compression and opaque black redaction box compositing before any frame can leave the device. State: **Installed and loadable (`loadable: true`)** in the Linux container; pixel-level redaction masking verified by unit test.
- **`screenshot-desktop` (`1.15.8`, `MIT`) + `@types/screenshot-desktop` (`1.15.0`, `MIT`):** Registry `https://registry.npmjs.org/`. Destination: `package.json` and `node_modules/screenshot-desktop` / `node_modules/@types/screenshot-desktop`. Reason: Multi-monitor desktop screen capture adapter. State: **Installed and loadable (`loadable: true`)**; live screen capture requires a GUI desktop session (Windows host).
- **`@nut-tree-fork/nut-js` (`4.2.6`, `Apache-2.0`):** Registry `https://registry.npmjs.org/`. Destination: `package.json` and `node_modules/@nut-tree-fork/nut-js`. Reason: Replaces removed `@nut-tree/nut-js` (404) for OS mouse & keyboard execution obeying the strict 9-action allowlist. State: **Installed in `node_modules`**, requires Windows GUI runtime (or Linux X11 `libXtst.so.6`); truthfully reports `loadable: false` on headless Linux.
- **`uiohook-napi` (`1.5.5`, `MIT`):** Registry `https://registry.npmjs.org/`. Destination: `package.json` and `node_modules/uiohook-napi`. Reason: Global emergency-stop hotkey (`Ctrl+Shift+Escape`) and user pointer-movement interruption hook. State: **Installed in `node_modules`**, requires Windows GUI runtime (or Linux X11 `libXtst.so.6`); truthfully reports `loadable: false` on headless Linux.
- **No model download, external file transfer, or `C:\Gina_AI` change.**


## Local TripoSR 360° AI Image-to-3D Sidecar (`v1.6.405` — 2026-12-23)

- **`VAST-AI-Research/TripoSR` repository:**
  - Source: `https://github.com/VAST-AI-Research/TripoSR.git` (cloned by `scripts/Install-TripoSR.bat`).
  - Destination: `triposr-runtime\TripoSR` on Windows host.
  - Reason: Local 360-degree single-image-to-3D mesh inference used by `scripts/triposr_sidecar.py`.
  - State: **Declared in `scripts/Install-TripoSR.bat` only — NOT cloned or downloaded in this Linux preview container.**
- **Isolated Python sidecar packages (`triposr-runtime\venv`):**
  - Packages: `torch`, `torchvision` (CUDA 12.1 index `https://download.pytorch.org/whl/cu121`, PyPI fallback), `fastapi`, `uvicorn[standard]`, `pydantic`, `pillow`, `numpy`, `scipy`, `trimesh`, `einops`, `transformers`, `omegaconf`, `huggingface_hub`, `rembg`, `onnxruntime`, `imageio`, `scikit-image`, and optional `torchmcubes` (`git+https://github.com/tatsy/torchmcubes.git`).
  - Source: PyTorch CUDA wheel index / `https://pypi.org/` / GitHub.
  - Destination: Isolated `triposr-runtime\venv` on Windows host (does NOT modify `forge-webui\venv`, ComfyUI, or root `package.json`).
  - Reason: Run TripoSR locally on 8 GB RTX 3070 Ti (with pure-Python `scikit-image` marching cubes fallback if C++ Build Tools are absent).
  - State: **Declared in `scripts/Install-TripoSR.bat` only — NOT installed in this Linux preview container.**
- **`stabilityai/TripoSR` model weights (`config.yaml`, `model.ckpt`, ~1.7 GB):**
  - Source: `https://huggingface.co/stabilityai/TripoSR` (via `huggingface_hub.snapshot_download` in `scripts/Install-TripoSR.bat`).
  - Destination: `triposr-runtime\models\TripoSR\` on Windows host.
  - Reason: Local offline inference weights for TripoSR 360° mesh generation.
  - State: **Declared in `scripts/Install-TripoSR.bat` only — NOT downloaded in this Linux preview container.**
- **No npm dependency changed:** `package.json` and `node_modules` are unchanged.

