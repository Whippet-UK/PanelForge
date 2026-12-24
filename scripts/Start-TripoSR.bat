@echo off
setlocal

set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"
set "RUNTIME_DIR=%ROOT%\triposr-runtime"
set "REPO_DIR=%RUNTIME_DIR%\TripoSR"
set "VENV_PY=%RUNTIME_DIR%\venv\Scripts\python.exe"
set "MODEL_DIR=%RUNTIME_DIR%\models\TripoSR"
set "PORT=8195"

if not "%TRIPOSR_PORT%"=="" set "PORT=%TRIPOSR_PORT%"

if not exist "%VENV_PY%" (
    echo [ERROR] TripoSR virtual environment not found at:
    echo   %VENV_PY%
    echo Run scripts\Install-TripoSR.bat once first.
    pause
    exit /b 1
)

echo Starting PanelForge local TripoSR sidecar on http://127.0.0.1:%PORT% ...
echo Keep this window open while using TripoSR AI (360) in Image Studio.
echo.

"%VENV_PY%" "%ROOT%\scripts\triposr_sidecar.py" --host 127.0.0.1 --port %PORT% --repo "%REPO_DIR%" --model-dir "%MODEL_DIR%"
if errorlevel 1 (
    echo.
    echo [ERROR] TripoSR sidecar exited with an error.
    pause
    exit /b 1
)
exit /b 0
