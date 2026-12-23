@echo off
setlocal
cd /d "%~dp0.."
echo.
echo Restoring server.ts and applying GIF Story ComfyUI services...
echo.
curl -sL "https://raw.githubusercontent.com/Whippet-UK/PanelForge/4574114f707d2e0a0c048f69f5f572b0ae987f13/server.ts" -o server.ts
if errorlevel 1 (
  echo Failed to download base server.ts from GitHub.
  pause
  exit /b 1
)
where git >nul 2>nul
if %errorlevel% equ 0 (
  git apply --whitespace=nowarn "scripts\server.gifstory-services.patch"
  if errorlevel 1 (
    echo git apply failed - trying manual node patcher...
    node "scripts\apply-gif-story-services.mjs"
  )
) else (
  node "scripts\apply-gif-story-services.mjs"
)
echo.
echo Done. Pull latest UI files if needed, then restart PanelForge.
pause
