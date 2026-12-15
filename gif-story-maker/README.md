# GIF Story Maker — 100% Local Studio NLE

Zero-signup, local-first long-form GIF, Animated WebP, APNG, and looping MP4/WebM story creator backed by **FastAPI + SQLite + FFmpeg + Pillow** and optional local **ComfyUI** (`127.0.0.1:8188`) or offline **Hugging Face `diffusers`** caches.

## Directory Layout
- `backend/` — FastAPI server, SQLite persistence + manual snapshots, streaming two-pass FFmpeg palette engine (`palettegen` + `paletteuse`), scene splitter, proxy scrubber, kinetic caption renderer, background export queue, and local AI adapter.
- `frontend/` — React + Vite + Tailwind CSS studio NLE UI (`Space` play/pause, `J/K/L` shuttle, `C` split at playhead, `Ctrl/Cmd+D` duplicate).
- `storage/` — Local media storage (`uploads/`, `proxies/`, `panels/`, `snapshots/`, `exports/`, and `gif_story_maker.db`).
- `.env` — Links existing local Python, FFmpeg/FFprobe, Node.js, ComfyUI, and HF cache paths.

## Local Startup Commands
```bash
# 1. Start the FastAPI backend (port 8000)
cd gif-story-maker/backend
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# 2. In a second terminal, start the Vite frontend (port 5173)
cd gif-story-maker/frontend
npm install
npm run dev
```
