@echo off
setlocal

rem PanelForge Phase 19 reference launcher for local ComfyUI Wan video generation.
rem Copy to your preferred location if desired — this script never modifies C:\Gina_AI.
rem Usage:
rem   Start_ComfyUI_Wan_Reference.bat [8^|12^|16^|24^|32] [minimum^|medium^|maximum] [offload-mode]
rem Defaults: 8 GB VRAM + maximum preset. UMT5 CPU placement is configured on the Wan CLIPLoader node.
rem Uses supported ComfyUI CLI flags only; 16 GB relies on default dynamic VRAM management.

set "VRAM_TIER=%~1"
if "%VRAM_TIER%"=="" set "VRAM_TIER=8"
set "PRESET_LEVEL=%~2"
if "%PRESET_LEVEL%"=="" set "PRESET_LEVEL=maximum"
set "OFFLOAD_MODE=%~3"

if not "%VRAM_TIER%"=="8" if not "%VRAM_TIER%"=="12" if not "%VRAM_TIER%"=="16" if not "%VRAM_TIER%"=="24" if not "%VRAM_TIER%"=="32" goto :invalid_profile
if /I not "%PRESET_LEVEL%"=="minimum" if /I not "%PRESET_LEVEL%"=="medium" if /I not "%PRESET_LEVEL%"=="maximum" goto :invalid_profile

if "%COMFYUI_PORTABLE_DIR%"=="" set "COMFYUI_PORTABLE_DIR=C:\Gina_AI\ComfyUI_windows_portable"
set "PYTHON_EXE=%COMFYUI_PORTABLE_DIR%\python_embeded\python.exe"
set "MAIN_PY=%COMFYUI_PORTABLE_DIR%\ComfyUI\main.py"

if not exist "%PYTHON_EXE%" goto :missing_comfy
if not exist "%MAIN_PY%" goto :missing_comfy

set "COMFY_FLAGS=--novram --reserve-vram 1.0"
if "%VRAM_TIER%"=="8" if /I "%PRESET_LEVEL%"=="minimum" set "COMFY_FLAGS=--lowvram --reserve-vram 0.9"
if "%VRAM_TIER%"=="8" if /I "%PRESET_LEVEL%"=="medium" set "COMFY_FLAGS=--lowvram --reserve-vram 0.9"
if "%VRAM_TIER%"=="8" if /I "%PRESET_LEVEL%"=="maximum" set "COMFY_FLAGS=--novram --reserve-vram 1.0"
if "%VRAM_TIER%"=="12" if /I "%PRESET_LEVEL%"=="minimum" set "COMFY_FLAGS=--lowvram --reserve-vram 0.9"
if "%VRAM_TIER%"=="12" if /I "%PRESET_LEVEL%"=="medium" set "COMFY_FLAGS=--lowvram --reserve-vram 0.75"
if "%VRAM_TIER%"=="12" if /I "%PRESET_LEVEL%"=="maximum" set "COMFY_FLAGS=--lowvram --reserve-vram 0.75"
if "%VRAM_TIER%"=="16" set "COMFY_FLAGS="
if "%VRAM_TIER%"=="24" set "COMFY_FLAGS=--highvram"
if "%VRAM_TIER%"=="32" set "COMFY_FLAGS=--gpu-only"

if not "%OFFLOAD_MODE%"=="" goto :custom_offload
goto :launch

:custom_offload
if /I "%OFFLOAD_MODE%"=="aggressive-sequential" set "COMFY_FLAGS=--novram --reserve-vram 1.0"
if /I "%OFFLOAD_MODE%"=="sequential-lowvram" set "COMFY_FLAGS=--lowvram --reserve-vram 0.9"
if /I "%OFFLOAD_MODE%"=="partial-block-swap" set "COMFY_FLAGS=--lowvram --reserve-vram 0.75"
if /I "%OFFLOAD_MODE%"=="whole-model-offload" set "COMFY_FLAGS="
if /I "%OFFLOAD_MODE%"=="text-encoder-only" set "COMFY_FLAGS=--highvram"
if /I "%OFFLOAD_MODE%"=="none" set "COMFY_FLAGS=--gpu-only"
if /I not "%OFFLOAD_MODE%"=="aggressive-sequential" if /I not "%OFFLOAD_MODE%"=="sequential-lowvram" if /I not "%OFFLOAD_MODE%"=="partial-block-swap" if /I not "%OFFLOAD_MODE%"=="whole-model-offload" if /I not "%OFFLOAD_MODE%"=="text-encoder-only" if /I not "%OFFLOAD_MODE%"=="none" goto :invalid_profile

:launch
echo Starting ComfyUI for Wan Video Studio [tier=%VRAM_TIER%GB, preset=%PRESET_LEVEL%]
echo Flags: %COMFY_FLAGS%
echo Note: partial-block-swap uses ComfyUI low-VRAM fallback; the generic GGUF loader has no explicit block-swap control.
"%PYTHON_EXE%" -s "%MAIN_PY%" --windows-standalone-build --listen 127.0.0.1 --port 8188 %COMFY_FLAGS%
exit /b %errorlevel%

:invalid_profile
echo ERROR: Use VRAM tier 8, 12, 16, 24 or 32 and preset minimum, medium or maximum.
pause
exit /b 2

:missing_comfy
echo ERROR: ComfyUI portable not found at "%COMFYUI_PORTABLE_DIR%".
echo Set COMFYUI_PORTABLE_DIR or verify your existing installation. No files were downloaded or modified.
pause
exit /b 1
