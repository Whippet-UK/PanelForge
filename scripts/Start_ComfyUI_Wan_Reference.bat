@echo off
setlocal
title ComfyUI - Gina Backend (Wan Video Studio)

rem PanelForge Phase 19 reference launcher aligned with the user's existing Gina setup.
rem This file is a repository reference only; it does not edit the user's local launcher.
rem Usage: Start_ComfyUI_Wan_Reference.bat [8^|12^|16^|24^|32] [minimum^|medium^|maximum] [offload-mode]
rem Defaults: 8 GB + Maximum. Existing g_env and ComfyUI installation are reused.
rem Common flags preserve the user's current working launcher: FP8 UMT5 text encoder and no xFormers.

cd /d C:\Gina_AI

set "VRAM_TIER=%~1"
if "%VRAM_TIER%"=="" set "VRAM_TIER=8"
set "PRESET_LEVEL=%~2"
if "%PRESET_LEVEL%"=="" set "PRESET_LEVEL=maximum"
set "OFFLOAD_MODE=%~3"

if not "%VRAM_TIER%"=="8" if not "%VRAM_TIER%"=="12" if not "%VRAM_TIER%"=="16" if not "%VRAM_TIER%"=="24" if not "%VRAM_TIER%"=="32" goto :invalid_profile
if /I not "%PRESET_LEVEL%"=="minimum" if /I not "%PRESET_LEVEL%"=="medium" if /I not "%PRESET_LEVEL%"=="maximum" goto :invalid_profile

set "PYTHON_EXE=C:\Gina_AI\g_env\Scripts\python.exe"
set "MAIN_PY=C:\Gina_AI\ComfyUI_windows_portable\ComfyUI\main.py"

if not exist "%PYTHON_EXE%" goto :missing_python
if not exist "%MAIN_PY%" goto :missing_comfy

rem Keep the two extra flags from the user's proven Gina launcher.
set "COMFY_FLAGS=--fp8_e4m3fn-text-enc --disable-xformers"

rem The 8/12 GB profiles use ComfyUI low-VRAM mode. 16 GB uses normal dynamic
rem management; 24/32 GB tiers use their higher-residency modes.
if "%VRAM_TIER%"=="8" set "COMFY_FLAGS=%COMFY_FLAGS% --lowvram"
if "%VRAM_TIER%"=="12" set "COMFY_FLAGS=%COMFY_FLAGS% --lowvram"
if "%VRAM_TIER%"=="24" set "COMFY_FLAGS=%COMFY_FLAGS% --highvram"
if "%VRAM_TIER%"=="32" set "COMFY_FLAGS=%COMFY_FLAGS% --gpu-only"

if not "%OFFLOAD_MODE%"=="" goto :custom_offload
goto :launch

:custom_offload
set "COMFY_FLAGS=--fp8_e4m3fn-text-enc --disable-xformers"
if /I "%OFFLOAD_MODE%"=="aggressive-sequential" set "COMFY_FLAGS=%COMFY_FLAGS% --lowvram"
if /I "%OFFLOAD_MODE%"=="sequential-lowvram" set "COMFY_FLAGS=%COMFY_FLAGS% --lowvram"
if /I "%OFFLOAD_MODE%"=="partial-block-swap" set "COMFY_FLAGS=%COMFY_FLAGS% --lowvram"
if /I "%OFFLOAD_MODE%"=="whole-model-offload" goto :launch
if /I "%OFFLOAD_MODE%"=="text-encoder-only" set "COMFY_FLAGS=%COMFY_FLAGS% --highvram"
if /I "%OFFLOAD_MODE%"=="none" set "COMFY_FLAGS=%COMFY_FLAGS% --gpu-only"
if /I not "%OFFLOAD_MODE%"=="aggressive-sequential" if /I not "%OFFLOAD_MODE%"=="sequential-lowvram" if /I not "%OFFLOAD_MODE%"=="partial-block-swap" if /I not "%OFFLOAD_MODE%"=="whole-model-offload" if /I not "%OFFLOAD_MODE%"=="text-encoder-only" if /I not "%OFFLOAD_MODE%"=="none" goto :invalid_profile

:launch
echo ==========================================
echo        COMFYUI - GINA BACKEND
echo ==========================================
echo VRAM tier: %VRAM_TIER% GB
echo Preset: %PRESET_LEVEL%
echo Flags: %COMFY_FLAGS%
echo.
if /I "%OFFLOAD_MODE%"=="partial-block-swap" echo WARNING: Partial block swap is a low-VRAM fallback, not explicit transformer block swapping.
echo Starting ComfyUI...
echo.
"%PYTHON_EXE%" "%MAIN_PY%" %COMFY_FLAGS%
echo.
echo ComfyUI has stopped.
pause
exit /b %errorlevel%

:invalid_profile
echo ERROR: Use VRAM tier 8, 12, 16, 24 or 32; preset minimum, medium or maximum; and a supported offload mode.
pause
exit /b 2

:missing_python
echo ERROR: Existing Gina Python environment not found at "%PYTHON_EXE%".
pause
exit /b 1

:missing_comfy
echo ERROR: ComfyUI main.py not found at "%MAIN_PY%".
pause
exit /b 1
