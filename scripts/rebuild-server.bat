@echo off
cd /d "%~dp0.."
echo Rebuilding server.ts from parts...
node scripts\join-server.mjs
if errorlevel 1 (
  echo Failed. Ensure Node.js is installed.
  pause
  exit /b 1
)
echo Success. Restart PanelForge.
pause
