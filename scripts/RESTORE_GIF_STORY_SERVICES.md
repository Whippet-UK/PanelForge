# Restore GIF Story Services (Start button + ComfyUI launcher)

## What this adds

1. **Start GIF Story Services** button in the GIF Story toolbar
2. Server endpoints:
   - `GET /api/gif-story/services/status`
   - `POST /api/gif-story/services/start` (launches Gina ComfyUI from `C:\\Gina_AI`)
3. Windows-safe Python spawn (`python` instead of `python3`)
4. `gif-story-maker/.env` pointing at Gina ComfyUI

## Quick restore on your PC (`C:\\PanelForge`)

```bat
cd /d C:\PanelForge

REM 1) Restore last known-good server.ts body
curl -L -o server.ts https://raw.githubusercontent.com/Whippet-UK/PanelForge/4574114f707d2e0a0c048f69f5f572b0ae987f13/server.ts

REM 2) Apply the services patch (Node)
node scripts\apply-gif-story-services.mjs

REM 3) Pull UI + env (or git pull)
git pull

REM 4) Restart PanelForge
Start-PanelForge.bat
```

After restart, open **GIF Story** and click **Start GIF Story Services**.
That launches `C:\\Gina_AI\\Start_ComfyUI.bat` (or ComfyUI `main.py`) and waits until `http://127.0.0.1:8188` responds.

When the badge shows **ComfyUI Ready**, Generate Panel uses real diffusion instead of the green procedural fallback.
