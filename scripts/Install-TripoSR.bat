@echo off
setlocal enabledelayedexpansion

echo ========================================================================
echo   PanelForge - Local TripoSR (360-Degree AI Image-to-3D) Installer
echo ========================================================================
echo.
echo This installs an isolated Python environment inside:
echo   triposr-runtime\
echo and downloads:
echo   1. VAST-AI-Research/TripoSR repository
echo   2. PyTorch CUDA 12.1 + FastAPI + Uvicorn + Trimesh + rembg
echo   3. stabilityai/TripoSR weights (~1.7 GB) from Hugging Face
echo.
echo Your existing ComfyUI, Forge, and PanelForge Python environments are NOT modified.
echo.

set "ROOT=%~dp0.."
for %%I in ("%ROOT%") do set "ROOT=%%~fI"
set "RUNTIME_DIR=%ROOT%\triposr-runtime"
set "REPO_DIR=%RUNTIME_DIR%\TripoSR"
set "VENV_DIR=%RUNTIME_DIR%\venv"
set "MODEL_DIR=%RUNTIME_DIR%\models\TripoSR"

where git >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Git was not found on PATH. Install Git for Windows and re-run.
    goto :fail
)

set "PY_CMD="
py -3.11 --version >nul 2>nul && set "PY_CMD=py -3.11"
if not defined PY_CMD (
    py -3.10 --version >nul 2>nul && set "PY_CMD=py -3.10"
)
if not defined PY_CMD (
    py -3.12 --version >nul 2>nul && set "PY_CMD=py -3.12"
)
if not defined PY_CMD (
    python --version >nul 2>nul && set "PY_CMD=python"
)
if not defined PY_CMD (
    echo [ERROR] Python 3.10/3.11/3.12 was not found. Install Python 3.11 and re-run.
    goto :fail
)

echo [1/6] Using Python: %PY_CMD%
if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%"
if not exist "%MODEL_DIR%" mkdir "%MODEL_DIR%"

if exist "%REPO_DIR%\tsr\system.py" (
    echo [2/6] TripoSR repository already present at %REPO_DIR%
) else (
    echo [2/6] Cloning VAST-AI-Research/TripoSR...
    git clone https://github.com/VAST-AI-Research/TripoSR.git "%REPO_DIR%"
    if errorlevel 1 (
        echo [ERROR] Failed to clone TripoSR repository.
        goto :fail
    )
)

if exist "%VENV_DIR%\Scripts\python.exe" (
    echo [3/6] Virtual environment already present at %VENV_DIR%
) else (
    echo [3/6] Creating isolated venv at %VENV_DIR%...
    %PY_CMD% -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo [ERROR] Failed to create Python virtual environment.
        goto :fail
    )
)

set "VENV_PY=%VENV_DIR%\Scripts\python.exe"
"%VENV_PY%" -m pip install --upgrade pip wheel setuptools
if errorlevel 1 goto :fail

echo [4/6] Installing PyTorch CUDA 12.1 + TripoSR dependencies...
"%VENV_PY%" -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu121
if errorlevel 1 (
    echo [WARN] CUDA 12.1 wheel install failed; trying default PyPI torch...
    "%VENV_PY%" -m pip install torch torchvision
    if errorlevel 1 goto :fail
)

"%VENV_PY%" -m pip install fastapi "uvicorn[standard]" pydantic pillow numpy scipy trimesh einops transformers omegaconf huggingface_hub rembg onnxruntime imageio scikit-image
if errorlevel 1 (
    echo [ERROR] Failed to install core Python dependencies for TripoSR.
    goto :fail
)

echo [5/6] Attempting optional native torchmcubes build (safe to skip if C++ Build Tools absent)...
"%VENV_PY%" -m pip install --no-build-isolation "git+https://github.com/tatsy/torchmcubes.git"
if errorlevel 1 (
    echo [INFO] torchmcubes did not compile. PanelForge will automatically use scikit-image marching cubes fallback.
)

if exist "%MODEL_DIR%\model.ckpt" if exist "%MODEL_DIR%\config.yaml" (
    echo [6/6] TripoSR model weights already present at %MODEL_DIR%
) else (
    echo [6/6] Downloading stabilityai/TripoSR (~1.7 GB) into %MODEL_DIR%...
    "%VENV_PY%" -c "from huggingface_hub import snapshot_download; snapshot_download(repo_id='stabilityai/TripoSR', local_dir=r'%MODEL_DIR%', allow_patterns=['config.yaml', 'model.ckpt'])"
    if errorlevel 1 (
        echo [ERROR] Failed to download stabilityai/TripoSR weights from Hugging Face.
        goto :fail
    )
)

echo.
echo ========================================================================
echo   TripoSR setup complete!
echo ========================================================================
echo   - Runtime : %RUNTIME_DIR%
echo   - Repo    : %REPO_DIR%
echo   - Weights : %MODEL_DIR%
echo.
echo Next step:
echo   - Open PanelForge -> Image Studio -> Image to 3D -> Engine: TripoSR AI (360)
echo   - Click "Start TripoSR" (or double-click scripts\Start-TripoSR.bat)
echo.
echo Tip for 8 GB GPUs (RTX 3070 Ti): free ComfyUI VRAM before running TripoSR.
echo.
pause
exit /b 0

:fail
echo.
echo [FAILED] TripoSR installation did not finish. Review the error above and re-run.
pause
exit /b 1
