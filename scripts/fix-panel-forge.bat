@echo off
cd /d "%~dp0.."
echo Fixing PanelForge App.tsx and GIF Story services...
node scripts\fix-app-gif-toolbar.mjs
if errorlevel 1 (
  echo App fix failed.
  pause
  exit /b 1
)
if exist scripts\apply-gif-story-services.mjs (
  if exist server.ts (
    findstr /c:"Temporary bootstrap" server.ts >nul 2>nul
    if %errorlevel% equ 0 (
      echo Restoring server.ts base then applying services patch...
      curl -sL -o server.ts https://raw.githubusercontent.com/Whippet-UK/PanelForge/4574114f707d2e0a0c048f69f5f572b0ae987f13/server.ts
      node scripts\apply-gif-story-services.mjs
    )
  )
)
echo Done. Start PanelForge with Start-PanelForge.bat
pause
