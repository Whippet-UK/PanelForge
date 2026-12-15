@echo off
cd /d "%~dp0.."
echo Restoring full server.ts from embedded chunks...
node scripts\restore-server-from-b64.mjs
if errorlevel 1 (
  echo Restore failed.
  pause
  exit /b 1
)
echo Done. Restart PanelForge with Start-PanelForge.bat
pause
