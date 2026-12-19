# PanelForge Code Change Archive — v1.6.239

- **Date:** 2026-12-19
- **Scope:** Prefill cross-platform non-secret defaults in `.env.example` (plus gitignored local `.env` generated for this host)
- **Dependencies changed:** None
- **Security note:** Local `.env` is gitignored and intentionally omitted from this archive. No secrets or fake API keys were added.

## .env.example

```dotenv
# PanelForge Environment Template (safe to commit — no secrets)
# Copy this file to .env and adjust machine-specific paths and private keys locally.

ACESTEP_API_URL=http://127.0.0.1:8001
AUDIODECK_KOKORO_SIDECAR_URL=http://127.0.0.1:8081
AUDIODECK_RESOURCE_MODE=conservative
BACKEND_HOST=127.0.0.1
BACKEND_PORT=3000
BLENDER_PATH=
COMFYUI_DIR=
COMFYUI_URL=http://127.0.0.1:8188
CUA_VISION_ENDPOINT=http://127.0.0.1:8080
CUA_VISION_MODEL=gemini-4-hydrogen
CUA_VISION_PROVIDER=
DISABLE_HMR=false
FFMPEG_BIN=ffmpeg
FFPROBE_BIN=ffprobe
FRONTEND_PORT=3000
GEMINI_API_KEY=
GH_TOKEN=
GIFSTORY_COMFY_CLIENT_ID=panelforge-gifstory
GIFSTORY_COMFY_CONSOLE=0
GIF_STORY_PYTHON=
GINA_COMFYUI_DIR=
GINA_COMFYUI_START_BAT=
GITHUB_TOKEN=
HF_CACHE_DIR=
HF_HOME=
HF_HUB_CACHE=
JINKY_GIT_ALLOWED_ROOTS=
JINKY_GIT_BINDINGS_DIR=server/services/storage/jinky-git
JINKY_LLAMA_SERVER_PATH=
JINKY_MODELS_DIR=
JINKY_MODEL_PATH=
JINKY_PORT=8080
JINKY_PROJECTS_DIR=storage/jinky-projects
JINKY_SCRAPER_BROWSER_PATH=
JINKY_TASK_HISTORY_DIR=storage/jinky-tasks
JINKY_VOICE_AUTO_START=true
JINKY_VOICE_HOST=127.0.0.1
JINKY_VOICE_PORT=8081
JINKY_VOICE_PYTHON=
JINKY_WORKSPACE_PATH=
KOKORO_LANG=en-gb
KOKORO_MODEL_PATH=models/voice/kokoro-v1.0.onnx
KOKORO_VOICE=bf_emma
KOKORO_VOICES_PATH=models/voice/voices-v1.0.bin
LHM_URL=http://127.0.0.1:8085/data.json
LOCAL_DIFFUSERS_MODEL=
MUSIC_STUDIO_MODELS_DIR=models/music-studio
MUSIC_STUDIO_OUTPUT_DIR=storage/music-studio
MUSIC_STUDIO_PYTHON=
NODE_BIN=node
PANELFORGE_AUDIODECK_DIR=server/services/storage/unified-audio-deck/projects
PANELFORGE_CREATIVE_ASSETS_DIR=server/services/storage/creative-assets
PANELFORGE_GIT_EXECUTABLE=git
PANELFORGE_LIVE_URL=http://127.0.0.1:3000
PANELFORGE_STREAM_INJECT_DIR=server/services/storage/stream-inject
PLAYWRIGHT_EXECUTABLE_PATH=
PORT=3000
PYTHON_BIN=python3
SPEECH_SPEED=1.05
SQLITE_DB_PATH=
STORAGE_DIR=storage
TAVILY_API_KEY=
TORCH_HOME=
UNIFIED_AUDIO_DECK_EXPORT_DIR=storage/unified-audio-deck/exports
UNIFIED_AUDIO_DECK_OUTPUT_DIR=storage/unified-audio-deck/output
UNIFIED_AUDIO_DECK_PROJECTS_DIR=storage/unified-audio-deck/projects
UNIFIED_AUDIO_DECK_SETTINGS_DIR=storage/unified-audio-deck/settings
UNIFIED_AUDIO_DECK_WORK_DIR=storage/unified-audio-deck/work
WHISPER_CPU_THREADS=4
WHISPER_LOCAL_ONLY=true
WHISPER_MODEL_SIZE=small
```

